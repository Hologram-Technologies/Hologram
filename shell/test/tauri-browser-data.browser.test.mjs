// The reader behind the desktop app's browser_data (desktop-tauri/src-tauri/src/browser_data.js), run on a page in
// Chromium, Firefox and WebKit, the engines the app's tabs are made of (WebView2, WKWebView, WebKitGTK): every JSON-LD
// block as text, the feed links, the preview tags, addresses made absolute, and the bounds kept with `truncated` said.
// Running it in an isolated world, so the page's own script cannot change what it reads, is CDP's part on Windows
// (src/cdp.rs read_data) and is not checked here.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const reader = await readFile(new URL("../../desktop-tauri/src-tauri/src/browser_data.js", import.meta.url), "utf8");

const ARTICLE = `<!doctype html><html><head><meta charset=utf-8><title>A story</title>
<meta name="Description" content="What happened">
<link rel="canonical" href="/story">
<meta property="og:title" content="A story"><meta property="og:image" content="/a.png"><meta property="og:image" content="/b.png">
<meta name="twitter:card" content="summary">
<link rel="alternate" type="application/rss+xml" title="News" href="/feed.xml">
<link rel="alternate" type="application/feed+json" href="feed.json">
<link rel="alternate" hreflang="fr" href="/fr">
<script type="application/ld+json">{"@type":"NewsArticle","headline":"A story"}</script>
<script type="Application/LD+JSON">{"@type":"Organization"}</script>
</head><body>text</body></html>`;
const MANY = `<!doctype html><title>many</title>${Array.from({ length: 70 }, (_, i) => `<script type="application/ld+json">{"n":${i}}</script>`).join("")}`;
const pages = { "/story.html": ARTICLE, "/many.html": MANY };
const server = createServer((request, response) => {
  const page = pages[new URL(request.url, "http://localhost").pathname];
  if (!page) return response.writeHead(404).end();
  response.setHeader("content-type", "text/html; charset=utf-8");
  response.end(page);
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
test.after(() => server.close());

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a tab's structured data is read as the app's reader reads it`, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      const at = `http://127.0.0.1:${server.address().port}`;
      await page.goto(`${at}/story.html`);
      const data = JSON.parse(await page.evaluate(reader));
      assert.equal(data.title, "A story");
      assert.equal(data.description, "What happened");
      assert.equal(data.canonical, `${at}/story`);
      assert.deepEqual(data.og, { "og:title": ["A story"], "og:image": ["/a.png", "/b.png"] });
      assert.deepEqual(data.twitter, { "twitter:card": ["summary"] });
      assert.deepEqual(data.jsonld, ['{"@type":"NewsArticle","headline":"A story"}', '{"@type":"Organization"}']);
      assert.deepEqual(data.feeds, [
        { href: `${at}/feed.xml`, type: "application/rss+xml", title: "News" },
        { href: `${at}/feed.json`, type: "application/feed+json", title: "" },
      ]);
      assert.equal(data.truncated, false);

      await page.goto(`${at}/many.html`);
      const many = JSON.parse(await page.evaluate(reader));
      assert.equal(many.jsonld.length, 64);
      assert.equal(many.truncated, true, "what does not fit is said");
    } finally { await browser.close(); }
  });
}

