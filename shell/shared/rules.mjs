// The space's four rule tables (may, land, seat, give), projected by LexLean from their canonical model and read by
// address. Nothing here decides: each answer is the projected code's, over the model's own numbering of each fact.
//
//   lexlean/space.lex.tex    the canonical model: the four tables and 28 theorems about them (MODEL is its BLAKE3)
//   lexlean/<CODE hex>.mjs   the projection of the four tables (LexLean 8cc842abbc, ts-std, no certificate)
//   lexlean/runtime.mjs      LexLean's ts-std runtime the projection runs on (RUNTIME_KAPPA names its source)
//
// The test holds both files to these labels, and the projection to the JSON tables in words.mjs on every request.
import { RUNTIME } from "./lexlean/runtime.mjs";
import { names, roots } from "./lexlean/756b2af0028335f35c52d68f5df863ac33f28b36ac9b12a5235345649454e5a9.mjs";

export const MODEL = "blake3:7d29646c8ef508da2bc2b85b4aa12d6b0b5b41f09dc5d6487bd1786503da3a12";
export const CODE = "blake3:756b2af0028335f35c52d68f5df863ac33f28b36ac9b12a5235345649454e5a9";

// The model's numbering of each fact's values, and of each table's answers.
export const CODES = Object.freeze({
  standing: ["stranger", "removed", "member"], actor: ["agent", "person"],
  kind: ["comment", "edit", "drive", "admit", "lend", "answer", "name", "spend"],
  holds: ["no", "yes"], lent: ["no", "yes"], named: ["no", "yes"],
  label: ["matches", "differs"], proof: ["none", "invalid", "unknown", "valid"], sealed: ["no", "yes"], parents: ["missing", "held"], may: ["apply", "refuse"],
  act: ["take", "release"], seat: ["free", "mine", "theirs"], drive: ["no", "yes"], host: ["no", "yes"],
  audience: ["members", "named", "others"], see: ["no", "yes"],
});
const ANSWERS = Object.freeze({ may: ["apply", "refuse"], land: ["apply", "hold", "skip", "drop"], seat: ["seated", "keep", "freed", "refuse"], give: ["give", "withhold"] });
const FIELDS = Object.freeze({
  may: ["standing", "actor", "kind", "holds", "lent", "named"],
  land: ["label", "proof", "sealed", "parents", "standing", "may"],
  seat: ["act", "seat", "drive", "host"],
  give: ["standing", "actor", "audience", "see"],
});

const fns = Object.fromEntries(Object.keys(FIELDS).map((t) => [t, roots[t](...names.map((n) => RUNTIME[n]))]));

/** Asks one table. A fact outside its values is refused here, never guessed: the model's numbering has no such value. */
export function ask(table, facts) {
  const args = FIELDS[table].map((field) => {
    const at = CODES[field].indexOf(facts[field]);
    if (at < 0) throw new TypeError(`${table}: ${field} is not one of ${CODES[field].join(", ")}`);
    return BigInt(at);
  });
  return ANSWERS[table][Number(fns[table](...args))];
}
export { FIELDS, ANSWERS };
