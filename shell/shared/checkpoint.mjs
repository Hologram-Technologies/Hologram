// A checkpoint: "at these heads the state is this address". A party that joins fetches that one state and the
// entries after it, not the history.
//
// Because the state is a function of the entries, two honest devices at the same heads hold byte-identical state.
// So a checkpoint needs no trust beyond one comparison: `agree` says whether two checkpoints at the same heads
// name the same state, and a joiner compares the one it was given with any other member's.
import { kappa } from "../hash.mjs";
import { canonical, decodeEntry, fold, stateBytes, stateLabel } from "./fold.mjs";

const dec = new TextDecoder();

/** A checkpoint of what `replica` holds, and the state's bytes. Refused while anything is waiting for its parents. */
export function checkpoint(replica) {
  const view = replica.view();
  if (view.held.length || view.needsHistory.length) throw new Error("checkpoint.incomplete: entries are waiting for the entries they cite");
  return { mark: { heads: view.heads, state: stateLabel(view.state) }, bytes: stateBytes(view.state) };
}

/** The base to fold from, given a checkpoint and bytes fetched as its state. Null when the bytes are not that state. */
export function baseFrom(mark, bytes) {
  if (kappa(bytes) !== mark.state) return null;
  return { state: JSON.parse(dec.decode(bytes)), heads: { ...mark.heads } };
}

const headsOf = (mark) => canonical(mark.heads);

/** "same", "differ" (same heads, another state: one of the two is wrong) or "apart" (different heads: no comparison). */
export const agree = (a, b) => (headsOf(a) !== headsOf(b) ? "apart" : a.state === b.state ? "same" : "differ");

/** The entries of `entries` (a Map of address to decoded fields) that a checkpoint at `heads` does not cover. */
export function after(entries, heads) {
  const under = new Set();
  const walk = [...Object.keys(heads)];
  while (walk.length) {
    const id = walk.pop();
    if (under.has(id)) continue;
    under.add(id);
    for (const parent of entries.get(id)?.parents ?? []) walk.push(parent);
  }
  return [...entries.keys()].filter((id) => !under.has(id));
}

// A party who joins late starts from a checkpoint, not from the history: the admission itself says "at the entries
// I cite, the state is this address". The joiner is handed that one state, sealed to them, and every entry after.
// What was said before they joined is never opened to them, and from the admission on every member, old or new,
// folds the same entries.

/** Admits `who`, with the checkpoint they start from. Answers `{ id, bytes }`: the admission's address and the state to hand over. */
export function admit(replica, { author, who, rights }) {
  const { mark, bytes } = checkpoint(replica);
  const id = replica.write({ author, op: { kind: "admit", who, rights, from: mark } });
  return { id, bytes };
}

/** The joiner's base, from the admission's bytes and the state handed over. Null when that is not the state it names. */
export function joinFrom(admissionBytes, stateBytesGiven) {
  const { op } = decodeEntry(admissionBytes);
  if (op?.kind !== "admit" || !op.from) return null;
  return baseFrom(op.from, stateBytesGiven);
}

/**
 * A member who holds the history checks an admission's checkpoint: folds only what the admission cites and compares.
 * "same", "differ" (the admitter named a state that is not the one at those entries), or "none" (no checkpoint in it).
 */
export function checkAdmission(replica, id) {
  const bytes = replica.give(id);
  const fields = bytes && decodeEntry(bytes);
  if (!fields?.op?.from) return "none";
  const all = new Map(replica.have().map((each) => [each, decodeEntry(replica.give(each))]));
  const later = new Set(after(all, fields.op.from.heads));
  const under = new Map([...all].filter(([each]) => !later.has(each)));
  return stateLabel(fold(under).state) === fields.op.from.state ? "same" : "differ";
}
