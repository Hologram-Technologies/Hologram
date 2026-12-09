// A rewrite step with holes (skill.mjs: checkRewrite, rewriteText), held to vectors in test/holes/: one JSON file per
// case, { kind, note, skill, before, diagnostics, after | refuse, when }. A literal find repairs the same text written
// again; a hole, {{?name}}, lets the repair carry to a module where the names differ. Eight kinds of mistake, two
// modules each, then what is refused when a skill is written, what is refused when it runs, and three edges. Nothing
// here runs LexLean or a model. The diagnostics are in the shape the pinned LexLean reports them: LLT4001 with no
// declaration named in its message and placed at the module's first declaration, wherever the mistake is; so a rewrite
// never takes a declaration from that code's line. The `after` texts were checked by a LexLean check-only build when
// the vectors were made; the seam's own test holds them to the pinned one.
import assert from "node:assert/strict";
import test from "node:test";
import { readdirSync, readFileSync } from "node:fs";
import { applies, checkRewrite, checkSkill, declarationAt, declarationNamed, readSkill, rewriteText, stepsWith, writeSkill } from "../skill.mjs";

const dir = new URL("./holes/", import.meta.url);
const vectors = readdirSync(dir).filter((name) => name.endsWith(".json")).sort().map((name) => ({ name, ...JSON.parse(readFileSync(new URL(name, dir), "utf8")) }));
const PATH = "app/src/App.lex.tex";
const inputOf = (skill) => stepsWith(skill, { path: PATH })[0].input;
const said = (diagnostics) => diagnostics.map((d) => `${d.code} ${d.message}`).join(" ");

test("the vectors are all here: eight kinds twice, refusals when written and when run, and the edges", () => {
  assert.equal(vectors.length, 35);
  const repaired = vectors.filter((v) => /^\d\d-[a-z]+-[12]\.json$/.test(v.name));
  assert.deepEqual([...new Set(repaired.map((v) => v.kind))].sort(), ["constant", "ctor", "equals", "measure", "minus", "nil", "reserved", "title"]);
  assert.equal(repaired.length, 16);
});

for (const v of vectors) {
  test(`${v.name}: ${v.note.slice(0, 90)}`, () => {
    if (v.when === "written") {
      assert.equal(checkRewrite(JSON.parse(v.skill.steps[0].input.replace("{{path}}", PATH))).error, v.refuse);
      assert.throws(() => checkSkill(v.skill), { code: v.refuse }, "a skill with such a step is refused when it is written");
      return;
    }
    // The skill is one the writer writes and reads back, and its words are in the diagnostics it is tried at.
    assert.deepEqual(readSkill(writeSkill(v.skill)), checkSkill(v.skill));
    const made = rewriteText(inputOf(v.skill), v.before, v.diagnostics);
    if (v.refuse) { assert.equal(made.error, v.refuse, made.message); assert.equal("content" in made, false, "nothing to write"); return; }
    assert.equal(made.error, undefined, made.message);
    assert.equal(made.content, v.after);
    if (v.diagnostics.length) assert.equal(applies(v.skill, said(v.diagnostics)), true, "the skill's words are all in the diagnostics");
  });
}

test("a find with no hole is as it was: every occurrence, and nothing when the text is absent", () => {
  const input = { path: PATH, find: "aa", replace: "b" };
  assert.equal(rewriteText(input, "aa x aa", []).content, "b x b");
  assert.equal(rewriteText(input, "xyz", []).error, "rewrite.nomatch");
  assert.equal(rewriteText({ path: PATH, find: "a.c", replace: "d" }, "abc a.c", []).content, "abc d", "the text is literal, not a pattern");
  assert.equal(rewriteText({ path: PATH, find: "x", replace: "$&$1" }, "x", []).content, "$&$1", "the replacement is literal too");
});

test("two kinds the words cannot tell apart: the wrong skill's text is not the sound module, the right one's is", () => {
  const pair = vectors.find((v) => v.name.endsWith("edge-two-kinds-same-words.json")), right = vectors.find((v) => v.name.endsWith("-measure-1.json"));
  assert.equal(applies(pair.skill, said(pair.diagnostics)), true);
  assert.equal(applies(right.skill, said(pair.diagnostics)), true, "both skills fit the same diagnostics");
  assert.equal(pair.afterChecks, false, "LexLean refused the wrong skill's rewrite when the vector was made");
  assert.notEqual(rewriteText(inputOf(pair.skill), right.before, right.diagnostics).content, right.after);
  assert.equal(rewriteText(inputOf(right.skill), right.before, right.diagnostics).content, right.after);
});

test("a declaration is found by a placed line or by its name, and by nothing else", () => {
  const text = ["head", "definition{name: one, parameters: [], result: Nat, body: 0}", "", "definition{", "  name: two,", "  body: 1", "}", "widget{", "  name: three", "}", ""].join("\n");
  const of = (span) => span && text.slice(...span);
  assert.equal(of(declarationAt(text, 2)), "definition{name: one, parameters: [], result: Nat, body: 0}", "a declaration on one line");
  assert.equal(of(declarationAt(text, 6)), "definition{\n  name: two,\n  body: 1\n}");
  assert.equal(of(declarationAt(text, 9)), "widget{\n  name: three\n}", "a kind of declaration this file does not know is still its own");
  assert.equal(declarationAt(text, 1), null, "a line outside every declaration");
  assert.equal(declarationAt(text, 3), null);
  assert.equal(of(declarationNamed(text, "two")), "definition{\n  name: two,\n  body: 1\n}");
  assert.equal(declarationNamed(text, "nine"), null);
  assert.equal(declarationNamed(text + text, "two"), null, "two of that name: none");
  const open = text.replace("  body: 1\n}", "  body: 1");
  assert.equal(declarationAt(open, 2), null, "one declaration has no end, so none is told apart");
  assert.equal(declarationNamed(open, "three"), null);
});

test("a line is taken only from a code LexLean places: the same line under LLT4001 names no declaration", () => {
  const v = vectors.find((x) => x.name.endsWith("-nil-1.json"));
  assert.equal(rewriteText(inputOf(v.skill), v.before, v.diagnostics).content, v.after, "placed by LLP2001's line");
  const unplaced = v.diagnostics.map((d) => ({ ...d, code: "LLT4001" }));
  assert.equal(rewriteText(inputOf(v.skill), v.before, unplaced).error, "rewrite.nomatch");
  const none = v.diagnostics.map((d) => ({ code: d.code, message: d.message }));
  assert.equal(rewriteText(inputOf(v.skill), v.before, [...none, ...v.diagnostics]).content, v.after, "the first diagnostic that has a line, not the first in the list");
  assert.equal(rewriteText(inputOf(v.skill), v.before, none).error, "rewrite.nomatch", "no diagnostic has a line");
});
