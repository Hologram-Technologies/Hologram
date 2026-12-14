// The local Tab model in the page (docs/CURSOR-PARITY.md 2.7; D18, D21; HK-63): Qwen2.5-Coder-0.5B Q4_0 on wllama,
// every file pinned by its BLAKE3 piece table. Without the person's yes nothing is fetched and the size is shown; on
// yes each of 349 pieces is fetched by Range (from a stand-in of the pinned sources, served here), admitted by its
// label and kept, wllama is imported from its verified bytes and given its verified WebAssembly and the model as a
// Blob, and a fill-in-the-middle completion comes back with the network off. Measured per engine. Needs the files
// in test/.models (agent-semantic.test.mjs and the release notes say where they come from); MODELS=0 skips.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { open, readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";

const skip = process.env.MODELS === "0" || !existsSync(new URL("./.models/Qwen2.5-Coder-0.5B-Q4_0.gguf", import.meta.url)) ? "MODELS=0 or no test/.models" : false;
const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const models = fileURLToPath(new URL("./.models/", import.meta.url));
const SOURCE = { "Qwen2.5-Coder-0.5B-Q4_0.gguf": "Qwen2.5-Coder-0.5B-Q4_0.gguf", "index.js": "wllama.index.js", "wllama.wasm": "wllama.wasm", "wllama-compat.wasm": "wllama-compat.wasm" };
let served = 0;
// ISOLATED=1: the page is cross-origin isolated (D22's opt-in), so the engine may use shared memory and threads.
const isolated = process.env.ISOLATED === "1";
const server = createServer(async (request, response) => {
  if (isolated) { response.setHeader("cross-origin-opener-policy", "same-origin"); response.setHeader("cross-origin-embedder-policy", "require-corp"); }
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/local-test.html") { response.setHeader("content-type", "text/html"); return response.end("<!doctype html><meta charset=\"utf-8\"><title>local</title>"); }
    if (pathname.startsWith("/source/")) {
      // A stand-in for the pinned sources: Range over the cached files.
      const file = join(models, SOURCE[pathname.slice(8)]);
      const size = (await stat(file)).size;
      const [, a, b] = /bytes=(\d+)-(\d+)/.exec(request.headers.range ?? `bytes=0-${size - 1}`);
      const length = Number(b) - Number(a) + 1;
      const buf = Buffer.alloc(length);
      const h = await open(file); await h.read(buf, 0, length, Number(a)); await h.close();
      served += 1;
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
  test(`${name}: the pinned local Tab model asks first, loads verified, and completes code with the network off`, { skip, timeout: 900_000 }, async () => {
    // GPU=1: this machine's GPU (WebGPU): the installed Chrome; Firefox headed with WebGPU on (it gives no adapter headless).
    const gpu = { chromium: { channel: "chrome", args: ["--enable-unsafe-webgpu"] }, firefox: { headless: false, firefoxUserPrefs: { "dom.webgpu.enabled": true, "gfx.webgpu.ignore-blocklist": true } } };
    const browser = await playwright[name].launch(process.env.GPU === "1" ? gpu[name] ?? {} : {});
    try {
      const page = await browser.newPage();
      await page.goto(`http://${host}/local-test.html`);
      const out = await page.evaluate(async () => {
        const { onDemandOf, openKernels } = await import("./kernel.mjs");
        const bytes = async (p) => new Uint8Array(await (await fetch(p)).arrayBuffer());
        const pinned = await (await fetch("kernels/kernel.json")).json();
        const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
        const { memoryBacking, openStore } = await import("./store.mjs");
        const { openLocalTab, LOCAL_TAB } = await import("./agent-local.mjs");
        const store = openStore(memoryBacking(new Map()), kernels);
        // The pinned sources, answered by this test's server: the URL's last part names the file.
        const at = (url) => (url.startsWith("models/") ? url : url.includes("wllama-compat") ? "source/wllama-compat.wasm" : `source/${url.split("/").pop()}`);
        let online = true;
        const fetchVia = async (url, init) => { if (!online && !url.startsWith("models/")) throw new TypeError("network is off"); return fetch(at(url), init); };
        const r = {};
        const asked = await openLocalTab({ kernels, store, fetch: fetchVia });
        r.first = [asked.answer, asked.size];
        let t = performance.now();
        const on = await openLocalTab({ kernels, store, fetch: fetchVia, approval: true });
        r.open = performance.now() - t; r.load = on.engine?.stats.loadMs; r.threads = on.engine?.stats.threads; r.gpu = on.engine?.stats.gpu; r.compat = on.engine?.stats.compat; r.canary = on.engine?.stats.canary; r.isolated = globalThis.crossOriginIsolated === true; r.answer = on.answer;
        online = false;
        const prefix = "def is_legal(board, square):\n    \"\"\"A move is legal only to an empty square.\"\"\"\n    return ";
        const done = await on.engine.complete({ prefix, suffix: "\n", maxTokens: 24 });
        r.text = done.text; r.firstTokenMs = done.firstTokenMs; r.ms = done.ms; r.tokens = done.tokens;
        const tabs = [];
        for (let i = 0; i < 3; i += 1) tabs.push((await on.engine.complete({ prefix: `const total = items.reduce((sum, x) => sum + x.price`, suffix: ";\n", maxTokens: 8 })).ms);
        r.tab = tabs.sort((a, b) => a - b)[1];
        await on.engine.exit();
        r.size = Object.keys(LOCAL_TAB.files).length;
        return r;
      });
      assert.equal(out.first[0], "ask");
      assert.ok(out.first[1] > 360_000_000, `the size is shown before anything is fetched: ${out.first[1]}`);
      assert.equal(out.answer, "run");
      assert.equal(out.text, "board[square] == 0", "the completion is the model's own greedy answer, on whichever path ran");
      console.log(`# ${name}: fetched, verified and loaded ${(out.open / 1000).toFixed(1)} s (wllama load ${(out.load / 1000).toFixed(1)} s); completion ${JSON.stringify(out.text.slice(0, 60))}: first token ${out.firstTokenMs?.toFixed(0)} ms, ${out.tokens} tokens in ${out.ms.toFixed(0)} ms; Tab (8 tokens) p50 ${out.tab.toFixed(0)} ms, ${out.gpu ? "WebGPU" : `CPU${out.canary !== null && out.canary !== undefined ? ` (the GPU's canary was ${JSON.stringify(out.canary.slice(0, 30))}: refused)` : ""}`}, ${out.threads} thread(s)${out.compat ? ", compat build" : ""}${out.isolated ? ", cross-origin isolated" : ""}`);
      if (isolated) assert.equal(out.isolated, true, "the page is isolated");
    } finally { await browser.close(); }
  });
}
