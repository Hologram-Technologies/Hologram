// Semantic search in the page (docs/CURSOR-PARITY.md 2.4; D18, D21, D22): the pinned embedder (bge-small-en-v1.5 on
// onnxruntime-web, every file by its BLAKE3 piece table) opened in Chromium, Firefox and WebKit, a question answered
// by its own file, and the embedding throughput measured: one thread, or, with ISOLATED=1 (the page cross-origin
// isolated, D22's opt-in), several, each worker started from the verified worker module. Needs test/.models.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { open, readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";

const skip = process.env.MODELS === "0" || !existsSync(new URL("./.models/model_quantized.onnx", import.meta.url)) ? "MODELS=0 or no test/.models" : false;
const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const models = fileURLToPath(new URL("./.models/", import.meta.url));
const isolated = process.env.ISOLATED === "1";
const server = createServer(async (request, response) => {
  if (isolated) { response.setHeader("cross-origin-opener-policy", "same-origin"); response.setHeader("cross-origin-embedder-policy", "require-corp"); }
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/semantic-test.html") { response.setHeader("content-type", "text/html"); return response.end("<!doctype html><meta charset=\"utf-8\"><title>semantic</title>"); }
    if (pathname.startsWith("/source/")) {
      const file = join(models, pathname.slice(8));
      const size = (await stat(file)).size;
      const [, a, b] = /bytes=(\d+)-(\d+)/.exec(request.headers.range ?? `bytes=0-${size - 1}`);
      const length = Number(b) - Number(a) + 1;
      const buf = Buffer.alloc(length);
      const h = await open(file); await h.read(buf, 0, length, Number(a)); await h.close();
      response.writeHead(206, { "content-type": "application/octet-stream", "content-range": `bytes ${a}-${b}/${size}` });
      return response.end(buf);
    }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const host = `127.0.0.1:${server.address().port}`;
test.after(() => server.close());

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: the pinned embedder answers a question with its own file, and its throughput is measured`, { skip, timeout: 900_000 }, async () => {
    // GPU=1: this machine's GPU (WebGPU): the installed Chrome; Firefox headed with WebGPU on (it gives no adapter headless).
    const gpu = { chromium: { channel: "chrome", args: ["--enable-unsafe-webgpu"] }, firefox: { headless: false, firefoxUserPrefs: { "dom.webgpu.enabled": true, "gfx.webgpu.ignore-blocklist": true } } };
    const browser = await playwright[name].launch(process.env.GPU === "1" ? gpu[name] ?? {} : {});
    try {
      const page = await browser.newPage();
      await page.goto(`http://${host}/semantic-test.html`);
      const out = await page.evaluate(async ({ cold }) => {
        const { onDemandOf, openKernels } = await import("./kernel.mjs");
        const bytes = async (p) => new Uint8Array(await (await fetch(p)).arrayBuffer());
        const pinned = await (await fetch("kernels/kernel.json")).json();
        const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
        const { memoryBacking, openStore } = await import("./store.mjs");
        const { openPinnedEmbedder, embedThreads } = await import("./agent-models.mjs");
        const { createVfs } = await import("./vfs.mjs");
        const { openIndex } = await import("./agent-index.mjs");
        const store = openStore(memoryBacking(new Map()), kernels);
        const fetchVia = (url, init) => fetch(`source/${url.split("/").pop()}`, init);
        let t = performance.now();
        const on = await openPinnedEmbedder({ kernels, store, fetch: fetchVia, approval: true });
        const openMs = performance.now() - t;
        const v = createVfs();
        const repo = { "src/board.js": "export function legalMove(board, at) {\n  // a move is legal only to an empty square\n  return board[at] === null;\n}\n", "src/settings.js": "export function renderSettings(theme) {\n  document.body.className = theme === 'dark' ? 'dark' : 'light';\n}\n", "src/http.js": "export async function fetchScores(url) {\n  return (await fetch(url)).json();\n}\n" };
        for (const [p, s] of Object.entries(repo)) { v.fs.mkdir(`/workspace/${p}`.replace(/\/[^/]*$/, ""), { recursive: true }); v.fs.writeFile(`/workspace/${p}`, s); }
        const idx = openIndex({ kernels, vfs: v });
        await idx.refresh();
        const hit = (await idx.semantic("switch between the dark and light theme", { embedder: on.embedder, k: 1 }))[0]?.path;
        // Throughput: 64 distinct chunks of about 137 tokens, in batches of 16.
        const chunk = "export function legalMove(board, at) {\n  return at >= 0 && at < 9 && board[at] === null;\n}\n".repeat(4);
        const texts = Array.from({ length: 64 }, (_, i) => `${chunk}// ${i}`);
        t = performance.now();
        for (let i = 0; i < 64; i += 16) await on.embedder.embed(texts.slice(i, i + 16));
        const perSecond = 64 / ((performance.now() - t) / 1000);
        // COLD=1: the Phase 2 budget, a 1,000-file, 10 MB repository indexed by meaning from nothing (every chunk embedded).
        let coldMs = null, chunks = null;
        if (cold) {
          const big = createVfs();
          const words = ["board", "move", "legal", "square", "player", "turn", "score", "render", "theme", "fetch", "cache", "label", "store", "index", "query"];
          for (let i = 0; i < 1000; i += 1) {
            const d = `/workspace/src/m${i % 25}`;
            if (!big.fs.exists(d)) big.fs.mkdir(d, { recursive: true });
            let body = "";
            for (let f = 0; body.length < 10_000; f += 1) { const a = words[(i + f) % 15], b = words[(i * 7 + f) % 15]; body += `export function ${a}${b}${i}_${f}(x, y) {
  // ${a} then ${b}: step ${f} of module ${i}
  const value = x.${a} ?? y.${b};
  if (value === undefined) return null;
  return { ${a}: value, ${b}: ${f} };
}

`; }
            big.fs.writeFile(`${d}/f${i}.js`, body);
          }
          const bigIdx = openIndex({ kernels, vfs: big });
          await bigIdx.refresh();
          t = performance.now();
          await bigIdx.semantic("where is the score of a player cached", { embedder: on.embedder, k: 5 });
          coldMs = performance.now() - t;
          chunks = bigIdx.files().length;
        }
        return { answer: on.answer, engine: on.engine, hit, openMs, perSecond, threads: embedThreads(), isolated: globalThis.crossOriginIsolated === true, coldMs, files: chunks };
      }, { cold: process.env.COLD === "1" });
      assert.equal(out.answer, "run");
      assert.equal(out.hit, "src/settings.js");
      if (out.coldMs !== null) console.log(`# ${name}: cold index by meaning, ${out.files} files (10 MB): ${(out.coldMs / 1000).toFixed(1)} s (budget 60 s)`);
      console.log(`# ${name}: opened ${(out.openMs / 1000).toFixed(1)} s; ${out.perSecond.toFixed(1)} chunks/s on ${out.engine}, ${out.threads} thread(s)${out.isolated ? ", cross-origin isolated" : ""}`);
    } finally { await browser.close(); }
  });
}
