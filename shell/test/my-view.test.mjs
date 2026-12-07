// My view (shell/my-view.mjs): a tab's browser_data answer read as the names track's views. Its JSON-LD gives the
// views it states; with none, its own preview tags give one reader; with neither, nothing is offered. Every part is
// read as data: a block that is not JSON is left out, and text that looks like markup stays text.
import assert from "node:assert/strict";
import test from "node:test";
import { previewNode, viewsOfAnswer, viewsOfBytes } from "../my-view.mjs";
import { readerOf } from "../views.mjs";

const answer = (data, url = "https://news.example.test/a") => ({ untrusted: true, evidence: "read from a rendered page", url, kappa: "blake3:" + "0".repeat(64), data: { title: "", description: "", canonical: null, og: {}, twitter: {}, jsonld: [], feeds: [], truncated: false, ...data } });

test("an article the page states is offered as a reader, with its own words", () => {
  const article = { "@context": "https://schema.org", "@type": "NewsArticle", headline: "Rain in the valley", author: { name: "A. Writer" }, datePublished: "2026-12-07", articleBody: "First paragraph.\n\nSecond." };
  const got = viewsOfAnswer(answer({ jsonld: [JSON.stringify(article)] }));
  assert.deepEqual(got.views.map((v) => v.view), ["reader"]);
  assert.equal(got.preview, false);
  assert.equal(readerOf(got.data).title, "Rain in the valley");
  assert.equal(readerOf(got.data).author, "A. Writer");
});

test("a page of several articles is offered as a feed first, from a @graph", () => {
  const graph = { "@context": "https://schema.org", "@graph": [1, 2, 3].map((n) => ({ "@type": "NewsArticle", headline: `Story ${n}`, url: `https://news.example.test/${n}`, datePublished: "2026-12-07" })) };
  const got = viewsOfAnswer(answer({ jsonld: [JSON.stringify(graph)] }));
  assert.equal(got.views[0].view, "feed");
});

test("with no stated article, the page's preview tags give one reader; markup in them stays text", () => {
  const got = viewsOfAnswer(answer({ title: "Shop", og: { "og:title": ["<img src=x onerror=alert(1)>Shoes"], "og:description": ["Good shoes."], "og:image": ["https://cdn.example.test/s.jpg"] } }));
  assert.equal(got.preview, true);
  assert.deepEqual(got.views.map((v) => v.view), ["reader"]);
  const reader = readerOf(got.data);
  assert.equal(reader.title, "<img src=x onerror=alert(1)>Shoes", "kept as the text it is; views-dom places it with textContent");
  assert.equal(reader.text, "Good shoes.");
});

test("a block that is not JSON is left out; a page that states nothing is offered nothing", () => {
  const got = viewsOfAnswer(answer({ jsonld: ["{ not json", "alert(1)"] }));
  assert.deepEqual(got.views, []);
  assert.equal(got.data.nodes.length, 0);
  assert.equal(previewNode({}), null);
});

test("outside the desktop app, a page's bytes are read as views.mjs reads any object", () => {
  const html = `<html><head><script type="application/ld+json">${JSON.stringify({ "@type": "Article", headline: "From bytes", articleBody: "Body." })}</script></head></html>`;
  const got = viewsOfBytes(new TextEncoder().encode(html));
  assert.deepEqual(got.views.map((v) => v.view), ["reader"]);
});
