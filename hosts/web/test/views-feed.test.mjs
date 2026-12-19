// The feed and gallery views (hosts/web/views-feed.mjs): what is read from RSS, Atom, JSON Feed and schema.org, and
// that nothing of an item's markup survives but its words and its first image's address.
import assert from "node:assert/strict";
import test from "node:test";
import { dataOf, feedOf, galleryOf, imageType, viewsFor } from "../views.mjs";
import { ITEMS_MAXIMUM, SUMMARY_MAXIMUM } from "../views-feed.mjs";

const enc = new TextEncoder();
const of = (text) => dataOf(enc.encode(text));

const ATOM = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>The Blog</title><link href="https://blog.example/"/>
<entry><title type="html">One &amp; only</title><link rel="alternate" href="https://blog.example/one"/><link rel="edit" href="https://blog.example/edit"/>
<updated>2026-12-01T10:00:00Z</updated><content type="html">&lt;p&gt;Hello &lt;b&gt;world&lt;/b&gt;.&lt;/p&gt;&lt;img src="https://cdn.jsdelivr.net/gh/a/b@1/p.png" onerror="alert(1)"&gt;&lt;script&gt;steal()&lt;/script&gt;</content></entry>
<entry><title>Two</title><link href="http://blog.example/two"/><published>2026-11-30</published><summary>Short.</summary></entry>
</feed>`;

const RSS = `<rss version="2.0"><channel><title>News</title><link>https://news.example/</link>
<item><title><![CDATA[Lead <story>]]></title><link>https://news.example/lead</link><pubDate>Mon, 07 Dec 2026 09:00:00 GMT</pubDate>
<description><![CDATA[<p>${"word ".repeat(100)}</p>]]></description><enclosure url="https://cdn.jsdelivr.net/gh/a/b@1/lead.jpg" type="image/jpeg"/></item>
<item><title>Audio</title><link>javascript:alert(1)</link><enclosure url="https://news.example/a.mp3" type="audio/mpeg"/></item>
</channel></rss>`;

test("an Atom feed is a feed: each entry's title, words, first image, time, source and link, and nothing else of its markup", () => {
  const data = of(ATOM);
  assert.deepEqual(viewsFor(data), [{ view: "feed", type: "feed" }]);
  assert.deepEqual(feedOf(data), { title: "The Blog", more: 0, items: [
    { title: "One & only", summary: "Hello world .", image: "https://cdn.jsdelivr.net/gh/a/b@1/p.png", time: "2026-12-01T10:00:00Z", source: "The Blog", link: "https://blog.example/one" },
    { title: "Two", summary: "Short.", image: "", time: "2026-11-30", source: "The Blog", link: "" },
  ] });
});

test("an RSS feed is a feed: CDATA is words, a long summary is cut, an enclosure that is not an image is not one, a link that is not https is dropped", () => {
  const feed = feedOf(of(RSS));
  assert.equal(feed.title, "News");
  assert.deepEqual([feed.items[0].title, feed.items[0].link, feed.items[0].image, feed.items[0].time], ["Lead", "https://news.example/lead", "https://cdn.jsdelivr.net/gh/a/b@1/lead.jpg", "Mon, 07 Dec 2026 09:00:00 GMT"]);
  assert.equal(feed.items[0].summary.length, SUMMARY_MAXIMUM);
  assert.ok(feed.items[0].summary.endsWith("…"));
  assert.deepEqual([feed.items[1].title, feed.items[1].link, feed.items[1].image], ["Audio", "", ""]);
});

test("a JSON Feed, and a page with several schema.org articles, are feeds; more items than are shown are counted", () => {
  const json = feedOf(of(JSON.stringify({ version: "https://jsonfeed.org/version/1.1", title: "J", items: [{ id: "1", title: "A", content_html: "<p>Body <img src='https://cdn.jsdelivr.net/x.png'></p>", url: "https://j.example/a", date_published: "2026-12-07T00:00:00Z" }, ...Array.from({ length: ITEMS_MAXIMUM + 4 }, (_, i) => ({ id: String(i), content_text: "t" }))] })));
  assert.deepEqual(json.items[0], { title: "A", summary: "Body", image: "https://cdn.jsdelivr.net/x.png", time: "2026-12-07T00:00:00Z", source: "J", link: "https://j.example/a" });
  assert.deepEqual([json.items.length, json.more], [ITEMS_MAXIMUM, 5]);
  const page = of(`<html><script type="application/ld+json">[{"@type":"NewsArticle","headline":"H1","url":"https://n.example/1","image":{"@type":"ImageObject","url":"https://cdn.jsdelivr.net/1.jpg"},"publisher":{"name":"N"},"datePublished":"2026-12-07"},{"@type":"BlogPosting","headline":"H2","description":"D"}]</script></html>`);
  assert.deepEqual(viewsFor(page).map((entry) => entry.view), ["feed", "reader"]);
  assert.deepEqual(feedOf(page).items, [
    { title: "H1", summary: "", image: "https://cdn.jsdelivr.net/1.jpg", time: "2026-12-07", source: "N", link: "https://n.example/1" },
    { title: "H2", summary: "D", image: "", time: "", source: "", link: "" },
  ]);
  // One article alone is read, not listed.
  assert.equal(feedOf(of('{"@type":"Article","headline":"only"}')), null);
});

test("a gallery: the object itself when its bytes are an image, ImageObject nodes, or a list of image addresses", () => {
  const png = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52);
  assert.equal(imageType(png), "image/png");
  assert.equal(imageType(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0)), "image/jpeg");
  assert.equal(imageType(enc.encode('<svg xmlns="http://www.w3.org/2000/svg"><script>x</script></svg>')), null, "SVG can carry script: it is not shown as an image");
  assert.deepEqual(viewsFor(dataOf(png)), [{ view: "gallery", type: "image" }]);
  assert.deepEqual(galleryOf(dataOf(png)), { images: [{ address: "", caption: "" }], more: 0 });
  const listed = of('["https://cdn.jsdelivr.net/a.png","https://cdn.jsdelivr.net/b.JPG?v=2"]');
  assert.deepEqual(viewsFor(listed), [{ view: "gallery", type: "images" }]);
  assert.deepEqual(galleryOf(listed).images.map((image) => image.address), ["https://cdn.jsdelivr.net/a.png", "https://cdn.jsdelivr.net/b.JPG?v=2"]);
  const nodes = of('{"@type":"ImageGallery","name":"G","image":[{"@type":"ImageObject","contentUrl":"https://cdn.jsdelivr.net/c.webp","caption":"C"}]}');
  assert.deepEqual(galleryOf(nodes), { images: [{ address: "https://cdn.jsdelivr.net/c.webp", caption: "C" }], more: 0 });
  // A list with one entry that is not an image address is not a gallery: nothing is guessed.
  assert.equal(galleryOf(of('["https://cdn.jsdelivr.net/a.png","https://cdn.jsdelivr.net/readme.md"]')), null);
  assert.equal(galleryOf(of('[{"name":"a","n":1}]')), null);
});

test("what is neither is neither", () => {
  for (const text of ["<html><body>plain</body></html>", '{"version":"1.0","items":[]}', "<feed><entry><title>no Atom namespace</title></entry></feed>", "plain text"]) {
    assert.equal(feedOf(of(text)), null, text);
    assert.equal(galleryOf(of(text)), null, text);
  }
});

test("a JSON list of records that each have a title is a feed, by the usual member names; a list without titles is not", () => {
  const listed = of(JSON.stringify([
    { title: "Paper one", summary: "<b>S</b> one", thumbnail: "https://cdn-thumbnails.huggingface.co/a.png", publishedAt: "2026-12-07T08:00:00Z", url: "https://huggingface.co/papers/1" },
    { headline: "Paper two", image: "http://plain.example/b.png", link: "javascript:alert(1)" },
  ]));
  assert.equal(viewsFor(listed)[0].view, "feed");
  assert.deepEqual(feedOf(listed), { title: "", more: 0, items: [
    { title: "Paper one", summary: "S one", image: "https://cdn-thumbnails.huggingface.co/a.png", time: "2026-12-07T08:00:00Z", source: "", link: "https://huggingface.co/papers/1" },
    { title: "Paper two", summary: "", image: "", time: "", source: "", link: "" },
  ] });
  assert.equal(feedOf(of('[{"name":"alpha","n":1},{"name":"beta","n":2}]')), null);
  assert.equal(feedOf(of('[{"title":"only one"}]')), null);
});
