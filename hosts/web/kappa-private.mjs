// kappa-private.mjs: a private bucket. Files are encrypted on the person's device and only then cut into blocks, so
// every holder, the hub included, stores and serves ordinary κ blocks it cannot read. Nothing else changes: the same
// upload, the same signed head, the same sources, the same checks against each block's κ.
//
// What a holder still sees: how many files there are, each file's size class (below), when the bucket changes, and
// whose bucket it is (the namespace is the person's Prism ID). What it does not see: any name, any type, any byte of
// content, or a size more exactly than its class.
//
// Padding. Before sealing, each file is padded with zeros, and the index with spaces, to its size class (Rules.padTo in
// kappa-rules, asked through kappa-decide.mjs): 4096 bytes up to 4096, then a whole number of steps, the step being
// 2^(E - floor(log2 E) - 1) for a size of 2^E to 2^(E+1) - 1 bytes (Padmé: above 4096 bytes at most about 12% is added, and a size leaks only
// O(log log) bits). A file's true size is in the sealed index; the padding is never returned.
//
// Shape. One random 32-byte bucket key K, made on the device. From K, by HKDF-SHA-256:
//   names key   HMAC-SHA-256: a file's stored key is the first 32 hex digits of HMAC(names key, real name);
//   salts key   HMAC-SHA-256: a file's 16-byte salt is HMAC(salts key, real name, SHA-256 of its bytes), so the same
//               file under the same name seals to the same bytes and its blocks are not stored twice;
//   file key    AES-256-GCM, one per file: HKDF(K, salt).
// A sealed file is  "HPF2" | salt (16) | segments, over the padded bytes ("HPF1", sealed before padding, over the bytes
// alone, is still read). Segment i holds up to 65536 plaintext bytes sealed with nonce i and
// bound (as additional data) to the stored key, i, and whether it is the last segment: segments cannot be reordered,
// dropped from the end, or moved to another file without the open failing. Segment i starts at byte
// 20 + i * 65552, so a byte range reads only the segments it covers.
// The index, stored under the key "index", is the sealed JSON { v: 1, files: { name: { id, size, type? } } }.
//
// K itself is sealed for the person's own devices by Prism ID (sealPrivate, the private boundary key every device of
// the person holds) and kept as the bucket's "key" file. This module holds no Prism ID code: `seal` and `open` are
// handed in. Only WebCrypto primitives are used: AES-256-GCM, HKDF-SHA-256, HMAC-SHA-256, SHA-256.

import { padTo } from "./kappa-decide.mjs";

const MAGIC = Uint8Array.from([0x48, 0x50, 0x46, 0x32]); // "HPF2": padded; what sealBucket writes
const MAGIC1 = Uint8Array.from([0x48, 0x50, 0x46, 0x31]); // "HPF1": unpadded; still read
export const SEGMENT = 65536;
const TAG = 16, HEAD = 20, SEALED = SEGMENT + TAG;
export const INDEX = "index", KEY = "key";
const enc = new TextEncoder(), dec = new TextDecoder();
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const join = (parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const u32 = (n) => Uint8Array.from([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);

/** A new bucket key: 32 random bytes. */
export const privateKey = (random = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n))) => random(32);

async function keysOf(key, subtle) {
  if (!(key instanceof Uint8Array) || key.length !== 32) refuse("private.key", "a bucket key is 32 bytes");
  const root = await subtle.importKey("raw", key, "HKDF", false, ["deriveKey", "deriveBits"]);
  const mac = async (info) => subtle.importKey("raw", await subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: enc.encode(info) }, root, 256), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const file = (salt) => subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt, info: enc.encode("hologram.private/1 file") }, root, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  return { names: await mac("hologram.private/1 names"), salts: await mac("hologram.private/1 salts"), file };
}
const nonce = (i) => join([new Uint8Array(8), u32(i)]);
const bound = (id, i, last) => join([enc.encode(id), Uint8Array.of(0), u32(i), Uint8Array.of(last ? 1 : 0)]);
const segmentsOf = (size) => Math.max(1, Math.ceil(size / SEGMENT));
/** The stored size of a sealed file whose content is `size` bytes. */
export const sealedSize = (size) => HEAD + size + segmentsOf(size) * TAG;

// bytes followed by `fill` up to `size`: zeros after a file (its true size is in the index), spaces after the index
// (JSON reads past them), so a holder sees only the size's class (Rules.padTo).
const padded = (bytes, size, fill) => { const out = new Uint8Array(size).fill(fill); out.set(bytes); return out; };

async function sealFile(k, id, salt, bytes, subtle) {
  const fk = await k.file(salt), n = segmentsOf(bytes.length), parts = [MAGIC, salt];
  for (let i = 0; i < n; i++) {
    const plain = bytes.subarray(i * SEGMENT, Math.min(bytes.length, (i + 1) * SEGMENT));
    parts.push(new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv: nonce(i), additionalData: bound(id, i, i === n - 1) }, fk, plain)));
  }
  return join(parts);
}

/**
 * Seals `files` (Map of name -> Uint8Array | { bytes, type }) under the bucket key. Gives the Map of stored key ->
 * sealed bytes to upload as an ordinary bucket: one entry per file plus the index. Names "index" and "key" are free to
 * use: stored keys are never real names.
 */
export async function sealBucket(key, files, { subtle = globalThis.crypto.subtle } = {}) {
  const k = await keysOf(key, subtle), out = new Map(), index = { v: 1, files: {} };
  for (const [name, f] of files) {
    if (typeof name !== "string" || !name) refuse("private.name", "a file has a name");
    const bytes = f instanceof Uint8Array ? f : f.bytes, type = f instanceof Uint8Array ? undefined : f.type;
    const id = hex(await subtle.sign("HMAC", k.names, enc.encode(name))).slice(0, 32);
    const digest = new Uint8Array(await subtle.digest("SHA-256", bytes));
    const salt = new Uint8Array(await subtle.sign("HMAC", k.salts, join([enc.encode(name), Uint8Array.of(0), digest]))).slice(0, 16);
    if (out.has(id)) refuse("private.name", "two names gave one stored key");
    out.set(id, await sealFile(k, id, salt, padded(bytes, await padTo(bytes.length), 0), subtle));
    index.files[name] = { id, size: bytes.length, ...(type ? { type: String(type) } : {}) };
  }
  const text = enc.encode(JSON.stringify(index)), digest = new Uint8Array(await subtle.digest("SHA-256", text));
  const salt = new Uint8Array(await subtle.sign("HMAC", k.salts, join([enc.encode(INDEX), Uint8Array.of(1), digest]))).slice(0, 16);
  out.set(INDEX, await sealFile(k, INDEX, salt, padded(text, await padTo(text.length), 0x20), subtle));
  return out;
}

/**
 * Opens a private bucket for reading. `read(storedKey, { start, end })` gives those bytes of a stored file (end
 * exclusive; no range means all), as kappa-storage's read does. Gives { names(), stat(name), get(name, { start, end }) }.
 * Every segment's tag is checked before any of its bytes is returned; a failure is "private.sealed".
 */
export async function openPrivate(key, read, { subtle = globalThis.crypto.subtle } = {}) {
  const k = await keysOf(key, subtle);
  async function unseal(id, size, start = 0, end = size) {
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end > size || start > end) refuse("private.range", "those bytes are not in the file");
    const head = await read(id, { start: 0, end: HEAD });
    const is = (m) => Boolean(head) && head.length === HEAD && m.every((b, i) => head[i] === b);
    if (!is(MAGIC) && !is(MAGIC1)) refuse("private.sealed", "this is not a sealed file");
    const stored = is(MAGIC) ? await padTo(size) : size; // the sealed plaintext's length: padded in HPF2
    const fk = await k.file(head.subarray(4, HEAD)), n = segmentsOf(stored), parts = [];
    const first = Math.floor(start / SEGMENT), last = start === end ? first : Math.floor((end - 1) / SEGMENT);
    for (let i = first; i <= Math.min(last, n - 1); i++) {
      const plainLength = i === n - 1 ? stored - i * SEGMENT : SEGMENT, at = HEAD + i * SEALED;
      const sealed = await read(id, { start: at, end: at + plainLength + TAG });
      if (!sealed || sealed.length !== plainLength + TAG) refuse("private.sealed", "a segment is missing or short");
      let plain;
      try { plain = new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: nonce(i), additionalData: bound(id, i, i === n - 1) }, fk, sealed)); }
      catch { refuse("private.sealed", "a segment does not open with this key, or is not this file's"); }
      parts.push(plain.subarray(Math.max(0, start - i * SEGMENT), Math.min(plainLength, end - i * SEGMENT)));
    }
    return join(parts);
  }
  // the index: its own length comes from its stored size, which the caller's read reports by reading it whole
  const whole = await read(INDEX, {});
  if (!whole || whole.length < HEAD + TAG) refuse("private.sealed", "this bucket has no index");
  let index;
  try { index = JSON.parse(dec.decode(await unseal(INDEX, indexSize(whole.length)))); } catch (e) { if (e.code) throw e; refuse("private.sealed", "the index is not readable"); }
  if (index?.v !== 1 || typeof index.files !== "object") refuse("private.sealed", "the index is not one this reader knows");
  const entry = (name) => index.files[name] ?? refuse("private.name", `no file named ${name}`);
  return {
    names: () => Object.keys(index.files).sort(),
    stat: (name) => { const e = entry(name); return { size: e.size, ...(e.type ? { type: e.type } : {}) }; },
    get: (name, { start = 0, end } = {}) => { const e = entry(name); return unseal(e.id, e.size, start, end ?? e.size); },
  };
}
// The content size of a sealed file of `stored` bytes: the one size whose sealed size is `stored`.
function indexSize(stored) {
  const body = stored - HEAD, n = Math.max(1, Math.ceil(body / SEALED)), size = body - n * TAG;
  if (size < 0 || sealedSize(size) !== stored) refuse("private.sealed", "the index has no whole number of segments");
  return size;
}

/** The bucket key sealed for the person's own devices: `seal(value)` is Prism ID's sealPrivate for their session. Gives the bytes of the bucket's "key" file. */
export async function sealKey(key, seal) {
  if (!(key instanceof Uint8Array) || key.length !== 32) refuse("private.key", "a bucket key is 32 bytes");
  const { sealed } = await seal({ kind: "hologram.private-key/1", key: hex(key) });
  return enc.encode(JSON.stringify(sealed));
}
/** The bucket key from its "key" file: `open(sealed)` is Prism ID's openPrivate for a session of the same person. */
export async function openKey(bytes, open) {
  let sealed; try { sealed = JSON.parse(dec.decode(bytes)); } catch { refuse("private.key", "the key file is not readable"); }
  const value = await open(sealed);
  if (value?.kind !== "hologram.private-key/1" || !/^[0-9a-f]{64}$/.test(value.key ?? "")) refuse("private.key", "the key file does not hold a bucket key");
  return Uint8Array.from(value.key.match(/../g).map((h) => parseInt(h, 16)));
}
