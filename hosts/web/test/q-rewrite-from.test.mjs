// q-rewrite-from.test.mjs: `rewriteFrom` (hosts/web/skill.mjs) makes one rewrite step from two texts of a module and the
// failed check's diagnostics. The texts are the vectors of test/holes: for each kind of mistake there are two
// modules whose names differ. The step made from one module must turn the other into its `after` text, in both
// directions; for the one kind where it does not (the title, whose own words are plain text, not declared names)
// the test asserts that it does not. Nothing here runs LexLean or a model.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { applies, checkSkill, rewriteFrom, rewriteText, stepsWith } from "../skill.mjs";

const dir = new URL("./holes/", import.meta.url), PATH = "app/src/App.lex.tex";
const V = readdirSync(dir).filter((n) => /^\d\d-[a-z]+-[12]\.json$/.test(n)).sort().map((n) => JSON.parse(readFileSync(new URL(n, dir), "utf8")));
const kinds = [...new Set(V.map((v) => v.kind))], inputOf = (skill) => stepsWith(skill, { path: PATH })[0].input;
const said = (v) => v.diagnostics.map((d) => `${d.code} ${d.message}`).join(" ");
const CARRY = { minus: true, constant: true, title: false, equals: true, measure: true, ctor: true, reserved: true, nil: true };

test("there are eight kinds, two modules each", () => { assert.deepEqual(kinds.sort(), Object.keys(CARRY).sort()); assert.equal(V.length, 16); });

for (const kind of Object.keys(CARRY)) test(`${kind}: the step made from one module ${CARRY[kind] ? "repairs" : "does not fit"} the other, both ways`, () => {
  const [a, b] = V.filter((v) => v.kind === kind);
  for (const [from, to] of [[a, b], [b, a]]) {
    const made = rewriteFrom(from);
    assert.equal(made.error, undefined, made.message);
    assert.deepEqual(checkSkill(made.skill), made.skill, "a skill checkSkill accepts unchanged");
    assert.equal(made.skill.steps.length, 1);
    assert.equal(rewriteText(inputOf(made.skill), from.before, from.diagnostics).content, from.after, "it repeats its own change exactly");
    assert.ok(made.skill.words.length >= 2 && applies(made.skill, said(from)) && applies(made.skill, said(to)), "its words fit both modules' diagnostics");
    const names = new Set([...from.before.matchAll(/name:\s*([A-Za-z_][A-Za-z0-9_']*)/g)].map((m) => m[1].toLowerCase()));
    assert.ok(made.skill.words.every((w) => !names.has(w)), "no word is a name from the module");
    const r = rewriteText(inputOf(made.skill), to.before, to.diagnostics);
    if (CARRY[kind]) assert.equal(r.content, to.after); else assert.equal(r.error, "rewrite.nomatch");
  }
});

test("the narrowest hole: a name the diagnostics quote binds from there, a name only in the new text from the declaration", () => {
  const of = (kind) => JSON.parse(rewriteFrom(V.find((v) => v.kind === kind)).skill.steps[0].input);
  assert.deepEqual(of("ctor").holes, { a: "diagnostic" }); assert.ok(of("ctor").at.a.includes("{{?a}}"));
  assert.deepEqual(of("nil").holes, { a: "declaration" }); assert.equal(of("nil").scope, "declaration");
  const m = of("measure"); assert.equal(m.holes[m.named], "diagnostic"); assert.ok(Object.values(m.holes).includes("declaration"));
  assert.deepEqual(of("equals").holes, { a: "token" });
});

test("refusals, each by name, none a best effort", () => {
  const v = V.find((x) => x.kind === "minus"), d = v.diagnostics;
  assert.equal(rewriteFrom({ before: v.before, after: v.before, diagnostics: d }).error, "rewrite.same");
  assert.equal(rewriteFrom({ before: v.before, after: v.after, diagnostics: [] }).error, "rewrite.diagnostic");
  assert.equal(rewriteFrom({ before: v.before, after: v.after, diagnostics: [{ code: "LLP2001", message: "`x`" }] }).error, "rewrite.words", "a code alone");
  assert.equal(rewriteFrom({ before: v.before + " ".repeat(4 * 1024 * 1024), after: v.after, diagnostics: d }).error, "rewrite.size");
  // Two separate places that one step cannot give.
  const lines = v.after.split("\n"), k = lines.findIndex((l) => l.includes("title{"));
  assert.ok(k >= 0); lines[k] = lines[k].replace(/title\{.*\}/, "title{Another title here}");
  assert.equal(rewriteFrom({ before: v.before, after: lines.join("\n"), diagnostics: d }).error, "rewrite.none");
  // A step longer than 400 characters.
  const long = v.after.replace(/\n$/, "") + "\n" + "x".repeat(500) + "\n";
  assert.equal(rewriteFrom({ before: v.before, after: long, diagnostics: d }).error, "rewrite.none");
});

test("a change inside a theorem makes no step", () => {
  // The vectors hold no theorem, so one is put into both texts here; only the text matters, nothing checks it.
  const v = V.find((x) => x.kind === "minus"), end = "end{semanticmodule}", at = (text) => text.lastIndexOf("\n", text.indexOf(end));
  const withTheorem = (text, statement) => `${text.slice(0, at(text))}\n\ntheorem{\n  name: capHolds,\n  statement: ${statement},\n  proof: rfl\n}${text.slice(at(text))}`;
  const before = withTheorem(v.before, "(queueCap = 42)"), same = withTheorem(v.after, "(queueCap = 42)");
  assert.ok(before.includes("\ntheorem{\n") && rewriteFrom({ before, after: same, diagnostics: v.diagnostics }).skill, "an untouched theorem is no obstacle");
  assert.equal(rewriteFrom({ before, after: withTheorem(v.after, "(queueCap = 41)"), diagnostics: v.diagnostics }).error, "rewrite.theorem", "a statement changed");
  assert.equal(rewriteFrom({ before, after: v.after, diagnostics: v.diagnostics }).error, "rewrite.theorem", "a theorem removed");
  const cut = before.indexOf("\n}\n"), open = before.slice(0, cut) + "\n" + before.slice(cut + 3);
  assert.equal(rewriteFrom({ before: open, after: same, diagnostics: v.diagnostics }).error, "rewrite.theorem", "a declaration with no end");
});

test("a step that would change more than the second text shows is not returned", () => {
  // The name stands several times in the module and the second text changes the first only: a step on the name alone
  // would change them all. What comes back repeats the change exactly, or nothing comes back.
  const v = V.find((x) => x.kind === "ctor"), name = /`([^`]+)`/.exec(v.diagnostics[0].message)[1];
  // Every use is given the same arguments, so nothing near one use tells it from the next.
  const before = v.before.split("\n").map((l) => { const k = l.indexOf(`(${name} `); return k < 0 ? l : l.slice(0, k) + l.slice(k).replace(/ \d+ \d+\)/g, " 2 4)"); }).join("\n");
  assert.ok(before.split(`(${name} 2 4)`).length > 3, "the name stands more than twice, alike");
  const after = before.replace(`(${name} `, () => `(ctor ${name} `), made = rewriteFrom({ before, after, diagnostics: v.diagnostics });
  if (made.error) assert.equal(made.error, "rewrite.none");
  else assert.equal(rewriteText(inputOf(made.skill), before, v.diagnostics).content, after);
});

test("two texts that differ far apart are refused before they are compared token by token", () => {
  // A change near the top and one near the bottom make the differing lines the whole module. Over 4000 tokens on a
  // side no table is made: the answer is rewrite.none, and it comes at once.
  const v = V.find((x) => x.kind === "minus"), endOf = (text) => text.lastIndexOf("\n", text.indexOf("end{semanticmodule}"));
  const filler = Array.from({ length: 3000 }, (_, k) => `definition{name: pad${k}, parameters: [], result: Nat, body: ${k}, executable: true}`).join("\n");
  const grow = (text, top, last, end = endOf(text)) => text.slice(0, end).replace("title{", `title{${top} `) + "\n" + filler + `\ndefinition{name: last, parameters: [], result: Nat, body: ${last}, executable: true}` + text.slice(end);
  const before = grow(v.before, "One", 1), after = grow(v.after, "Two", 2), t0 = Date.now();
  assert.ok(before.length > 200_000);
  assert.equal(rewriteFrom({ before, after, diagnostics: v.diagnostics }).error, "rewrite.none");
  assert.ok(Date.now() - t0 < 1000, "no table of that size was built");
});

test("a rename made from two texts is refused where the new name is already there", () => {
  const v = V.find((x) => x.kind === "reserved"), made = rewriteFrom(v), word = /`([^`]+)`/.exec(v.diagnostics[0].message)[1];
  const input = inputOf(made.skill); assert.equal(input.find, "{{?a}}");
  const taken = v.before.replace(`[${word} : `, () => `[used : Nat, ${word} : `);
  assert.notEqual(taken, v.before);
  assert.equal(rewriteText(input, taken, v.diagnostics).error, "rewrite.ambiguous");
  assert.equal(rewriteText(input, v.before.replace("title{", "title{misused "), v.diagnostics).error, undefined, "a longer name that holds it is another name");
});
