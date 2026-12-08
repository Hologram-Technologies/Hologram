// A web page as LexLean surface data (web-page.mjs): what a page says, drawn by the one renderer; never its code.
import assert from "node:assert/strict";
import test from "node:test";
import { addressOf, formAddress, pageToSurface, surfaceOfPage, webFetch } from "../web-page.mjs";
import { checkSurface } from "../surface.mjs";

const SEARCH = `<!doctype html><html><head><title>google - Search</title><style>body{}</style><script>alert(1)</script></head>
<body><form action="/search" method="GET"><input type="hidden" name="hl" value="en"><input name="q" type="text" aria-label="Search" value="google"><button type="submit">Search</button></form>
<div id="search"><div class="g"><a href="https://www.google.com/"><h3>Google</h3></a><div>Search the world&#39;s information, including webpages &amp; images.</div></div>
<div class="g"><a href="https://en.wikipedia.org/wiki/Google"><h3>Google - Wikipedia</h3></a><p>Google LLC is an <a href="/wiki/American">American</a> technology company.</p></div></div>
<ul><li><a href="/maps">Maps</a></li><li>Plain item</li></ul><p style="display:none">hidden words</p><iframe src="https://ads.example"></iframe>
<a href="javascript:void(0)">Run</a><img src="x.png" alt="a picture"></body></html>`;

test("a search page becomes a surface: its form, each result a link, its lists; no script, style, frame or hidden text", () => {
  const { elements, title, forms } = pageToSurface(SEARCH, "https://www.google.com/search?q=google");
  checkSurface(elements);
  assert.equal(title, "google - Search");
  const text = JSON.stringify(elements);
  for (const gone of ["alert(1)", "body{}", "ads.example", "hidden words", "javascript:"]) assert.ok(!text.includes(gone), `${gone} is not drawn`);
  const links = elements.filter((e) => e.slot === "button" && e.variant === "link");
  assert.deepEqual(links.map((e) => [e.text, e.action]).slice(0, 4), [
    ["Google", "web open https://www.google.com/"],
    ["Google - Wikipedia", "web open https://en.wikipedia.org/wiki/Google"],
    ["American", "web open https://www.google.com/wiki/American"],
    ["Maps", "web open https://www.google.com/maps"],
  ]);
  assert.ok(elements.some((e) => e.slot === "text" && e.text === "Search the world's information, including webpages & images."));
  assert.ok(elements.some((e) => e.slot === "list-item" && e.text === "Plain item"));
  const [formId, info] = Object.entries(forms)[0];
  const input = elements.find((e) => e.parent === formId && e.slot === "input");
  assert.equal(input.text, "Search");
  assert.ok(elements.some((e) => e.parent === formId && e.slot === "button" && e.text === "Search" && e.action === ""), "the form's button sends it");
  assert.equal(formAddress(info, { [input.id]: "lexlean" }), "https://www.google.com/search?hl=en&q=lexlean");
});

test("an article keeps its headings and paragraphs in order, and a long page stays within a surface's bounds", () => {
  const long = `<h1>Title</h1>${"<p>word </p>".repeat(3000)}<p>${"x".repeat(5000)}</p>`;
  const { elements } = pageToSurface(long, "https://example.org/a");
  checkSurface(elements);
  assert.equal(elements[1].slot, "heading");
  assert.equal(elements[1].text, "Title");
  assert.ok(elements.length <= 900);
  assert.ok(elements.every((e) => e.text.length <= 2000));
});

test("plain text, and something that is no page, are said as what they are", () => {
  const t = surfaceOfPage({ bytes: new TextEncoder().encode("one\n\ntwo"), type: "text/plain", url: "https://x.org/r.txt" });
  assert.deepEqual(t.elements.slice(1).map((e) => e.text), ["one", "two"]);
  const b = surfaceOfPage({ bytes: new Uint8Array([0, 1]), type: "image/png", url: "https://x.org/i.png" });
  assert.match(b.elements[1].text, /image\/png: not drawn here/);
});

test("the address bar takes a URL, a host, or words to search", () => {
  assert.equal(addressOf("https://example.org/a"), "https://example.org/a");
  assert.equal(addressOf("example.org/docs"), "https://example.org/docs");
  assert.equal(addressOf("lean prover"), "https://lite.duckduckgo.com/lite/?q=lean%20prover");
  assert.equal(addressOf("  "), null);
  assert.equal(addressOf("lean prover", null), null, "words, for a caller that shows them its own way");
  assert.equal(addressOf("example.org", null), "https://example.org/");
  assert.equal(addressOf("javascript:alert(1)", null), null);
});

test("a site that refuses a page is read through the extension when there is one, and refused by name when not", async () => {
  const refusing = async () => { throw new TypeError("Failed to fetch"); };
  await assert.rejects(webFetch("https://www.google.com/", { fetch: refusing }), (e) => e.code === "web.unreadable" && /browser extension/.test(e.message));
  const routerFetch = async (id, url) => ({ status: 200, headers: [["content-type", "text/html"]], body: new TextEncoder().encode("<p>hi</p>"), url });
  const got = await webFetch("https://www.google.com/", { fetch: refusing, extension: "abc", routerFetch });
  assert.equal(got.via, "extension");
  await assert.rejects(webFetch("file:///etc/passwd"), (e) => e.code === "web.scheme");
});

test("a hostile page cannot stall the reader: unclosed tags and quotes, deep nesting, a huge page", () => {
  const nasty = `<a href="${'"'.repeat(20000)}${"<div ".repeat(20000)}${"'x".repeat(20000)}`;
  const t = performance.now();
  pageToSurface(nasty, "https://x.org/");
  pageToSurface("<ul><li>".repeat(3000) + "<p>x</p>".repeat(3000), "https://x.org/");
  assert.ok(performance.now() - t < 2000, "linear time");
});

test("a search engine's redirect link is taken to the result it names", () => {
  const { elements } = pageToSurface('<a href="//duckduckgo.com/l/?uddg=https%3A%2F%2Flean-lang.org%2F&rut=x">Lean</a><p><a href="/url?q=https://example.org/a&sa=U">Ex</a></p>', "https://lite.duckduckgo.com/lite/?q=lean");
  assert.deepEqual(elements.filter((e) => e.variant === "link").map((e) => e.action), ["web open https://lean-lang.org/", "web open https://lite.duckduckgo.com/url?q=https://example.org/a&sa=U"]);
  assert.equal(pageToSurface('<p><a href="/url?q=https://example.org/a">Ex</a></p>', "https://www.google.com/search").elements.find((e) => e.variant === "link").action, "web open https://example.org/a");
});
