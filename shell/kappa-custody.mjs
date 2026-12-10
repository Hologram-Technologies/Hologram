// κ custody: an object kept as three parts on three different holders, any two of which rebuild it, and the rules
// for placing, confirming, losing and retiring those copies. Parts: the first half of the bytes, the second half
// (zero-padded to the same length), and their XOR. Each part is a chain with a block list (kappa-tree.mjs). A custody
// record, canonical DAG-CBOR { kind, object, size, part, parts: [Link, Link, Link] }, binds the object's chain CID to
// the three parts' list CIDs in order; a rebuilt object must have that chain CID, and the part it was rebuilt without
// must come out with the CID the record names. Storage costs 1.5 times the object; losing any one holder loses nothing.
import { encode, decode, cidOfBlock, Link, toBlocks } from "./kappa-blocks.mjs";
import { toTree, fromTree, blocksOf } from "./kappa-tree.mjs";

export const CUSTODY_KIND = "hologram.custody/1";
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const xor = (a, b) => { const out = new Uint8Array(a.length); for (let i = 0; i < a.length; i += 1) out[i] = a[i] ^ b[i]; return out; };

function partsOf(bytes) {
  const part = Math.ceil(bytes.length / 2), a = bytes.slice(0, part), b = new Uint8Array(part);
  b.set(bytes.subarray(part));
  return { part, parts: [a, b, xor(a, b)] };
}

/** The custody record of `bytes` and every block it needs: { record (CID), parts: [list CIDs], blocks: Map, nodes: Set }. */
export function toCustody(bytes) {
  const { part, parts } = partsOf(bytes), blocks = new Map(), nodes = new Set(), lists = [];
  for (const p of parts) { const t = toTree(p); for (const [c, b] of t.blocks) blocks.set(c, b); for (const c of t.nodes) nodes.add(c); lists.push(t.root); }
  const record = encode({ kind: CUSTODY_KIND, object: new Link(toBlocks(bytes).root), size: bytes.length, part, parts: lists.map((c) => new Link(c)) });
  const cid = cidOfBlock(record); blocks.set(cid, record); nodes.add(cid);
  return { record: cid, parts: lists, blocks, nodes };
}

/** A custody record's fields, checked: { object, size, part, parts }. */
export async function readCustody(record, get) {
  const bytes = await get(record, "node");
  if (!bytes || cidOfBlock(bytes) !== record) refuse("custody.kappa", `record ${record} is missing or not its κ`);
  const r = decode(bytes);
  if (!r || Object.keys(r).sort().join() !== "kind,object,part,parts,size" || r.kind !== CUSTODY_KIND || !(r.object instanceof Link) || !Number.isSafeInteger(r.size) || r.size < 0 || r.part !== Math.ceil(r.size / 2) || !Array.isArray(r.parts) || r.parts.length !== 3 || r.parts.some((p) => !(p instanceof Link))) refuse("custody.shape", `a custody record is { kind: "${CUSTODY_KIND}", object, size, part, parts: [3 links] }`);
  return { object: r.object.cid, size: r.size, part: r.part, parts: r.parts.map((p) => p.cid) };
}

/**
 * The object a custody record names, from any two of its three parts (get(cid, kind) -> bytes | null; a part that
 * cannot be read is skipped). Refuses unless two parts read, a padding byte is zero, the rebuilt bytes have the
 * object's chain CID, and every part not read comes out with the CID the record names.
 */
export async function recoverCustody(record, get, options = {}) {
  const r = await readCustody(record, get);
  const got = await Promise.all(r.parts.map((p) => fromTree(p, get, options).catch(() => null)));
  const have = got.map((g, i) => (g && g.length === r.part ? i : -1)).filter((i) => i >= 0);
  if (have.length < 2) refuse("custody.parts", `only ${have.length} of 3 parts could be read; 2 are needed`);
  const [a, b] = got[0] && got[1] ? [got[0], got[1]] : got[0] ? [got[0], xor(got[0], got[2])] : [xor(got[1], got[2]), got[1]];
  if (r.size % 2 && b[r.part - 1] !== 0) refuse("custody.padding", "the padding byte is not zero");
  const bytes = new Uint8Array(r.size); bytes.set(a); bytes.set(b.subarray(0, r.size - r.part), r.part);
  if (toBlocks(bytes).root !== r.object) refuse("custody.object", "the rebuilt bytes are not the object the record names");
  const again = partsOf(bytes).parts;
  for (let i = 0; i < 3; i += 1) if (!have.includes(i) && toTree(again[i]).root !== r.parts[i]) refuse("custody.parity", `part ${i} would not be the part the record names`);
  return bytes;
}

/**
 * A storage challenge: ask a holder (holderGet) for one block of a part, chosen by `pick` (0 <= pick < 1) after its
 * list is read, and check it by CID. Passing shows the holder could give that block now; it is not a proof the holder
 * stores the part rather than fetching it from elsewhere.
 */
export async function challenge(partList, holderGet, pick = Math.random()) {
  const { blocks } = await blocksOf(partList, holderGet);
  const b = blocks[Math.min(blocks.length - 1, Math.floor(pick * blocks.length))];
  const bytes = await holderGet(b.cid, "block");
  return Boolean(bytes) && cidOfBlock(bytes) === b.cid;
}

// Placement: pure rules over a plain state { record, now, copies: [{ index, holder, lease, status }] }. Status is
// "asked" (sent, not yet shown held), "held" (a challenge passed), "failed", "uncertain" (outcome unknown: still
// counted as possibly stored, never as held), "lost" (holder gone; never proof the bytes were deleted). A held copy is
// live while its lease is later than now. Each holder keeps at most one part, and each part at most one held copy.
export const newPlacement = (record, now) => ({ record, now: clock(null, now), copies: [] });
function clock(state, now) {
  if (!Number.isSafeInteger(now) || now < 0) refuse("custody.clock", "now is a whole number of milliseconds");
  if (state && now < state.now) refuse("custody.clock", "the clock went back");
  return now;
}
const live = (c, now) => c.status === "held" && c.lease > now;
const active = (c) => c.status === "asked" || c.status === "held";
const step = (state, now, copies) => ({ ...state, now, copies });

/** Ask `holder` to keep part `index` until `lease`. */
export function ask(state, { index, holder, lease }, now) {
  now = clock(state, now);
  if (![0, 1, 2].includes(index) || typeof holder !== "string" || !holder) refuse("custody.shape", "index is 0, 1 or 2 and holder a name");
  if (!(Number.isSafeInteger(lease) && lease > now)) refuse("custody.lease", "a lease ends after now");
  if (state.copies.some((c) => c.holder === holder && (active(c) || c.status === "uncertain"))) refuse("custody.holder", `${holder} already keeps or may keep a part`);
  if (state.copies.some((c) => c.index === index && c.status === "asked")) refuse("custody.pending", `part ${index} is already being placed`);
  return step(state, now, [...state.copies, { index, holder, lease, status: "asked" }]);
}

/** A challenge on `holder`'s part passed (see challenge()): the copy is held until its lease. Also renews a held copy. */
export function confirm(state, { index, holder, lease, passed }, now) {
  now = clock(state, now);
  if (passed !== true) refuse("custody.challenge", "a copy is held only after a challenge passes");
  const at = state.copies.findIndex((c) => c.index === index && c.holder === holder && active(c));
  if (at < 0) refuse("custody.unknown", `${holder} was not asked for part ${index}`);
  const until = lease ?? state.copies[at].lease;
  if (!(until > now)) refuse("custody.lease", "the lease has ended");
  if (state.copies.some((c, i) => i !== at && c.index === index && live(c, now))) refuse("custody.duplicate", `part ${index} is already held elsewhere`);
  return step(state, now, state.copies.map((c, i) => (i === at ? { ...c, lease: until, status: "held" } : c)));
}

/** An asked copy failed, or its outcome is unknown (uncertain). */
export function fail(state, { index, holder, uncertain = false }, now) {
  now = clock(state, now);
  return step(state, now, state.copies.map((c) => (c.index === index && c.holder === holder && c.status === "asked" ? { ...c, status: uncertain ? "uncertain" : "failed" } : c)));
}

/** `holder` is gone: its held copies are lost and its asked ones uncertain. */
export function lose(state, holder, now) {
  now = clock(state, now);
  return step(state, now, state.copies.map((c) => (c.holder !== holder ? c : c.status === "held" ? { ...c, status: "lost" } : c.status === "asked" ? { ...c, status: "uncertain" } : c)));
}

/**
 * Stop counting `holder`'s copy of part `index` (for a lost, failed or superseded copy, or to move a part). Refused
 * unless, without it, the part is still held live elsewhere and at least two different parts are held live.
 */
export function retire(state, { index, holder }, now) {
  now = clock(state, now);
  const rest = state.copies.filter((c) => !(c.index === index && c.holder === holder));
  if (rest.length === state.copies.length) refuse("custody.unknown", `${holder} has no copy of part ${index}`);
  const parts = new Set(rest.filter((c) => live(c, now)).map((c) => c.index));
  if (!parts.has(index)) refuse("custody.retire", `part ${index} would have no live copy`);
  if (parts.size < 2) refuse("custody.retire", "fewer than two parts would stay live");
  return step(state, now, rest);
}

/** What the copies allow now: { held, parts, holders, recoverable (2+ parts live), survivesOneLoss (3 parts live), missing: parts to place }. */
export function standing(state, now) {
  if (now < state.now) refuse("custody.clock", "the clock went back");
  const held = state.copies.filter((c) => live(c, now)), parts = new Set(held.map((c) => c.index));
  return { held: held.length, parts: parts.size, holders: new Set(held.map((c) => c.holder)).size, recoverable: parts.size >= 2, survivesOneLoss: parts.size === 3, missing: [0, 1, 2].filter((i) => !parts.has(i) && !state.copies.some((c) => c.index === i && c.status === "asked")) };
}
