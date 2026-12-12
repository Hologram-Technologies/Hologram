// What each operation of a shared space does to its state. Each is small and typed; none carries an instruction.
// `perform` is called by fold.mjs for an entry the words already let through, in the log's order. It returns
// nothing when the operation took effect, or one plain reason when it did not (the entry stays in the log).
//
// A change that replaces something names the address of the entry it replaces (`base`). When that is not the
// entry in force where the change falls, the two were made without sight of each other: the later in the log's
// order wins and the other stays listed (`also`), so nothing either person wrote is lost.
import { ask } from "./rules.mjs";

export const RIGHTS = Object.freeze(["see", "comment", "edit", "drive", "admit", "spend"]);

/** An operation's kind to the kind the `may` word knows. */
export const KIND_OF = Object.freeze({
  message: "comment", propose: "comment", withdraw: "comment", checkpoint: "comment",
  "task.create": "edit", "task.set": "edit", "task.move": "edit", "pin.add": "edit", "pin.remove": "edit", claim: "edit", "thing.add": "edit", "record.put": "edit",
  "seat.take": "drive", "seat.release": "drive",
  // Naming an object for the members to fetch. It is kept in the log and never enters the state: a later joiner
  // starts from the state, and the person who named it consented to the members as they stood, not to who joins later.
  name: "name",
  admit: "admit", remove: "admit",
  lend: "lend",
  accept: "answer", decline: "answer",
});

/** The right each kind needs. Lending needs only membership; answering needs the right to comment. */
export const RIGHT_OF = Object.freeze({ comment: "comment", edit: "edit", drive: "drive", admit: "admit", lend: "see", answer: "comment", name: "edit", spend: "spend" });

/** What a proposal may ask. A fixed list: a proposal is a typed act, never a sentence to be obeyed. */
export const VERBS = Object.freeze(["take", "review", "choose", "handover"]);
export const CLAIM_STATES = Object.freeze(["working", "waiting", "done", "dropped"]);

export const emptyState = (space) => ({ space, owner: null, authority: {}, tasks: {}, pins: {}, things: {}, seats: {}, proposals: {}, claims: {} });

const text = (value, most = 4096) => typeof value === "string" && value.length <= most;
const labels = (value, most = 64) => Array.isArray(value) && value.length <= most && value.every((v) => text(v, 256));
const small = (value) => value === null || ["string", "number", "boolean"].includes(typeof value);

export function perform(state, { id, depth, op, author, actor, party, drive, host, drives = () => true }) {
  switch (op.kind) {
    case "message": case "checkpoint": case "name":
      return undefined;   // kept in the log; a message is read from the log, a checkpoint is checked against the state

    case "admit":
      return undefined;   // already taken into the authority before the fold began

    case "remove":
      // A removed party drives nothing: its seats, and its agent's, are free from here on.
      for (const [thing, holder] of Object.entries(state.seats)) if (holder.split("#")[0] === op.who) delete state.seats[thing];
      return undefined;

    case "lend": {
      if (!Array.isArray(op.rights)) return "not a lend";
      // What can be lent to an agent at all: never admit or spend, whatever the person holds.
      const rights = RIGHTS.filter((r) => op.rights.includes(r) && r !== "admit" && r !== "spend");
      (state.authority[author] ??= { admits: [], removes: [], lends: [] }).lends.push({ id, depth, rights });
      return undefined;
    }

    case "task.create":
      state.tasks[id] = { by: party, fields: {}, at: text(op.at, 64) ? op.at : "" };
      return undefined;

    case "task.set": {
      const task = state.tasks[op.task];
      if (!task) return "no such task";
      if (!text(op.field, 64) || !small(op.value) || (typeof op.value === "string" && !text(op.value))) return "not a field change";
      const now = task.fields[op.field];
      const inForce = now?.by ?? null;
      const also = (op.base ?? null) === inForce ? [] : [...new Set([...(now?.also ?? []), inForce].filter(Boolean))];
      task.fields[op.field] = { value: op.value, by: id, party, also };
      return undefined;
    }

    case "task.move": {
      const task = state.tasks[op.task];
      if (!task) return "no such task";
      if (!text(op.at, 64)) return "not a place";
      task.at = op.at;
      return undefined;
    }

    case "pin.add":
      if (!text(op.address, 256)) return "not an address";
      state.pins[id] = { address: op.address, by: party };
      return undefined;

    // A record with versions, each naming the versions it follows. Nothing is merged and no winner is picked: every
    // version that no other version follows stays. One such version means in step; two mean a fork, shown as a fork,
    // until someone writes a version that follows both. For things where picking a winner would lose work: a disk.
    case "record.put": {
      if (!text(op.record, 256)) return "not a record";
      const fields = op.value && typeof op.value === "object" && !Array.isArray(op.value) ? Object.entries(op.value) : null;
      if (!fields || fields.length > 16 || !fields.every(([key, value]) => text(key, 64) && (small(value) && (typeof value !== "string" || value.length <= 256)))) return "not a small record";
      if (!labels(op.follows ?? [], 8)) return "not a list of versions";
      const versions = (state.records ??= {})[op.record] ??= {};
      for (const earlier of op.follows ?? []) delete versions[earlier];
      versions[id] = { value: op.value, by: party };
      return undefined;
    }

    case "pin.remove":
      if (!state.pins[op.entry]) return "no such pin";
      delete state.pins[op.entry];
      return undefined;

    case "claim": {
      if (!state.tasks[op.task]) return "no such task";
      if (!CLAIM_STATES.includes(op.state) || !labels(op.touches ?? [])) return "not a claim";
      (state.claims[op.task] ??= {})[party] = { state: op.state, touches: [...new Set(op.touches ?? [])].sort(), by: id };
      return undefined;
    }

    case "thing.add":
      if (actor !== "person") return "a thing is offered by its host's own act";
      if (!text(op.name, 128) || !text(op.what, 32)) return "not a thing";
      state.things[id] = { host: author, what: op.what, name: op.name };
      return undefined;

    case "seat.take": case "seat.release": {
      if (!state.things[op.thing]) return "no such thing";
      // A seat whose holder no longer holds the right to drive is free: nobody is left waiting on a party that cannot release.
      if (state.seats[op.thing] && state.seats[op.thing] !== party && state.things[op.thing].host !== state.seats[op.thing] && !drives(state.seats[op.thing])) delete state.seats[op.thing];
      const holder = state.seats[op.thing] ?? null;
      const seat = holder === null ? "free" : holder === party ? "mine" : "theirs";
      const answer = ask("seat", { act: op.kind === "seat.take" ? "take" : "release", seat, drive: drive ? "yes" : "no", host: host ? "yes" : "no" });
      if (answer === "seated") state.seats[op.thing] = party;
      else if (answer === "freed") delete state.seats[op.thing];
      else if (answer === "refuse") return `seat: ${seat}`;
      return undefined;
    }

    case "propose": {
      if (!text(op.to, 256) || !VERBS.includes(op.verb) || !labels(op.refs ?? [])) return "not a proposal";
      state.proposals[id] = { from: party, to: op.to, verb: op.verb, refs: [...(op.refs ?? [])], state: "open" };
      return undefined;
    }

    case "withdraw": {
      const p = state.proposals[op.proposal];
      if (!p || p.from !== party) return "not theirs to withdraw";
      if (p.state !== "open") return "already settled";
      p.state = "withdrawn"; p.by = id;
      return undefined;
    }

    case "accept": case "decline": {
      const p = state.proposals[op.proposal];
      if (!p) return "no such proposal";
      if (p.state !== "open") return "already settled";
      p.state = op.kind === "accept" ? "accepted" : "declined"; p.by = id;
      return undefined;
    }

    default:
      return "unknown kind";
  }
}

/** Tasks two parties both say they are working on while touching the same addresses. Computed, never said. */
export function overlaps(state) {
  const out = [];
  const live = [];
  for (const [task, byParty] of Object.entries(state.claims)) for (const [party, c] of Object.entries(byParty)) if (c.state === "working") live.push({ task, party, touches: c.touches });
  for (let i = 0; i < live.length; i += 1) for (let j = i + 1; j < live.length; j += 1) {
    if (live[i].party === live[j].party) continue;
    const shared = live[i].touches.filter((t) => live[j].touches.includes(t));
    if (shared.length) out.push({ a: live[i], b: live[j], shared });
  }
  return out;
}

/** The board: tasks in their order (place, then address). */
export const board = (state) => Object.entries(state.tasks).map(([id, t]) => ({ id, ...t })).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1));

/** The records that stand at more than one version: each a fork for a person to settle. */
export const forks = (state) => Object.entries(state.records ?? {}).filter(([, versions]) => Object.keys(versions).length > 1).map(([record, versions]) => ({ record, versions: Object.keys(versions).sort() }));
