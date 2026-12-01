// Audit and publish, the third party's side (docs/CURSOR-PARITY.md 3.11): a holo shared by its link alone
// (space.html#app=<its label>&holo=<where its bytes are>) is opened in a fresh browser that has nothing else, its bytes
// held to the label the link names, and re-proved there by Lean's kernel from the package's own pins: verified and
// proved, as where it was built. The same holo with one byte of its proof record altered, shared under its own label,
// is not verified. Chromium, Firefox and WebKit.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { labelOf } from "../store.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
// The holo as built (the template app, 0.11.13), and the same with one byte of its proof record (the attestations
// section, as prism-code inspect places it) changed.
const holo = new Uint8Array(await readFile(join(root, "starter/app.holo")));
const altered = holo.slice();
const inspect = JSON.parse(execSync(`npx --offline prism-code@0.11.13 inspect "${join(root, "starter/app.holo")}" --json`, { encoding: "utf8" }));
const proofRecord = inspect.sections.find((s) => s.role === "attestations");
altered[proofRecord.offset + Math.floor(proofRecord.length / 2)] ^= 1;
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/shared/app.holo") return response.end(holo);
    if (pathname === "/shared/altered.holo") return response.end(altered);
    if (pathname === "/fresh.html") { response.setHeader("content-type", "text/html"); return response.end("<!doctype html><meta charset=\"utf-8\"><title>a fresh browser</title>"); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;
test.after(() => server.close());
const links = { shared: `${url}space.html#app=${labelOf(holo)}&holo=${encodeURIComponent(`${url}shared/app.holo`)}`, altered: `${url}space.html#app=${labelOf(altered)}&holo=${encodeURIComponent(`${url}shared/altered.holo`)}` };

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a shared holo is re-proved from its link alone; an altered proof record is not verified`, { timeout: 600_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const judge = async (link) => {
        const context = await browser.newContext(); // nothing kept from any other page
        const page = await context.newPage();
        await page.goto(`${url}fresh.html`);
        const out = await page.evaluate(async (link) => {
          const fragment = new URLSearchParams(new URL(link).hash.slice(1));
          const { openHolospace, memoryBacking, labelOf } = await import("./holospace.mjs");
          const h = await openHolospace({ backing: memoryBacking(), locks: null, reprove: "pinned", requireProof: true });
          const bytes = new Uint8Array(await (await fetch(fragment.get("holo"))).arrayBuffer());
          if (labelOf(bytes) !== fragment.get("app")) return { verdict: "not the label the link names" };
          const t = performance.now();
          const opened = await h.open(bytes);
          return { verdict: opened.verdict, proved: opened.proved ?? null, theorems: opened.reproved?.theorems?.length ?? null, ms: performance.now() - t };
        }, link);
        await context.close();
        return out;
      };
      const shared = await judge(links.shared);
      assert.deepEqual([shared.verdict, shared.proved], ["verified", true], JSON.stringify(shared));
      const tampered = await judge(links.altered);
      assert.notEqual(tampered.verdict, "verified", `an altered proof record is never verified: ${JSON.stringify(tampered)}`);
      console.log(`# ${name}: re-proved from the link in ${shared.ms.toFixed(0)} ms (${shared.theorems} theorems); the altered holo: ${tampered.verdict}`);
    } finally { await browser.close(); }
  });
}
