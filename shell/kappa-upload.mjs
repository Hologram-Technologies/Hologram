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
// Whose bucket: a bucket is named <namespace>/<name>, and the namespace is the person's Prism ID itself (its 64 hex
// digits). So there is no list of who owns what and nothing to claim first: a head is admitted only when the Prism ID
// that signed it is the namespace it names. `admit` is that decision, whole, for a host to run.
//
// This module holds no key. `sign(action, payload)` is the person's Prism ID signing one action (account.mjs and Prism
// ID's signAction, one approval of exactly this action); `submit({ head, envelope })` is the host's. The envelope is
// Prism ID's own JSON and stays beside the blocks, not inside one: the version's address does not depend on who signed.
import { putObject, writeBucket } from "./kappa-bucket.mjs";
import * as decide from "./kappa-decide.mjs";
import { place } from "./kappa-providers.mjs";

export const HEAD_ACTION = "hologram/bucket-head/1";
const BUCKET = /^[a-z0-9][a-z0-9._-]{0,95}\/[a-z0-9][a-z0-9._-]{0,95}$/i;
const VERSION = /^bafyr4i[a-z2-7]{52}$/;
const LOG = /^(sha256|blake3):[0-9a-f]{64}$/;
const refuse = (code, message, more = {}) => { throw Object.assign(new Error(message), { code, ...more }); };

/**
 * `log`, when given, is the κ of the signer's own Prism ID log when signing (Prism ID's logRoot). With it a head can
 * be checked long after the 60-second admission window, against exactly that log (a check at the log head, not the
 * clock); without it, only at admission. It is part of what is signed, so it cannot be added or changed afterwards.
 *
 * What a head says, and all it says: this bucket's version number `seq` is `version`, after `prev`. `count` is the
 * number of keys in the version and `size` the sum of their files' own byte lengths (each entry's `size`), not blocks
 * or stored bytes: a host can recompute both from the version (openBucket count and size) and refuse a mismatch. Who
 * signed is in the envelope only, never repeated here.
 */
export function headOf({ bucket, version, prev = null, seq, count, size, log = null }) {
  if (!(log === null || LOG.test(log))) refuse("upload.log", "a log head is the κ of the signer's Prism ID log");
  if (!BUCKET.test(bucket ?? "")) refuse("upload.bucket", "a bucket is named namespace/name");
  if (!VERSION.test(version ?? "") || !(prev === null || VERSION.test(prev))) refuse("upload.version", "a version is a dag-cbor BLAKE3 CID");
  if (!Number.isSafeInteger(seq) || seq < 0 || (seq === 0) !== (prev === null)) refuse("upload.seq", "the first head has seq 0 and no prev; every later one names its prev");
  if (!Number.isSafeInteger(count) || count < 0 || !Number.isSafeInteger(size) || size < 0) refuse("upload.count", "count and size are whole numbers");
  if (version === prev) refuse("upload.version", "a head names a new version");
  return { bucket, version, prev, seq, count, size, ...(log === null ? {} : { log }) };
}

const PRISM = /^sha256:([0-9a-f]{64})$/;
/** The namespace a Prism ID owns: its own 64 hex digits. */
export function namespaceOf(prism) {
  const m = PRISM.exec(String(prism ?? "")); if (!m) refuse("upload.prism", "a Prism ID is sha256: and 64 hex digits");
  return m[1];
}
/** The bucket `name` of the person `prism`. */
export const bucketOf = (prism, name) => `${namespaceOf(prism)}/${name}`;

const SAME = ["bucket", "version", "prev", "seq", "count", "size", "log"];
/**
 * A host's whole decision on a signed head. `verify(envelope)` is Prism ID's verifyAction for the signer's own log
 * (audience, time window, replay, signature); `prior` is the bucket's current head or null; `measure(version)` gives
 * the version's own { count, size } once the host has read it, or null if it cannot read it. Gives
 * { admitted, reason }. Nothing here ranks or prefers: each test is true or false.
 */
export async function admit({ head, envelope }, { verify, prior = null, measure }) {
  // The host gathers the facts; the storage rules app decides which, if any, refuses the head (Rules.linkFails).
  const f = await headFacts({ head, envelope }, { verify, prior, measure });
  const reason = await decide.link(f);
  return reason === "ok" ? { admitted: true, reason: "ok" } : { admitted: false, reason: reason === "Prism ID" ? `Prism ID: ${f.checkedReason ?? "refused"}` : reason };
}

/**
 * The facts of one signed head that every host can establish (Rules.linkFails, the hub's part): its shape, the action,
 * the payload, the signer's namespace, Prism ID's verdict, whether it follows `prior`, and the version's own count and
 * size. Facts about the signer's log are the reader's (kappa-agent-vault) and are true here. Gives the facts and h.
 */
export async function headFacts({ head, envelope }, { verify, prior = null, measure }) {
  const f = { namesLog: true, sameSigner: true, logResolves: true, logIsNamed: true, logKeepsPrior: true };
  let h = null; try { h = headOf(head ?? {}); f.wellFormed = true; } catch { f.wellFormed = false; }
  const body = envelope?.body;
  f.isHeadAction = body?.action === HEAD_ACTION;
  f.payloadIsHead = Boolean(h && body?.payload && SAME.every((k) => body.payload[k] === h[k]) && Object.keys(body.payload).every((k) => SAME.includes(k)));
  let space = null; try { space = namespaceOf(body?.prism); f.signerIsPrism = true; } catch { f.signerIsPrism = false; }
  f.namespaceIsSigner = Boolean(h && space && h.bucket.split("/")[0] === space);
  // verify records an envelope as seen (replay), so it is asked only of a head whose earlier facts hold.
  const ready = f.wellFormed && f.isHeadAction && f.payloadIsHead && f.signerIsPrism && f.namespaceIsSigner;
  const checked = ready ? await Promise.resolve(verify(envelope)).catch(() => null) : null;
  f.prismAllows = checked?.allowed === true; f.checkedReason = checked?.reason;
  f.follows = Boolean(h) && (prior === null ? h.seq === 0 && h.prev === null : h.seq === prior.seq + 1 && h.prev === prior.version);
  const m = h ? await measure(h.version) : null;
  f.readable = Boolean(m); f.countsTrue = Boolean(m && m.count === h.count && m.size === h.size);
  return Object.assign(f, { head: h });
}

/** The stores that hold every block after a placement, as the storage rules app judges each row (Rules.holds). */
export async function holders(rows) {
  const out = [];
  for (const r of rows) if (await decide.holds({ takesWrites: r.writes ?? true, failed: r.failed.length, placed: r.placed, total: r.total ?? r.placed + r.failed.length })) out.push(r.name);
  return out;
}

/**
 * files: Map of key -> Uint8Array | { bytes, type }. targets: sources with put. after: { version, seq } of the head
 * this one follows, or null for a bucket's first. Gives { head, envelope, admitted, rows, holders, blocks }.
 */
export async function upload({ bucket, files, after = null, targets, need = 1, sign, submit, parallel = 8, prism = null, log = null, terms = null, receipts = null }) {
  if (prism !== null && String(bucket).split("/")[0] !== namespaceOf(prism)) refuse("upload.namespace", "this bucket is not this person's own; nothing was placed");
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
  const head = headOf({ bucket, version: made.version, prev: after?.version ?? null, seq: after ? after.seq + 1 : 0, count: entries.size, size, log });
  const rows = await place(all, targets, { parallel, terms, request: made.version, receipts });
  const held = await holders(rows);
  // Whether to sign, or why not, is the storage rules app's answer (Rules.refusal); this only lays out the facts.
  const payments = rows.filter((r) => r.payment).map((r) => ({ name: r.name, ...r.payment }));
  const unmet = rows.filter((r) => r.terms).map((r) => ({ name: r.name, reason: r.terms }));
  const answer = await decide.refusal({ held: held.length, need, asking: payments.length, unmet: unmet.length });
  if (answer !== "sign") {
    if (answer === "refuse: payment") refuse("providers.payment", `${payments.map((p) => p.name).join(", ")} asks to be paid before holding the blocks; nothing was signed`, { offer: payments[0].offer, request: made.version, bytes: [...all.values()].reduce((n, b) => n + b.length, 0), payments, rows });
    if (answer === "refuse: terms") refuse("providers.terms", `${unmet.map((u) => u.name).join(", ")} has not agreed to the person's terms (${unmet[0].reason}); nothing was sent to it and nothing was signed`, { reason: unmet[0].reason, unmet, rows });
    refuse("upload.unheld", `${held.length} of the ${need} stores needed hold every block; nothing was signed`, { rows });
  }
  const envelope = await sign(HEAD_ACTION, head);
  const admitted = await submit({ head, envelope });
  if (!admitted) refuse("upload.refused", "the host did not admit the head; the blocks are placed but the bucket is unchanged", { rows, head, envelope });
  return { head, envelope, admitted, rows, holders: held, blocks: all.size };
}
