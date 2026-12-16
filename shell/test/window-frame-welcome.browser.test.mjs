// Hologram's window frame on a first visit, in Chromium, Firefox and WebKit: what a person types before clicking
// anything is in the welcome's own box, the one they can see, and nothing of it reaches the chat behind the welcome.
// The chat's box takes the keyboard when it loads; found 2026-12-16 by typing on a fresh visit: the words went to the
// hidden chat, Return sent them there, and the welcome stayed up with its box empty.
// Playwright is taken from the global install (PLAYWRIGHT_MODULE overrides where). Run `npm run precache` first.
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
const url = `http://127.0.0.1:${server.address().port}/`;
test.after(() => server.close());

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: words typed on a first visit, with nothing clicked, are in the welcome's box and not in the chat behind it`, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      await page.goto(`${url}window-frame.html`, { timeout: 90_000 });
      await page.locator("#welcome-field").waitFor({ timeout: 60_000 });
      // The chat behind the welcome is up, its box drawn: from here on it has had its chance to take the keyboard.
      const behind = page.frameLocator("#q").frameLocator("#chat").locator(".composer textarea");
      await behind.waitFor({ state: "attached", timeout: 120_000 });
      await page.waitForTimeout(1_000);

      await page.keyboard.type("hello");
      assert.equal(await page.inputValue("#welcome-field"), "hello", "the words are in the box the person sees");
      assert.equal(await behind.inputValue(), "", "nothing reached the chat behind the welcome");

      // Return sends them from the welcome: the welcome goes, and the chat that takes its place holds the keyboard.
      await page.keyboard.press("Enter");
      await page.locator("#welcome").waitFor({ state: "detached", timeout: 30_000 });
      await page.frameLocator("#q").frameLocator("#chat").getByText("hello", { exact: true }).first().waitFor({ timeout: 60_000 });
      await page.keyboard.type("next");
      assert.equal(await behind.inputValue(), "next", "once in, typing goes to the chat's box");
    } finally { await browser.close(); }
  });
}
