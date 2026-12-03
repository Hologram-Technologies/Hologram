// A self-verifying stream (holospace/stream/1): bytes that prove themselves as they arrive.
//
// A stream is a chain of frames. Each frame is an 80-byte head and a body:
//
//   0      version (1)
//   1      flags (bit 0: this is the last frame)
//   2-3    zero
//   4-11   the frame's number, from 0, big-endian
//   12-15  the body's length, big-endian
//   16-47  the BLAKE3 of the head before it; for frame 0, the stream's id
//   48-79  the BLAKE3 of the body
//
// The stream's id is the BLAKE3 of its opening record, the text both ends agreed when the stream was opened. So a
// frame's head names its own bytes and everything that came before it, back to the opening: a reader that holds
// the id can tell, frame by frame and before using a byte, that the bytes are the ones named, in order, of this
// stream and no other. The head of the last frame names the whole stream; signed, it makes a recording of a live
// stream an object anyone can check later.
//
// Nothing here decides. The reader computes five facts about each frame (the stream is open, where the frame came
// from, whether the body is its label, where the head stands in the chain, whether the stream is within its budget)
// and puts them to the net kernel's `flow` word (HK-86): `use`, `hold` or `refuse`.
//
// What the chain does not give is who sent a frame: anyone who has seen head n can write a head n+1. That is the
// session's to give (a data channel whose DTLS fingerprint the party signed, or the id's sealed relay channel), and
// it reaches the kernel as the `origin` fact.
import { blake3, toHex } from "./hash.mjs";

export const STREAM = "holospace/stream/1";
export const HEAD_BYTES = 80;
/** body: bytes of a frame's body, so head and body fit one 64 KiB data channel message with the link's own prefix. */
export const STREAM_LIMITS = Object.freeze({ body: 60_000, held: 64 });
const END = 1;
const enc = new TextEncoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };

const same = (a, b) => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
};

/** A stream's id: the BLAKE3 of its opening record's text (32 bytes). */
export const streamId = (opening) => blake3(typeof opening === "string" ? enc.encode(opening) : opening);

/** The label of a head: what the next frame names, and what a signed stream head records. */
export const headLabel = (hash) => `blake3:${toHex(hash)}`;

function frameOf(seq, prev, body, last) {
  const frame = new Uint8Array(HEAD_BYTES + body.length);
  const view = new DataView(frame.buffer);
  frame[0] = 1;
  frame[1] = last ? END : 0;
  view.setUint32(4, Math.floor(seq / 0x100000000));
  view.setUint32(8, seq >>> 0);
  view.setUint32(12, body.length);
  frame.set(prev, 16);
  frame.set(blake3(body), 48);
  frame.set(body, HEAD_BYTES);
  return frame;
}

/**
 * Writes a stream. `write(bytes)` gives the frames that carry them (cut to `body` bytes each); `end()` gives the last
 * frame, which is empty. `head()` is the label of the last head written, `frames` and `bytes` what went so far.
 */
export function streamWriter(id, { body = STREAM_LIMITS.body } = {}) {
  let prev = id;
  let seq = 0;
  let ended = false;
  const writer = {
    frames: 0, bytes: 0,
    head: () => headLabel(prev),
    write(bytes) {
      if (ended) refuse("stream.ended", "the stream has ended");
      const out = [];
      for (let at = 0; at < bytes.length; at += body) {
        const frame = frameOf(seq, prev, bytes.subarray(at, at + body), false);
        prev = blake3(frame.subarray(0, HEAD_BYTES));
        seq += 1;
        out.push(frame);
      }
      writer.frames += out.length;
      writer.bytes += bytes.length;
      return out;
    },
    end() {
      if (ended) refuse("stream.ended", "the stream has ended");
      ended = true;
      const frame = frameOf(seq, prev, new Uint8Array(0), true);
      prev = blake3(frame.subarray(0, HEAD_BYTES));
      seq += 1;
      writer.frames += 1;
      return frame;
    },
  };
  return writer;
}

/**
 * Reads a stream. Given the stream's `id`, `decide(facts)` (the kernel's `flow` word: the answer, or a promise of
 * it) and optionally `known(facts)` (an answer already had, with no await), and the stream's budget in bytes and
 * frames. `take(frame, origin)` gives `{ use: [body, ...], ended }`: the bodies now usable, in order (a held frame
 * comes out with the frame it waited for), or throws `net.flow` with the kernel's `answer` and the `facts`. After a
 * refusal the stream is closed: every later frame is refused.
 *
 * Bodies given are views of the frames taken: a caller that keeps a frame's buffer keeps its body.
 */
export function streamReader(id, { decide, known = () => undefined, bytes = Infinity, frames = Infinity, held = STREAM_LIMITS.held }) {
  let prev = id;
  let next = 0;
  let open = true;
  const waiting = new Map(); // number -> frame
  const reader = {
    frames: 0, bytes: 0,
    head: () => headLabel(prev),
    ended: () => !open,
    async take(frame, origin = "session") {
      const use = [];
      let at = frame;
      while (at) {
        const facts = factsOf(at, origin);
        const answer = known(facts) ?? await decide(facts);
        if (answer === "use") {
          const body = at.subarray(HEAD_BYTES);
          prev = blake3(at.subarray(0, HEAD_BYTES));
          next += 1;
          reader.frames += 1;
          reader.bytes += body.length;
          if (at[1] & END) { open = false; waiting.clear(); } else use.push(body);
          at = waiting.get(next);
          waiting.delete(next);
        } else if (answer === "hold") {
          waiting.set(numberOf(at), at);
          at = undefined;
        } else {
          open = false;
          waiting.clear();
          refuse("net.flow", `the net kernel's flow word answered ${answer} for a frame of this stream`, { answer, facts });
        }
      }
      return { use, ended: !open };
    },
  };
  const numberOf = (frame) => { const v = new DataView(frame.buffer, frame.byteOffset, frame.byteLength); return v.getUint32(4) * 0x100000000 + v.getUint32(8); };
  // The five facts. A frame that is not in the format has no body to compare, so its body differs.
  function factsOf(frame, origin) {
    const shaped = frame instanceof Uint8Array && frame.length >= HEAD_BYTES && frame[0] === 1 && (frame[1] & ~END) === 0 && frame[2] === 0 && frame[3] === 0
      && new DataView(frame.buffer, frame.byteOffset, frame.byteLength).getUint32(12) === frame.length - HEAD_BYTES && (!(frame[1] & END) || frame.length === HEAD_BYTES);
    const number = shaped ? numberOf(frame) : -1;
    const body = shaped && same(blake3(frame.subarray(HEAD_BYTES)), frame.subarray(48, 80)) ? "matches" : "differs";
    const chain = !shaped ? "broken" : number < next ? "seen" : number > next ? (waiting.has(number) ? "seen" : "gap") : same(frame.subarray(16, 48), prev) ? "next" : "broken";
    const length = shaped ? frame.length - HEAD_BYTES : 0;
    const budget = reader.bytes + length <= bytes && reader.frames + 1 <= frames && (chain !== "gap" || waiting.size < held) ? "within" : "over";
    return { stream: open ? "open" : "closed", origin: origin === "session" ? "session" : "other", body, chain, budget };
  }
  return reader;
}

/** The record of a finished stream, for the party that wrote it to sign: its id, how much it carried, its last head. */
export const streamHead = (id, at) => JSON.stringify({ kind: "holospace/stream-head/1", id: headLabel(id), frames: at.frames, bytes: at.bytes, head: at.head() });
