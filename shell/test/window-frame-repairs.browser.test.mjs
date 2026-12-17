// What a person met in Hologram's window frame on 2026-12-16, each held here in a browser: a panel's own tools are
// in sight, the chat page's notices reach the frame, the address bar says the view in front and no other, no picture
// floats until a person chooses it, and a key is kept however soon after the page opens it is given.
// The key is made up. Playwright is taken from the global install (PLAYWRIGHT_MODULE overrides where). Run `npm run precache` first.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".holo": "application/octet-stream", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = createServer(async (request, response) => {
  try {
    const path = resolve(root, "." + new URL(request.url, "http://localhost").pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/window-frame.html`;
test.after(() => server.close());

const entered = () => sessionStorage.setItem("hologram.entered", "1");
const open = async (context) => {
  const page = await context.newPage();
  await page.goto(url, { timeout: 90_000 });
  await page.waitForFunction(() => globalThis.hologramFrame?.state, null, { timeout: 60_000 });
  return page;
};
const add = (page, kind) => page.evaluate(async (kind) => {
  const { FRAME_CODES } = await import("./ui-surfaces.mjs");
  hologramFrame.send(FRAME_CODES.on.addTab, FRAME_CODES.kind[kind]); await hologramFrame.settled();
}, kind);
const bar = (page) => page.evaluate(() => document.querySelector('#bar-host [data-surface-id="bar-ask"]')?.innerText.trim() ?? "");

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: five views open in the panel, each with its own tools in sight, and the bar names the one in front`, async () => {
    const browser = await playwright[name].launch();
    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await context.addInitScript(entered);
      const page = await open(context), chat = page.frameLocator("#q");
      const idle = await bar(page);
      for (const kind of ["files", "terminal", "session", "changes", "preview"]) {
        await add(page, kind);
        await chat.locator("#aside .aside-chrome").waitFor({ state: "visible", timeout: 30_000 });
        assert.equal(await chat.locator("#aside .aside-chrome header").isVisible(), false, `${kind}: the chat page's second row of tabs is not shown`);
        await page.waitForFunction((was) => document.querySelector('#bar-host [data-surface-id="bar-ask"]')?.innerText.trim() !== was, idle, { timeout: 10_000 });
      }
      // A view the frame draws itself: the bar no longer says the one before it.
      const before = await bar(page);
      await add(page, "editor");
      await page.waitForFunction((was) => document.querySelector('#bar-host [data-surface-id="bar-ask"]')?.innerText.trim() !== was, before, { timeout: 10_000 });
      assert.equal(await bar(page), idle, "the bar says its own words, not the view before");
      assert.equal(await page.locator(".pict:visible").count(), 0, "no picture floats until a person chooses it");
    } finally { await browser.close(); }
  });

  // The page's own check of itself once took the store's lock, and the chat page then kept no key.
  for (const [wait, second] of [[0, false], [1, false], [2, false], [4, false], [8, false], [0, true]]) {
    test(`${name}: a key given ${wait} s after the page opens is ${second ? "refused in words while another tab writes" : "kept"}`, async () => {
      const browser = await playwright[name].launch();
      try {
        const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        await context.addInitScript(entered);
        if (second) await (await context.newPage()).goto(new URL("polite-locks.mjs", url).href).then(() => context.pages()[0].evaluate(() => new Promise((held) => { navigator.locks.request("holospace-store", () => { held(); return new Promise(() => {}); }); })));
        const page = await open(context), chat = page.frameLocator("#q");
        await page.waitForTimeout(wait * 1000);
        await page.evaluate(() => document.querySelector("#q").contentWindow.postMessage({ hologramFrame: 1, type: "keys" }, location.origin));
        const value = chat.locator('[data-surface-id="agent-key-value"]');
        // The chat page may not have been listening yet: its own button opens the same sheet.
        await value.waitFor({ state: "visible", timeout: 5_000 }).catch(() => chat.locator("#customize").click({ force: true }));
        await value.fill("made-up-key-not-real-0000");
        await chat.locator('[data-surface-id="agent-key-name"]').fill("made-up");
        await chat.locator('[data-surface-id="agent-key-keep"]').click();
        const kept = chat.getByText("Kept sealed as made-up", { exact: false });
        if (!second) await kept.waitFor({ timeout: 60_000 });
        else { await page.waitForTimeout(5_000); assert.equal(await kept.count(), 0, "nothing says it was kept"); assert.match(await chat.locator("body").innerText(), /another tab|read only|not kept/iu); }
      } finally { await browser.close(); }
    });
  }
}
