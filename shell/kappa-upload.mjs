// kappa-upload.mjs: a person's files become a new version of their bucket, kept on the stores they chose and named by
// a head their own Prism ID signs.
//
// The order is fixed, and each step waits for the one before it:
//   1. the files are cut into blocks and a bucket version is built (kappa-bucket.mjs), on this device;
//   2. every block is put on each chosen store and read back (kappa-providers.mjs place);
//   3. only if at least `need` stores hold every block is the person asked to sign;
//   4. the signed head is handed to `submit` (the hub's admission), and only what it admits is reported as published.
// So a head is never signed for blocks nobody holds, and nothing is called published on this device's word alone.
//
// This module holds no key. `sign(action, payload)` is the person's Prism ID signing one action (account.mjs and Prism
// ID's signAction, one approval of exactly this action); `submit({ head, envelope })` is the host's. The envelope is
// Prism ID's own JSON and stays beside the blocks, not inside one: the version's address does not depend on who signed.
import { putObject, writeBucket } from "./kappa-bucket.mjs";
import { place } from "./kappa-providers.mjs";

export const HEAD_ACTION = "hologram/bucket-head/1";
const BUCKET = /^[a-z0-9][a-z0-9._-]{0,95}\/[a-z0-9][a-z0-9._-]{0,95}$/i;
const VERSION = /^bafyr4i[a-z2-7]{52}$/;
const refuse = (code, message, more = {}) => { throw Object.assign(new Error(message), { code, ...more }); };

/**
 * What a head says, and all it says: this bucket's version number `seq` is `version`, after `prev`. `count` is the
 * number of keys in the version and `size` the sum of their files' own byte lengths (each entry's `size`), not blocks
 * or stored bytes: a host can recompute both from the version (openBucket count and size) and refuse a mismatch. Who
 * signed is in the envelope only, never repeated here.
 */
export function headOf({ bucket, version, prev = null, seq, count, size }) {
  if (!BUCKET.test(bucket ?? "")) refuse("upload.bucket", "a bucket is named namespace/name");
  if (!VERSION.test(version ?? "") || !(prev === null || VERSION.test(prev))) refuse("upload.version", "a version is a dag-cbor BLAKE3 CID");
  if (!Number.isSafeInteger(seq) || seq < 0 || (seq === 0) !== (prev === null)) refuse("upload.seq", "the first head has seq 0 and no prev; every later one names its prev");
  if (!Number.isSafeInteger(count) || count < 0 || !Number.isSafeInteger(size) || size < 0) refuse("upload.count", "count and size are whole numbers");
  if (version === prev) refuse("upload.version", "a head names a new version");
  return { bucket, version, prev, seq, count, size };
}

/** Whether a head may be signed after a placement: at least `need` stores hold every block (kappa-rules maySign). */
export const holders = (rows) => rows.filter((r) => r.failed.length === 0 && r.placed > 0).map((r) => r.name);

/**
 * files: Map of key -> Uint8Array | { bytes, type }. targets: sources with put. after: { version, seq } of the head
 * this one follows, or null for a bucket's first. Gives { head, envelope, admitted, rows, holders, blocks }.
 */
export async function upload({ bucket, files, after = null, targets, need = 1, sign, submit, parallel = 8 }) {
  if (typeof sign !== "function" || typeof submit !== "function") refuse("upload.signer", "an upload needs the person's signer and the host's admission");
  if (!Number.isSafeInteger(need) || need < 1) refuse("upload.need", "at least one store must hold the blocks");
  const entries = new Map(), all = new Map(); let size = 0;
  for (const [key, f] of files) {
    const bytes = f instanceof Uint8Array ? f : f.bytes, o = putObject(bytes, f instanceof Uint8Array ? {} : { type: f.type });
    entries.set(key, o.entry); size += bytes.length;
    for (const [c, b] of o.blocks) all.set(c, b);
  }
  const made = writeBucket(entries, after?.version ?? null);
  for (const [c, b] of made.blocks) all.set(c, b);
  const head = headOf({ bucket, version: made.version, prev: after?.version ?? null, seq: after ? after.seq + 1 : 0, count: entries.size, size });
  const rows = await place(all, targets, { parallel });
  const held = holders(rows);
  if (held.length < need) refuse("upload.unheld", `${held.length} of the ${need} stores needed hold every block; nothing was signed`, { rows });
  const envelope = await sign(HEAD_ACTION, head);
  const admitted = await submit({ head, envelope });
  if (!admitted) refuse("upload.refused", "the host did not admit the head; the blocks are placed but the bucket is unchanged", { rows, head, envelope });
  return { head, envelope, admitted, rows, holders: held, blocks: all.size };
}
