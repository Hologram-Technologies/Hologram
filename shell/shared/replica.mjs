// One device's copy of a shared space: the entries it holds, and the state they fold to.
//
// A replica never takes anyone's word for an entry: bytes are kept only if they are the label they came under
// and decode to exactly one entry (the `land` word decides; `proof` and `sealed` are the caller's facts, since
// this stand-in neither signs nor seals). An entry whose parents have not arrived is kept and has no effect until
// they do. The state is recomputed from the set held, so the order of arrival cannot matter.
//
// Two replicas meet by saying what they hold and asking for what they lack (`pull`). That is a stand-in for the
// link's `want(label)`; a real exchange would compare heads first.
import { LAND, decide } from "./words.mjs";
import { decodeEntry, encodeEntry, entryLabel, fold, stateBytes, stateLabel } from "./fold.mjs";

export function replica({ base = null, facts, order } = {}) {
  const bytesOf = new Map();
  const entries = new Map();
  let view = null;
  const told = new Map();   // what the caller said of each entry as it arrived: proof, sealed, key
  const say = facts ?? ((id, entry) => ({ proof: "valid", sealed: "yes", key: entry.actor === "person" ? "presence" : "delegated", press: "yes", ...told.get(id) }));
  // What waits, counted as entries arrive, so the limits on waiting entries cost no fold: an entry waits while any
  // parent is missing or itself waits, or while its author's key is unknown. Equal to the fold's `held` (tested).
  const waiting = new Set();
  const blockers = new Map();     // waiting entry -> how many of its reasons to wait remain
  const dependents = new Map();   // entry -> the waiting entries that wait for it
  const waitingOf = new Map();    // author -> how many of their entries wait
  const present = (id) => entries.has(id) || Boolean(base && id in base.heads);
  const unwait = (id) => {
    if (!waiting.delete(id)) return;
    blockers.delete(id);
    const author = entries.get(id)?.author;
    waitingOf.set(author, (waitingOf.get(author) ?? 1) - 1);
  };
  const release = (id) => {
    const after = dependents.get(id);
    dependents.delete(id);
    for (const d of after ?? []) {
      const left = (blockers.get(d) ?? 1) - 1;
      if (left > 0) { blockers.set(d, left); continue; }
      unwait(d);
      release(d);
    }
  };
  const place = (id, fields, unknown) => {
    const reasons = fields.parents.filter((p) => !present(p) || waiting.has(p));
    if (!reasons.length && !unknown) { release(id); return; }
    waiting.add(id);
    blockers.set(id, reasons.length + (unknown ? 1 : 0));
    waitingOf.set(fields.author, (waitingOf.get(fields.author) ?? 0) + 1);
    for (const p of reasons) { if (!dependents.has(p)) dependents.set(p, new Set()); dependents.get(p).add(id); }
  };
  const forget = (id) => { unwait(id); bytesOf.delete(id); entries.delete(id); told.delete(id); };
  const look = () => {
    if (view) return view;
    view = fold(entries, { base, facts: say, order });
    // A stranger's entries are not kept. Dropping them cannot change the fold: they were never placed.
    for (const id of view.dropped) forget(id);
    return view;
  };
  const LIMITS = LAND.limits;

  const self = {
    /** Takes bytes that arrived as `label`. Answers "kept", "known", "drop", or "full" when too much is waiting. */
    receive(bytes, label, said = {}) {
      if (entries.has(label)) return "known";
      const fields = entryLabel(bytes) === label ? decodeEntry(bytes) : null;
      const { proof = "valid", sealed = "yes" } = said;
            // Asked with the labels on their safe side: before the fold places it, an entry is only dropped or kept to wait.
      if (decide({ label: fields ? "matches" : "differs", proof, sealed, parents: "missing" }).land === "drop") return "drop";
      const waits = proof === "unknown" || fields.parents.some((p) => !present(p) || waiting.has(p));
      // An entry something here already waits for is not held to its author's share: refusing it could leave the
      // waiting ones stuck for good. The cap on all waiting entries still holds, so a chain of them stays bounded.
      if (waits && (waiting.size >= LIMITS["held in all"] || (!dependents.has(label) && (waitingOf.get(fields.author) ?? 0) >= LIMITS["held per author"]))) return "full";
      bytesOf.set(label, bytes.slice());
      entries.set(label, fields);
      told.set(label, said);
      place(label, fields, proof === "unknown");
      view = null;
      return "kept";
    },
    /** What the caller has since learned of an entry it holds (its author's key arrived, say). */
    learn(label, said) {
      if (!entries.has(label)) return false;
      const was = told.get(label)?.proof;
      told.set(label, { ...told.get(label), ...said });
      // Its author's key is now known: one reason to wait is gone.
      if (was === "unknown" && said.proof && said.proof !== "unknown" && waiting.has(label)) {
        const left = (blockers.get(label) ?? 1) - 1;
        if (left > 0) blockers.set(label, left); else { unwait(label); release(label); }
      }
      view = null;
      return true;
    },
    /** Begins a space. The first entry's address is the space's name. */
    create({ author, nonce = crypto.randomUUID() }) {
      const bytes = encodeEntry({ author, op: { kind: "create", nonce } });
      const id = entryLabel(bytes);
      self.receive(bytes, id);
      return id;
    },
    /** Appends this device's own entry, citing everything it holds. It takes effect here at once. */
    write({ author, actor = "person", op }) {
      const now = look();
      const bytes = encodeEntry({ space: now.state.space, author, actor, parents: Object.keys(now.heads), op });
      const id = entryLabel(bytes);
      self.receive(bytes, id);
      return id;
    },
    view: look,
    /** The entries waiting, counted without a fold. */
    waiting: () => [...waiting],
    state: () => look().state,
    label: () => stateLabel(look().state),
    bytes: () => stateBytes(look().state),
    have: () => [...entries.keys()],
    give: (id) => bytesOf.get(id) ?? null,
    /** Takes from `other` every entry not held here. Answers how many were kept. */
    pull(other, only = () => true) {
      let kept = 0;
      for (const id of other.have()) if (!entries.has(id) && only(id) && self.receive(other.give(id), id) === "kept") kept += 1;
      return kept;
    },
  };
  return self;
}
