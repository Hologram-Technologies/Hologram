// A word's rule table, read from the LexLean model, which is its only source: the fields and their values, the
// outcomes, the rules in order, the default, and the guarantees Lean proves. It reads; it decides nothing.
//
//   import { table } from "../tools/model/words.mjs"; const spec = await table("hubCount");
import { readFile } from "node:fs/promises";

const HUB = new URL("../../../../model/network/hub/app/src/Hub/", import.meta.url);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const text = (hex) => Buffer.from(hex, "hex").toString("utf8");

function refuse(code, message) {
  throw Object.assign(new Error(message), { code });
}

// The body of the definition or theorem named `name`, up to the end of its line.
function body(source, name, key = "body") {
  const at = source.indexOf(`  name: ${name},\n`);
  if (at < 0) refuse("model.missing", `the model has no ${name}`);
  const line = source.slice(at).split("\n").find((l) => l.startsWith(`  ${key}: `));
  if (!line) refuse("model.shape", `${name} has no ${key}`);
  return line.slice(key.length + 4).replace(/,$/, "");
}

// The conditions `((project request f) =? (C))` in a conjunction, as constant names in order.
const tests = (expr) => [...expr.matchAll(/\(\(project request (\w+)\) =\? \((?:[\w.]+::)?(\w+)\)\)/g)].map((m) => [m[1], m[2]]);

export async function table(word) {
  const module = `Holospace${cap(word)}`;
  const model = await readFile(new URL(`${module}.lex.tex`, HUB), "utf8");
  const proofs = await readFile(new URL(`${module}Proofs.lex.tex`, HUB), "utf8");
  const request = `${cap(word)}Request`;
  const struct = model.slice(model.indexOf(`  name: ${request},\n`));
  const names = [...struct.slice(0, struct.indexOf("\n}")).matchAll(/\{name: (\w+), type: Nat\}/g)].map((m) => m[1]);
  if (names.length === 0) refuse("model.shape", `${word} has no request fields`);

  // A constant's name to its field and value; the value's text is what the word's parser matches.
  const meaning = new Map();
  const fields = names.map((name) => {
    const parse = body(model, `${word}Parse${cap(name)}`);
    const values = [...parse.matchAll(/\(prim equal value 0x([0-9a-f]+) : Bool\) then \(ctor Option\.some \[Nat\] \((\w+)\)\)/g)]
      .map((m) => { meaning.set(m[2], { field: name, value: text(m[1]) }); return text(m[1]); });
    return { name, values };
  });
  const answers = new Map();
  for (const m of body(model, `${word}EncodeAnswer`).matchAll(/\(code =\? \((\w+)\)\) then 0x([0-9a-f]+)/g)) answers.set(m[1], text(m[2]));
  const outcome = (c) => answers.get(c) ?? refuse("model.shape", `${word} answers ${c}, which it does not encode`);
  const when = (expr) => tests(expr).map(([f, c]) => {
    const v = meaning.get(c);
    if (!v || v.field !== f) refuse("model.shape", `${word} tests ${f} against ${c}`);
    return v;
  });

  const judge = body(model, `${word}Judge`);
  const steps = [...judge.matchAll(/\(if \(\w+Rule(\d+) request\) then \((\w+)\) else /g)];
  const rules = steps.map((m, i) => {
    if (Number(m[1]) !== i + 1) refuse("model.shape", `${word}'s judge takes rule ${m[1]} at place ${i + 1}`);
    return { when: when(body(model, `${word}Rule${m[1]}`)), then: outcome(m[2]) };
  });
  const last = /else \((\w+)\)\)*$/.exec(judge);
  if (!last) refuse("model.shape", `${word}'s judge has no default`);

  const properties = [...proofs.matchAll(/  name: (\w+)BreaksInv(\d+),\n/g)].map((m) => {
    const expr = body(proofs, `${m[1]}BreaksInv${m[2]}`);
    const judged = [...expr.matchAll(/Judge request\) =\? \((?:[\w.]+::)?(\w+)\)/g)].pop();
    if (!judged) refuse("model.shape", `${word} guarantee ${m[2]} names no answer`);
    const kind = /&& \(not \(\((?:[\w.]+::)?\w+Judge request\)/.test(expr) ? "always" : "never";
    return { id: `INV-${m[2]}`, kind, when: when(expr), then: outcome(judged[1]) };
  });
  return { word, fields, outcomes: [...answers.values()], rules, otherwise: outcome(last[1]), properties };
}
