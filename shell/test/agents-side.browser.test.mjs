// The home's left bar (docs/GROK-BUILD-OBSERVED.md), in Chromium, Firefox and WebKit: its icons hide and show the
// sidebar; search opens one palette over chats, files and actions, driven by the keyboard; an action it lists does
// what the home's own button does; back and forward are off until there is somewhere to go. No project is opened.
// (Waits poll on a timer, not on animation frames.)
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const path = resolve(root, "." + (pathname === "/" ? "/index.html" : pathname));
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;
test.after(() => server.close());
const PROMPT = "Add a rule: a move to a taken square is not legal. Prove it.";


for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: the sidebar hides and shows; search lists actions, narrows as typed, and runs what is picked`, { timeout: 300_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1200, height: 860 } });
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      await page.addInitScript(() => { window.violations = []; document.addEventListener("securitypolicyviolation", (event) => window.violations.push(`${event.violatedDirective} ${event.blockedURI}`)); });
      await page.goto(url);
      await page.waitForFunction(() => location.pathname === "/agents.html", null, { timeout: 60_000, polling: 100 });
      const chat = page.frameLocator("#chat");
      await chat.locator("textarea").waitFor();

      // Back and forward have nowhere to go yet.
      assert.deepEqual([await page.isDisabled("#side-back"), await page.isDisabled("#side-forward")], [true, true]);

      // Hide and show: the chat takes the sidebar's room, and a control to bring it back is where the title is.
      const wide = () => page.evaluate(() => Math.round(document.getElementById("main").getBoundingClientRect().left));
      assert.ok((await wide()) > 200);
      await page.click("#side-hide");
      assert.equal(await page.isHidden("#side"), true);
      assert.equal(await wide(), 0);
      await page.click("#side-show");
      assert.equal(await page.isVisible("#side"), true);
      assert.equal(await page.isHidden("#side-show"), true);

      // Search: one palette; its tabs; with nothing typed and no project, the actions.
      await page.click("#side-find");
      await page.waitForSelector("#find:not([hidden])");
      assert.equal(await page.getAttribute(".find-input", "placeholder"), "Search chats, files, and actions…");
      assert.deepEqual(await page.locator(".find-tabs [role=tab]").allTextContents(), ["All", "Chats", "Files", "Actions"]);
      assert.deepEqual(await page.locator(".find-list h4").allTextContents(), ["Actions"]);
      const actions = await page.locator(".find-row .name").allTextContents();
      assert.deepEqual(actions, ["New chat", "Customize", "Show the panel", "Open a terminal", "Open in the editor", "Plan mode", "Agent mode", "Debug mode", "Ask mode"]);
      // Typing narrows; the arrow keys move; Enter runs: the panel opens on a terminal.
      await page.keyboard.type("term");
      assert.deepEqual(await page.locator(".find-row .name").allTextContents(), ["Open a terminal"]);
      await page.keyboard.press("Enter");
      await page.waitForSelector("#find", { state: "hidden" });
      await page.waitForSelector("#aside:not([hidden]) .aside-line");
      assert.deepEqual(await page.locator(".aside-tab [role=tab]").allTextContents(), ["Terminal"]);
      // With no project the terminal says so, and runs nothing.
      await page.fill(".aside-line", "check");
      await page.press(".aside-line", "Enter");
      await page.waitForFunction(() => /Start or open a project first/.test(document.querySelector(".aside-screen").textContent), null, { polling: 100 });
      await page.click(".aside-tab .x");
      await page.waitForSelector("#aside", { state: "hidden" });

      // A mode picked in the palette is the chat's mode; the Files tab says there is no project to search.
      await page.click("#side-find");
      await page.keyboard.type("mode");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowUp");
      assert.equal(await page.locator('.find-row[aria-selected="true"] .name').textContent(), "Plan mode");
      await page.keyboard.press("Enter");
      for (let i = 0; i < 50 && (await chat.locator(".composer").getAttribute("data-mode")) !== "plan"; i += 1) await page.waitForTimeout(100);
      assert.equal(await chat.locator(".composer").getAttribute("data-mode"), "plan");
      await page.click("#side-find");
      await page.locator(".find-tabs [role=tab]", { hasText: "Files" }).click();
      await page.waitForFunction(() => /Open a project to search its files\./.test(document.querySelector(".find-list").textContent), null, { polling: 100 });
      // Escape closes it, and the chat's box takes typing afterwards.
      await page.keyboard.press("Escape");
      await page.waitForSelector("#find", { state: "hidden" });
      await chat.locator("textarea").click();
      await page.keyboard.type("still here");
      assert.equal(await chat.locator("textarea").inputValue(), "still here");
      // A press outside the box closes it too.
      await page.click("#side-find");
      await page.mouse.click(20, 840);
      await page.waitForSelector("#find", { state: "hidden" });
      assert.deepEqual([await page.evaluate(() => window.violations), errors], [[], []]);
    } finally { await browser.close(); }
  });
}

// The home's state, its store and its vault are not a global of the page (security review of 2026-12-03): the chat's
// frame is of the same origin, and a global put them one property away from any script that ever ran there. The
// frame is not sandboxed: WebKit refuses a sandboxed page's own scripts and stylesheets under 'self'.
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: away from a loopback address, the home's state is no global of the page`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const context = await browser.newContext({ viewport: { width: 1200, height: 860 } });
      // The same site under a name that is not a loopback address: holo.test, answered by this test's server.
      await context.route("http://holo.test/**", async (route) => { const at = new URL(route.request().url()); const r = await fetch(new URL(at.pathname + at.search, url)); await route.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: Buffer.from(await r.arrayBuffer()) }); });
      const page = await context.newPage();
      await page.goto("http://holo.test/agents.html");
      await page.frameLocator("#chat").locator("textarea").waitFor({ timeout: 60_000 });
      assert.equal(await page.evaluate(() => typeof globalThis.holospaceHome), "undefined");
      const frame = page.frames().find((f) => f.url().endsWith("/agents-panel.html"));
      assert.equal(await frame.evaluate(() => typeof parent.holospaceHome), "undefined");
    } finally { await browser.close(); }
  });
}
