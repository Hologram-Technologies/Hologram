// Views of an object by its schema.org type (hosts/web/views.mjs): what fits, what each view shows, and that content
// with no structured data gets no view.
import assert from "node:assert/strict";
import test from "node:test";
import { COLUMNS_MAXIMUM, PAGE_SCHEMA, PARTS_MAXIMUM, ROWS_MAXIMUM, dataOf, pageOf, readPage, mediaType, readerOf, tableOf, typesOf, viewsFor } from "../views.mjs";

const enc = new TextEncoder();
const of = (text) => dataOf(enc.encode(text));

const ARTICLE = { "@context": "https://schema.org", "@type": "NewsArticle", headline: "A title", author: [{ "@type": "Person", name: "Ada" }, { "@type": "Person", name: "Grace" }], datePublished: "2026-12-07", articleBody: "First.\n\nSecond." };
const PAGE = `<!doctype html><html><head><title>t</title>
<script>window.ran = true; document.title = "changed";</script>
<script type="application/ld+json">${JSON.stringify(ARTICLE)}</script>
<script type='application/ld+json'>not json</script>
</head><body><h1 onclick="alert(1)">The publisher's own layout</h1></body></html>`;

test("types: schema.org's names with or without the vocabulary's address are one", () => {
  assert.deepEqual(typesOf({ "@type": "https://schema.org/Article" }), ["Article"]);
  assert.deepEqual(typesOf({ "@type": ["http://schema.org/Dataset", "schema:ItemList", "Thing"] }), ["Dataset", "ItemList", "Thing"]);
  assert.deepEqual(typesOf({}), []);
  assert.deepEqual(typesOf(null), []);
});

test("a page that carries an article as JSON-LD fits the reader, which shows the title, authors, date and text and nothing of the page", () => {
  const data = of(PAGE);
  assert.equal(data.value, null);
  assert.equal(data.nodes.length, 1, "the block that is not JSON is left out");
  assert.deepEqual(viewsFor(data), [{ view: "reader", type: "NewsArticle" }]);
  assert.deepEqual(readerOf(data), { title: "A title", author: "Ada, Grace", date: "2026-12-07", text: "First.\n\nSecond.", image: "" });
  assert.equal(tableOf(data), null);
});

test("a JSON-LD record, alone or in a @graph, is read the same", () => {
  assert.deepEqual(viewsFor(of(JSON.stringify(ARTICLE))), [{ view: "reader", type: "NewsArticle" }]);
  const graph = of(JSON.stringify({ "@context": "https://schema.org", "@graph": [{ "@type": "WebSite", name: "s" }, { ...ARTICLE, "@type": "https://schema.org/BlogPosting" }] }));
  assert.deepEqual(viewsFor(graph), [{ view: "reader", type: "BlogPosting" }]);
  assert.equal(readerOf(graph).title, "A title");
});

test("a list of records fits the table: columns in first-seen order, every cell text", () => {
  const data = of('[{"name":"a","n":1,"tags":["x","y"]},{"name":"b","extra":{"k":true},"n":2.5}]');
  assert.deepEqual(viewsFor(data), [{ view: "table", type: "records" }]);
  assert.deepEqual(tableOf(data), { title: "", columns: ["name", "n", "tags", "extra"], rows: [["a", "1", "x, y", ""], ["b", "2.5", "", '{"k":true}']], more: { rows: 0, columns: 0 } });
  assert.equal(readerOf(data), null);
});

test("an ItemList's elements and a Dataset's distributions are the table's rows", () => {
  const items = of(JSON.stringify({ "@type": "ItemList", name: "Top", itemListElement: [{ "@type": "ListItem", position: 1, item: { "@type": "Thing", name: "one", url: "https://example.com/1" } }, { "@type": "ListItem", position: 2, name: "two" }, "three"] }));
  assert.deepEqual(viewsFor(items), [{ view: "table", type: "ItemList" }]);
  assert.deepEqual(tableOf(items), { title: "Top", columns: ["position", "name", "url", "item"], rows: [["1", "one", "https://example.com/1", ""], ["2", "two", "", ""], ["", "", "", "three"]], more: { rows: 0, columns: 0 } });
  const dataset = of(JSON.stringify({ "@context": "https://schema.org/", "@type": "Dataset", name: "D", distribution: [{ "@type": "DataDownload", contentUrl: "https://example.com/d.json", encodingFormat: "application/json", contentSize: "12" }] }));
  assert.deepEqual(viewsFor(dataset), [{ view: "table", type: "Dataset" }]);
  assert.deepEqual(tableOf(dataset), { title: "D", columns: ["contentUrl", "encodingFormat", "contentSize"], rows: [["https://example.com/d.json", "application/json", "12"]], more: { rows: 0, columns: 0 } });
});

test("what a table leaves out is counted, never dropped silently", () => {
  const wide = Object.fromEntries(Array.from({ length: COLUMNS_MAXIMUM + 3 }, (_, i) => [`c${i}`, i]));
  const table = tableOf(of(JSON.stringify(Array.from({ length: ROWS_MAXIMUM + 7 }, () => wide))));
  assert.deepEqual([table.rows.length, table.columns.length, table.more], [ROWS_MAXIMUM, COLUMNS_MAXIMUM, { rows: 7, columns: 3 }]);
});

test("content without structured data gets no view: nothing is guessed", () => {
  for (const text of ["<html><body><article><h1>Looks like an article</h1><p>but says nothing of itself</p></article></body></html>", "", "  \n", '{"model_type":"gpt2","n_layer":12}', "[1,2,3]", "[]", '{"@type":"Person","name":"Ada"}']) {
    assert.deepEqual(viewsFor(of(text)), [], text);
  }
  assert.deepEqual(dataOf(null), { value: null, nodes: [], text: null, image: null, media: null, plain: false, page: null });
  // Bytes that are not text at all get nothing.
  assert.deepEqual(viewsFor(dataOf(Uint8Array.of(0xff, 0xfe, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09))), []);
  assert.deepEqual(viewsFor(dataOf(enc.encode("a\u0000b text with a NUL"))), []);
  assert.deepEqual(dataOf(Uint8Array.of(0xff, 0xfe, 0x00)).nodes, []);
});

test("a page of one's own is a record of parts by κ; anything else is not a page", () => {
  const part = { kappa: `blake3:${"a".repeat(64)}`, name: "https://example.com/a.json", view: "table", type: "records", place: "main" };
  const record = pageOf([{ ...part, extra: "dropped" }, { ...part, kappa: `blake3:${"b".repeat(64)}`, view: "reader", type: "Article" }], "Mine");
  assert.deepEqual(record, { schema: PAGE_SCHEMA, title: "Mine", parts: [part, { ...part, kappa: `blake3:${"b".repeat(64)}`, view: "reader", type: "Article" }] });
  assert.deepEqual(readPage(enc.encode(JSON.stringify(record))), record);
  for (const bad of [[], [{ ...part, kappa: "sha256:abc" }], [{ ...part, view: "script" }], [{ ...part, name: "" }], [{ ...part, place: "top" }], Array.from({ length: PARTS_MAXIMUM + 1 }, () => part), "parts"]) assert.equal(pageOf(bad), null, JSON.stringify(bad).slice(0, 60));
  for (const text of ['{"schema":"holospace/page/2","parts":[]}', '{"schema":"holospace/page/1","parts":[{"kappa":"x"}]}', "[]", "not json", JSON.stringify({ ...record, schema: "other" })]) assert.equal(readPage(enc.encode(text)), null, text);
  // A page record is not itself offered a view of the two: it is opened as a page.
  assert.deepEqual(viewsFor(of(JSON.stringify(record))), []);
});

test("text, sound and moving pictures are shown as what their bytes are", () => {
  for (const text of ["plain text", "# A heading\n\nA paragraph, with ünïcödé.", "{ not json", "export default 42;"]) assert.deepEqual(viewsFor(of(text)), [{ view: "text", type: "text" }], text);
  const bytes = (head, size = 16) => { const out = new Uint8Array(size); out.set(head); return out; };
  const word = (text) => [...text].map((c) => c.charCodeAt(0));
  const cases = [
    [bytes(word("ID3")), "audio", "audio/mpeg"], [bytes([0xff, 0xfb, 0x90]), "audio", "audio/mpeg"], [bytes([...word("RIFF"), 0, 0, 0, 0, ...word("WAVE")]), "audio", "audio/wav"],
    [bytes(word("OggS")), "audio", "audio/ogg"], [bytes(word("fLaC")), "audio", "audio/flac"], [bytes([0, 0, 0, 24, ...word("ftypM4A ")]), "audio", "audio/mp4"],
    [bytes([0, 0, 0, 24, ...word("ftypisom")]), "video", "video/mp4"], [bytes([0x1a, 0x45, 0xdf, 0xa3]), "video", "video/webm"],
  ];
  for (const [input, kind, type] of cases) {
    assert.deepEqual(mediaType(input), { kind, type });
    assert.deepEqual(viewsFor(dataOf(input)), [{ view: "player", type: kind }]);
  }
  // A WebP is RIFF too, and is an image; too few bytes are nothing.
  assert.equal(mediaType(bytes([...word("RIFF"), 0, 0, 0, 0, ...word("WEBP")])), null);
  assert.equal(mediaType(Uint8Array.of(0x49, 0x44, 0x33)), null);
});
