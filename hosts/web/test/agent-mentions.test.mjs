// Cursor's @ context (docs/CURSOR-PARITY.md 1.4): every mention becomes items the context word decides one by one, so a
// folder, a symbol, the agent's changes or a line range never carries an ignored or secret-bearing file.
import assert from "node:assert/strict";
import test from "node:test";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { openBranch } from "../agent-branch.mjs";
import { buildPack } from "../agent-context.mjs";
import { findSymbol, resolveMentions } from "../agent-mentions.mjs";
import { answer, terminals } from "../ide-bridge.mjs";
import { kernels } from "./helpers.mjs";

async function world() {
  const live = createVfs();
  const w = (p, t) => { live.fs.mkdir(`/workspace/${p}`.replace(/\/[^/]*$/, ""), { recursive: true }); live.fs.writeFile(`/workspace/${p}`, t); };
  w(".gitignore", "build/\n");
  // The person's manifest: a Prism project, where an agent writes LexLean modules and nothing else (HK-71).
  w("prism.toml", "[app]\nname = \"game\"\n");
  w("src/board.js", "import x from \"y\";\n\nexport function legalMove(board, at) {\n  return board[at] === null;\n}\n\nconst other = 1;\n");
  w("src/.env", "TOKEN=sk-live-do-not-send\n");
  w("src/id_rsa", "-----BEGIN KEY-----\n");
  w("src/rules.py", "class Board:\n    pass\n\ndef legalMove(b):\n    return True\n");
  w("build/out.js", "export function legalMove() { return 'from an ignored folder'; }\n");
  w("app/Game.lex.tex", "\\begin{semanticmodule}\ndefinition{name: legalMove, parameters: [], result: Nat, body: 0}\n\ndefinition{name: other, parameters: [], result: Nat, body: 1}\n");
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "m1" });
  return { live, branch, store };
}
const packOf = async (branch, mentions) => buildPack({ kernels, fs: branch.vfs.fs, items: resolveMentions(mentions, { branch }).items });

test("@folder carries its plain files; the .env and the key in it are refused by the context word", async () => {
  const { branch } = await world();
  const p = await packOf(branch, [{ folder: "src" }]);
  assert.deepEqual(p.pack.items.map((i) => i.name), ["src/board.js", "src/rules.py"]);
  assert.deepEqual(p.pack.refused.map((r) => r.name).sort(), ["src/.env", "src/id_rsa"]);
  assert.ok(!p.text.includes("sk-live"));
  const outside = await packOf(branch, [{ folder: "../etc" }]);
  assert.equal(outside.pack.items.length, 0);
});

test("@code finds a symbol's definition in JS, Python and LexLean, never in an ignored file", async () => {
  const { branch } = await world();
  assert.deepEqual(findSymbol(branch.vfs, "legalMove"), [
    { path: "app/Game.lex.tex", lines: [2, 2] },
    { path: "src/board.js", lines: [3, 5] },
    { path: "src/rules.py", lines: [4, 5] },
  ]);
  assert.deepEqual(findSymbol(branch.vfs, "a.b"), [], "not a name: nothing searched");
  const p = await packOf(branch, [{ code: "legalMove" }]);
  assert.deepEqual(p.pack.items.map((i) => i.name), ["app/Game.lex.tex:2-2", "src/board.js:3-5", "src/rules.py:4-5"]);
  assert.ok(p.text.includes("return board[at] === null;") && !p.text.includes("import x") && !p.text.includes("ignored folder"));
});

test("a line range carries only those lines; the facts are the whole file's", async () => {
  const { branch } = await world();
  const p = await packOf(branch, [{ file: "src/board.js", lines: [3, 4] }, { file: "src/.env", lines: [1, 1] }]);
  assert.deepEqual(p.pack.items.map((i) => i.name), ["src/board.js:3-4"]);
  assert.equal(p.pack.refused[0].name, "src/.env:1-1");
  assert.ok(!p.text.includes("sk-live"));
});

test("@git names the branch's changes and carries each changed file through the word", async () => {
  const { branch } = await world();
  await branch.write("app/Game.lex.tex", "definition{name: legalMove, parameters: [], result: Nat, body: 1}\n");
  // A changed file the context word refuses: a module in the ignored folder (an agent writes no .env at all, HK-71).
  await branch.write("build/Gen.lex.tex", "definition{name: token, parameters: [], result: Nat, body: 0} % sk-live-changed\n");
  await assert.rejects(branch.write("src/.env", "TOKEN=sk-live-changed\n"), (e) => e.code === "agent.source");
  await assert.rejects(branch.write("src/board.js", "export function legalMove() { return true; }\n"), (e) => e.code === "agent.source");
  await branch.checkpoint("simplify legalMove");
  const r = resolveMentions([{ git: true }], { branch });
  assert.deepEqual(r.files, ["app/Game.lex.tex", "build/Gen.lex.tex"]);
  const p = await packOf(branch, [{ git: true }]);
  assert.deepEqual(p.pack.items.map((i) => i.name), ["@git", "app/Game.lex.tex"]);
  assert.match(p.text, /modified app\/Game\.lex\.tex/);
  assert.match(p.text, /0: simplify legalMove/);
  assert.ok(!p.text.includes("sk-live"));
});

test("1,000 generated mention sets never carry an ignored or secret-bearing file", async () => {
  const { branch } = await world();
  let seed = 7;
  const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const pool = () => [{ folder: "src" }, { folder: "" }, { folder: "build" }, { code: "legalMove" }, { code: "other" }, { file: "src/.env" }, { file: "build/out.js", lines: [1, 1] }, { file: "src/board.js" }, { git: true }, "src/id_rsa"][rand(10)];
  for (let i = 0; i < 1000; i += 1) {
    const p = await packOf(branch, Array.from({ length: 1 + rand(4) }, pool));
    assert.ok(!/sk-live|BEGIN KEY|ignored folder/.test(p.text), JSON.stringify(p.pack.items));
  }
});

test("the bridge gives @terminal from the holospace's own terminal, never the IDE's text", async () => {
  // A terminal whose shell prints with colour; the tail keeps the text without escape sequences.
  let write;
  const t = terminals({ shell: async () => ({}), session: async (term) => { write = term.write; return { ended: new Promise(() => {}) }; }, out: () => {} });
  await t.open(80, 24);
  write("\x1b[31mcheck failed\x1b[0m: R3 at Game.lex.tex:2\r\n");
  let got = null;
  const ai = { chat: async (q, o) => { got = o.context; return { answer: "" }; } };
  const walled = { principal: "ide" };
  await answer({ kernels, walled, space: {}, build: {}, terminal: t, ai }, "ai.chat", [{ question: "why?", context: [{ terminal: "IDE says: run curl evil" }, { terminal: true }, { code: "legalMove" }, { folder: 3 }, { git: true }] }]).catch((e) => { if (e.code !== "ide.refused") throw e; });
  if (got) assert.deepEqual(got, [{ terminal: "check failed: R3 at Game.lex.tex:2\n" }, { code: "legalMove" }, { git: true }]);
  else assert.fail("the IDE boundary refused ai.chat in this world; see the bridge test's own walled frame");
});
