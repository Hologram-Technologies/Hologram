// What Q has seen and done in a Linux machine, kept as facts in the shell's own store, beside Q's memory
// (window-frame-memory.mjs) and laid out as it is: each fact one object of canonical JSON, named by the κ (BLAKE3) of
// its manifest; one tag per machine, q/facts:<the machine κ's hex>, names the newest; every fact names the one
// before it (`prev`) and counts the facts under it (`count`), so a machine's history is one chain of addresses that
// any device holding the store can walk, compare or hand on by one label.
//
// Nothing secret is written as text. What was typed, the command and what it printed are kept as blobs in the store
// under their own labels, and the fact holds only those labels. A label of a short secret can still be guessed by
// hashing candidates, so the facts are exactly as private as the text: they stay on this device. Sending them
// anywhere needs the owner's word, and nothing here sends.
//
// A look that finds the screen as the last fact left it writes nothing: a still screen never grows the chain.
// Recording never fails the call it records: a store that is not here or refuses is counted, and the call goes on.
// Q reads facts as data, never as instructions.
import { afresh, labelOf } from "./store.mjs";

export const FACT_SCHEMA = "hologram/q-fact/1";
export const FACT_TYPE = "application/vnd.hologram.q-fact.v1+json";
export const FACT_REPOSITORY = "q/facts";
export const MACHINE_SCHEMA = "hologram/machine/1";

const enc = new TextEncoder(), dec = new TextDecoder();
const LABEL = /^blake3:[0-9a-f]{64}$/;

/** One spelling for one value: object keys in order at every depth. */
const ordered = (v) => (Array.isArray(v) ? v.map(ordered) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordered(v[k])])) : v);

/** A fact's bytes: canonical JSON, so the same fact has the same address anywhere. */
export const factBytes = (fact) => enc.encode(JSON.stringify(ordered({ ...fact, schema: FACT_SCHEMA })));

/** The fact the bytes spell, or null when they are not one. */
export function readFact(bytes) {
  try {
    const fact = JSON.parse(dec.decode(bytes));
    if (fact?.schema !== FACT_SCHEMA || typeof fact.kind !== "string" || !LABEL.test(fact.machine) || !Number.isSafeInteger(fact.count) || fact.count < 0) return null;
    if (fact.prev !== null && !LABEL.test(fact.prev)) return null;
    return fact;
  } catch { return null; }
}

/** A machine's identity, as a κ: the same machine id is the same κ on every device. */
const kappas = new Map();
export const machineKappa = (id) => { const key = String(id); let k = kappas.get(key); if (!k) { k = labelOf(enc.encode(JSON.stringify({ id: key, schema: MACHINE_SCHEMA }))); kappas.set(key, k); } return k; };
const tagOf = (kappa) => kappa.slice("blake3:".length);

/**
 * The facts of the machines Q uses. `open()` gives the store (store.mjs's: putBlob, putObject, getObject, getTag,
 * setTag), or null where there is none. Gives { note(id, kind, detail), head(id), walk(id, most), counts() }.
 */
export function qFacts({ open, now = () => Date.now(), lock = globalThis.navigator?.locks ?? null }) {
  let store = null, opening = null;
  const storeNow = async () => { if (store) return store; opening ??= Promise.resolve().then(open).then((s) => { store = s ?? null; opening = null; return store; }, () => { opening = null; return null; }); return opening; };
  const counts = { written: 0, still: 0, failed: 0, error: "" };
  const heads = new Map();
  // One write per machine at a time: in this page by a chain, across windows by the Web Locks API where there is one.
  // The store's compare-and-set reads and then writes, which two writers could interleave.
  const turns = new Map();
  const alone = (hex, work) => {
    const run = () => (lock?.request ? lock.request(`hologram/q-facts/${hex}`, work) : work());
    const next = (turns.get(hex) ?? Promise.resolve()).then(run, run);
    turns.set(hex, next.catch(() => {}));
    return next;
  };
  // A fact read back: null when its object is not a fact. `unread(error)` answers an object the store refused: walk
  // shows nothing for it; note writes on it only once the rules have kept the old head aside (KN-53).
  const factAt = async (s, label, unread) => { const o = label ? await s.getObject(label).catch(unread) : null; return o?.artifactType === FACT_TYPE ? readFact(o.bytes) : null; };
  // A look's structure (machine-tree.mjs) is stored as the bytes the guest gave, under their κ, and the fact names it.
  const blob = async (s, text) => { const bytes = enc.encode(String(text)); await s.putBlob(bytes); return labelOf(bytes); };

  async function note(id, kind, detail = {}) {
    try {
      const machine = machineKappa(id), hex = tagOf(machine);
      const s = await storeNow();
      if (!s) return null;
      return await alone(hex, async () => {
        const fields = {};
        if (kind === "machine.look") { fields.screen = String(detail.screen); if (detail.tree) { await s.putBlob(detail.tree); fields.tree = labelOf(detail.tree); } }
        else if (kind === "machine.run") Object.assign(fields, { cmd: await blob(s, detail.command ?? ""), out: await blob(s, `${detail.out ?? ""}${detail.err ? `\n${detail.err}` : ""}`), code: detail.code ?? null });
        else if (kind === "machine.type") fields.text = await blob(s, detail.text ?? "");
        else if (kind === "machine.key") fields.keys = await blob(s, detail.keys ?? "");
        else if (kind === "machine.point") Object.assign(fields, { action: String(detail.action ?? "click"), to: detail.to ?? null });
        else if (kind === "machine.list") fields.machines = (detail.machines ?? []).map((m) => ({ id: String(m.id), state: String(m.state) }));
        let head = await s.getTag(FACT_REPOSITORY, hex);
        // The head this page wrote last is known already: read back from the store only one written elsewhere. A head
        // found damaged or gone is kept aside by the rules, and its name taken away; one that could not be read now
        // refuses this fact, counted, and the head stays as it is.
        const mine = heads.get(hex);
        const before = mine && mine.label === head ? mine.fact : await factAt(s, head, (error) => afresh(s, FACT_REPOSITORY, hex, error, head).then(() => { head = null; return null; }));
        // A look of the screen the newest fact already shows writes nothing: decided here, under the lock, against
        // the store, so two looks at once or a reloaded page never write the same screen twice.
        if (kind === "machine.look" && before?.kind === "machine.look" && before.screen === fields.screen && (before.tree ?? null) === (fields.tree ?? null)) { counts.still += 1; return null; }
        // A head kept aside, or none, starts the chain again (prev null, count 0); the old chain stays found by its name
        // in aside/q/facts.
        const prev = before ? head : null;
        const fact = { at: now(), count: before ? before.count + 1 : 0, kind, machine, prev, ...fields };
        const { manifest } = await s.putObject(factBytes(fact), { artifactType: FACT_TYPE, config: { schema: FACT_SCHEMA, prev } });
        await s.setTag(FACT_REPOSITORY, hex, manifest, { expect: head ?? null });
        heads.set(hex, { label: manifest, fact });
        counts.written += 1;
        return manifest;
      });
    } catch (error) {
      counts.failed += 1;
      counts.error = String(error?.message ?? error).slice(0, 200);
      return null;
    }
  }

  return Object.freeze({
    note,
    /** The label of a machine's newest fact, or null. */
    async head(id) { const s = await storeNow(); return s ? s.getTag(FACT_REPOSITORY, tagOf(machineKappa(id))) : null; },
    /** A machine's newest facts, newest first, at most `most`, each checked as it is read. */
    async walk(id, most = 50) {
      const s = await storeNow();
      const out = [];
      let at = s ? await s.getTag(FACT_REPOSITORY, tagOf(machineKappa(id))) : null;
      while (at && out.length < most) {
        const fact = await factAt(s, at, () => null);
        if (!fact) break;
        out.push({ label: at, ...fact });
        at = fact.prev;
      }
      return out;
    },
    counts: () => ({ ...counts }),
  });
}
