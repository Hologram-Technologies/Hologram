// Where the editor shows the two problems the pinned LexLean places elsewhere (agent-lexlean.mjs `placed`;
// docs/SELF-EDIT-STRESS.md): a name that is not bound, which LexLean puts on the first line of its declaration, and
// an import of a module the project does not have, which LexLean puts on the manifest's first line. Each is put where
// it is written, in the module the editor handed over, and only when it is found there.
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { placed } from "../agent-lexlean.mjs";

const REL = "ui/app/src/App.lex.tex";
const model = (await readFile(new URL("../../ui/app/src/App.lex.tex", import.meta.url), "utf8")).replace(/\r\n/g, "\n");
const lineOf = (text, part) => text.split("\n").findIndex((line) => line.includes(part)) + 1;

test("a name that is not bound is shown where it is used, not on its declaration's first line", () => {
  const text = model.replace("(deskWordAt request)", "(deskWordAt requestx)");
  const declared = lineOf(text, "name: dispatch,") - 1;
  const stated = { path: REL, code: "LLT4001", severity: "error", message: "phase link: unbound local `requestx`", line: declared, column: 1, endLine: declared, endColumn: 1, explanation: null };
  const shown = placed(stated, REL, text);
  const used = lineOf(text, "(deskWordAt requestx)");
  assert.equal(shown.line, used);
  assert.equal(shown.column, text.split("\n")[used - 1].indexOf("requestx") + 1);
  assert.equal(shown.endColumn - shown.column, "requestx".length);
  assert.equal(shown.placed, "shell");
  assert.deepEqual(shown.stated, { path: REL, line: declared, column: 1 }, "LexLean's own place is kept beside it");
  // A longer name that only contains it is not the one; a name not in the declaration leaves LexLean's place.
  assert.equal(placed({ ...stated, message: "phase link: unbound local `request`" }, REL, text.replace("[request : Bytes]", "[requests : Bytes]").replace("deskAnswer request 5", "deskAnswer requests 5").replace("(panelWordAt request)", "(panelWordAt requests)").replace("panelAnswer request 6", "panelAnswer requests 6").replace("(sideWordAt request)", "(sideWordAt requests)").replace("sideAnswer request 5", "sideAnswer requests 5").replace("(cardWordAt request)", "(cardWordAt requests)").replace("cardAnswer request 5", "cardAnswer requests 5").replace("(frameWordAt request)", "(frameWordAt requests)").replace("frameAnswer request 7", "frameAnswer requests 7").replace("(rulesWordAt request)", "(rulesWordAt requests)").replace("keptAnswer request 6", "keptAnswer requests 6").replace("(matchWordAt request)", "(matchWordAt requests)").replace("matchAnswer request 6", "matchAnswer requests 6").replace("(wakeWordAt request)", "(wakeWordAt requests)").replace("wakeAnswer request 5", "wakeAnswer requests 5").replace("(meansWordAt request)", "(meansWordAt requests)").replace("(dockWordAt request)", "(dockWordAt requests)").replace("(homeWordAt request)", "(homeWordAt requests)").replace("(roomsWordAt request)", "(roomsWordAt requests)").replace("(setWordAt request)", "(setWordAt requests)").replace("(fitWordAt request)", "(fitWordAt requests)").replace("fitAnswer request 4", "fitAnswer requests 4").replace("(keysWordAt request)", "(keysWordAt requests)").replace("keysAnswer request 5", "keysAnswer requests 5").replace("setAnswer request 4", "setAnswer requests 4").replace("roomsAnswer request 6", "roomsAnswer requests 6").replace("homeAnswer request 5", "homeAnswer requests 5").replace("dockAnswer request 5", "dockAnswer requests 5").replace("meansAnswer request 6", "meansAnswer requests 6")).placed, undefined);
  assert.deepEqual(placed({ ...stated, message: "phase link: unbound local `nowhere`" }, REL, text), { ...stated, message: "phase link: unbound local `nowhere`" });
  // Another file's diagnostic, and a check of a saved file whose text the editor did not hand over, are left alone.
  assert.deepEqual(placed({ ...stated, path: "ui/app/src/Other.lex.tex" }, REL, text), { ...stated, path: "ui/app/src/Other.lex.tex" });
  assert.deepEqual(placed(stated, REL, null), stated);
});

test("an import of a module the project does not have is shown on its own line, not in the manifest", () => {
  const imported = "Foundation.View.Text.V1.Modelx";
  const IMPORT = String.raw`\importmodule{`;
  const text = model.replace(`${IMPORT}Foundation.View.Text.V1.Model}`, `${IMPORT}${imported}}`);
  const stated = { path: "ui/app/lexlean.toml", code: "LLR3005", severity: "error", message: `\`App\` imports \`${imported}\`, which is not a project module`, line: 1, column: 1, endLine: 1, endColumn: 1, explanation: null };
  const shown = placed(stated, REL, text);
  assert.equal(shown.path, REL);
  assert.ok(text.includes(`${IMPORT}${imported}}`));
  assert.equal(shown.line, lineOf(text, `${IMPORT}${imported}}`));
  assert.equal(shown.column, IMPORT.length + 1);
  assert.equal(shown.endColumn - shown.column, imported.length);
  // Another module's import is not this file's to show.
  assert.deepEqual(placed({ ...stated, message: `\`Other\` imports \`${imported}\`, which is not a project module` }, REL, text), { ...stated, message: `\`Other\` imports \`${imported}\`, which is not a project module` });
});

test("every other diagnostic is LexLean's, as it was", () => {
  const d = { path: REL, code: "LLP2001", severity: "error", message: "expected a member name", line: 9, column: 18, endLine: 9, endColumn: 19, explanation: null };
  assert.deepEqual(placed(d, REL, model), d);
});
