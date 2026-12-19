// The surface preview's page (ide-extension/media/surface-preview.mjs) in Chromium, Firefox and WebKit, under the
// policy extension.js gives it (its stylesheet, and its module by nonce with its imports from the extension's own
// files): the module's text is drawn; Q's branch is marked as not yet kept; text that is not a surface keeps the last
// good drawing and says why; a click selects an element and tells the editor; a button's action is shown, never run.
// Screenshots go to SCREENSHOTS (a folder) when it is set.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { writeSurface } from "../surface.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../ide-extension/media/", import.meta.url));
const NONCE = "0123456789abcdef0123456789abcdef";
const POLICY = `default-src 'none'; style-src 'self'; script-src 'nonce-${NONCE}' 'self'; img-src 'self' data:; font-src 'self';`;
const SHIM = "window.posted = []; window.acquireVsCodeApi = () => ({ postMessage: (m) => window.posted.push(m), getState: () => null, setState: () => {} });";
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="./surface-preview.css"><title>Preview</title></head>
<body><header id="bar" class="bar" role="status"></header><div id="surface" class="surface"></div>
<script nonce="${NONCE}">${SHIM}</script><script type="module" nonce="${NONCE}" src="./surface-preview.mjs"></script></body></html>`;
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/preview.html") { response.setHeader("content-type", "text/html"); response.setHeader("content-security-policy", POLICY); return response.end(PAGE); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".mjs": "text/javascript", ".css": "text/css" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/preview.html`;
test.after(() => server.close());

const E = (id, parent, slot, text = "", variant = "", action = "") => ({ id, parent, slot, text, variant, action });
const HOME = writeSurface({ module: "HomeSurface", elements: [
  E("home", "", "page"), E("bar", "home", "toolbar"), E("title", "bar", "heading", "Habits"), E("add", "bar", "button", "Add habit", "default", "habit add"),
  E("today", "home", "card"), E("today-title", "today", "card-title", "Today"), E("habits", "today", "list"),
  E("walk", "habits", "list-item", "Walk 20 minutes"), E("read", "habits", "list-item", "Read 10 pages"),
  E("streak", "home", "stat", "", "success"), E("streak-label", "streak", "stat-label", "Streak"), E("streak-value", "streak", "stat-value", "12 days"),
] });

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: the surface preview draws, follows, keeps its last good drawing, and selects`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await (await browser.newContext({ viewport: { width: 720, height: 560 } })).newPage();
      const violations = [];
      page.on("console", (m) => { if (/content security policy|refused|error/i.test(m.text())) violations.push(m.text()); });
      page.on("pageerror", (e) => violations.push(String(e)));
      await page.goto(url);
      await page.waitForFunction(() => window.posted?.some((m) => m.type === "ready"));
      const send = (text, source = "editor") => page.evaluate(([t, s]) => window.postMessage({ type: "surface", text: t, source: s }, "*"), [text, source]);
      await send(HOME);
      await page.waitForSelector('[data-surface-id="streak-value"]');
      assert.match(await page.textContent("#bar"), /HomeSurface · live from the editor · 12 elements, drawn in/);
      assert.equal(await page.getAttribute('[data-surface-id="streak"]', "data-tone"), "success");
      if (process.env.SCREENSHOTS) await page.screenshot({ path: join(process.env.SCREENSHOTS, `surface-preview-${name}.png`) });
      // Q's branch: marked as Q's, not yet kept.
      await send(HOME.replace('"Habits"', '"My habits"'), "q");
      await page.waitForFunction(() => /Q's branch, not yet kept/.test(document.getElementById("bar").textContent));
      assert.equal(await page.textContent('[data-surface-id="title"]'), "My habits");
      // Half-typed text: the last good drawing stays, and the bar says why.
      await send(HOME.replace("(nil SurfaceElement)", "(nil SurfaceElem"));
      await page.waitForFunction(() => document.getElementById("bar").dataset.tone === "warn");
      assert.match(await page.textContent("#bar"), /Showing the last good drawing/);
      assert.equal(await page.textContent('[data-surface-id="title"]'), "My habits");
      // A click on an element selects it; a button's action is shown, not run.
      await page.click('[data-surface-id="walk"]');
      await page.click('[data-surface-id="add"]');
      const out = await page.evaluate(() => ({ selects: window.posted.filter((m) => m.type === "select").map((m) => m.id), marked: [...document.querySelectorAll("[data-selected]")].map((n) => n.getAttribute("data-surface-id")) }));
      assert.deepEqual(out.selects, ["walk", "add"]);
      assert.deepEqual(out.marked, ["add"]);
      assert.equal(await page.locator("script").count(), 2, "the page's own two scripts, nothing from the surface");
      assert.deepEqual(violations, []);
    } finally { await browser.close(); }
  });
}
