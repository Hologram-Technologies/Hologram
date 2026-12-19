// Three draft words for a shared space, as rule tables in the repository's own form (holospace/kernel-spec/1,
// the shape of hosts/web/test/specs/*.json): the first rule that matches answers, otherwise `otherwise`.
//
// DRAFTS. They are not registered, carry no HK number and are not built into any kernel. Until the owner of the
// kernels derives them, `judge` below reads the table directly, so the fold has exactly one statement of each
// rule and no hand copy of it. When a kernel holds these words, `judge` is replaced by asking it.
//
//   may    whether a party's entry of a given kind counts, by the rights its person holds and lent
//   land   what is done with an arriving entry: dropped, held, kept but skipped, or applied
//   seat   who drives a thing that lives on one device
//
// After the kernels' owner reviewed the first drafts (2026-12-09): `land` was `apply`, a name the agent kernel
// already has (HK-29); every table's otherwise is its refusal, with the going case written as a rule; a stranger's
// entry is dropped, never kept; an entry whose author's key is not yet known waits; and no caller hands `land`
// the `may` word's answer: `decide` asks both.

const is = (field, value) => ({ field, op: "is", value });
import { ask } from "./rules.mjs";
const says = (when, then, lead = "when") => `${lead} ${when.map((c) => `${c.field} is ${c.value}`).join(" and ")} then ${then}`;
const rule = (id, when, then, why) => ({ id, when, then, why, says: says(when, then) });
const never = (id, when, then, why) => ({ id, kind: "never", when, then, why, says: says(when, then, "never when") });
const always = (id, when, then, why) => ({ id, kind: "always", when, then, why, says: says(when, then, "always when") });
const choice = (name, values, means) => ({ kind: "choice", name, values, means });
const word = (name, rest) => ({ schema: "holospace/kernel-spec/1", actors: [], limits: {}, meanings: {}, name: `holospace-${name}`, word: name, ...rest });

export const MAY = word("may", {
  title: "Whether a party's entry in a shared space counts (draft)",
  purpose: "decide, for every entry of a shared space, whether its author held the right that kind of entry needs",
  statement: "An entry counts only if its person is a member who was not removed and holds the right it needs; an agent's entry counts only if its person also lent it that right; and an agent never admits, lends, answers a proposal, names an object or spends",
  fields: [
    choice("standing", ["stranger", "removed", "member"], "the person the entry is written for, from the space's own entries alone (fold.mjs, `standing`): never admitted by an entry this one cites; removed by a removal that had seen their admission and had not seen this entry; otherwise a member. Unread, stranger"),
    choice("actor", ["agent", "person"], "computed from the key that signed, never from what the entry says of itself: person only when the signing session is a device of the person's own id that the id's log binds to a passkey; agent for a delegated key the account word (HK-94) bound, and for any key not shown to be a person's. That device record carries `presence` (agent-account.mjs, kindOf). It shows a passkey-bound device, not a press: so for admit, lend, answer, name and spend, person also needs the passkey's assertion over this very entry (a signed action with presence), and without it the entry is an agent's whatever device signed. A passkey does not show a human being"),
    choice("kind", ["comment", "edit", "drive", "admit", "lend", "answer", "name", "spend"], "what the entry does: a message or proposal; a change to shared records; taking a seat; admitting or removing a party; lending a right to one's own agent; accepting or declining a proposal; naming an object for the members to fetch; charging a budget another member offers"),
    choice("holds", ["no", "yes"], "whether the person holds the right this kind needs, computed here from the space's own entries. Unread, no"),
    choice("lent", ["no", "yes"], "whether the person lent that right to their agent in this space, by a lend entry this one cites, itself a pressed act of the person. Stand-in until the kernels' owner builds it: the lending is to hold only while the agent's delegation (hologram/delegate/1, shown in the space by its address) has not expired. No for a person's own act, where no rule reads it"),
    choice("named", ["no", "yes"], "for an answer, whether the author is the person the proposal names. No for every other kind, where no rule reads it"),
  ],
  outcomes: ["apply", "refuse"],
  rules: [
    rule("REQ-001", [is("standing", "stranger")], "refuse", "a party never admitted writes nothing"),
    rule("REQ-002", [is("standing", "removed")], "refuse", "a removed party's later entries do not count"),
    rule("REQ-003", [is("actor", "agent"), is("kind", "admit")], "refuse", "an agent never admits or removes anyone"),
    rule("REQ-004", [is("actor", "agent"), is("kind", "lend")], "refuse", "an agent never lends itself a right"),
    rule("REQ-005", [is("actor", "agent"), is("kind", "answer")], "refuse", "accepting or declining is the person's own act"),
    rule("REQ-006", [is("actor", "agent"), is("kind", "name")], "refuse", "an agent names nothing; it may propose"),
    rule("REQ-007", [is("actor", "agent"), is("kind", "spend")], "refuse", "an agent never spends a budget another member offers"),
    rule("REQ-008", [is("holds", "no")], "refuse", "the person does not hold the right this kind needs"),
    rule("REQ-009", [is("actor", "agent"), is("lent", "no")], "refuse", "the person did not lend this right to the agent"),
    rule("REQ-010", [is("kind", "answer"), is("named", "no")], "refuse", "only the person a proposal names answers it"),
    rule("REQ-011", [is("standing", "member")], "apply", "a member's entry within the rights they hold, or an agent's within what it was lent"),
  ],
  otherwise: "refuse",
  otherwiseWhy: "nothing counts that no rule lets through",
  properties: [
    never("INV-001", [is("standing", "stranger")], "apply", "no stranger's entry counts"),
    never("INV-002", [is("standing", "removed")], "apply", "no removed party's entry counts"),
    never("INV-003", [is("holds", "no")], "apply", "nobody acts beyond the rights they hold"),
    never("INV-004", [is("actor", "agent"), is("holds", "no")], "apply", "an agent never holds more than its person"),
    never("INV-005", [is("actor", "agent"), is("lent", "no")], "apply", "an agent holds only what it was lent"),
    never("INV-006", [is("actor", "agent"), is("kind", "admit")], "apply", "an agent admits nobody"),
    never("INV-007", [is("actor", "agent"), is("kind", "lend")], "apply", "an agent lends nothing"),
    never("INV-008", [is("actor", "agent"), is("kind", "answer")], "apply", "an agent answers no proposal"),
    never("INV-009", [is("actor", "agent"), is("kind", "spend")], "apply", "an agent spends no shared budget"),
    never("INV-010", [is("kind", "answer"), is("named", "no")], "apply", "nobody answers a proposal made to someone else"),
    never("INV-011", [is("actor", "agent"), is("kind", "name")], "apply", "an agent names no object"),
    always("INV-012", [is("standing", "member"), is("actor", "person"), is("holds", "yes"), is("kind", "edit")], "apply", "a member's own edit within their rights counts, whatever the unread labels say"),
    always("INV-013", [is("standing", "member"), is("actor", "agent"), is("holds", "yes"), is("lent", "yes"), is("kind", "edit")], "apply", "an agent's edit counts when its person holds and lent the right"),
  ],
});

export const LAND = word("land", {
  title: "What is done with an arriving entry of a shared space (draft)",
  purpose: "decide, for every entry that arrives or is folded, whether it is dropped, held, kept without effect, or applied",
  statement: "An entry is applied only if its bytes are its label, it is signed by a key known here, it was sealed on the way, every entry it cites is held, and its author held the right; one that is not its label, unsigned, unsealed or a stranger's is never kept; one whose author's key or parents have not arrived waits, within a bound",
  limits: { "held per author": 256, "held in all": 4096 },
  fields: [
    choice("label", ["differs", "matches"], "whether the bytes hash to the address they arrived under"),
    choice("proof", ["none", "invalid", "unknown", "valid"], "the entry's signature against the session it names: absent; does not check; the session or its id's log has not arrived here yet; checks"),
    choice("sealed", ["no", "yes"], "whether the entry arrived sealed to this party"),
    choice("parents", ["missing", "held"], "whether every entry it cites is held here"),
    choice("standing", ["stranger", "removed", "member"], "the may word's standing fact for this entry's person. Unread, stranger"),
    choice("may", ["refuse", "apply"], "the may word's answer for this entry, asked where it falls in the log by `decide`, never supplied by a caller"),
  ],
  outcomes: ["apply", "hold", "skip", "drop"],
  rules: [
    rule("REQ-001", [is("label", "differs")], "drop", "bytes that are not their label are not an entry"),
    rule("REQ-002", [is("proof", "invalid")], "drop", "a signature that does not check"),
    rule("REQ-003", [is("proof", "none")], "drop", "an unsigned entry"),
    rule("REQ-004", [is("sealed", "no")], "drop", "an entry that travelled unsealed"),
    rule("REQ-005", [is("proof", "unknown")], "hold", "it waits for its author's key, which an earlier entry brings"),
    rule("REQ-006", [is("parents", "missing")], "hold", "it waits for the entries it cites"),
    rule("REQ-007", [is("standing", "stranger")], "drop", "a stranger's entry is not kept, or anyone could fill every member's log"),
    rule("REQ-008", [is("may", "refuse")], "skip", "a member's or removed party's entry beyond their rights: kept, since others may cite it, and without effect"),
    rule("REQ-009", [is("may", "apply")], "apply", "its label, signed, sealed, its parents held and its author within their rights"),
  ],
  otherwise: "drop",
  otherwiseWhy: "nothing is kept that no rule lets through",
  properties: [
    never("INV-001", [is("label", "differs")], "apply", "no altered entry is applied"),
    never("INV-002", [is("label", "differs")], "skip", "no altered entry is kept"),
    never("INV-003", [is("label", "differs")], "hold", "no altered entry is held"),
    never("INV-004", [is("proof", "invalid")], "apply", "no entry with a bad signature is applied"),
    never("INV-005", [is("proof", "none")], "apply", "no unsigned entry is applied"),
    never("INV-006", [is("sealed", "no")], "apply", "nothing that travelled unsealed is applied"),
    never("INV-007", [is("parents", "missing")], "apply", "nothing is applied before what it cites"),
    never("INV-008", [is("may", "refuse")], "apply", "nothing beyond its author's rights is applied"),
    never("INV-009", [is("proof", "unknown")], "apply", "nothing is applied before its author's key is known"),
    never("INV-010", [is("proof", "unknown")], "skip", "nothing is kept as settled before its author's key is known"),
    never("INV-011", [is("standing", "stranger"), is("parents", "held"), is("proof", "valid")], "skip", "a stranger's entry is never kept"),
    never("INV-012", [is("standing", "stranger")], "apply", "a stranger's entry is never applied"),
    always("INV-013", [is("label", "matches"), is("proof", "valid"), is("sealed", "yes"), is("parents", "held"), is("standing", "member"), is("may", "apply")], "apply", "a whole, signed, sealed, rightful entry is applied"),
    always("INV-014", [is("label", "matches"), is("proof", "unknown"), is("sealed", "yes")], "hold", "an entry that came before its author's key is not lost"),
  ],
});

export const SEAT = word("seat", {
  title: "Who drives a thing that lives on one device (draft)",
  purpose: "decide, for every take and release of the driver's seat of a hosted thing, what becomes of the seat",
  statement: "One party drives at a time; a seat is taken only when free, or by the host; only its holder or the host frees it; and a party with neither the right to drive nor the host's standing changes nothing",
  fields: [
    choice("act", ["take", "release"], "what is asked"),
    choice("seat", ["free", "mine", "theirs"], "who holds the seat where this entry falls in the log, seen from its author; free once its holder was removed or no longer holds the right to drive"),
    choice("drive", ["no", "yes"], "whether the author holds the right to drive, as the may word answered. A seat is the input channel only: what an agent then does on the host's machine is judged there by the tool word"),
    choice("host", ["no", "yes"], "whether the author is the person whose device the thing lives on, by their own act"),
  ],
  outcomes: ["seated", "freed", "keep", "refuse"],
  rules: [
    rule("REQ-001", [is("drive", "no"), is("host", "no")], "refuse", "neither a driver nor the host"),
    rule("REQ-002", [is("act", "take"), is("seat", "free")], "seated", "a free seat is taken"),
    rule("REQ-003", [is("act", "take"), is("seat", "mine")], "keep", "already seated"),
    rule("REQ-004", [is("act", "take"), is("host", "yes")], "seated", "the host takes the seat back"),
    rule("REQ-005", [is("act", "take")], "refuse", "someone else is driving"),
    rule("REQ-006", [is("act", "release"), is("seat", "mine")], "freed", "the holder leaves the seat"),
    rule("REQ-007", [is("act", "release"), is("seat", "free")], "keep", "nothing to release"),
    rule("REQ-008", [is("act", "release"), is("host", "yes")], "freed", "the host frees the seat"),
  ],
  otherwise: "refuse",
  otherwiseWhy: "releasing a seat someone else holds",
  properties: [
    never("INV-001", [is("drive", "no"), is("host", "no")], "seated", "nobody without the right takes a seat"),
    never("INV-002", [is("drive", "no"), is("host", "no")], "freed", "nobody without the right frees a seat"),
    never("INV-003", [is("seat", "theirs"), is("host", "no")], "seated", "a held seat is never taken by another, so one party drives at a time"),
    never("INV-004", [is("seat", "theirs"), is("host", "no")], "freed", "only the holder or the host frees a seat"),
    always("INV-005", [is("act", "take"), is("seat", "free"), is("drive", "yes")], "seated", "a driver takes a free seat"),
    always("INV-006", [is("act", "take"), is("host", "yes")], "seated", "the host can always drive: seated, or keeps the seat"),
  ],
});
// INV-006 of seat reads "seated" for a host who already holds the seat too; REQ-003 answers "keep" there, so it is
// stated over the two outcomes that leave the host driving. `holds` below takes that list.
SEAT.properties[5].thenAny = ["seated", "keep"];

export const WORDS = Object.freeze({ may: MAY, land: LAND, seat: SEAT });

const matches = (when, facts) => when.every((c) => facts[c.field] === c.value);

/** The table's answer for `facts` (one value per field). A fact the table does not know is a refusal to answer. */
export function judge(spec, facts) {
  for (const field of spec.fields) if (!field.values.includes(facts[field.name])) throw new TypeError(`${spec.word}: ${field.name} is not one of ${field.values.join(", ")}`);
  for (const r of spec.rules) if (matches(r.when, facts)) return r.then;
  return spec.otherwise;
}

/** Every request a table can be asked: the product of its fields' values. */
export function* requests(spec) {
  const walk = function* (at, facts) {
    if (at === spec.fields.length) { yield { ...facts }; return; }
    const field = spec.fields[at];
    for (const value of field.values) yield* walk(at + 1, { ...facts, [field.name]: value });
  };
  yield* walk(0, {});
}

/** The properties of `spec` that some request breaks, each with the first request that breaks it. Empty when all hold. */
export function broken(spec, answer = (facts) => judge(spec, facts)) {
  const out = [];
  for (const p of spec.properties) {
    for (const facts of requests(spec)) {
      if (!matches(p.when, facts)) continue;
      const got = answer(facts);
      const wanted = p.thenAny ?? [p.then];
      const bad = p.kind === "never" ? wanted.includes(got) : !wanted.includes(got);
      if (bad) { out.push({ id: p.id, says: p.says, facts, got }); break; }
    }
  }
  return out;
}

/**
 * The one way an entry is judged: the labels, computed by the caller from the log and the signing key, go to `may`,
 * and its answer goes to `land`. There is no argument for `may`'s answer.
 */
export function decide({ label, proof, sealed, parents, standing = "stranger", actor = "agent", kind, holds = "no", lent = "no", named = "no" }) {
  // Before an entry can be placed its kind is not asked: it is dropped or held on label, proof, seal and parents.
  // Answered by the code LexLean projected from the canonical model (rules.mjs); the tables above are its spec.
  const may = kind === undefined ? "refuse" : ask("may", { standing, actor, kind, holds, lent, named });
  return { may, land: ask("land", { label, proof, sealed, parents, standing, may }) };
}
