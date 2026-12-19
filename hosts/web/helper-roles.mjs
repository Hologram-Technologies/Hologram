// The roles Q may start helpers in (docs/Q-HARNESS.md, feature 3), read from Hologram's model,
// model/foundation/interface/app/src/HelperRoles.lex.tex, where Lean's kernel proves that none reaches the network. Each role is a record:
// its name, its class (0 reads, 1 writes the workspace), the model it prefers (fast or strong), the tools it may call
// and what it is for. The module is read in its one form and nothing else: the records it lists are the roles.

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const STRING = String.raw`"(?:[^"\\]|\\.)*"`;
const RECORD = new RegExp(String.raw`\(record HelperRole \{name := (${STRING}), effect := ([01]), model := (${STRING}), tools := (${STRING}), about := (${STRING})\}\)`, "g");
const unliteral = (s) => s.slice(1, -1).replace(/\\(["\\n])/g, (_, c) => (c === "n" ? "\n" : c));

/** True when `text` is the roles module (by its definition). */
export const isRoles = (text) => /\n  name: roles,\n  parameters: \[\],\n  result: \(List HelperRole\),\n/.test(String(text ?? "").replace(/\r\n/g, "\n"));

/** The roles: [{ name, effect: "read" | "write", model: "fast" | "strong", tools: [names], about }]. */
export function readRoles(text) {
  const src = String(text ?? "").replace(/\r\n/g, "\n");
  const body = /\n  name: roles,\n  parameters: \[\],\n  result: \(List HelperRole\),\n  body: ([^\n]*)\n/.exec(src)?.[1] ?? refuse("roles.form", "no roles in the module");
  const found = [...body.matchAll(RECORD)];
  // The body is the records and nothing else: cons each, nil at the end.
  if (found.reduceRight((rest, m) => `(cons ${m[0]} ${rest})`, "(nil HelperRole)") !== body) refuse("roles.form", "the roles are not in the writer's form");
  return found.map((m) => ({ name: unliteral(m[1]), effect: m[2] === "0" ? "read" : "write", model: unliteral(m[3]), tools: unliteral(m[4]).split(" ").filter(Boolean), about: unliteral(m[5]) }));
}
