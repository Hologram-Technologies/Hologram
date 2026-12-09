// A rewrite step with holes (skill.mjs: checkRewrite, rewriteText), held to vectors in test/holes/: one JSON file per
// case, { kind, note, skill, before, diagnostics, after | refuse, when }. A literal find repairs the same text written
// again; a hole, {{?name}}, lets the repair carry to a module where the names differ. Eight kinds of mistake, two
// modules each, then what is refused when a skill is written, what is refused when it runs, and three edges. Nothing
// here runs LexLean or a model: the `after` texts were checked once by LexLean when the vectors were made.
import assert from "node:assert/strict";
import test from "node:test";
import { readdirSync, readFileSync } from "node:fs";
import { applies, checkRewrite, checkSkill, readSkill, rewriteText, stepsWith, writeSkill } from "../skill.mjs";

const dir = new URL("./holes/", import.meta.url);
const vectors = readdirSync(dir).filter((name) => name.endsWith(".json")).sort().map((name) => ({ name, ...JSON.parse(readFileSync(new URL(name, dir), "utf8")) }));
const PATH = "app/src/Model.lex.tex";
const inputOf = (skill) => stepsWith(skill, { path: PATH })[0].input;
const said = (diagnostics) => diagnostics.map((d) => `${d.code} ${d.message}`).join(" ");

test("the vectors are all here: eight kinds twice, refusals when written and when run, and the edges", () => {
  assert.equal(vectors.length, 31);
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
