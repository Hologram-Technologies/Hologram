// An outside agent on another of the person's devices (docs/CURSOR-PARITY.md 6.5; HK-28 bridge, channel "peer").
//
// The MCP bridge is a program on the person's own machine, reached from a tab over loopback (agent-mcp.mjs). With the
// link, the tab that holds the work and the machine that runs the bridge need not be the same: the tab with the work
// shares the port "mcp", and the tab beside the bridge opens a stream to it and passes the bridge's text frames
// through. Nothing of the bridge's protocol changes. Each frame is still signed by the paired key and answered signed
// by the tab that holds the work; the bridge word decides each call with `channel` peer, then the tool word.
//
// A socket here is what mcpTab.attach takes: { send(text), addEventListener("message", fn), close() }. Over a stream
// each text frame is four bytes of length and its UTF-8.
const enc = new TextEncoder();
const dec = new TextDecoder();
export const MCP_PORT = "mcp";
/** frame: the largest text frame carried (a tool result is bounded by the tools themselves; this bounds a bad sender). */
export const MCP_PEER_LIMITS = Object.freeze({ frame: 4_194_304 });

/** A socket over a link's duplex (link.mjs `open` or a port's handler). */
export function socketOver(duplex) {
  const target = new EventTarget();
  let buffer = new Uint8Array(0);
  let closed = false;
  const close = () => { if (closed) return; closed = true; duplex.end().catch(() => {}); target.dispatchEvent(new Event("close")); };
  duplex.ondata = (chunk) => {
    if (closed) return;
    const joined = new Uint8Array(buffer.length + chunk.length);
    joined.set(buffer); joined.set(chunk, buffer.length);
    buffer = joined;
    for (;;) {
      if (buffer.length < 4) return;
      const length = new DataView(buffer.buffer, buffer.byteOffset, 4).getUint32(0);
      if (length > MCP_PEER_LIMITS.frame) return close();
      if (buffer.length < 4 + length) return;
      const text = dec.decode(buffer.subarray(4, 4 + length));
      buffer = buffer.slice(4 + length);
      target.dispatchEvent(Object.assign(new Event("message"), { data: text }));
    }
  };
  duplex.onend = () => { if (!closed) { closed = true; target.dispatchEvent(new Event("close")); } };
  return {
    send(text) {
      if (closed) return;
      const bytes = enc.encode(String(text));
      const out = new Uint8Array(4 + bytes.length);
      new DataView(out.buffer).setUint32(0, bytes.length);
      out.set(bytes, 4);
      duplex.write(out).catch(() => {});
    },
    addEventListener: (type, fn) => target.addEventListener(type, fn),
    removeEventListener: (type, fn) => target.removeEventListener(type, fn),
    close,
    get closed() { return closed; },
  };
}

/**
 * Share this tab's MCP endpoint with the person's other devices: adds "mcp" to `ports` (the map a link answers streams
 * from). `tab` is mcpTab({ ..., channel: "peer" }). Gives a function that ends the share.
 */
export function shareMcp(ports, tab) {
  ports.set(MCP_PORT, (duplex) => { tab.attach(socketOver(duplex)); });
  return () => { ports.delete(MCP_PORT); };
}

/** The other tab's MCP endpoint, over `link`: a socket for the bridge's frames. Refused when it is not shared. */
export const reachMcp = async (link) => socketOver(await link.open(MCP_PORT));
