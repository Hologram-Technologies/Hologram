// Synchronous calls from a worker to the page (blocking.mjs) in Chromium, Firefox and WebKit, by each strategy the
// runtime kernel's `blocking` word can answer for a JavaScript caller: `atomics` on a cross-origin isolated page,
// `xhr` on a page the shell's own service worker controls, `refuse` with neither. The strategy is the pinned kernel's
// answer, asked from Node; the page only reports its facts. Playwright is taken from the global install.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { kernels } from "./helpers.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json" };
const FILES = ["./blocking-test.html", "./blocking.mjs", "./test/blocking-worker.mjs"];
const BIG = 3 * (1 << 20) + 12345;

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    // Everything under /iso/ is the same file served cross-origin isolated, the page and every script it and its
    // worker load (WebKit refuses a module a worker imports without the embedder policy).
    if (url.pathname.startsWith("/iso/")) {
      url.pathname = url.pathname.slice("/iso".length);
      response.setHeader("cross-origin-opener-policy", "same-origin");
      response.setHeader("cross-origin-embedder-policy", "require-corp");
    }
    response.setHeader("cache-control", "no-store");
    if (url.pathname === "/blocking-test.html") { response.setHeader("content-type", types[".html"]); return response.end("<!doctype html><meta charset=\"utf-8\"><title>blocking</title>"); }
    // A release of only the files this test needs, so the shell's service worker installs at once.
    if (url.pathname === "/precache.json") { response.setHeader("content-type", types[".json"]); return response.end(JSON.stringify({ version: "blocking-test", files: FILES, sums: {} })); }
    const path = resolve(root, "." + url.pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

async function run(page, calls) {
  return page.evaluate(async ({ calls, BIG }) => {
    const { syncChannel, blockingFacts, blockingLine } = await import("./blocking.mjs");
    const handler = async (bytes) => {
      const text = new TextDecoder().decode(bytes);
      if (text === "fail") throw Object.assign(new Error("asked to fail"), { code: "test.fail" });
      if (text === "big") { const out = new Uint8Array(BIG); for (let i = 0; i < BIG; i += 1) out[i] = i % 251; return out; }
      await new Promise((done) => setTimeout(done, 0));
      return new TextEncoder().encode(`${text.toUpperCase()}!`);
    };
    const channel = await syncChannel(handler, { decide: (line) => window.decideBlocking(line) });
    const worker = new Worker("./test/blocking-worker.mjs", { type: "module" });
    channel.attach(worker);
    const report = await new Promise((done, fail) => { worker.onmessage = ({ data }) => { if (!data?.holospaceSync) done(data); }; worker.onerror = (e) => fail(new Error(e.message)); worker.postMessage({ port: channel.port, calls }, channel.transfer); });
    worker.terminate();
    return { strategy: channel.strategy, line: blockingLine(blockingFacts()), ...report };
  }, { calls, BIG });
}

const expectedBig = (() => { let sum = 0; for (let i = 0; i < BIG; i += 1) sum = (sum + (i % 251)) % 65521; return { length: BIG, first: 0, last: (BIG - 1) % 251, sum }; })();
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)];

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  for (const mode of ["isolated", "service worker", "neither"]) {
    test(`${name}, ${mode}: a worker's synchronous call waits by the kernel's strategy, or is refused`, async (t) => {
      const browser = await playwright[name].launch();
      try {
        const context = await browser.newContext({ serviceWorkers: mode === "service worker" ? "allow" : "block" });
        const page = await context.newPage();
        await page.exposeFunction("decideBlocking", (line) => kernels.blocking.decide(line));
        await page.goto(`${base}${mode === "isolated" ? "/iso" : ""}/blocking-test.html`);
        if (mode === "service worker") {
          await page.evaluate(async () => { await navigator.serviceWorker.register("./sw.js"); await navigator.serviceWorker.ready; });
          await page.reload();
          await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
        }
        const report = await run(page, 50);
        const want = await kernels.blocking.decide(report.line);
        assert.equal(report.strategy, want, `the page used the kernel's answer for ${report.line}`);
        if (want === "refuse") {
          assert.deepEqual(report.errors, ["blocking.refused: this browser gives a worker no way to wait for the page: a synchronous call is refused"]);
          return;
        }
        assert.deepEqual(report.answers, ["HELLO!"]);
        assert.deepEqual(report.big, expectedBig, "an answer longer than one piece arrives whole");
        assert.deepEqual(report.errors, ["test.fail"], "a failure on the page arrives as the worker's error, with its code");
        t.diagnostic(`${name} ${want} (${report.line}): median round trip ${median(report.times).toFixed(3)} ms over ${report.times.length} calls`);
      } finally {
        await browser.close();
      }
    });
  }
}
