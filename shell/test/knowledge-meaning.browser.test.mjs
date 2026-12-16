// Meaning in the knowledge base, in the page (docs/RAG-ANYTHING.md): the session's pinned embedder (bge-small on
// WebGPU where the browser gives an adapter and the canary holds, else on WebAssembly; agent-models.mjs) fills the
// vector tables in the background, the rows questions touched first; a question that shares no word or name with its
// answer then finds it by meaning; the throughput is measured. GPU=1 runs on this machine's GPU (the installed Chrome
// with WebGPU on); without it, Playwright's builds run on WebAssembly. Needs test/.models (MODELS=0 skips).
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
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/meaning-test.html") { response.setHeader("content-type", "text/html"); return response.end("<!doctype html><meta charset=\"utf-8\"><title>meaning</title>"); }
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
  test(`${name}: meaning fills in behind, and a question with no word in common finds its answer`, { skip, timeout: 900_000 }, async () => {
    const gpu = { chromium: { channel: "chrome", args: ["--enable-unsafe-webgpu"] } };
    const browser = await playwright[name].launch(process.env.GPU === "1" ? gpu[name] ?? {} : {});
    try {
      const page = await browser.newPage();
      // Two batches in Firefox, whose engine embeds about 0.4 to 0.8 a second: 300 took 6 to 12 minutes of this test's 15.
      // The daily run keeps all 300 there.
      const many = name === "firefox" && process.env.GITHUB_EVENT_NAME !== "schedule" ? 32 : 300;
      await page.goto(`http://${host}/meaning-test.html`);
      const out = await page.evaluate(async ({ many }) => {
        const { onDemandOf, openKernels } = await import("./kernel.mjs");
        const bytes = async (p) => new Uint8Array(await (await fetch(p)).arrayBuffer());
        const pinned = await (await fetch("kernels/kernel.json")).json();
        const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
        const { memoryBacking, openStore } = await import("./store.mjs");
        const { openPinnedEmbedder } = await import("./agent-models.mjs");
        const { openKnowledge } = await import("./knowledge.mjs");
        const store = openStore(memoryBacking(new Map()), kernels);
        const on = await openPinnedEmbedder({ kernels, store, fetch: (url, init) => fetch(`source/${url.split("/").pop()}`, init), approval: true });
        const r = { engine: on.engine ?? "wasm", batch: on.embedder.batch };
        const enc = new TextEncoder();
        const kb = openKnowledge({ kernels, store });
        const docs = {
          "ops/orion.md": "# Orion\nThe Orion service keeps its sessions in Redwood, a key-value store run by the platform team.",
          "ops/billing.md": "# Billing\nInvoices are produced on the first of each month and mailed to every customer by the finance office.",
          "ops/rota.md": "# Rota\nThe on-call engineer changes every Monday at nine; swaps are agreed in the team channel.",
          "ops/office.md": "# Office\nThe kitchen is cleaned on Fridays, and the plants are watered by whoever arrives first.",
        };
        for (const [p, t] of Object.entries(docs)) await kb.add({ path: p, bytes: enc.encode(t) });
        // Throughput on a base of its own: `many` documents of about 600 characters. They are near-identical on purpose,
        // and would crowd a meaning question (measured: the answer first for 1 to 2 of 5 paraphrases among them), so
        // the question is asked of the clean base above, where the right answer is not in doubt.
        const bulk = openKnowledge({ kernels, store });
        for (let i = 0; i < many; i += 1) await bulk.add({ path: `notes/n${i}.md`, bytes: enc.encode(`# Note ${i}\n` + `Item ${i} records that batch ${i % 17} was processed by worker ${i % 9} after review number ${i}. `.repeat(6)) });
        // Before any vector: a question that shares no word or name with its answer.
        const question = "Which database holds user logins?";
        r.before = (await kb.search(question, { k: 3, embedder: on.embedder })).map((h) => h.path);
        let t = performance.now();
        const done = await bulk.warm({ embedder: on.embedder, engine: r.engine });
        r.warmMs = performance.now() - t;
        await kb.warm({ embedder: on.embedder, engine: r.engine });
        r.rows = done.embedded; r.left = done.left;
        r.rowsPerSecond = done.embedded / (r.warmMs / 1000);
        // Five paraphrases, none sharing a word or name with the answer; each embedded afresh (the full cost).
        const questions = [question, "What tracks who is signed in?", "Which datastore remembers people who logged on?", "Where is the state of authenticated users held?", "What holds the list of who is currently connected?"];
        const qs = []; r.found = 0; r.firsts = [];
        for (const q of questions) {
          t = performance.now(); const hits = await kb.search(q, { k: 3, embedder: on.embedder }); qs.push(performance.now() - t);
          r.firsts.push(hits[0]?.path); if (hits[0]?.path === "ops/orion.md" && hits[0].why[0] === "close in meaning") r.found += 1;
        }
        r.queryMs = qs.sort((x, y) => x - y)[2];
        return r;
      }, { many });
      console.log(name, JSON.stringify(out));
      assert.equal(out.left, 0, "everything embedded"); assert.equal(out.rows, many, "each document embedded once");
      assert.ok(!out.before.includes("ops/orion.md"), "with no vectors, nothing in common: not found");
      assert.ok(out.found >= 4, `found first by meaning for ${out.found} of 5 paraphrases: ${out.firsts}`);
      // Firefox embeds on WebAssembly about twenty times slower than the others here (0.5 rows/s, a question 264 ms):
      // over the 100 ms budget, said so rather than hidden; it is held to a second so a further slide still fails.
      const slack = process.env.CI ? 10 : 1; // budgets as stated here; on a CI runner, their order of magnitude
      if (name === "firefox") { assert.ok(out.queryMs < 1000 * slack, `${out.queryMs} ms`); if (out.queryMs >= 100) console.log(`# firefox: a question with meaning ${out.queryMs} ms, over the 100 ms budget`); }
      else assert.ok(out.queryMs < 100 * slack, `${out.queryMs} ms`);
    } finally { await browser.close(); }
  });
}
