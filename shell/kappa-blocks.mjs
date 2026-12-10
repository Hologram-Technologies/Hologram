// Content that arrives as a chain of named blocks, read as a stream and held to its names.
//
// A block is a small canonical map: `data`, at most 262144 bytes, and for all but the last block `next`, the name of
// the block that follows. A block's name is BLAKE3 over the block's whole bytes, the link included, so the first
// block's name fixes every byte of the content behind it. This is the public UOR container block sequence as its
// repository's blocks are laid out; this file is written from that layout, measured on real blocks, and holds none of
// that repository's code or text.
//
// What a reader here gets: each block is hashed before a byte of it is given out, a block that is not the one named is
// refused, and the payloads come in order as they arrive, so a consumer (a WebAssembly compiler, a decoder, a store)
// works while the rest is still on the way. A block already held is never asked for again.
//
// Two kinds, never equated: a block's name covers its framing and its link; the κ Hologram gives the same content
// (kappa.mjs) covers the content's bytes alone. `contentLabel` below gives the second from a stream of the first.
import { blake3, toHex } from "./hash.mjs";

export const MOST = 262144;
const KEY_DATA = [0x64, 0x64, 0x61, 0x74, 0x61];
const KEY_NEXT = [0x64, 0x6e, 0x65, 0x78, 0x74];
// A link: tag 42, a 37-byte string: 0, then CIDv1, dag-cbor, blake3-256, 32 bytes.
const LINK_HEAD = [0xd8, 0x2a, 0x58, 0x25, 0x00, 0x01, 0x71, 0x1e, 0x20];
const NAME = /^[0-9a-f]{64}$/;

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const starts = (bytes, at, head) => head.every((b, i) => bytes[at + i] === b);

/** The length a byte string's header at `at` gives, in its shortest form only: { length, after } or null. */
function stringHead(bytes, at) {
  const first = bytes[at];
  if (first >= 0x40 && first <= 0x57) return { length: first - 0x40, after: at + 1 };
  if (first === 0x58 && bytes[at + 1] >= 24) return { length: bytes[at + 1], after: at + 2 };
  if (first === 0x59 && at + 2 < bytes.length) { const n = (bytes[at + 1] << 8) | bytes[at + 2]; return n >= 256 ? { length: n, after: at + 3 } : null; }
  if (first === 0x5a && at + 4 < bytes.length) { const n = bytes[at + 1] * 16777216 + ((bytes[at + 2] << 16) | (bytes[at + 3] << 8) | bytes[at + 4]); return n >= 65536 ? { length: n, after: at + 5 } : null; }
  return null;
}

/** A block's parts, from its whole bytes: { data, next } with `next` a 64-hex name or null. Refuses any other shape. */
export function blockRead(bytes) {
  if (!(bytes instanceof Uint8Array)) refuse("block.bytes", "a block is bytes");
  const linked = bytes[0] === 0xa2;
  if (!linked && bytes[0] !== 0xa1) refuse("block.shape", "a block is a map of data, or of data and next");
  if (!starts(bytes, 1, KEY_DATA)) refuse("block.shape", "a block's first part is its data");
  const head = stringHead(bytes, 6);
  if (!head || head.length > MOST || head.after + head.length > bytes.length) refuse("block.data", "a block's data is a byte string of at most 262144 bytes, written in its shortest form");
  const data = bytes.subarray(head.after, head.after + head.length);
  const end = head.after + head.length;
  if (!linked) {
    if (end !== bytes.length) refuse("block.shape", "nothing follows a last block's data");
    return { data, next: null };
  }
  if (data.length === 0) refuse("block.data", "a block that names a next block is not empty");
  if (!starts(bytes, end, KEY_NEXT) || !starts(bytes, end + 5, LINK_HEAD) || end + 5 + LINK_HEAD.length + 32 !== bytes.length) refuse("block.next", "a block's next is one link to a BLAKE3 name");
  return { data, next: toHex(bytes.subarray(bytes.length - 32)) };
}

/** A block's whole bytes from its parts, in the one canonical form (what `blockRead` accepts). */
export function blockWrite(data, next = null) {
  if (!(data instanceof Uint8Array) || data.length > MOST) refuse("block.data", "a block's data is at most 262144 bytes");
  if (next !== null && (!NAME.test(next) || data.length === 0)) refuse("block.next", "a next block is named by 64 hex digits, after data that is not empty");
  const n = data.length;
  const head = n < 24 ? [0x40 + n] : n < 256 ? [0x58, n] : n < 65536 ? [0x59, n >> 8, n & 255] : [0x5a, (n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  const link = next === null ? [] : [...KEY_NEXT, ...LINK_HEAD, ...next.match(/../g).map((h) => parseInt(h, 16))];
  const out = new Uint8Array(1 + KEY_DATA.length + head.length + n + link.length);
  out.set([next === null ? 0xa1 : 0xa2, ...KEY_DATA, ...head], 0);
  out.set(data, 6 + head.length);
  out.set(link, 6 + head.length + n);
  return out;
}

/** A block's name: BLAKE3 over its whole bytes, 64 hex digits. */
export const blockName = (bytes) => toHex(blake3(bytes));

/** Content as a chain of blocks, the first block's name last: { name, blocks: Map(name -> bytes) }. Cut from the end, so only the first block may be short. */
export function blocksOf(content) {
  const blocks = new Map();
  let next = null;
  let end = content.length;
  do {
    const start = Math.max(0, end - MOST);
    const bytes = blockWrite(content.subarray(start, end), next);
    next = blockName(bytes);
    blocks.set(next, bytes);
    end = start;
  } while (end > 0);
  return { name: next, blocks };
}

/**
 * The content named by `name`, as an async stream of its payloads in order. `get(name)` gives a block's bytes (from a
 * store, a peer, a public mirror: it is not trusted); `held` is an optional Map of blocks already checked, read first
 * and filled as blocks arrive. Each block is hashed before its data is given out; a block that is not the one named,
 * or a chain longer than `most` blocks or that names a block twice, is refused.
 */
export async function* blockStream(name, get, { held = null, most = 4096 } = {}) {
  const seen = new Set();
  for (let at = name; at !== null;) {
    if (!NAME.test(at)) refuse("block.name", "a block is named by 64 hex digits");
    if (seen.has(at)) refuse("block.loop", "a chain names one block twice");
    if (seen.size >= most) refuse("block.long", `a chain of more than ${most} blocks`);
    seen.add(at);
    let bytes = held?.get(at) ?? null;
    if (!bytes) {
      bytes = await get(at);
      if (!(bytes instanceof Uint8Array) || blockName(bytes) !== at) refuse("block.name", `the bytes given for ${at} are not that block`);
      held?.set(at, bytes);
    }
    const block = blockRead(bytes);
    yield block.data;
    at = block.next;
  }
}

/** All of a named content's bytes, and Hologram's own κ for them (the content's bytes alone, a different kind from the block's name). */
export async function contentOf(name, get, options) {
  const parts = [];
  let length = 0;
  for await (const data of blockStream(name, get, options)) { parts.push(data); length += data.length; }
  const bytes = new Uint8Array(length);
  let at = 0;
  for (const part of parts) { bytes.set(part, at); at += part.length; }
  return { bytes, label: `blake3:${toHex(blake3(bytes))}` };
}
