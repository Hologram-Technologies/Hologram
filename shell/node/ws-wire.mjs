// WebSocket frames on the wire (RFC 6455, section 5): what the tab's client (ws-client.mjs) writes and reads. A frame
// is FIN, an opcode, an optional 4-byte mask and a payload whose length is 7, 16 or 64 bits long. A client masks
// every frame it sends; a server masks none. Nothing here depends on Node or a browser.
export const OP = Object.freeze({ continuation: 0, text: 1, binary: 2, close: 8, ping: 9, pong: 10 });
export const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_PAYLOAD = 256 * 1024 * 1024;

/** One frame: `opcode`, `payload` (bytes), masked unless `mask` is false. */
export function encodeFrame(opcode, payload = new Uint8Array(0), { mask = true, fin = true } = {}) {
  const n = payload.length;
  const lengthBytes = n < 126 ? 0 : n < 65536 ? 2 : 8;
  const head = 2 + lengthBytes + (mask ? 4 : 0);
  const out = new Uint8Array(head + n);
  out[0] = (fin ? 0x80 : 0) | opcode;
  out[1] = (mask ? 0x80 : 0) | (n < 126 ? n : n < 65536 ? 126 : 127);
  const view = new DataView(out.buffer);
  if (lengthBytes === 2) view.setUint16(2, n);
  else if (lengthBytes === 8) { view.setUint32(2, Math.floor(n / 2 ** 32)); view.setUint32(6, n >>> 0); }
  if (mask) {
    const key = crypto.getRandomValues(new Uint8Array(4));
    out.set(key, 2 + lengthBytes);
    for (let i = 0; i < n; i += 1) out[head + i] = payload[i] ^ key[i & 3];
  } else out.set(payload, head);
  return out;
}

/** A close frame's payload: the code (2 bytes) and the reason (UTF-8). */
export function closePayload(code, reason = "") {
  if (code === undefined) return new Uint8Array(0);
  const text = new TextEncoder().encode(reason);
  const out = new Uint8Array(2 + text.length);
  new DataView(out.buffer).setUint16(0, code);
  out.set(text, 2);
  return out;
}

/** Reads frames from bytes given to feed(): `onFrame({ fin, opcode, payload })` for each whole one. */
export function frameReader(onFrame) {
  let buffer = new Uint8Array(0);
  return {
    feed(bytes) {
      if (buffer.length === 0) buffer = bytes; else { const joined = new Uint8Array(buffer.length + bytes.length); joined.set(buffer); joined.set(bytes, buffer.length); buffer = joined; }
      for (;;) {
        if (buffer.length < 2) return;
        const fin = (buffer[0] & 0x80) !== 0, opcode = buffer[0] & 0x0f, masked = (buffer[1] & 0x80) !== 0;
        let length = buffer[1] & 0x7f, at = 2;
        if (length === 126) { if (buffer.length < 4) return; length = (buffer[2] << 8) | buffer[3]; at = 4; }
        else if (length === 127) { if (buffer.length < 10) return; const v = new DataView(buffer.buffer, buffer.byteOffset); length = v.getUint32(2) * 2 ** 32 + v.getUint32(6); at = 10; }
        if (length > MAX_PAYLOAD) throw Object.assign(new Error(`a WebSocket frame of ${length} bytes is more than this reads`), { code: 1009 });
        const key = masked ? buffer.subarray(at, at + 4) : null;
        if (masked) at += 4;
        if (buffer.length < at + length) return;
        const payload = buffer.slice(at, at + length);
        if (key) for (let i = 0; i < payload.length; i += 1) payload[i] ^= key[i & 3];
        buffer = buffer.subarray(at + length);
        onFrame({ fin, opcode, payload });
      }
    },
  };
}
