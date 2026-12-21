// The SDK journey in space.html's Terminal, in Chromium, Firefox and WebKit, under the page's own Content-Security-Policy
// and Trusted Types: `init && check && build && verify && run` makes the canonical template app, proves it, builds the
// holo `npx prism-code init && build` makes, judges it and runs it; then one request, share and a verb the browser
// does not carry out. The toolchain is the one the shell pins, asked of the IDE's κ folder by label (answered here
// from test/.toolchain/, filled first, each file held to its label) and of the shell's own toolchain/ folder, so the
// browsers need no network. Nothing of the toolchain is fetched before a command needs it. Run `npm run precache`
// first, as for test/terminal.browser.test.mjs.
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
import { noting } from "./page-errors.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".css": "text/css" };
/** The holo `npx prism-code@<pinned> init app && build` writes (parity.test.mjs). */
const TEMPLATE_HOLO = "blake3:8170237bde6075d5547e12a0f2511395ea89b0058786618d2560570fe29dcb87";

// Every file a job takes, in the mirror, from Node first.
const scratch = await mkdtemp(join(tmpdir(), "toolchain-"));
test.after(() => rm(scratch, { recursive: true, force: true }));
const h = await openHolospace({ base: new URL("../", import.meta.url), fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
await fillMirror(await h.toolchain({ fetchBytes: mirrored, kernelFetch: async (url) => new Response(await readFile(fileURLToPath(url))), host: inProcessHost({ dir: scratch }) }).opened());
const app = labelOf(new Uint8Array(await readFile(join(root, "fixtures/template.proof.holo"))));

const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;
test.after(() => server.close());
const BROWSERS = (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",");
const SOURCE = `${TOOLCHAIN.source}${TOOLCHAIN.store}`;

for (const name of BROWSERS) {
  test(`${name}: space.html's Terminal runs init && check && build && verify && run, then run --input, share and dev, under the page's CSP`, { timeout: 600_000 }, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, acceptDownloads: true });
      const errors = [];
      page.on("pageerror", noting(errors));
      // The page's policy is its own; what it refuses is recorded.
      await page.addInitScript(() => { window.violations = []; document.addEventListener("securitypolicyviolation", (event) => window.violations.push(`${event.violatedDirective} ${event.blockedURI}`)); });
      // The IDE's κ folder, answered from the mirror by label; anything else there is not found.
      const routed = [];
      const own = [];
      page.on("request", (request) => { if (request.url().includes("/toolchain/")) own.push(request.url()); });
      await page.route(`${SOURCE}*`, async (route) => {
        const hex = /([0-9a-f]{64})$/.exec(route.request().url())?.[1];
        routed.push(hex);
        try { await route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/octet-stream" }, body: await readFile(new URL(`kappa/${hex}`, MIRROR)) }); }
        catch { await route.fulfill({ status: 404, body: "" }); }
      });
      await page.goto(`${url}space.html#app=${app}&holo=${encodeURIComponent(`${url}fixtures/template.proof.holo`)}`);
      await page.waitForFunction(() => window.holospace?.terminal !== undefined, null, { timeout: 120_000 });
      assert.equal(await page.evaluate(() => window.holospace.verdict), "verified");
      assert.deepEqual([routed, own], [[], []], "nothing of the toolchain is fetched before a command needs it");
      await page.evaluate(() => window.holospace.terminal.open());
      const run = (line) => page.evaluate(async (text) => {
        const started = performance.now();
        window.holospace.terminal.type(`${text}\r`);
        await window.holospace.terminal.idle();
        return { status: window.holospace.terminal.shell.status, ms: Math.round(performance.now() - started), screen: window.holospace.terminal.screen().join("\n") };
      }, line);
      const first = await run("init app && cd app && check && build && verify && run");
      t.diagnostic(`${name}: init && check && build && verify && run, the toolchain fetched (from the mirror): ${first.ms} ms`);
      assert.equal(first.status, 0, first.screen);
      const replaced = await page.evaluate(() => window.holospace.replaced.map((r) => ({ replaced: r.replaced, label: r.label })));
      assert.deepEqual(replaced.at(-1), { replaced: true, label: TEMPLATE_HOLO }, "the build replaced the running app, judged by the page's replace()");
      const built = await page.evaluate(async () => [...await window.holospace.terminal.workspace.readFile("app/app/.prism/build/app.holo")]);
      assert.equal(labelOf(new Uint8Array(built)), TEMPLATE_HOLO, "the holo npx prism-code makes from the same init, made in this browser");
      // A second build: everything is held in the store by label now, and nothing is fetched again.
      const before = routed.length;
      const again = await run("build --json");
      t.diagnostic(`${name}: a second build, its toolchain from the store: ${again.ms} ms`);
      assert.equal(again.status, 0, again.screen);
      assert.equal(routed.length, before, "the second build fetched nothing");
      const answered = await run("run --input hello");
      assert.equal(answered.status, 0, answered.screen);
      assert.match(answered.screen, /run --input hello\s*\nhello/);
      // share: no store chosen here, so the holo is handed over as a file, and the link printed.
      const [download, shared] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), run("share")]);
      assert.equal(shared.status, 0, shared.screen);
      assert.equal(download.suggestedFilename(), "app.holo");
      assert.equal(labelOf(new Uint8Array(await readFile(await download.path()))), TEMPLATE_HOLO);
      assert.match(shared.screen.replace(/\s+/g, ""), new RegExp(`open:https://uor\\.foundation/prism/holospace/space\\.html#app=${TEMPLATE_HOLO}`));
      const dev = await run("dev");
      assert.equal(dev.status, 69, dev.screen);
      assert.match(dev.screen, new RegExp(`npx prism-code@${TOOLCHAIN.prismCode.replaceAll(".", "\\.")} dev`));
      // A model that does not check stops the line at check, and nothing is handed to replace().
      await page.evaluate(async () => {
        const ws = window.holospace.terminal.workspace;
        const text = new TextDecoder().decode(await ws.readFile("app/app/src/App.lex.tex"));
        await ws.writeFile("app/app/src/App.lex.tex", new TextEncoder().encode(text.replace("\\begin{lexlean}", "\\begin{lexlean}\nthis is not LexLean\n")));
      });
      const count = await page.evaluate(() => window.holospace.replaced.length);
      const broken = await run("check && build && run");
      assert.equal(broken.status, 2, broken.screen);
      assert.equal(await page.evaluate(() => window.holospace.replaced.length), count);
      // LexLean itself, as lines of the page's terminal, through the page's own worker (kept open in Chromium and
      // Firefox, a fresh one in WebKit): what it says of the broken model, what its code means, and its version.
      const lex = await run("lexlean --diagnostic-format json check");
      assert.equal(lex.status, 1, lex.screen);
      const code = /"code":"(LL[A-Z][0-9]{4})"/.exec(lex.screen.replace(/\s+/g, ""))?.[1];
      assert.ok(code, lex.screen);
      const meant = await run(`explain ${code}`);
      assert.equal(meant.status, 0, meant.screen);
      assert.ok(meant.screen.includes(code), meant.screen);
      const version = await run("lexlean --version");
      assert.equal(version.status, 0, version.screen);
      assert.match(version.screen, /lexlean \d+\.\d+\.\d+/);
      // The same check again with nothing changed, as after a keystroke the editor has not saved: the workspace is at
      // the same label, so no folder is listed and no file is read again (step 1.15a). Reported, and held only to
      // being the same answer.
      const repeats = [];
      for (let i = 0; i < 5; i += 1) { const once = await run("lexlean --diagnostic-format json check"); assert.equal(once.status, 1, once.screen); repeats.push(once.ms); }
      repeats.sort((x, y) => x - y);
      console.log(`${name}: in the page's terminal, lexlean check ${lex.ms} ms first, then a median of ${repeats[2]} ms (${repeats[0]} to ${repeats[4]}) over 5 with nothing changed; explain ${meant.ms} ms, lexlean --version ${version.ms} ms`);
      assert.deepEqual(await page.evaluate(() => window.violations), [], "nothing the page's policy refuses was asked for");
      assert.equal(await page.evaluate(() => window.holospace.terminal.processes()), 0);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}
