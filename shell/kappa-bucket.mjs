// κ buckets: a mutable namespace of keys over immutable κ objects, like an S3 bucket or a Hugging Face bucket.
// A bucket version is canonical DAG-CBOR { kind, entries, count, size, parent? }: `entries` names (by its block
// list) the canonical DAG-CBOR map key -> { list, size, sha256, type? }, where `list` is the object's block list
// (kappa-tree.mjs) and sha256 the hex SHA-256 of its bytes, for S3 checksums and OCI digests. Every change makes a new
// version naming its parent, so versions form a history; the current one is what a channel (kappa-channel.mjs)
// promotes, signed k of n. Objects are never copied by an edit: copy and move add a key naming the same list.
// Everything is checked when read: versions and entry maps by CID, object bytes block by block.
import { encode, decode, cidOfBlock, Link } from "./kappa-blocks.mjs";
import { toTree, fromTree } from "./kappa-tree.mjs";
import { sha256HexSync } from "./hash.mjs";

export const BUCKET_KIND = "hologram.bucket/1";
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const enc = new TextEncoder();
const checkKey = (key) => { if (typeof key !== "string" || !key.length || enc.encode(key).length > 1024 || key.includes("\0")) refuse("bucket.key", "a key is 1 to 1024 bytes of text"); return key; };

/** An object ready to be named in a bucket: { entry, blocks } (blocks: Map CID -> bytes to store or serve). */
export function putObject(bytes, { type } = {}) {
  const t = toTree(bytes);
  return { entry: { list: t.root, size: bytes.length, sha256: sha256HexSync(bytes), ...(type ? { type: String(type) } : {}) }, blocks: t.blocks };
}

/** A bucket version from entries (Map key -> entry) and its parent version's CID: { version, blocks }. */
export function writeBucket(entries, parent = null) {
  const map = {}; let size = 0;
  for (const [key, e] of [...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    checkKey(key); map[key] = { list: new Link(e.list), size: e.size, sha256: e.sha256, ...(e.type ? { type: e.type } : {}) }; size += e.size;
  }
  const t = toTree(encode(map)), blocks = new Map(t.blocks);
  const version = encode({ kind: BUCKET_KIND, entries: new Link(t.root), count: entries.size, size, ...(parent ? { parent: new Link(parent) } : {}) });
  const cid = cidOfBlock(version); blocks.set(cid, version);
  return { version: cid, blocks };
}

/** A bucket version read and checked: { entries: Map key -> entry, count, size, parent }. */
export async function readBucket(version, get, options = {}) {
  const bytes = await get(version, "node");
  if (!bytes || cidOfBlock(bytes) !== version) refuse("bucket.kappa", `version ${version} is missing or not its κ`);
  const v = decode(bytes), keys = Object.keys(v).sort().join();
  if (v.kind !== BUCKET_KIND || (keys !== "count,entries,kind,size" && keys !== "count,entries,kind,parent,size") || !(v.entries instanceof Link)) refuse("bucket.shape", `a bucket version is { kind: "${BUCKET_KIND}", entries, count, size, parent? }`);
  const map = decode(await fromTree(v.entries.cid, get, options)), entries = new Map(); let size = 0;
  for (const [key, e] of Object.entries(map)) {
    checkKey(key);
    if (!e || !(e.list instanceof Link) || !Number.isSafeInteger(e.size) || e.size < 0 || !/^[0-9a-f]{64}$/.test(e.sha256 ?? "")) refuse("bucket.shape", `entry ${key} is { list, size, sha256, type? }`);
    entries.set(key, { list: e.list.cid, size: e.size, sha256: e.sha256, ...(e.type ? { type: e.type } : {}) }); size += e.size;
  }
  if (entries.size !== v.count || size !== v.size) refuse("bucket.shape", "count or size does not match the entries");
  return { entries, count: v.count, size: v.size, parent: v.parent?.cid ?? null };
}

/**
 * Entries after a batch of edits, applied in order, all or none: { put: key, entry }, { delete: key },
 * { copy: from, to }, { move: from, to }. Copy and move name the same object; no bytes move.
 */
export function edit(entries, ops) {
  const next = new Map(entries);
  for (const op of ops) {
    if (op.put !== undefined) { if (!op.entry?.list) refuse("bucket.edit", "put needs an entry"); next.set(checkKey(op.put), op.entry); }
    else if (op.delete !== undefined) { if (!next.delete(op.delete)) refuse("bucket.missing", `no key ${op.delete}`); }
    else if (op.copy !== undefined || op.move !== undefined) {
      const from = op.copy ?? op.move, e = next.get(from);
      if (!e) refuse("bucket.missing", `no key ${from}`);
      next.set(checkKey(op.to), e); if (op.move !== undefined && op.to !== from) next.delete(from);
    } else refuse("bucket.edit", "an edit is put, delete, copy or move");
  }
  return next;
}

/**
 * What a sync from `local` (Map key -> { size, sha256 }) to a bucket would do, as Hugging Face's sync plan does:
 * { upload: keys new or changed, delete: keys only in the bucket (when deleting), skip: keys already the same }.
 * Same means same SHA-256 and size; nothing is read twice.
 */
export function planSync(local, entries, { prefix = "", deleting = false } = {}) {
  const upload = [], skip = [], del = [];
  for (const [k, f] of local) { const key = prefix + k, e = entries.get(key); (e && e.sha256 === f.sha256 && e.size === f.size ? skip : upload).push(key); }
  if (deleting) for (const key of entries.keys()) if (key.startsWith(prefix) && !local.has(key.slice(prefix.length))) del.push(key);
  return { upload, delete: del, skip };
}

/** Keys under `prefix`, after `after`, at most `max`, with `delimiter` grouping, as S3 ListObjectsV2 lists them. */
export function list(entries, { prefix = "", delimiter = "", after = "", max = 1000 } = {}) {
  const keys = [...entries.keys()].filter((k) => k.startsWith(prefix) && k > after).sort();
  const contents = [], prefixes = new Set(); let last = null, truncated = false;
  for (const k of keys) {
    const rest = k.slice(prefix.length), cut = delimiter ? rest.indexOf(delimiter) : -1;
    if (contents.length + prefixes.size >= max) { truncated = true; break; }
    if (cut >= 0) { const p = prefix + rest.slice(0, cut + delimiter.length); if (!prefixes.has(p)) prefixes.add(p); }
    else contents.push({ key: k, ...entries.get(k) });
    last = k;
  }
  return { contents, prefixes: [...prefixes], truncated, next: truncated ? last : null };
}

/** Bytes start to end of a bucket entry, through get(cid, kind), every block checked. */
export const readObject = (entry, get, options = {}) => fromTree(entry.list, get, options);
