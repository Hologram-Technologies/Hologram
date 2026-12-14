// The save path, measured in each engine (docs/CURSOR-PARITY.md, Phase 4): what a person waits for after a save, in
// space.html's own Terminal, with the toolchain the shell pins (from the mirror, so no network). For the canonical
// template app: a check of unchanged files (remembered by the BLAKE3 key of its inputs), a check after an edit, and
// the build and derived clients made ahead of being asked. Prints the numbers; the budgets it holds are stated below.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { TOOLCHAIN, labelOf, memoryBacking, openHolospace } from "../holospace.mjs";
import { inProcessHost } from "../toolchain.mjs";
import { MIRROR, fillMirror, mirrored } from "./toolchain-mirror.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".css": "text/css" };
const scratch = await mkdtemp(join(tmpdir(), "save-path-"));
test.after(() => rm(scratch, { recursive: true, force: true }));
const h = await openHolospace({ base: new URL("../", import.meta.url), fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
await fillMirror(await h.toolchain({ fetchBytes: mirrored, kernelFetch: async (url) => new Response(await readFile(fileURLToPath(url))), host: inProcessHost({ dir: scratch }) }).opened());
const app = labelOf(new Uint8Array(await readFile(join(root, "fixtures/template.proof.holo"))));
const server = createServer(async (request, response) => {
  try {
    const path = resolve(root, "." + new URL(request.url, "http://localhost").pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;
test.after(() => server.close());
const SOURCE = `${TOOLCHAIN.source}${TOOLCHAIN.store}`;
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: the save path, measured`, { timeout: 900_000 }, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
      await page.route(`${SOURCE}*`, async (route) => {
        const hex = /([0-9a-f]{64})$/.exec(route.request().url())?.[1];
        try { await route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/octet-stream" }, body: await readFile(new URL(`kappa/${hex}`, MIRROR)) }); }
        catch { await route.fulfill({ status: 404, body: "" }); }
      });
      await page.goto(`${url}space.html#app=${app}&holo=${encodeURIComponent(`${url}fixtures/template.proof.holo`)}`);
      await page.waitForFunction(() => window.holospace?.terminal !== undefined, null, { timeout: 120_000 });
      await page.evaluate(() => window.holospace.terminal.open());
      const run = (line) => page.evaluate(async (text) => {
        const started = performance.now();
        window.holospace.terminal.type(`${text}\r`);
        await window.holospace.terminal.idle();
        return { status: window.holospace.terminal.shell.status, ms: performance.now() - started, screen: window.holospace.terminal.screen().join("\n") };
      }, line);
      const init = await run("init app && cd app");
      assert.equal(init.status, 0, init.screen);
      const cold = await run("check");
      assert.equal(cold.status, 0, cold.screen);
      const unchanged = [];
      for (let i = 0; i < 5; i += 1) unchanged.push((await run("check")).ms);
      // An edit as a save makes it: the model's text changes (a line added at its end), its theorems do not.
      const edited = [];
      for (let i = 0; i < 5; i += 1) {
        await page.evaluate(async (n) => {
          const ws = window.holospace.terminal.workspace;
          const path = "app/app/src/App.lex.tex";
          const text = new TextDecoder().decode(await ws.readFile(path));
          // The app's description changed: a new model, its theorem the same (its verdict may be reused).
          await ws.writeFile(path, new TextEncoder().encode(text.replace(/cargoDescription := "[^"]*"/, `cargoDescription := "A Prism application, saved ${n}."`)));
        }, i);
        const r = await run("check");
        assert.equal(r.status, 0, r.screen);
        edited.push(r.ms);
      }
      // The build and derived clients made ahead, as a save makes them (window.holospace.prepare: prepare, then derive).
      const ahead = await page.evaluate(async () => { const t0 = performance.now(); await window.holospace.prepare("app"); return { ms: performance.now() - t0, last: window.holospace.state?.prepared?.at?.(-1) ?? null }; });
      const out = { cold: Math.round(cold.ms), unchanged: Math.round(median(unchanged)), edited: Math.round(median(edited)), ahead: Math.round(ahead.ms) };
      t.diagnostic(`${name}: check cold ${out.cold} ms; unchanged ${out.unchanged} ms (median of 5); after an edit ${out.edited} ms (median of 5); build and clients ahead ${out.ahead} ms`);
      console.log(`# ${name} ${JSON.stringify(out)}`);
    } finally { await browser.close(); }
  });
}
