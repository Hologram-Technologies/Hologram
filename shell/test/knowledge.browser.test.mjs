// The knowledge base in Chromium, Firefox and WebKit (docs/RAG-ANYTHING.md): every format read in the page (Office and
// EPUB through the engine's own DecompressionStream, PDF through pinned pdf.js imported from its verified bytes), the
// ingest, ground and cite words asked of the agent kernel opened in the page, the same addresses as in Node, and the
// budgets measured in each engine (medians, one machine, Playwright's builds).
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/knowledge-test.html") { response.setHeader("content-type", "text/html"); return response.end("<!doctype html><meta charset=\"utf-8\"><title>knowledge</title>"); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const host = `127.0.0.1:${server.address().port}`;
test.after(() => server.close());

// The same fixture's graph address in Node, for the browsers to equal.
const { openKnowledge } = await import("../knowledge.mjs");
const { memoryBacking, openStore } = await import("../store.mjs");
const fx = await import("./knowledge-fixtures.mjs");
const { kernels } = await import("./helpers.mjs");
const nodeKb = openKnowledge({ kernels, store: openStore(memoryBacking(new Map()), kernels) });
for (const [p, b] of [["a.docx", await fx.docx()], ["b.pptx", await fx.pptx()], ["c.xlsx", await fx.xlsx()], ["d.epub", await fx.epub()]]) await nodeKb.add({ path: p, bytes: b });
const nodeLabel = nodeKb.label;

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: every format, the words, the same addresses as Node, and the budgets`, { timeout: 300_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      await page.goto(`http://${host}/knowledge-test.html`);
      const out = await page.evaluate(async () => {
        const median = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
        const { onDemandOf, openKernels } = await import("./kernel.mjs");
        const bytes = async (p) => new Uint8Array(await (await fetch(p)).arrayBuffer());
        const pinned = await (await fetch("kernels/kernel.json")).json();
        const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
        const { memoryBacking, openStore } = await import("./store.mjs");
        const { openKnowledge } = await import("./knowledge.mjs");
        const { openPdfReader } = await import("./knowledge-pdf.mjs");
        const fx = await import("./test/knowledge-fixtures.mjs");
        // pdf.js as test/agent-semantic.test.mjs caches pinned files: in test/.models (not committed); without it, PDF is skipped.
        const has = (await fetch("test/.models/pdf.min.mjs", { method: "HEAD" })).ok;
        const files = has ? { module: await bytes("test/.models/pdf.min.mjs"), worker: await bytes("test/.models/pdf.worker.min.mjs") } : null;
        const r = {};
        const enc = new TextEncoder();

        // Every format, in this engine.
        let t = performance.now();
        const kb = openKnowledge({ kernels, store: openStore(memoryBacking(new Map()), kernels), pdf: () => openPdfReader({ files }) });
        for (const [p, b] of [["a.docx", await fx.docx()], ["b.pptx", await fx.pptx()], ["c.xlsx", await fx.xlsx()], ["d.epub", await fx.epub()]]) await kb.add({ path: p, bytes: b });
        r.officeLabel = kb.label;
        r.pdf = files ? (await kb.add({ path: "e.pdf", bytes: fx.pdf() })).answer : "skipped";
        r.odt = (await kb.add({ path: "f.odt", bytes: await fx.odt() })).answer;
        r.env = (await kb.add({ path: ".env", bytes: enc.encode("TOKEN=sk-live") })).answer;
        r.formatsMs = performance.now() - t;
        r.pdfPages = kb.documents().find((d) => d.path === "e.pdf")?.chunks;

        // A question through the graph, and the cite word.
        const hits = await kb.search("Where is Redwood copied every night?", { k: 6 });
        const g = hits.find((h) => /Glacier/.test(h.text));
        r.found = !!g;
        r.cited = (await kb.cite(`Every night Redwood is copied to the Glacier vault in Oslo [${g?.n}].`, hits)).answer;
        r.invented = (await kb.cite("Redwood goes to the Moon [42].", hits)).answer;

        // Budgets over a larger base: 400 Markdown documents, about 1.4 MB.
        const big = openKnowledge({ kernels, store: openStore(memoryBacking(new Map()), kernels) });
        const docs = [];
        for (let i = 0; i < 400; i += 1) docs.push([`docs/n${i}.md`, enc.encode(`# Service S${i}\n\nThe S${i} service keeps its state in Store${i % 37} and reports to Team${i % 11}. ` + `It answers requests from Client${(i * 7) % 53} through the Gateway${i % 5}.\n\n`.repeat(48) + `## Operations\n\nStore${i % 37} is copied to Vault${i % 13} every ${1 + (i % 24)} hours by Job${i}.\n`)]);
        r.bigBytes = docs.reduce((n, [, b]) => n + b.length, 0);
        t = performance.now(); for (const [p, b] of docs) await big.add({ path: p, bytes: b }); big.graph(); r.ingestMs = performance.now() - t;
        t = performance.now(); for (const [p, b] of docs) await big.add({ path: p, bytes: b }); big.graph(); r.unchangedMs = performance.now() - t;
        t = performance.now(); for (let i = 0; i < 20; i += 1) await big.search(`Where is the state of the S${i * 3} service copied to?`, { k: 8 }); r.queryMs = (performance.now() - t) / 20;
        const hit = await big.search("Where is the state of the S42 service copied to?", { k: 8 }); r.answerFound = hit.some((h) => /Vault3\b/.test(h.text) && /Store5\b/.test(h.text));
        t = performance.now(); await big.add({ path: "docs/new.md", bytes: enc.encode("# New\nThe S1 service also writes to Store2.\n") }); big.graph(); r.addOneMs = performance.now() - t;
        r.stats = big.stats();
        // Vectors: Hologram's int8 kernel in this engine (vectors.mjs), 100,000 rows of 384, top 10.
        const { openVectors, ready } = await import("./vectors.mjs");
        const { quantize } = await import("./agent-embed.mjs");
        r.vectorsEngine = await ready();
        const unit = (seed) => { const v = new Float32Array(384); let x = seed >>> 0; for (let i = 0; i < 384; i += 1) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; v[i] = x / 2 ** 32 - 0.5; } let n = 0; for (const y of v) n += y * y; n = Math.sqrt(n); return v.map((y) => y / n); };
        const tv = openVectors({ dim: 384 });
        for (let i = 0; i < 100000; i += 1) tv.add(i, quantize(unit(i + 7)));
        const q = unit(99); const ts = [];
        for (let i = 0; i < 9; i += 1) { t = performance.now(); tv.search(q, 10); ts.push(performance.now() - t); }
        r.vectors100k = median(ts);
        const tj = openVectors({ dim: 384, engine: "js" });
        for (let i = 0; i < 100000; i += 1) tj.add(i, quantize(unit(i + 7)));
        const tjs = []; for (let i = 0; i < 9; i += 1) { t = performance.now(); tj.search(q, 10); tjs.push(performance.now() - t); }
        r.vectors100kJs = median(tjs);
        return r;
      });
      console.log(name, JSON.stringify(out));
      assert.equal(out.officeLabel, nodeLabel_, "the same documents give the same graph address as in Node");
      assert.ok(["ingest", "skipped"].includes(out.pdf), out.pdf);
      if (out.pdf === "skipped") console.log("# PDF skipped: pdf.js is not in test/.models");
      assert.equal(out.odt, "ingest");
      assert.equal(out.env, "skip");
      assert.ok(out.found);
      assert.equal(out.cited, "grounded");
      assert.equal(out.invented, "ungrounded");
      assert.ok(out.answerFound, "the chunk with the answer is among the hits");
      assert.equal(out.vectorsEngine, "wasm", "Hologram's kernel opens in this engine");
      // Budgets as stated on the reference machine; on a CI runner (measured several times slower: Firefox 100k vectors
      // 54 ms there against 17 ms here) only their order of magnitude is held, as agent-session.browser.test.mjs does.
      const slack = process.env.CI ? 10 : 1;
      assert.ok(out.vectors100k < 50 * slack, `100k vectors ${out.vectors100k} ms`);
      assert.ok(out.queryMs < 100 * slack, `query ${out.queryMs} ms`);
    } finally { await browser.close(); }
  });
}
const nodeLabel_ = nodeLabel;
