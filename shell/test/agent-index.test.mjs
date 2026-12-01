// The codebase index (docs/CURSOR-PARITY.md 2.4, HK-32): the index word decides every file, so an ignored or secret
// file is never in it; the same tree gives the same index κ from two separate opens; an edit reads only what changed;
// a trigram-narrowed search finds exactly what reading every indexed file finds; codebase search puts a definition
// first; and the agent's codebase_search tool goes through the tool word.
import assert from "node:assert/strict";
import test from "node:test";
import { createVfs } from "../vfs.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { openBranch } from "../agent-branch.mjs";
import { openIndex } from "../agent-index.mjs";
import { agentTools } from "../agent-tools.mjs";
import { kernels } from "./helpers.mjs";

function workspace() {
  const v = createVfs();
  const w = (p, t) => { v.fs.mkdir(`/workspace/${p}`.replace(/\/[^/]*$/, ""), { recursive: true }); v.fs.writeFile(`/workspace/${p}`, t); };
  w(".gitignore", "dist/\n");
  w("src/board.js", "// The board.\nexport function legalMove(board, at) {\n  return board[at] === null;\n}\nexport const SIZE = 9;\n");
  w("src/game.js", "import { legalMove } from './board.js';\nexport class Game {\n  play(at) { if (!legalMove(this.board, at)) throw new Error('illegal move'); }\n}\n");
  w("app/Game.lex.tex", "definition{name: legalMove, parameters: [], result: Nat, body: 0}\n");
  w("src/.env", "TOKEN=sk-live-never-indexed\n");
  w("dist/bundle.js", "function legalMove(){return 'built, ignored'}\n");
  w("notes.md", "Moves are legal when the square is empty.\n");
  return v;
}

test("an ignored or secret file is never in the index, and no search finds what is in it", async () => {
  const idx = openIndex({ kernels, vfs: workspace() });
  const r = await idx.refresh();
  assert.deepEqual(idx.files(), [".gitignore", "app/Game.lex.tex", "notes.md", "src/board.js", "src/game.js"]);
  assert.equal(r.skipped, 2);
  assert.deepEqual(idx.search("sk-live"), []);
  assert.deepEqual(idx.search("built, ignored", { literal: true }), []);
  assert.ok(!idx.symbols("legalMove").some((s) => s.path.startsWith("dist/")));
});

test("the same tree gives the same index κ from two separate opens; an edit reads only the file that changed", async () => {
  const a = openIndex({ kernels, vfs: workspace() }), b = openIndex({ kernels, vfs: workspace() });
  const [ra, rb] = [await a.refresh(), await b.refresh()];
  assert.match(ra.label, /^blake3:[0-9a-f]{64}$/);
  assert.equal(ra.label, rb.label, "the index κ is the tree's, wherever it is made");
  assert.equal(rb.read, 0, "the second open read nothing new: every file's entry is kept by its κ");
  const v = workspace(); const c = openIndex({ kernels, vfs: v }); await c.refresh();
  v.fs.writeFile("/workspace/src/board.js", "export function legalMove(board, at) { return at < 9 && board[at] === null; }\n");
  const rc = await c.refresh();
  assert.notEqual(rc.label, ra.label);
  assert.equal(rc.read, 1, "one changed file, one file read");
  v.fs.writeFile("/workspace/src/board.js", "// The board.\nexport function legalMove(board, at) {\n  return board[at] === null;\n}\nexport const SIZE = 9;\n");
  const back = await c.refresh();
  assert.equal(back.label, ra.label, "the tree as it was is the index as it was");
  assert.equal(back.read, 0);
});

test("a trigram-narrowed search finds exactly what reading every indexed file finds", async () => {
  const v = workspace();
  // A larger tree: 300 generated files.
  for (let i = 0; i < 300; i += 1) v.fs.mkdir(`/workspace/gen/d${i % 10}`, { recursive: true }), v.fs.writeFile(`/workspace/gen/d${i % 10}/f${i}.js`, `export function fn${i}(x) { return x * ${i}; }\n// note ${i % 7 === 0 ? "seven" : "other"} ${i}\n`);
  const idx = openIndex({ kernels, vfs: v });
  await idx.refresh();
  const brute = (re) => idx.files().flatMap((p) => new TextDecoder().decode(v.fs.readFile(`/workspace/${p}`)).split("\n").map((line, i) => [p, i + 1, line]).filter(([, , line]) => re.test(line)).map(([path, line, text]) => ({ path, line, text })));
  for (const pattern of ["legalMove", "seven \\d+", "fn1[0-9]\\(", "return x \\* 4", "note (seven|other) 21", "Game", "^export const", "x\\s*\\*\\s*29;"]) {
    const re = new RegExp(pattern);
    assert.deepEqual(idx.search(pattern, { limit: 10_000 }), brute(re), pattern);
  }
});

test("codebase search puts the definition first, then the files that use the words", async () => {
  const idx = openIndex({ kernels, vfs: workspace() });
  await idx.refresh();
  const hits = idx.codebase("where is legalMove checked for an illegal move?");
  assert.equal(hits[0].why, "defines legalMove");
  assert.deepEqual(hits.filter((h) => h.why.startsWith("defines")).map((h) => h.path).sort(), ["app/Game.lex.tex", "src/board.js"]);
  assert.ok(hits.some((h) => h.path === "src/game.js"), "the file that uses it");
});

test("the agent's codebase_search and search go through the tool word and the index", async () => {
  const live = workspace();
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "idx" });
  const tools = agentTools({ kernels, branch, store });
  const caller = { granted: true, live: true, signed: true, bound: true, scope: "all", allowed: "read", consent: new Set() };
  const [cs, s, env] = await tools.call([{ id: "a", name: "codebase_search", input: { query: "legalMove" } }, { id: "b", name: "search", input: { pattern: "illegal move" } }, { id: "c", name: "search", input: { pattern: "sk-live" } }], caller);
  assert.equal(cs.answer, "ok");
  assert.match(cs.result[0], /^(app\/Game\.lex\.tex|src\/board\.js):\d+: .*legalMove.*\(defines legalMove\)$/);
  assert.deepEqual(s.result, ["src/game.js:3:   play(at) { if (!legalMove(this.board, at)) throw new Error('illegal move'); }"]);
  assert.deepEqual(env.result, []);
  assert.ok(tools.list().some((t) => t.name === "codebase_search"));
});
