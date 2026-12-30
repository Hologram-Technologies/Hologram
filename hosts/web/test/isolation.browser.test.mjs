// The project page cross-origin isolated by the site's service worker (sw.js), in Chromium, Firefox and WebKit, served
// as GitHub Pages serves it (no headers of the site's own): a project in the URL opens isolated after one reload, and
// runs, its workers isolated with it; the same page with no project, waiting for the page that opened it
// (openProject), is not, and still takes the project from its opener; and the pages left as they were (space.html with
// its players and the Prism IDE frame, agents.html with its Browser tab, the home page) are not isolated.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { previewZone } from "./preview-zone.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".css": "text/css" };
const site = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://x").pathname);
    const path = resolve(root, "." + (pathname.endsWith("/") ? `${pathname}index.html` : pathname));
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("access-control-allow-origin", "*");
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
const host = createServer((_request, response) => { response.setHeader("content-type", "text/html"); response.end(`<!doctype html><meta charset="utf-8"><title>host</title>`); });
await Promise.all([new Promise((r) => site.listen(0, "127.0.0.1", r)), new Promise((r) => host.listen(0, "localhost", r))]);
const zone = await previewZone();
test.after(() => { site.close(); host.close(); zone.close(); });
const HS = `http://127.0.0.1:${site.address().port}/`;

const PROJECT = {
  title: "Isolated", template: "node",
  files: {
    "package.json": JSON.stringify({ name: "isolated", version: "1.0.0", scripts: { start: "node index.js" }, dependencies: {} }),
    "index.js": `console.log("shared memory:", typeof SharedArrayBuffer, globalThis.crossOriginIsolated === true);`,
  },
};
const encoded = Buffer.from(JSON.stringify(PROJECT)).toString("base64url");

// Asked of the page again across its reload: the reload ends the document a question was asked in.
async function settled(page, fn, until, ms = 60000) {
  const end = Date.now() + ms;
  for (;;) {
    try { const value = await page.evaluate(fn); if (until(value)) return value; } catch { /* navigating */ }
    if (Date.now() > end) return page.evaluate(fn).catch((error) => `unanswered: ${error.message}`);
    await page.waitForTimeout(250);
  }
}
const terminalOf = () => document.querySelector("pre.terminal")?.textContent ?? "";

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: the project page is isolated when its URL carries the project, and no other page is`, { timeout: 300000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const context = await browser.newContext();
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));

      await page.goto(`${HS}project.html?zones=${encodeURIComponent(zone.zone)}#project=${encoded}`);
      assert.equal(await settled(page, () => globalThis.crossOriginIsolated, (v) => v === true), true, "the project page is cross-origin isolated");
      const ran = await settled(page, terminalOf, (t) => t.includes("shared memory:"), 120000);
      assert.match(ran, /shared memory: function true/, `its program runs in an isolated worker, with shared memory: ${ran.slice(-800)}`);

      // With no project in its URL it waits for its opener, and is not isolated, so the opener can reach it.
      await page.goto(`${HS}project.html?zones=${encodeURIComponent(zone.zone)}`);
      assert.equal(await page.evaluate(() => navigator.serviceWorker.controller !== null), true, "the service worker controls the page");
      assert.equal(await page.evaluate(() => globalThis.crossOriginIsolated), false, "a project page with no project is not isolated");
      const opener = await context.newPage();
      await opener.goto(`http://localhost:${host.address().port}/`);
      const [popup] = await Promise.all([opener.waitForEvent("popup"), opener.evaluate(async ({ HS, PROJECT }) => { (await import(`${HS}sdk.mjs`)).default.openProject(PROJECT, { origin: HS }); }, { HS, PROJECT })]);
      assert.equal(await popup.evaluate(() => globalThis.crossOriginIsolated), false, "opened by openProject, it is not isolated");
      const given = await settled(popup, terminalOf, (t) => t.includes("shared memory:"), 120000);
      assert.match(given, /shared memory: undefined false/, `its opener's project runs there, without shared memory: ${given.slice(-800)}`);

      // The pages left as they were.
      for (const path of ["space.html", "agents.html", "index.html"]) {
        const other = await context.newPage();
        const response = await other.goto(`${HS}${path}`);
        assert.equal(response.headers()["cross-origin-opener-policy"], undefined, `${path} has no COOP`);
        assert.equal(await other.evaluate(() => globalThis.crossOriginIsolated), false, `${path} is not isolated`);
        await other.close();
      }
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
