// The first visit to the site's root, held lean: until the first screen is drawn, the page asks for only what that
// screen needs. The service worker (which keeps the whole release for offline use: every kernel, Lean's, the
// toolchain) is registered once that screen is drawn, and Lean and the toolchain are fetched after it too, so on a first
// visit none of that takes the network from what the person is waiting for. Held here, in three browsers:
// - before the first screen: at most BUDGET_KB from this site, and no file of HELD_BACK;
// - after it: the worker is registered, keeps the release, and comes to control the page, so a later visit opens offline.
// Planted defect: OPEN_PLANT=1 registers the worker as the page starts, as it was before, and the budget fails.
// No editor is pinned here (ide.json is not served), so the first screen is the app's View; with an editor, it is the
// editor, which says when it has drawn. Run `npm run precache` first.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { noting } from "./page-errors.mjs";

/** The most this site may send before the first screen is drawn, in kilobytes. Measured 2026-12-03: about 3,900. */
export const BUDGET_KB = 5000;
/** What the first screen never needs: kept for offline, or fetched when first used. */
export const HELD_BACK = [/^\/lean-kernel\//, /^\/toolchain\//, /^\/kernels\/holospace-(agent|work|runtime)-kernel\.holo$/, /^\/machine\//, /^\/wasi/, /^\/terminal/, /^\/sw\.js$/];

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".holo": "application/octet-stream", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
let served = [];
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname.replace(/\/$/, "/index.html");
    if (pathname === "/ide.json" || pathname === "/origin.json") { response.statusCode = 404; return response.end("none"); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    const bytes = await readFile(path);
    served.push([Date.now(), pathname, bytes.length]);
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(bytes);
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;
test.after(() => server.close());

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a first visit to a new project (space.html#new) asks for only what its first screen needs, and keeps the rest once that screen is drawn`, { timeout: 300_000 }, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1389, height: 868 } });
      const errors = [];
      page.on("pageerror", noting(errors));
      // What is measured is the published site's first visit: this checkout's bundles were built for the run, so the tab
      // says so and space-start.mjs does not first hash the sources beside them (bundle-fresh.mjs), as it does in a checkout.
      await page.addInitScript(() => { try { sessionStorage.setItem("holospace:bundles", "as-published"); } catch { /* an opaque frame */ } });
      if (process.env.OPEN_PLANT === "1") await page.addInitScript(() => { if (location.pathname.endsWith("/space.html")) navigator.serviceWorker?.register("./sw.js"); });
      served = [];
      const started = Date.now();
      // The bare root now opens the agent-first home (home.mjs; held by test/agents.browser.test.mjs), which this
      // test does not measure yet. What it measures is the page it always did, by the home's own IDE link.
      await page.goto(`${url}space.html#new`);
      // The first screen: the app's View has said its height (space.mjs's "view" mark).
      await page.waitForFunction(() => performance.getEntriesByName("holospace:view").length > 0 || window.holospace?.error != null, null, { timeout: 120_000, polling: 25 });
      const drawnAt = Date.now();
      assert.deepEqual(await page.evaluate(() => [location.pathname, window.holospace.verdict, window.holospace.error]), ["/space.html", "verified", null]);
      // A request the page made before its first screen had reached the server by now, give or take the poll.
      const before = served.filter(([at]) => at <= drawnAt);
      const kb = Math.round(before.reduce((sum, [, , bytes]) => sum + bytes, 0) / 1024);
      const heldBack = before.map(([, path]) => path).filter((path) => HELD_BACK.some((rule) => rule.test(path)));
      const marks = await page.evaluate(() => Object.fromEntries(performance.getEntriesByType("mark").filter((m) => m.name.startsWith("holospace:")).map((m) => [m.name.slice(10), Math.round(m.startTime)])));
      t.diagnostic(`${name}: first screen ${drawnAt - started} ms after the root was asked for (kernel ${marks.kernel}, verdict ${marks.verdict}, view ${marks.view} ms into space.html); ${before.length} requests, ${kb} KB before it; budget ${BUDGET_KB} KB`);
      t.diagnostic(`${name}: the largest before it: ${[...before].sort((a, b) => b[2] - a[2]).slice(0, 5).map(([, path, bytes]) => `${path} ${Math.round(bytes / 1024)} KB`).join(", ")}`);
      assert.deepEqual(heldBack, [], "nothing held back for later was asked for before the first screen");
      assert.equal(before.filter(([, path]) => path === "/starter/app.holo").length, 1, "the starter is fetched once: its bytes, already held, are not asked for again");
      assert.ok(kb <= BUDGET_KB, `${kb} KB before the first screen, over the budget of ${BUDGET_KB} KB`);
      // After it: the release is kept, and the worker comes to control the page.
      await page.evaluate(() => navigator.serviceWorker.ready);
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 120_000 });
      const all = served.map(([, path]) => path);
      assert.ok(all.includes("/sw.js"), "the worker was registered once the screen was drawn");
      assert.ok(all.some((path) => /holospace-agent-kernel\.holo$/.test(path)), "the release, the kernels held back among it, is kept for offline");
      t.diagnostic(`${name}: kept for offline after it: ${served.length - before.length} requests, ${Math.round(served.filter(([at]) => at > drawnAt).reduce((sum, [, , bytes]) => sum + bytes, 0) / 1024)} KB`);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
