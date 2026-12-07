// Hologram's one observer: what happened, kept on this device, in memory, and nothing else.
//
// A flow tells the observer what it just did (`saw`). The observer keeps the last CAPACITY of those as objects, each
// named by a κ of its own, and answers two verbs: `perceive` (what is kept) and `journey` (what happened to one
// subject, in order). Every other verb is refused as read-only. It has no way to act: it returns nothing to the flow
// that told it, holds no reference to anything a flow uses, reaches no network and no storage, and a failure inside
// it is swallowed. The model is observer/app/src/Observer.lex.tex; test/observer.test.mjs holds this file to it.
//
// κ has kinds, and the kind is always written (never compared across kinds):
//   blake3-bytes            the store's label of an object's bytes, as given
//   sha256-canonical-json   the structural address of a record (structure.mjs): what each observation is named by
import { structureOf } from "./structure.mjs";

/** How many observations are kept; the oldest leaves first. The model's `capacity`. */
export const CAPACITY = 256;
/** The verbs the observer answers, as the model's door spells them. */
export const VERBS = Object.freeze(["perceive", "journey"]);
/** The refusal for every other verb, as the model's door answers it. */
export const READ_ONLY = "read-only";
export const OBSERVATION_SCHEMA = "hologram/observation/1";
export const KIND_BYTES = "blake3-bytes";
export const KIND_STRUCTURE = "sha256-canonical-json";

/** The door's answer to one request text, as observer/'s `dispatch` gives it: the whole request must be a verb. */
export const answerOf = (request) => (VERBS.includes(request) ? "allow" : READ_ONLY);

/** Two addresses are the same only when their kinds are, and their values. The model's `sameKappa`. */
export const sameKappa = (a, b) => a?.kind === b?.kind && a?.value === b?.value && typeof a?.kind === "string";

const encoder = new TextEncoder();
const refuse = (verb) => { throw Object.assign(new Error(`the observer is read-only: it does not ${verb}`), { code: "observer.read-only", reason: READ_ONLY }); };

/**
 * An observer. `saw(fact)` is all a flow may call: it takes plain data, returns undefined, never throws and never
 * waits. `ask(verb, subject)` is how the record is read.
 */
export function createObserver({ capacity = CAPACITY, address = structureOf } = {}) {
  const kept = [];
  let sequence = 0;
  let on = true;

  const saw = (fact) => {
    if (!on) return undefined;
    try {
      // A copy of plain data only: nothing the flow holds can be reached or changed through the record.
      const observation = JSON.parse(JSON.stringify({ schema: OBSERVATION_SCHEMA, sequence, ...fact }));
      sequence += 1;
      const entry = { observation, kappa: null, named: null };
      if (kept.length >= capacity) kept.shift();
      kept.push(entry);
      // Named off the flow's path: the flow has returned before the address is computed.
      entry.named = Promise.resolve()
        .then(() => address(encoder.encode(JSON.stringify(observation))))
        .then((found) => { entry.kappa = { kind: KIND_STRUCTURE, profile: found.profile, value: found.sha256 }; }, () => {});
    } catch { /* an observer that fails changes nothing either */ }
    return undefined;
  };

  const read = async (entries) => {
    await Promise.all(entries.map((entry) => entry.named));
    return entries.map((entry) => structuredClone({ observation: entry.observation, kappa: entry.kappa }));
  };

  const ask = async (verb, subject = null) => {
    if (verb === "perceive") return read(kept.slice());
    if (verb === "journey") return read(kept.filter((entry) => sameKappa(entry.observation.subject, subject)));
    return refuse(String(verb));
  };

  return Object.freeze({
    saw, ask,
    /** Whether observations are being kept. Turning it off keeps what is there and records nothing more. */
    get on() { return on; },
    turn(value) { on = value === true; },
    get size() { return kept.length; },
  });
}

/** The one observer of this realm. Every flow reports here; nothing builds another. */
export const root = createObserver();
