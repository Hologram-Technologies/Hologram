// The link: one session between two tabs, carrying two things only (docs/VERDANT-NETWORKING-STUDY.md, option B).
//
//   objects   `want(label)`: the other tab answers with the object's bytes as a self-verifying stream, or refuses.
//             The bytes are kept only when the admission kernel accepts them as that label.
//   streams   `open(port)`: a pair of self-verifying streams, one each way, to a port the other tab shared.
//
// Everything that crosses is a frame of a stream (kappa-stream.mjs), so every byte is held to its BLAKE3 label
// before it is used, at the speed of the hash. The link decides nothing: before it answers a request it asks the net
// kernel's `serve` word (HK-85), and for every frame that arrives the `flow` word (HK-86). Whether the session
// exists at all (`peer`, HK-83) and which path carries it (`carry`, HK-84) are asked by whoever made the pipe.
//
// The link runs over a pipe, which it does not make: `{ send(bytes), buffered(), drained(), close() }` and
// `link.heard(bytes)` for each message that arrives, whole and in order. In a page the pipe is an RTCDataChannel
// whose DTLS fingerprint the party signed; in the tests it is two arrays.
//
// A message is one byte of kind, four of channel number, then the payload:
//   1 want    the label, as text                      -> give + frames + (the stream's end), or refuse
//   2 give    the opening record's text               the stream's id is its BLAKE3
//   3 refuse  a code, as text
//   4 open    { port } as JSON                        -> give (then frames both ways), or refuse
//   5 frame   one frame of the channel's stream
//   6 stop    nothing: the sender has gone away from this channel
// The tab that is `first` numbers its channels odd, the other even, so two requests never share a number.
import { STREAM, STREAM_LIMITS, headLabel, streamId, streamReader, streamWriter } from "./kappa-stream.mjs";
import { toHex } from "./hash.mjs";

const KIND = Object.freeze({ want: 1, give: 2, refuse: 3, open: 4, frame: 5, stop: 6 });
const LABEL = /^blake3:[0-9a-f]{64}$/;
const PORT = /^[a-z0-9][a-z0-9.-]{0,62}$/;
/** object: the largest object a want carries; channels: requests open at once; high and low: when sending pauses and resumes (bytes buffered). */
export const LINK_LIMITS = Object.freeze({ object: 268_435_456, stream: Infinity, channels: 256, high: 1_048_576, low: 262_144 });
const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };
const fail = (code, message, extra = {}) => Object.assign(new Error(message), { code, ...extra });

const message = (kind, channel, payload = new Uint8Array(0)) => {
  const out = new Uint8Array(5 + payload.length);
  out[0] = kind;
  new DataView(out.buffer).setUint32(1, channel);
  out.set(payload, 5);
  return out;
};
const nonce = () => toHex(crypto.getRandomValues(new Uint8Array(16)));

/**
 * A link over `pipe`. Given:
 *   first    whether this tab numbers its channels odd (the two ends must differ)
 *   party    who the other tab is, as the `peer` word admitted it: "device", "guest" or "granted"
 *   net      the net kernel's asker (net-kernel.mjs)
 *   object   (label) -> Promise<Uint8Array | null>: an object this tab holds
 *   admit    (bytes, label) -> Promise<boolean>: the admission kernel, for bytes received for a label
 *   shared   ({ kind, label?, port?, party }) -> Promise<{ within, privacy, secret, mode }>: the facts about a request,
 *            computed here from what the person shared; a request it knows nothing of is `{ within: "no" }`
 *   ports    Map of port name -> (duplex) => void: what answers a stream opened to a port this tab shared
 * Gives want(label), open(port), heard(bytes), close(), on(type, listener) and stats.
 * Events: "refused" { code, channel, answer?, line? }, "served" { kind, label?, port? }.
 */
export function link({ pipe, first, party, net, object, admit, shared = async () => ({ within: "no" }), ports = new Map(), limits = LINK_LIMITS }) {
  const listeners = new Map();
  const emit = (type, detail) => { for (const fn of listeners.get(type) ?? []) { try { fn(detail); } catch { /* the listener's own */ } } };
  const channels = new Map(); // number -> { reader?, writer?, take(bytes), end(), fail(error), work }
  const stats = { sent: 0, received: 0, frames: 0, wants: 0, served: 0, refused: 0 };
  let next = first ? 1 : 2;
  let closed = false;

  const flow = { decide: (facts) => net.ask("flow", facts), known: (facts) => net.known("flow", facts) };
  const send = async (bytes) => {
    if (closed) refuse("link.closed", "the link is closed");
    if (pipe.buffered() > limits.high) await pipe.drained(limits.low);
    pipe.send(bytes);
    stats.sent += bytes.length;
  };
  const drop = (number) => channels.delete(number);
  const allot = () => {
    if (channels.size >= limits.channels) refuse("link.busy", `${limits.channels} requests are open on this link`);
    const number = next;
    next += 2;
    return number;
  };
  const sendStream = async (number, writer, bytes) => {
    for (const frame of writer.write(bytes)) await send(message(KIND.frame, number, frame));
  };

  // The opening record of a stream, as text: what it is for, and a nonce so no two streams share an id.
  const opening = (fields) => JSON.stringify({ kind: STREAM, ...fields, nonce: nonce() });

  async function serveWant(number, label) {
    if (!LABEL.test(label)) return send(message(KIND.refuse, number, enc.encode("link.label")));
    const facts = await shared({ kind: "object", label, party }).catch(() => ({ within: "no" }));
    const asked = { party, kind: "object", within: facts.within ?? "no", mode: "read", privacy: facts.privacy ?? "open", secret: facts.secret ?? "no" };
    const answer = await net.ask("serve", asked);
    const bytes = answer === "give" ? await object(label).catch(() => null) : null;
    if (answer !== "give" || bytes === null) {
      stats.refused += 1;
      emit("refused", { code: answer === "give" ? "link.missing" : "net.serve", channel: number, answer, label });
      return send(message(KIND.refuse, number, enc.encode(answer === "give" ? "link.missing" : "net.serve")));
    }
    const text = opening({ label, bytes: bytes.length });
    const writer = streamWriter(streamId(text));
    await send(message(KIND.give, number, enc.encode(text)));
    await sendStream(number, writer, bytes);
    await send(message(KIND.frame, number, writer.end()));
    stats.served += 1;
    emit("served", { kind: "object", label, head: writer.head() });
  }

  // A duplex over a channel: bytes written go out as frames of this end's stream; frames of the other end's stream
  // come in through the reader and are handed on only once the kernel said `use`.
  function duplexOf(number, text, mine, theirs, budget) {
    const writer = streamWriter(streamId(`${text}\n${mine}`));
    const reader = streamReader(streamId(`${text}\n${theirs}`), { ...flow, bytes: budget });
    let onData = null;
    let onEnd = null;
    const early = [];
    let ended = false;
    let endedOut = false;
    const duplex = {
      port: JSON.parse(text).port,
      /** Send bytes; resolves once they are handed to the pipe (waiting while the pipe is full). */
      write: (bytes) => (endedOut ? Promise.reject(fail("stream.ended", "the stream has ended")) : sendStream(number, writer, bytes)),
      /** End this end's stream. */
      async end() { if (endedOut) return; endedOut = true; await send(message(KIND.frame, number, writer.end())); if (ended) drop(number); },
      /** Bytes from the other end, each chunk once, in order, already verified. */
      set ondata(fn) { onData = fn; for (const chunk of early.splice(0)) fn(chunk); },
      set onend(fn) { onEnd = fn; if (ended) fn(null); },
      heads: () => ({ sent: writer.head(), received: reader.head() }),
    };
    const done = (error) => { if (ended) return; ended = true; onEnd?.(error ?? null); if (endedOut || error) drop(number); };
    channels.set(number, {
      async take(frame) {
        const { use, ended: last } = await reader.take(frame, "session");
        stats.frames += 1;
        for (const body of use) { if (onData) onData(body); else early.push(body); }
        if (last) done(null);
      },
      fail: done,
    });
    return duplex;
  }

  async function serveOpen(number, payload) {
    let port = null;
    try { port = JSON.parse(dec.decode(payload))?.port; } catch { port = null; }
    if (typeof port !== "string" || !PORT.test(port)) return send(message(KIND.refuse, number, enc.encode("link.port")));
    const facts = await shared({ kind: "stream", port, party }).catch(() => ({ within: "no" }));
    const handler = ports.get(port);
    const asked = { party, kind: "stream", within: handler ? facts.within ?? "no" : "no", mode: facts.mode ?? "write", privacy: facts.privacy ?? "open", secret: facts.secret ?? "no" };
    const answer = await net.ask("serve", asked);
    if (answer !== "give") {
      stats.refused += 1;
      emit("refused", { code: "net.serve", channel: number, answer, port });
      return send(message(KIND.refuse, number, enc.encode("net.serve")));
    }
    const text = opening({ port });
    const duplex = duplexOf(number, text, "b", "a", limits.stream);
    await send(message(KIND.give, number, enc.encode(text)));
    stats.served += 1;
    emit("served", { kind: "stream", port });
    handler(duplex);
  }

  // One message at a time per channel, so a frame is judged after the one before it.
  const queue = new Map();
  const inOrder = (number, work) => {
    const run = (queue.get(number) ?? Promise.resolve()).then(work).catch((error) => {
      const channel = channels.get(number);
      stats.refused += 1;
      emit("refused", { code: error?.code ?? "link.failed", channel: number, answer: error?.answer, facts: error?.facts });
      channel?.fail(error);
      drop(number);
      if (!closed) pipe.send(message(KIND.stop, number));
    }).finally(() => { if (queue.get(number) === run) queue.delete(number); });
    queue.set(number, run);
    return run;
  };

  return {
    stats,
    on(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
      return () => listeners.get(type)?.delete(listener);
    },
    /** What the pipe heard: one whole message. */
    heard(bytes) {
      if (closed || !(bytes instanceof Uint8Array) || bytes.length < 5) return undefined;
      stats.received += bytes.length;
      const kind = bytes[0];
      const number = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(1);
      const payload = bytes.subarray(5);
      const mine = (number % 2 === 1) === Boolean(first);
      return inOrder(number, async () => {
        if (kind === KIND.want && !mine) return serveWant(number, dec.decode(payload));
        if (kind === KIND.open && !mine) return serveOpen(number, payload);
        const channel = channels.get(number);
        if (!channel) return undefined; // a channel this end already left
        if (kind === KIND.give && mine) return channel.given?.(dec.decode(payload));
        if (kind === KIND.refuse && mine) { channel.fail(fail(dec.decode(payload).slice(0, 64) || "link.refused", "the other tab refused this request")); return drop(number); }
        if (kind === KIND.frame) return channel.take(payload);
        if (kind === KIND.stop) { channel.fail(fail("link.stopped", "the other tab left this stream")); return drop(number); }
        return undefined;
      });
    },
    /**
     * The object named `label`, from the other tab: its bytes, verified frame by frame as they arrived and accepted
     * by the admission kernel as that label. Refused: `net.serve` (the other tab's kernel said no), `link.missing`,
     * `net.flow` (a frame was not what its head named), `net.admission` (the whole was not the label).
     */
    want(label) {
      if (!LABEL.test(label)) refuse("link.label", `${String(label).slice(0, 80)} is not a BLAKE3 label`);
      const number = allot();
      stats.wants += 1;
      return new Promise((resolve, reject) => {
        const parts = [];
        let size = 0;
        let reader = null;
        channels.set(number, {
          given(text) {
            let record;
            try { record = JSON.parse(text); } catch { record = null; }
            if (record?.kind !== STREAM || record.label !== label || !Number.isSafeInteger(record.bytes) || record.bytes < 0 || record.bytes > limits.object) throw fail("link.opening", "the stream opened is not the one asked for");
            reader = streamReader(streamId(text), { ...flow, bytes: record.bytes });
          },
          async take(frame) {
            if (!reader) throw fail("link.opening", "a frame came before its stream was opened");
            const { use, ended } = await reader.take(frame, "session");
            stats.frames += 1;
            for (const body of use) { parts.push(body); size += body.length; }
            if (!ended) return;
            drop(number);
            const bytes = new Uint8Array(size);
            let at = 0;
            for (const part of parts) { bytes.set(part, at); at += part.length; }
            if (!(await admit(bytes, label).catch(() => false))) return reject(fail("net.admission", `what arrived for ${label} is not that object`));
            resolve(bytes);
          },
          fail: reject,
        });
        send(message(KIND.want, number, enc.encode(label))).catch((error) => { drop(number); reject(error); });
      });
    },
    /** A stream to `port` on the other tab: a duplex (`write`, `end`, `ondata`, `onend`), or a refusal. */
    open(port) {
      if (!PORT.test(String(port))) refuse("link.port", `${String(port).slice(0, 80)} is not a port's name`);
      const number = allot();
      return new Promise((resolve, reject) => {
        channels.set(number, {
          given(text) {
            let record;
            try { record = JSON.parse(text); } catch { record = null; }
            if (record?.kind !== STREAM || record.port !== port) throw fail("link.opening", "the stream opened is not the one asked for");
            resolve(duplexOf(number, text, "a", "b", limits.stream));
          },
          take() { throw fail("link.opening", "a frame came before its stream was opened"); },
          fail: reject,
        });
        send(message(KIND.open, number, enc.encode(JSON.stringify({ port })))).catch((error) => { drop(number); reject(error); });
      });
    },
    close() {
      if (closed) return;
      closed = true;
      for (const [, channel] of channels) channel.fail(fail("link.closed", "the link is closed"));
      channels.clear();
      try { pipe.close?.(); } catch { /* closed */ }
    },
  };
}

export { headLabel };
// The WebAssembly of the hash, where the engine can run it: a caller that waits for it gets the fast BLAKE3 from the first frame.
export { readyWithin } from "./hash.mjs";
