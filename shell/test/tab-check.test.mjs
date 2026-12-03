// Tab in a LexLean module (docs/HOLO-BUILD-PLAN.md, step 1.10): a suggestion is put to LexLean, laid over the text as
// the editor has it, before it is shown. It is shown when LexLean accepts the file with it, or when it adds no error
// to a file LexLean already refuses; it is dropped when it adds one. Any other file is not judged. Through
// ide-bridge.mjs's answer(), as the editor's extension reaches it, with the holospace's kernels.
import assert from "node:assert/strict";
import test from "node:test";
import { answer } from "../ide-bridge.mjs";
import { kernels } from "./helpers.mjs";

/** An agent whose suggestion is given, and a LexLean that counts one error for every "BAD" in the text. */
function agent({ suggestion = "", edit = null, check = true } = {}) {
  const asked = [];
  const ai = {
    complete: async () => suggestion,
    next: async () => edit,
    asked,
  };
  if (check) ai.check = async ({ path, text }) => {
    asked.push({ path, text });
    const errors = text.split("BAD").length - 1;
    return { checked: true, ok: errors === 0, modules: [], diagnostics: Array.from({ length: errors }, () => ({ severity: "error", code: "LLP2003" })) };
  };
  return ai;
}
const ask = (ai, call, args) => answer({ kernels, walled: true, space: {}, build: {}, ai, notify: () => {} }, call, [args]);
const MODEL = "app/src/App.lex.tex";

test("a completion LexLean accepts with the file is shown, after one check of the file with it laid in", async () => {
  const ai = agent({ suggestion: "good" });
  assert.equal(await ask(ai, "ai.complete", { path: MODEL, prefix: "a ", suffix: " z", text: "a  z", offset: 2 }), "good");
  assert.deepEqual(ai.asked, [{ path: MODEL, text: "a good z" }]);
});

test("a completion that adds an error LexLean did not report before is dropped", async () => {
  const ai = agent({ suggestion: "BAD" });
  assert.equal(await ask(ai, "ai.complete", { path: MODEL, prefix: "a ", suffix: " z", text: "a  z", offset: 2 }), "");
  assert.deepEqual(ai.asked.map((x) => x.text), ["a BAD z", "a  z"], "the file with it, then the file without it");
});

test("in a module LexLean already refuses, a completion that adds no error is shown, and one that adds another is dropped", async () => {
  const fine = agent({ suggestion: "good" });
  assert.equal(await ask(fine, "ai.complete", { path: MODEL, prefix: "BAD ", suffix: "", text: "BAD ", offset: 4 }), "good");
  const worse = agent({ suggestion: "BAD" });
  assert.equal(await ask(worse, "ai.complete", { path: MODEL, prefix: "BAD ", suffix: "", text: "BAD ", offset: 4 }), "");
  const mends = agent({ suggestion: "" });
  assert.equal(await ask(mends, "ai.complete", { path: MODEL, prefix: "", suffix: "", text: "BAD", offset: 0 }), "", "no suggestion, nothing asked");
  assert.deepEqual(mends.asked, []);
});

test("a file that is not a LexLean module, a holospace with no LexLean, and a completion sent without the text are not judged", async () => {
  const other = agent({ suggestion: "BAD" });
  assert.equal(await ask(other, "ai.complete", { path: "app/view/main.js", prefix: "", suffix: "", text: "", offset: 0 }), "BAD");
  assert.deepEqual(other.asked, []);
  const none = agent({ suggestion: "BAD", check: false });
  assert.equal(await ask(none, "ai.complete", { path: MODEL, prefix: "", suffix: "", text: "", offset: 0 }), "BAD");
  const old = agent({ suggestion: "BAD" });
  assert.equal(await ask(old, "ai.complete", { path: MODEL, prefix: "", suffix: "" }), "BAD", "an editor that sends no text gets what it got before");
  assert.deepEqual(old.asked, []);
  const outside = agent({ suggestion: "BAD" });
  assert.equal(await ask(outside, "ai.complete", { path: MODEL, prefix: "", suffix: "", text: "abc", offset: 9 }), "BAD", "an offset outside the text is not used");
});

test("Tab's next edit is laid over the text at its line and put to LexLean the same way", async () => {
  const text = "line one\nline two\nline three\n";
  const good = agent({ edit: { line: 2, old: "two", new: "2" } });
  assert.deepEqual(await ask(good, "ai.next", { path: MODEL, text, cursor: { line: 1, character: 0 } }), { line: 2, old: "two", new: "2" });
  assert.deepEqual(good.asked.map((x) => x.text), ["line one\nline 2\nline three\n"]);
  const bad = agent({ edit: { line: 3, old: "three", new: "BAD" } });
  assert.equal(await ask(bad, "ai.next", { path: MODEL, text, cursor: { line: 1, character: 0 } }), null);
  assert.equal(bad.asked[0].text, "line one\nline two\nline BAD\n");
  // An edit whose text is not at or after its line cannot be laid in; it is left as it was (the session already drops
  // an edit that names text not in the file).
  const lost = agent({ edit: { line: 3, old: "one", new: "BAD" } });
  assert.deepEqual(await ask(lost, "ai.next", { path: MODEL, text, cursor: { line: 1, character: 0 } }), { line: 3, old: "one", new: "BAD" });
  assert.deepEqual(lost.asked, []);
  const none = agent({ edit: null });
  assert.equal(await ask(none, "ai.next", { path: MODEL, text, cursor: { line: 1, character: 0 } }), null);
});
