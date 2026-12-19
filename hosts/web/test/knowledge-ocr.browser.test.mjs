// OCR in the page (docs/RAG-ANYTHING.md RA-18; D27; HK-63): tesseract.js and its English data, each file held to its
// BLAKE3 pin, started from its own verified bytes. Without the person's yes nothing is fetched and the size is shown;
// with it, a sentence drawn on a canvas (as a scanned page holds it) is read, and a document whose only text about the
// vault is that image becomes searchable by it. Needs test/.models (the four pinned files); MODELS=0 skips.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { existsSync } from "node:fs";
const skip = process.env.MODELS === "0" || !existsSync(new URL("./.models/eng.traineddata.gz", import.meta.url)) ? "MODELS=0 or no test/.models" : false;

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/ocr-test.html") { response.setHeader("content-type", "text/html"); return response.end("<!doctype html><meta charset=\"utf-8\"><title>ocr</title>"); }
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

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: OCR asks first, then reads a drawn sentence, and an image-only document becomes searchable`, { skip, timeout: 600_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      await page.goto(`http://${host}/ocr-test.html`);
      const out = await page.evaluate(async () => {
        const { onDemandOf, openKernels } = await import("./kernel.mjs");
        const bytes = async (p) => new Uint8Array(await (await fetch(p)).arrayBuffer());
        const pinned = await (await fetch("kernels/kernel.json")).json();
        const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
        const { memoryBacking, openStore } = await import("./store.mjs");
        const { openOcr, OCR_ENGINE } = await import("./knowledge-ocr.mjs");
        const { openKnowledge } = await import("./knowledge.mjs");
        const fx = await import("./test/knowledge-fixtures.mjs");
        const r = {};
        let fetched = 0;
        const none = await openOcr({ kernels, store: openStore(memoryBacking(new Map()), kernels), fetch: async () => { fetched += 1; throw new Error("no"); } });
        r.ask = none.answer; r.size = none.size; r.fetched = fetched;
        const files = { module: await bytes("test/.models/tesseract.esm.min.js"), worker: await bytes("test/.models/worker.min.js"), core: await bytes("test/.models/tesseract-core-simd-lstm.wasm.js"), eng: await bytes("test/.models/eng.traineddata.gz") };
        let t = performance.now();
        const ocr = await openOcr({ kernels, store: openStore(memoryBacking(new Map()), kernels), approval: true, files });
        r.openMs = performance.now() - t; r.answer = ocr.answer;
        // A scanned line: black text on white, drawn here.
        const canvas = document.createElement("canvas"); canvas.width = 900; canvas.height = 120;
        const g = canvas.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 900, 120); g.fillStyle = "#000"; g.font = "48px Arial, Helvetica, sans-serif"; g.fillText("Redwood is copied to the Glacier vault", 20, 75);
        const png = new Uint8Array(await (await new Promise((done) => canvas.toBlob(done, "image/png"))).arrayBuffer());
        t = performance.now(); r.text = await ocr.read(png); r.readMs = performance.now() - t;
        // A document whose only text about the vault is that image.
        const docx = await fx.zip({
          "word/document.xml": '<?xml version="1.0"?><w:document xmlns:w="w" xmlns:r="r" xmlns:a="a"><w:body><w:p><w:r><w:t>Scan</w:t></w:r></w:p><w:p><w:r><w:drawing><a:blip r:embed="rId7"/></w:drawing></w:r></w:p></w:body></w:document>',
          "word/_rels/document.xml.rels": '<?xml version="1.0"?><Relationships><Relationship Id="rId7" Target="media/scan.png"/></Relationships>',
          "word/media/scan.png": png,
        });
        const kb = openKnowledge({ kernels, store: openStore(memoryBacking(new Map()), kernels), ocr: { read: ocr.read, engine: OCR_ENGINE } });
        r.added = (await kb.add({ path: "scan.docx", bytes: docx })).answer;
        const hits = await kb.search("Where is Redwood copied?", { k: 3 });
        r.found = hits.some((h) => /glacier/i.test(h.text) && !/\[figure/.test(h.text));
        await ocr.close();
        return r;
      });
      console.log(name, JSON.stringify(out));
      assert.equal(out.ask, "ask", "no yes, nothing fetched");
      assert.equal(out.fetched, 0);
      assert.ok(out.size > 7_000_000, "the size is shown first");
      assert.equal(out.answer, "run");
      assert.match(out.text, /Glacier/i);
      assert.equal(out.added, "ingest");
      assert.ok(out.found, "the image's text is searchable");
    } finally { await browser.close(); }
  });
}
