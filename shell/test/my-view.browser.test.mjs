// My view in Hologram's Browser (agents-aside.mjs, my-view.mjs), in Chromium, Firefox and WebKit: a Browser tab
// showing a site live in the desktop app's own engine, one click shows the same content through the names track's
// views in the tab's place, and one click goes back to the page as its site draws it. The engine is the desktop app's
// bridge (window.hologramBrowser, browser.rs) answered here as the app answers it: browser_data's answer for the tab.
// Nothing of the answer runs: text that looks like markup is shown as text, and the page breaks no policy.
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
    // The page's own modules as they are, not a bundle a checkout may have built before this change.
    if (pathname === "/agents.bundle.mjs") return response.writeHead(404).end();
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
test.after(() => server.close());
const home = `http://127.0.0.1:${server.address().port}/agents.html`;

const SITE = "https://news.example.test/rain";
const ARTICLE = { "@context": "https://schema.org", "@type": "NewsArticle", headline: "Rain in the valley <img src=x onerror=window.ran=1>", author: { name: "A. Writer" }, datePublished: "2026-12-07", articleBody: "The first paragraph.\n\nThe second paragraph." };

// The desktop app's bridge, as browser.rs defines it: each call answered as the core answers it.
function bridge({ site, article }) {
  const heard = new Set();
  const calls = [];
  const say = (m) => setTimeout(() => { for (const f of heard) f(m); }, 5);
  const ok = async () => ({});
  window.__bridgeCalls = calls;
  Object.defineProperty(window, "hologramBrowser", { value: Object.freeze({
    open: async ({ id, url }) => { calls.push(["open", url]); say({ type: "page", id, url, title: "Rain", loading: false, back: false, forward: false, ms: 12 }); return {}; },
    navigate: ok, show: async (b) => { calls.push(["show"]); return {}; }, hide: async () => { calls.push(["hide"]); return {}; },
    back: ok, forward: ok, reload: ok, close: ok,
    snapshot: async () => ({ yaml: "", url: site, title: "Rain" }), act: ok,
    data: async ({ id }) => { calls.push(["data", id]); return { untrusted: true, evidence: "read from a rendered page", url: site, kappa: "blake3:" + "ab".repeat(32), data: { title: "Rain", description: "", canonical: site, og: {}, twitter: {}, jsonld: [JSON.stringify(article)], feeds: [], truncated: false } }; },
    onEvent: (f) => { heard.add(f); return () => heard.delete(f); },
  }) });
}

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: My view shows a live tab's content through the views, in its place, and one click goes back`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await (await browser.newContext({ viewport: { width: 1200, height: 860 } })).newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      await page.addInitScript(() => { window.violations = []; document.addEventListener("securitypolicyviolation", (event) => window.violations.push(`${event.violatedDirective} ${event.blockedURI}`)); });
      await page.addInitScript(bridge, { site: SITE, article: ARTICLE });
      await page.goto(home);
      // The page's modules load as they are (no bundle), so the toggle is live once agents.mjs has run.
      for (const until = Date.now() + 90_000; await page.isHidden("#aside"); await page.waitForTimeout(250)) {
        assert.ok(Date.now() < until, "the panel opens");
        await page.click("#aside-toggle");
      }
      await page.click('.aside-card[data-card="web"]');
      await page.fill(".aside-url", SITE);
      await page.press(".aside-url", "Enter");
      await page.waitForFunction(() => /live · \d+ ms/.test(document.querySelector("#aside .aside-path.live")?.textContent ?? ""));

      await page.click('#aside .aside-mode:text-is("My view")');
      await page.waitForSelector("#aside .my-view .v-reader");
      assert.equal(await page.textContent("#aside .v-reader .v-title"), ARTICLE.headline, "the headline, as text");
      assert.match(await page.textContent("#aside .v-reader .v-byline"), /^A\. Writer · /);
      assert.deepEqual(await page.$$eval("#aside .v-reader > p:not(.v-byline)", (all) => all.map((p) => p.textContent)), ["The first paragraph.", "The second paragraph."]);
      assert.equal(await page.locator("#aside .my-view img").count(), 0, "nothing of the answer became an element");
      assert.match(await page.textContent("#aside .my-view-evidence"), /^read from a rendered page · news\.example\.test · κ abababababab$/);
      assert.equal(await page.isHidden("#aside .aside-frames"), true, "the live page is put away while My view is shown");
      assert.ok((await page.evaluate(() => window.__bridgeCalls)).some(([call]) => call === "hide"));

      await page.click('#aside .my-view-back');
      await page.waitForSelector("#aside .aside-path.live");
      assert.equal(await page.locator("#aside .my-view").count(), 0);
      const calls = await page.evaluate(() => window.__bridgeCalls);
      assert.equal(calls.filter(([call]) => call === "open").length, 1, "the page was kept, not opened again");
      assert.equal(calls.filter(([call]) => call === "data").length, 1);
      assert.equal(await page.evaluate(() => window.ran), undefined);
      assert.deepEqual(await page.evaluate(() => window.violations), []);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
