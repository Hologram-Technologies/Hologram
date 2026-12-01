// Semantic codebase search (docs/CURSOR-PARITY.md 2.4; D18, D21; HK-63): the pinned bge-small-en-v1.5 and
// onnxruntime-web, each file by its BLAKE3 piece table. Without the person's yes nothing is fetched and the size is
// shown; on yes every piece is fetched, verified and kept, then the model runs in this process; seen once, it opens
// with the network off; a table that is not the pin is refused. On a fixture repository with known answers, each
// question's own chunk is first. The files are cached once in test/.models (fetched from the pinned sources, each held
// to its pin); MODELS=0 skips.
import assert from "node:assert/strict";
import test from "node:test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createVfs } from "../vfs.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { openIndex } from "../agent-index.mjs";
import { EMBEDDER, openPinnedEmbedder, sizeOf } from "../agent-models.mjs";
import { pieceTable } from "../agent-pieces.mjs";
import { kernels } from "./helpers.mjs";

const skip = process.env.MODELS === "0" ? "MODELS=0" : false;
const dir = new URL("./.models/", import.meta.url);
const NAMES = { model: "model_quantized.onnx", vocab: "vocab.txt", bundle: "ort.wasm.bundle.min.mjs", wasm: "ort-wasm-simd-threaded.wasm", glue: "ort-wasm-simd-threaded.mjs" };

/** Each pinned file on disk, fetched once from its first source that gives the pinned bytes. */
async function cached() {
  await mkdir(dir, { recursive: true });
  const out = {};
  for (const [k, f] of Object.entries(EMBEDDER.files)) {
    const at = new URL(NAMES[k], dir);
    let bytes = existsSync(at) ? new Uint8Array(await readFile(at)) : null;
    for (const source of bytes ? [] : f.sources) {
      const b = new Uint8Array(await (await fetch(source)).arrayBuffer());
      if (pieceTable(b, { name: f.table.name }).label === f.label) { bytes = b; await writeFile(at, b); break; }
    }
    assert.equal(pieceTable(bytes, { name: f.table.name }).label, f.label, `${NAMES[k]} is the pinned file`);
    out[k] = bytes;
  }
  return out;
}

const REPO = {
  "src/board.js": "// Moves on the board.\nexport function legalMove(board, at) {\n  // a move is legal only to an empty square\n  return at >= 0 && at < 9 && board[at] === null;\n}\n",
  "src/settings.js": "// The settings page.\nexport function renderSettings(theme) {\n  document.body.className = theme === 'dark' ? 'dark' : 'light';\n  return '<form id=\"settings\"></form>';\n}\n",
  "src/http.js": "// Talking to the server.\nexport async function fetchScores(url) {\n  const response = await fetch(url, { headers: { accept: 'application/json' } });\n  if (!response.ok) throw new Error('the server refused');\n  return response.json();\n}\n",
  "src/winner.js": "// Who won.\nexport function winner(board) {\n  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];\n  for (const [a, b, c] of lines) if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];\n  return null;\n}\n",
  "src/.env": "TOKEN=sk-live-never-embedded\n",
};

test("2.4: the pinned embedder asks first, runs verified, reopens offline; each question finds its own code", { skip, timeout: 600_000 }, async () => {
  const files = await cached();
  const byUrl = new Map(Object.entries(EMBEDDER.files).flatMap(([k, f]) => f.sources.map((s) => [s, files[k]])));
  let asked = 0;
  const fetch = async (url, init) => {
    asked += 1;
    const b = byUrl.get(url);
    const [, a, z] = /bytes=(\d+)-(\d+)/.exec(init.headers.Range);
    return new Response(b.slice(Number(a), Number(z) + 1), { status: 206 });
  };
  const store = openStore(memoryBacking(new Map()), kernels);

  const first = await openPinnedEmbedder({ kernels, store, fetch });
  assert.deepEqual([first.answer, first.size, asked], ["ask", sizeOf(EMBEDDER), 0], "no yes, no fetch; the size is shown");
  const t0 = performance.now();
  const on = await openPinnedEmbedder({ kernels, store, fetch, approval: true });
  const opened = performance.now() - t0;
  assert.equal(on.answer, "run");
  assert.ok(asked > 0);

  const vfs = createVfs();
  for (const [p, t] of Object.entries(REPO)) { vfs.fs.mkdir(`/workspace/${p}`.replace(/\/[^/]*$/, ""), { recursive: true }); vfs.fs.writeFile(`/workspace/${p}`, t); }
  const idx = openIndex({ kernels, vfs });
  await idx.refresh();
  const t1 = performance.now();
  const answers = {};
  for (const [q, want] of [["where is a move checked for legality", "src/board.js"], ["switch between the dark and light theme", "src/settings.js"], ["request the scores from the server", "src/http.js"], ["decide who won the game", "src/winner.js"]]) {
    const hits = await idx.semantic(q, { embedder: on.embedder, k: 3 });
    answers[q] = hits[0].path;
    assert.equal(hits[0].path, want, `${q}: ${JSON.stringify(hits.map((h) => [h.path, h.score.toFixed(3)]))}`);
    assert.ok(!hits.some((h) => h.path.endsWith(".env")), "the .env was never indexed, so never embedded");
  }
  const searched = performance.now() - t1;

  const offline = await openPinnedEmbedder({ kernels, store, fetch: async () => { throw new TypeError("network is off"); } });
  assert.equal(offline.answer, "run", "seen once, it runs with the network off");
  const forged = { ...EMBEDDER, files: { ...EMBEDDER.files, model: { ...EMBEDDER.files.model, table: { ...EMBEDDER.files.model.table, pieces: [...EMBEDDER.files.model.table.pieces].reverse() } } } };
  assert.equal((await openPinnedEmbedder({ kernels, store, fetch, approval: true, model: forged })).answer, "refuse", "a table that is not the pin");
  console.log(`# fetched, verified and opened in ${opened.toFixed(0)} ms; four repository questions (embedding 4 files' chunks and 4 queries) in ${searched.toFixed(0)} ms`);
});
