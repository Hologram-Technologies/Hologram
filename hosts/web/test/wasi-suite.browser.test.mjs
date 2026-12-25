// The official WASI test suite's cases (fixtures/wasi-suite) through the WASI host in Chromium, Firefox and WebKit,
// as test/wasi-suite.test.mjs runs them in Node: in a page under the shell's own policy, over a workspace in memory,
// with the host's worker and jco as bundle.mjs makes them (run it first: `node bundle.mjs`). Playwright is taken from
// the global install (PLAYWRIGHT_MODULE overrides where).
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { ensureSuite } from "../fixtures/wasi-suite/build.mjs";
import { lines, problems, tally } from "./wasi-suite-cases.mjs";
import { noting } from "./page-errors.mjs";

await ensureSuite();
const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const policy = /<meta http-equiv="Content-Security-Policy" content="[^"]+">/.exec(await readFile(join(root, "console.html"), "utf8"))[0];
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/wasi-suite-test.html") { response.setHeader("content-type", types[".html"]); return response.end(`<!doctype html>${policy}<meta charset="utf-8"><title>WASI test suite</title>`); }
    const path = resolve(root, "." + decodeURIComponent(pathname));
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/wasi-suite-test.html`;
test.after(() => server.close());
// How many cases one page runs before a fresh page takes the next.
const AT_ONCE = 12;

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: the WASI test suite: every case passes, or is refused where the kernel must refuse it`, { timeout: 15 * 60 * 1000 }, async (t) => {
    const browser = await playwright[name].launch();
    // Playwright says "closed" of a page that crashed too, so which way it ended is printed (browser gone: before our close).
    const ended = (how, since) => () => console.log(`# ${name}: ${how} ${Date.now() - since} ms after it was opened`), gone = ended("the browser went away", Date.now());
    browser.on("disconnected", gone);
    try {
      // A fresh page for every AT_ONCE cases: one page that ran all of them held every transpiled component at once,
      // and WebKit closed it for memory on a shared runner. What is asked of each case is unchanged.
      const pin = JSON.parse(await readFile(join(root, "fixtures/wasi-suite/suite.json"), "utf8"));
      const names = Object.keys(pin.cases);
      const errors = [];
      const outcome = { jspi: null, results: [], workers: 0, retried: 0 };
      for (let from = 0; from < names.length; from += AT_ONCE) {
        const page = await browser.newPage();
        page.on("pageerror", (error) => errors.push(String(error)));
        page.on("crash", ended(`the page of cases ${from} to ${Math.min(from + AT_ONCE, names.length) - 1} crashed`, Date.now()));
        await page.goto(url);
        const part = await page.evaluate(async (wanted) => {
          const wasi = await import("./wasi.mjs");
          const { decideImports, memoryFolder } = await import("./test/wasi-cases.mjs");
          const { runSuiteCase } = await import("./test/wasi-suite-cases.mjs");
          const { workspaceProvider } = await import("./workspace.mjs");
          const bytes = async (path) => new Uint8Array(await (await fetch(path)).arrayBuffer());
          const pin = await (await fetch("./fixtures/wasi-suite/suite.json")).json();
          const files = {};
          for (const lang of new Set(wanted.map((caseName) => caseName.split("/")[0]))) files[lang] = await Promise.all((pin.trees[lang] ?? []).map(async ([path, label]) => [path, label === null ? null : await bytes(`./fixtures/wasi-suite/cases/fs/${lang}/${path}`)]));
          const context = { wasi, decide: decideImports, jspi: wasi.jspiAvailable(), folder: () => memoryFolder(workspaceProvider) };
          const results = [];
          for (const caseName of wanted) {
            const component = await bytes(`./fixtures/wasi-suite/cases/${caseName.replace("/", "-")}.wasm`);
            results.push({ name: caseName, ...(await runSuiteCase(pin.cases[caseName], { ...context, bytes: component, files: files[caseName.split("/")[0]] ?? [] })) });
          }
          return { jspi: context.jspi, results, workers: wasi.wasiWorkers(), retried: wasi.wasiTranspileRetries() };
        }, names.slice(from, from + AT_ONCE));
        outcome.jspi = part.jspi;
        outcome.results.push(...part.results);
        outcome.workers += part.workers;
        outcome.retried += part.retried;
        await page.close();
      }
      assert.equal(outcome.results.length, names.length, "every case was run");
      for (const line of lines(outcome.results)) t.diagnostic(line);
      t.diagnostic(`${name}, JSPI ${outcome.jspi}: ${JSON.stringify(tally(outcome.results))}`);
      t.diagnostic(`${name}: ${outcome.retried} transpile(s) were refused and asked a second time`);
      assert.deepEqual(problems(outcome.results, { jspi: outcome.jspi }), []);
      assert.equal(outcome.workers, 0, "no WASI worker is left");
      assert.deepEqual(errors, []);
    } finally { browser.off("disconnected", gone); await browser.close(); }
  });
}
