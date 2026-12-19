// A WebSocket client over one connection of a container's network (network.mjs): the tab's end of a preview page's
// socket (preview-host.mjs), so a dev server's hot reload reaches its page. The opening handshake is HTTP/1.1's
// upgrade (node/http-wire.mjs), its answer held to RFC 6455 (101, Upgrade, Connection and the accept key for the key
// sent); then frames (node/ws-wire.mjs): text and binary messages, fragments joined, ping answered by pong, and the
// closing handshake both ways. No extension is offered, so none (permessage-deflate) is used.
import { headBytes, httpParser } from "./node/http-wire.mjs";
import { closePayload, encodeFrame, frameReader, GUID, OP } from "./node/ws-wire.mjs";
import { sha1Hex } from "./node/sha1.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true });
const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
const hexToBytes = (hex) => Uint8Array.from(hex.match(/../g), (h) => parseInt(h, 16));

/**
 * Opens a WebSocket to `path` on the server that `connect(handlers)` reaches (handlers { data, end, close, refused };
 * gives { write, end, destroy }), as `host`, asking for `protocols`. `on` is { open(protocol), message(data: string |
 * Uint8Array), close(code, reason, wasClean), error(message) }. Gives { send(data), close(code?, reason?) }.
 */
export function openWebSocket({ connect, host, path = "/", protocols = [], origin = null, headers = [], on }) {
  const key = b64(crypto.getRandomValues(new Uint8Array(16)));
  const expected = b64(hexToBytes(sha1Hex(enc.encode(key + GUID))));
  let state = "connecting"; // connecting, open, closing, closed
  let fragments = null, fragmentType = 0;
  let conn = null;
  const finish = (code, reason, wasClean) => { if (state === "closed") return; state = "closed"; conn?.end(); on.close?.(code, reason, wasClean); };
  const fail = (message, code = 1006) => { if (state === "closed") return; on.error?.(message); state = "closing"; conn?.destroy(); finish(code, "", false); };
  const send = (opcode, payload) => conn.write(encodeFrame(opcode, payload));

  const frames = frameReader(({ fin, opcode, payload }) => {
    if (opcode === OP.ping) { if (state === "open") send(OP.pong, payload); return; }
    if (opcode === OP.pong) return;
    if (opcode === OP.close) {
      const code = payload.length >= 2 ? (payload[0] << 8) | payload[1] : 1005;
      const reason = payload.length > 2 ? new TextDecoder().decode(payload.subarray(2)) : "";
      if (state === "open") send(OP.close, payload.length >= 2 ? payload.subarray(0, 2) : new Uint8Array(0));
      finish(code, reason, true);
      return;
    }
    if (opcode === OP.text || opcode === OP.binary) { if (fragments) { fail("a new message began before the last one ended", 1002); return; } fragments = [payload]; fragmentType = opcode; }
    else if (opcode === OP.continuation) { if (!fragments) { fail("a continuation with no message to continue", 1002); return; } fragments.push(payload); }
    else { fail(`opcode ${opcode} is not one of RFC 6455's`, 1002); return; }
    if (!fin) return;
    const whole = fragments.length === 1 ? fragments[0] : (() => { const out = new Uint8Array(fragments.reduce((n, f) => n + f.length, 0)); let at = 0; for (const f of fragments) { out.set(f, at); at += f.length; } return out; })();
    fragments = null;
    if (fragmentType === OP.text) { try { on.message?.(dec.decode(whole)); } catch { fail("a text message that is not UTF-8", 1007); } }
    else on.message?.(whole);
  });

  const parser = httpParser("response", {
    head(message) {
      const header = (name) => { for (let i = 0; i < message.rawHeaders.length; i += 2) if (message.rawHeaders[i].toLowerCase() === name) return message.rawHeaders[i + 1]; return null; };
      if (message.statusCode !== 101) { fail(`the server answered ${message.statusCode} ${message.statusMessage}, not 101 Switching Protocols`); return "stop"; }
      if (!/^websocket$/i.test(header("upgrade") ?? "") || !/\bupgrade\b/i.test(header("connection") ?? "")) { fail("the server's answer is not a WebSocket upgrade"); return "stop"; }
      if (header("sec-websocket-accept") !== expected) { fail("the server's Sec-WebSocket-Accept is not the one for the key sent"); return "stop"; }
      const protocol = header("sec-websocket-protocol") ?? "";
      if (protocol && !protocols.includes(protocol)) { fail(`the server chose ${protocol}, which was not asked for`); return "stop"; }
      if (header("sec-websocket-extensions")) { fail("the server chose an extension, which was not asked for"); return "stop"; }
      state = "open";
      queueMicrotask(() => { on.open?.(protocol); const rest = parser.rest(); if (rest.length) { try { frames.feed(rest); } catch (error) { fail(error.message, error.code ?? 1002); } } });
      return "stop";
    },
    body() {},
    end() {},
  });

  conn = connect({
    data: (bytes) => { try { if (state === "connecting") parser.feed(bytes); else frames.feed(bytes); } catch (error) { fail(error.message, typeof error.code === "number" ? error.code : 1002); } },
    end: () => finish(1006, "", false),
    close: () => finish(1006, "", false),
    refused: (code) => fail(`the server refused the connection (${code})`),
  });
  const lines = [["Host", host], ["Upgrade", "websocket"], ["Connection", "Upgrade"], ["Sec-WebSocket-Key", key], ["Sec-WebSocket-Version", "13"]];
  if (protocols.length) lines.push(["Sec-WebSocket-Protocol", protocols.join(", ")]);
  if (origin) lines.push(["Origin", origin]);
  for (const [name, value] of headers) if (!/^(host|upgrade|connection|sec-websocket-.*|origin)$/i.test(name)) lines.push([name, value]);
  conn.write(headBytes(`GET ${path} HTTP/1.1`, lines));

  return {
    send(data) {
      if (state !== "open") return false;
      if (typeof data === "string") send(OP.text, enc.encode(data));
      else send(OP.binary, data instanceof Uint8Array ? data : new Uint8Array(data.buffer ?? data, data.byteOffset ?? 0, data.byteLength));
      return true;
    },
    close(code, reason = "") {
      if (state === "closed" || state === "closing") return;
      if (state === "connecting") { fail("closed before the connection opened"); return; }
      state = "closing";
      send(OP.close, closePayload(code, reason));
      setTimeout(() => finish(code ?? 1005, reason, false), 3000);
    },
  };
}
