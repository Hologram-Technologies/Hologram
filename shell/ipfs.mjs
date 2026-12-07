// Content the IPFS network names by its own bytes, read the way its standards write it.
//
// A CID (multiformats: multibase, multicodec, multihash) says how a block of bytes was hashed and what the block is.
// Only what can be checked here is read: a block hashed with SHA-256, that is either raw bytes or a DAG-PB node
// (the form UnixFS files and folders take). The digest inside the CID is the digest the names kernel already checks
// a fixed name by, so a gateway is not trusted: bytes that do not hash to the CID are refused before anything is shown.
//
// Not read: a file spread over several blocks, a folder too large for one block (HAMT), IPNS names, and CIDs hashed
// any other way. Each is reported as it is, not guessed at.

const B32 = "abcdefghijklmnopqrstuvwxyz234567";
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const RAW = 0x55, DAG_PB = 0x70, SHA2_256 = 0x12;
/** The longest CID read, as text. */
export const CID_MAXIMUM = 128;

const base32 = (bytes) => { let out = "", bits = 0, held = 0; for (const byte of bytes) { held = (held << 8) | byte; bits += 8; while (bits >= 5) { out += B32[(held >>> (bits - 5)) & 31]; bits -= 5; held &= (1 << bits) - 1; } } return bits ? out + B32[(held << (5 - bits)) & 31] : out; };
const unbase32 = (text) => { const out = []; let bits = 0, held = 0; for (const letter of text) { const at = B32.indexOf(letter); if (at < 0) return null; held = ((held << 5) | at) & 0xfff; bits += 5; if (bits >= 8) { out.push((held >>> (bits - 8)) & 255); bits -= 8; } } return (held & ((1 << bits) - 1)) === 0 ? Uint8Array.from(out) : null; };
const unbase58 = (text) => { let n = 0n; for (const letter of text) { const at = B58.indexOf(letter); if (at < 0) return null; n = n * 58n + BigInt(at); } const out = []; while (n > 0n) { out.unshift(Number(n & 255n)); n >>= 8n; } for (const letter of text) { if (letter !== "1") break; out.unshift(0); } return Uint8Array.from(out); };
/** An unsigned varint at `at`: [value, next], or null when it runs off the end or past what a number holds exactly. */
const varint = (bytes, at) => { let value = 0, scale = 1; for (let i = at; i < bytes.length && i < at + 8; i++) { value += (bytes[i] & 127) * scale; if (bytes[i] < 128) return value <= Number.MAX_SAFE_INTEGER ? [value, i + 1] : null; scale *= 128; } return null; };
const hex = (bytes) => [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");

/** A CID's bytes read: { codec: "raw" | "dag-pb", sha256 } or null for any other CID, or bytes that are none. */
function binaryCid(bytes) {
  if (!(bytes instanceof Uint8Array)) return null;
  // Version 0 is a bare SHA-256 multihash, and always a DAG-PB node.
  if (bytes.length === 34 && bytes[0] === SHA2_256 && bytes[1] === 32) return { codec: "dag-pb", sha256: hex(bytes.subarray(2)) };
  const version = varint(bytes, 0), codec = version && varint(bytes, version[1]);
  if (!codec || version[0] !== 1 || (codec[0] !== RAW && codec[0] !== DAG_PB)) return null;
  const rest = bytes.subarray(codec[1]);
  return rest.length === 34 && rest[0] === SHA2_256 && rest[1] === 32 ? { codec: codec[0] === RAW ? "raw" : "dag-pb", sha256: hex(rest.subarray(2)) } : null;
}

/** A CID as text (version 0 in base58, or version 1 in lower-case base32) read: { cid, codec, sha256 }, or null. */
export function cidOf(text) {
  if (typeof text !== "string" || text.length > CID_MAXIMUM) return null;
  const bytes = /^Qm[1-9A-HJ-NP-Za-km-z]{44}$/.test(text) ? unbase58(text) : /^b[a-z2-7]{20,}$/.test(text) ? unbase32(text.slice(1)) : null;
  const read = bytes && binaryCid(bytes);
  return read ? { cid: text, ...read } : null;
}

/** A CID's bytes as text: version 1 in base32, whatever version the bytes are; null when they are no CID read here. */
export function cidText(bytes) {
  if (!binaryCid(bytes)) return null;
  return `b${base32(bytes.length === 34 && bytes[0] === SHA2_256 ? Uint8Array.from([1, DAG_PB, ...bytes]) : bytes)}`;
}

/** A protobuf message's fields: [[number, value]], a value a number (varint) or bytes; null for any other wire type. */
function fields(bytes) {
  const out = [];
  for (let at = 0; at < bytes.length;) {
    const key = varint(bytes, at);
    if (!key) return null;
    const wire = key[0] & 7, value = varint(bytes, key[1]);
    if (!value) return null;
    if (wire === 0) { out.push([key[0] >>> 3, value[0]]); at = value[1]; }
    else if (wire === 2 && value[1] + value[0] <= bytes.length) { out.push([key[0] >>> 3, bytes.subarray(value[1], value[1] + value[0])]); at = value[1] + value[0]; }
    else return null;
  }
  return out;
}
const one = (list, number) => list.find(([n]) => n === number)?.[1];
const KINDS = ["raw", "folder", "file", "metadata", "link", "sharded folder"];
/** The most entries of a folder listed. */
export const ENTRIES_MAXIMUM = 512;

/**
 * A DAG-PB block read as the UnixFS node it is:
 *   { kind: "file", bytes }                 a file whole in this block
 *   { kind: "file", blocks, size }          a file spread over that many blocks (not read)
 *   { kind: "folder", entries: [{ name, cid, size }] }
 *   { kind: <other UnixFS kind> }           named, not read
 * or null for bytes that are no such node.
 */
export function nodeOf(block) {
  const node = block instanceof Uint8Array ? fields(block) : null;
  const data = node && one(node, 1), inner = data instanceof Uint8Array ? fields(data) : null;
  const kind = inner ? KINDS[one(inner, 1)] : undefined;
  if (!kind) return null;
  const links = node.filter(([n, value]) => n === 2 && value instanceof Uint8Array).map(([, value]) => fields(value));
  if (links.some((link) => !link)) return null;
  if (kind === "file" || kind === "raw") {
    const held = one(inner, 2);
    return links.length === 0 ? { kind: "file", bytes: held instanceof Uint8Array ? held : new Uint8Array(0) } : { kind: "file", blocks: links.length, size: typeof one(inner, 3) === "number" ? one(inner, 3) : null };
  }
  if (kind !== "folder") return { kind };
  const text = new TextDecoder();
  const entries = links.slice(0, ENTRIES_MAXIMUM).map((link) => ({ name: one(link, 2) instanceof Uint8Array ? text.decode(one(link, 2)) : "", cid: cidText(one(link, 1)), size: typeof one(link, 3) === "number" ? one(link, 3) : null })).filter((entry) => entry.cid && entry.name);
  return { kind: "folder", entries };
}
