// A web page with nothing structured in it is read by what its head says: a preview and its feeds (views-feed.mjs).
import assert from "node:assert/strict";
import test from "node:test";
import { dataOf, previewOf, viewsFor } from "../views.mjs";

const enc = new TextEncoder();
const PAGE = `<!doctype html><html><head><title>Fallback &amp; title</title>
<meta property="og:title" content="Storm reaches the coast">
<meta name="description" content="Plain description.">
<meta property='og:description' content='Winds of 90 mph &mdash; &lt;b&gt;live&lt;/b&gt; updates.'>
<meta property="og:image" content="/media/storm.jpg"><meta property="og:site_name" content="Example News"><meta property="og:type" content="article">
<link rel="canonical" href="https://news.example/2026/storm">
<link rel="alternate" type="application/rss+xml" title="Top stories" href="/rss/top.xml">
<link rel="alternate" type="application/atom+xml" href="https://feeds.example/atom">
<link rel="alternate" type="text/html" hreflang="fr" href="/fr/">
<link rel="alternate" type="application/rss+xml" href="http://insecure.example/rss">
<!-- <meta property="og:title" content="In a comment"> -->
<script>document.title = '<meta property="og:site_name" content="From a script">';</script>
</head><body><h1>Body heading</h1><p>Body text.</p></body></html>`;

test("a page's head reads as its preview: title, description, picture, site, address and feeds, each https and whole", () => {
  assert.deepEqual(previewOf(PAGE, "https://news.example/2026/storm?ref=x"), {
    title: "Storm reaches the coast", description: "Winds of 90 mph — live updates.", image: "https://news.example/media/storm.jpg", site: "Example News",
    address: "https://news.example/2026/storm", kind: "article",
    feeds: [{ title: "Top stories", address: "https://news.example/rss/top.xml", type: "application/rss+xml" }, { title: "", address: "https://feeds.example/atom", type: "application/atom+xml" }],
  });
  // With no address to make others whole against, a relative address is left out; the title falls back to <title>, with anything that reads as a tag removed.
  const bare = previewOf("<html><head><title>Only a &lt;title&gt;</title><meta property=og:image content=/a.jpg></head></html>");
  assert.deepEqual([bare.title, bare.image, bare.address, bare.feeds], ["Only a", "", "", []]);
});

test("what is not a page, or states no title, has no preview; a page's body and scripts are never its preview", () => {
  for (const other of ["Plain words about <title> tags.", "{\"title\":\"json\"}", "<svg xmlns='http://www.w3.org/2000/svg'><title>x</title></svg>", "<html><head></head><body><p>No title.</p></body></html>", "", null]) assert.equal(previewOf(other, "https://e.example/"), null, String(other));
  const read = previewOf(PAGE, "https://news.example/");
  assert.ok(!JSON.stringify(read).includes("Body") && !JSON.stringify(read).includes("From a script") && !JSON.stringify(read).includes("In a comment"));
});

test("the preview is the view only when nothing else fits, and is kept as a view a page record may hold", () => {
  assert.deepEqual(viewsFor(dataOf(enc.encode(PAGE), "https://news.example/2026/storm")), [{ view: "preview", type: "page" }]);
  const article = PAGE.replace("</head>", '<script type="application/ld+json">{"@context":"https://schema.org","@type":"NewsArticle","headline":"H","articleBody":"B"}</script></head>');
  assert.deepEqual(viewsFor(dataOf(enc.encode(article), "https://news.example/")).map((fit) => fit.view), ["reader"]);
  assert.deepEqual(viewsFor(dataOf(enc.encode("Plain words, no markup at all."))), [{ view: "text", type: "text" }]);
  assert.deepEqual(viewsFor(dataOf(enc.encode("<html><body><p>Page.</p></body></html>"))), []);
});
