// Where the editor shows the two problems the pinned LexLean places elsewhere (agent-lexlean.mjs `placed`;
// docs/SELF-EDIT-STRESS.md): a name that is not bound, which LexLean puts on the first line of its declaration, and
// an import of a module the project does not have, which LexLean puts on the manifest's first line. Each is put where
// it is written, in the module the editor handed over, and only when it is found there.
import assert from "node:assert/strict";
import test from "node:test";
import { placed } from "../agent-lexlean.mjs";

const REL = "ui/app/src/App.lex.tex";
// The model is written here, so no change to a real one moves what is tested. The unbound name is in its second
// declaration and the missing import is its second import: a first line found by luck is not the right one.
const model = String.raw`\begin{lexlean}{App}
\useglossary{lexlean.std.bool@1.2.0}
\importmodule{Foundation.Bytes}
\importmodule{Foundation.View.Text.V1.Model}
\title{A model of this test's own}
\begin{semanticmodule}
definition{
  name: first,
  parameters: [request : Bytes],
  result: Bytes,
  body: request
}

definition{
  name: dispatch,
  parameters: [request : Bytes],
  result: Bytes,
  body: (first request)
}
\end{semanticmodule}
\end{lexlean}
`;
/** The model with one thing changed, which must be there exactly once: an edit that finds nothing tests nothing. */
const changed = (from, to) => {
  assert.equal(model.split(from).length, 2, `the model holds ${from} once`);
  return model.replace(from, to);
};
const lineOf = (text, part) => text.split("\n").findIndex((line) => line.includes(part)) + 1;

test("a name that is not bound is shown where it is used, not on its declaration's first line", () => {
  const text = changed("  body: (first request)\n", "  body: (first requestx)\n");
  const declared = lineOf(text, "  name: dispatch,") - 1;
  const stated = { path: REL, code: "LLT4001", severity: "error", message: "phase link: unbound local `requestx`", line: declared, column: 1, endLine: declared, endColumn: 1, explanation: null };
  const shown = placed(stated, REL, text);
  const used = lineOf(text, "body: (first requestx)");
  assert.equal(shown.line, used);
  assert.equal(shown.column, "  body: (first ".length + 1);
  assert.equal(shown.endColumn - shown.column, "requestx".length);
  assert.equal(shown.placed, "shell");
  assert.deepEqual(shown.stated, { path: REL, line: declared, column: 1 }, "LexLean's own place is kept beside it");
  // A longer name that only contains it is not the one; a name not in the declaration leaves LexLean's place.
  assert.equal(placed({ ...stated, message: "phase link: unbound local `request`" }, REL, text.replaceAll("[request : Bytes]", "[requests : Bytes]")).placed, undefined);
  assert.deepEqual(placed({ ...stated, message: "phase link: unbound local `nowhere`" }, REL, text), { ...stated, message: "phase link: unbound local `nowhere`" });
  // Another file's diagnostic, and a check of a saved file whose text the editor did not hand over, are left alone.
  assert.deepEqual(placed({ ...stated, path: "ui/app/src/Other.lex.tex" }, REL, text), { ...stated, path: "ui/app/src/Other.lex.tex" });
  assert.deepEqual(placed(stated, REL, null), stated);
});

test("an import of a module the project does not have is shown on its own line, not in the manifest", () => {
  const imported = "Foundation.View.Text.V1.Modelx";
  const IMPORT = String.raw`\importmodule{`;
  const text = changed(`${IMPORT}Foundation.View.Text.V1.Model}`, `${IMPORT}${imported}}`);
  const stated = { path: "ui/app/lexlean.toml", code: "LLR3005", severity: "error", message: `\`App\` imports \`${imported}\`, which is not a project module`, line: 1, column: 1, endLine: 1, endColumn: 1, explanation: null };
  const shown = placed(stated, REL, text);
  assert.equal(shown.path, REL);
  assert.ok(text.includes(`${IMPORT}${imported}}`));
  assert.equal(shown.line, lineOf(text, `${IMPORT}${imported}}`));
  assert.equal(shown.line, lineOf(text, IMPORT) + 1, "its own line, the second import, not the first");
  assert.equal(shown.column, IMPORT.length + 1);
  assert.equal(shown.endColumn - shown.column, imported.length);
  // Another module's import is not this file's to show.
  assert.deepEqual(placed({ ...stated, message: `\`Other\` imports \`${imported}\`, which is not a project module` }, REL, text), { ...stated, message: `\`Other\` imports \`${imported}\`, which is not a project module` });
});

test("every other diagnostic is LexLean's, as it was", () => {
  const d = { path: REL, code: "LLP2001", severity: "error", message: "expected a member name", line: 9, column: 18, endLine: 9, endColumn: 19, explanation: null };
  assert.deepEqual(placed(d, REL, model), d);
});
