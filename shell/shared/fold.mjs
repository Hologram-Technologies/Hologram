// A shared space's state, as a function of the set of its entries.
//
// An entry is a small record named by the BLAKE3 of its bytes, citing the entries its author knew (its parents).
// The state is what comes of applying every entry in one fixed order: depth (one more than its deepest parent),
// then address. That order depends only on which entries exist, never on when they arrived, so two devices that
// hold the same entries hold the same state, and the state is itself one address (`stateLabel`).
//
// The entry here is a STAND-IN for the room's event (uor-comms host/event.mjs, carried by the messenger work):
// the same shape (space, author, parents, content), as canonical JSON, with no signature and no sealing. The
// `land` word still takes `proof` and `sealed` as facts, and `may` takes `actor`, computed from which key signed;
// the caller supplies all three (`facts`). With none supplied, this stand-in takes the entry's own word for its
// actor, which a real host must never do. Swapping in the room's
// events is one adapter: `fold` needs only id, parents, author, actor and op.
//
// Who may do what is asked of the draft words in words.mjs (`may`, `land`, `seat`). What each operation does to
// the state is ops.mjs.
import { kappa } from "../hash.mjs";
import { decide } from "./words.mjs";
import { KIND_OF, RIGHT_OF, RIGHTS, emptyState, perform } from "./ops.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder();

/** JSON with every object's keys in order: the one byte form of a value. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value ?? null);
}

const uniqueSorted = (list) => [...new Set(list)].sort();

/** An entry's bytes. Parents are put in ascending order with repeats dropped, the one form accepted back. */
export function encodeEntry({ space = "", author, actor = "person", parents = [], op }) {
  return enc.encode(canonical({ v: 1, space, author, actor, parents: uniqueSorted(parents), op }));
}

/** Bytes to an entry's fields, or null when they are not exactly one entry's canonical bytes. */
export function decodeEntry(bytes) {
  let fields;
  try { fields = JSON.parse(dec.decode(bytes)); } catch { return null; }
  if (!fields || fields.v !== 1 || typeof fields.author !== "string" || !["person", "agent"].includes(fields.actor)) return null;
  if (!Array.isArray(fields.parents) || !fields.op || typeof fields.op.kind !== "string" || typeof fields.space !== "string") return null;
  const again = encodeEntry(fields);
  if (again.length !== bytes.length || again.some((b, i) => b !== bytes[i])) return null;
  return fields;
}

export const entryLabel = (bytes) => kappa(bytes);

/** The log's order: depth, then address. */
export const before = (a, b) => (a.depth !== b.depth ? a.depth - b.depth : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export const stateBytes = (state) => enc.encode(canonical(state));
export const stateLabel = (state) => kappa(stateBytes(state));

/**
 * Folds `entries` (a Map of address to decoded fields) into a state.
 *
 * `base`, when given, is a checkpoint to start from: `{ state, heads }` with `heads` a record of address to depth.
 * Entries above a checkpoint are folded only if they descend from every one of its heads; one that reaches below
 * it another way cannot be placed without the history, and is returned in `needsHistory`.
 *
 * `facts(id, entry)` supplies what this module cannot know of an entry: `{ proof, sealed, key, press }`, with `press` "yes" only when the entry carries the passkey's assertion over itself, and `key`
 * "presence" only for a session of the person's own passkey-bound device; anything else is an agent's.
 * `order` is for tests only.
 *
 * Returns `{ state, applied, skipped, dropped, heads, standingAt, held, needsHistory }`. `dropped` are strangers'
 * entries, which the caller should forget. `standingAt(name, id)` answers, from the log alone,
 * whether a person was a member where the entry `id` falls (or now, with no `id`). `skipped` maps an address to the reason it had no effect.
 */
// The kinds that are the person's own act: each needs a press over that very entry.
export const PRESSED = Object.freeze(["admit", "lend", "answer", "name", "spend"]);

/**
 * Who wrote an entry, from what the receiving device knows of how it was signed, never from the entry itself.
 * `key` is "presence" only when the signing session's device carries `presence` in the id's log (a passkey-bound
 * device); anything else, including nothing known, is an agent's. A person's device signs without a press, so
 * script or an agent in that tab can write under it: for a kind in PRESSED, `press` must be "yes" (the passkey's
 * assertion over this entry), or the entry is an agent's. `op` is the operation's kind, as written.
 */
export function actorFrom({ key, press } = {}, op) {
  if (key !== "presence") return "agent";
  return PRESSED.includes(KIND_OF[op]) && press !== "yes" ? "agent" : "person";
}

const STAND_IN = (id, entry) => ({ proof: "valid", sealed: "yes", key: entry.actor === "person" ? "presence" : "delegated", press: "yes" });

export function fold(entries, { base = null, facts = STAND_IN, order = before } = {}) {
  const known = new Map();
  const fact = (id, entry) => { if (!known.has(id)) known.set(id, facts(id, entry)); return known.get(id); };
  const actorOf = (id, entry) => actorFrom(fact(id, entry), entry.op?.kind);
  const baseHeads = base ? Object.keys(base.heads) : [];
  const below = new Set(baseHeads);
  const nodes = new Map();
  const held = [];
  const needsHistory = [];

  // 1. Which entries can be placed: every parent held (or a head of the checkpoint), one first entry, one space.
  let genesis = base ? base.state.space : null;
  if (!base) {
    const firsts = [...entries].filter(([, e]) => e.parents.length === 0 && e.op.kind === "create").map(([id]) => id).sort();
    genesis = firsts[0] ?? null;
  }
  const visiting = new Set();
  const dropped = [];
  let owner0 = base ? base.state.owner : null;
  // Admissions seen so far, by person: those under a checkpoint (every entry above it cites them) and those placed.
  const admitted = new Map();
  if (base) for (const [name, them] of Object.entries(base.state.authority)) if (them.admits.length) admitted.set(name, new Set(them.admits.map((a) => a.id)));
  const place = (id) => {
    if (nodes.has(id)) return nodes.get(id);
    if (below.has(id)) return { id, depth: base.heads[id], reach: new Set([id]), anc: null };
    const e = entries.get(id);
    if (!e || visiting.has(id) || dropped.includes(id)) return null;
    // An entry whose author's key has not arrived waits, and so does everything built on it.
    if (fact(id, e).proof === "unknown") return null;
    if (id !== genesis && (e.space !== genesis || e.parents.length === 0)) return null;
    visiting.add(id);
    let depth = 0;
    const anc = new Set();
    const reach = new Set();
    let whole = true;
    for (const parent of e.parents) {
      const p = place(parent);
      if (!p) { whole = false; break; }
      depth = Math.max(depth, p.depth);
      for (const h of p.reach) reach.add(h);
      if (p.anc) { anc.add(parent); for (const a of p.anc) anc.add(a); }
    }
    visiting.delete(id);
    if (!whole) return null;
    // A stranger's entry is not kept: its author is not the first author and no admission of them is among the
    // entries it cites. That depends only on what it cites, so every device drops the same entries.
    const first = id === genesis ? e.author : owner0;
    if (id === genesis) owner0 = e.author;
    const admittedBy = (admitId) => (below.size ? !nodes.has(admitId) || anc.has(admitId) : anc.has(admitId));
    const isMemberish = e.author === first || [...(admitted.get(e.author) ?? [])].some(admittedBy);
    if (!isMemberish) { dropped.push(id); return null; }
    const node = { id, entry: e, depth: depth + 1, anc, reach, actor: actorOf(id, e) };
    nodes.set(id, node);
    if (e.author === first && node.actor === "person" && e.op.kind === "admit" && typeof e.op.who === "string") (admitted.get(e.op.who) ?? admitted.set(e.op.who, new Set()).get(e.op.who)).add(id);
    return node;
  };
  for (const id of entries.keys()) if (!place(id) && !dropped.includes(id)) held.push(id);
  if (base) {
    const short = new Set([...nodes].filter(([, node]) => node.reach.size !== baseHeads.length).map(([id]) => id));
    // What is built on an entry that cannot be placed cannot be placed either.
    for (const [id, node] of nodes) if (!short.has(id) && [...short].some((s) => node.anc.has(s))) short.add(id);
    for (const id of short) { nodes.delete(id); needsHistory.push(id); }
  }

  const sorted = [...nodes.values()].sort(order);
  const state = base ? structuredClone(base.state) : emptyState(genesis);
  const applied = [];
  const skipped = new Map();
  // The heads: placed entries nothing placed cites, each with its depth. A checkpoint is taken at these.
  const cited = new Set();
  for (const node of nodes.values()) for (const parent of node.entry.parents) cited.add(parent);
  const heads = {};
  for (const id of baseHeads) if (!cited.has(id)) heads[id] = base.heads[id];
  for (const node of nodes.values()) if (!cited.has(node.id)) heads[node.id] = node.depth;
  let standingAt = () => null;
  const done = () => ({ state, applied, skipped, dropped: dropped.sort(), heads, standingAt, held: held.sort(), needsHistory: needsHistory.sort() });
  // No first entry placed yet (none held, or it waits for its author's key): nothing can be judged.
  if (!genesis || (!base && !nodes.has(genesis))) return done();

  // Whether X is among the entries E cites, directly or through others. Everything under a checkpoint is.
  const cites = (node, x) => (nodes.has(x) ? node.anc.has(x) : true);

  // 2. Admissions and removals first: they are the owner's own acts, and a removal decides the fate of entries
  //    that fall before it in the order as well as after.
  const owner = base ? state.owner : nodes.get(genesis).entry.author;
  state.owner = owner;
  const people = state.authority;
  const person = (name) => (people[name] ??= { admits: [], removes: [], lends: [] });
  const removals = new Map();   // removal address -> its node, for those above the checkpoint
  for (const node of sorted) {
    const { entry: e, id, depth } = node;
    if (e.author !== owner || node.actor !== "person") continue;
    if (e.op.kind === "admit" && typeof e.op.who === "string" && e.op.who !== owner) {
      person(e.op.who).admits.push({ id, depth, rights: RIGHTS.filter((r) => (e.op.rights ?? []).includes(r)) });
    } else if (e.op.kind === "remove" && typeof e.op.who === "string" && e.op.who !== owner) {
      const them = person(e.op.who);
      them.removes.push({ id, depth, seen: them.admits.filter((a) => cites(node, a.id)).map((a) => a.id) });
      removals.set(id, node);
    }
  }
  for (const them of Object.values(people)) { them.admits.sort(before); them.removes.sort(before); }

  // The standing of an entry's person, as far as that entry could know: an admission it cites still stands unless
  // a removal that had seen that admission had not seen this entry. Removal wins over what it did not see.
  const standing = (node, name) => {
    if (name === owner) return { standing: "member", rights: RIGHTS };
    const them = people[name];
    if (!them) return { standing: "stranger", rights: [] };
    let cited = false;
    let rights = null;
    for (const a of them.admits) {
      if (!cites(node, a.id)) continue;
      cited = true;
      const cut = them.removes.some((r) => r.seen.includes(a.id) && !(removals.has(r.id) && removals.get(r.id).anc.has(node.id)));
      if (!cut) rights = a.rights;
    }
    if (rights) return { standing: "member", rights };
    return { standing: cited ? "removed" : "stranger", rights: [] };
  };
  // The same question asked of what is held now, not of one entry: an admission stands unless any removal saw it.
  const standingNow = (name) => {
    if (name === owner) return { standing: "member", rights: RIGHTS };
    const them = people[name];
    if (!them || them.admits.length === 0) return { standing: "stranger", rights: [] };
    const live = them.admits.filter((a) => !them.removes.some((r) => r.seen.includes(a.id)));
    return live.length ? { standing: "member", rights: live.at(-1).rights } : { standing: "removed", rights: [] };
  };
  /** Whether `name` was a member, and with which rights, as far as the entry `id` could know; with no `id`, now. */
  standingAt = (name, id = null) => (id === null ? standingNow(name) : nodes.has(id) ? standing(nodes.get(id), name) : null);
  const lent = (node, name) => {
    const lends = people[name]?.lends ?? [];
    for (let i = lends.length - 1; i >= 0; i -= 1) if (cites(node, lends[i].id)) return lends[i].rights;
    return [];
  };

  // 3. Every entry in the log's order.
  for (const node of sorted) {
    const { entry: e, id } = node;
    if (id === genesis) { applied.push(id); continue; }
    const kind = KIND_OF[e.op.kind];
    if (!kind) { skipped.set(id, "unknown kind"); continue; }
    const actor = node.actor;
    const who = standing(node, e.author);
    const right = RIGHT_OF[kind];
    const isHost = kind === "drive" && actor === "person" && state.things[e.op.thing]?.host === e.author;
    const holds = who.rights.includes(right) || isHost;
    const lentIt = actor === "agent" && lent(node, e.author).includes(right);
    const named = kind === "answer" && state.proposals[e.op.proposal]?.to === e.author;
    const { proof, sealed } = fact(id, e);
    const verdict = decide({ label: "matches", proof, sealed, parents: "held", standing: who.standing, actor, kind, holds: holds ? "yes" : "no", lent: lentIt ? "yes" : "no", named: named ? "yes" : "no" });
    if (verdict.land !== "apply") { skipped.set(id, verdict.land === "skip" ? `may: ${who.standing}, ${actor}, ${kind}` : verdict.land); continue; }
    const party = actor === "agent" ? `${e.author}#agent` : e.author;
    const drives = (p) => { const [name, agent] = p.split("#"); const s2 = standing(node, name); return s2.rights.includes("drive") && (!agent || lent(node, name).includes("drive")); };
    const why = perform(state, { id, depth: node.depth, op: e.op, author: e.author, actor, party, drive: who.rights.includes("drive") && (actor === "person" || lentIt), host: isHost, drives });
    if (why) skipped.set(id, why); else applied.push(id);
  }
  return done();
}
