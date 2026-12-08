// The view rule's LexLean model (test/specs/view-rule) against the code: for every cell of the model's table, bytes
// of that kind declaring that content are given to viewsFor, and the first view must be the model's.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { dataOf, viewsFor } from "../views.mjs";

const table = JSON.parse(readFileSync(new URL("./specs/view-rule/view-table.json", import.meta.url), "utf8"));
const enc = new TextEncoder();
const bytes = (...parts) => { const all = parts.map((part) => typeof part === "string" ? enc.encode(part) : Uint8Array.from(part)); const out = new Uint8Array(Math.max(16, all.reduce((n, part) => n + part.length, 0))); let at = 0; for (const part of all) { out.set(part, at); at += part.length; } return out; };

const article = { "@context": "https://schema.org", "@type": "Article", headline: "One", articleBody: "Body." };
// The structured content, as JSON a `json` object is, and as a JSON-LD block a `text` object (a page) carries.
const content = {
  article, dataset: { "@context": "https://schema.org", "@type": "Dataset", name: "D", distribution: [{ "@type": "DataDownload", contentUrl: "https://cdn.jsdelivr.net/d.csv" }] },
  list: [article, { ...article, headline: "Two" }], images: { "@context": "https://schema.org", "@type": "ImageObject", contentUrl: "https://cdn.jsdelivr.net/a.png" },
  records: [{ name: "alpha", n: 1 }, { name: "beta", n: 2 }], none: { model_type: "gpt2" },
};
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52];
const ATOM = '<feed xmlns="http://www.w3.org/2005/Atom"><title>T</title><entry><title>E</title></entry></feed>';
const SPARQL = { head: { vars: ["a"] }, results: { bindings: [{ a: { type: "literal", value: "x" } }] } };
// A page: its head may declare structured content (a JSON-LD block) and may state a title; it may have a body.
const page = (held, titled, body) => `<!doctype html><html><head>${titled ? "<title>A page</title>" : ""}${held === "none" ? "" : `<script type="application/ld+json">${JSON.stringify(content[held])}</script>`}</head>${body ? "<body><h1>Not the title</h1><p>Page.</p><script>document.title = 'x'</script></body>" : ""}</html>`;
const block = (value) => page("article", true, true).replace(JSON.stringify(article), JSON.stringify(value));
const made = {
  image: () => bytes(PNG), audio: () => bytes("ID3", [3, 0, 0, 0, 0, 0, 0], block(article)), video: () => bytes([0x1a, 0x45, 0xdf, 0xa3], block(article)),
  json: (held) => bytes(JSON.stringify(held === "sparql" ? SPARQL : content[held])), feed: () => bytes(ATOM),
  text: (held, plain, titled, body) => plain ? bytes("Plain words, no markup, sixteen bytes or more.") : bytes(page(held, titled, body)),
  // Bytes that are no text, with a page inside them: nothing is looked for there.
  other: () => bytes([0xff, 0xfe, 0x00, 0x80], block(article)),
};

const rows = table.rows.filter((row) => row.possible);
const first = (row) => viewsFor(dataOf(made[row.kind](row.declared, row.plain, row.titled, row.body)))[0]?.view ?? "none";

test("viewsFor gives every cell that bytes can produce the view the model gives", () => {
  assert.deepEqual([table.spec, table.rows.length, rows.length], ["view-rule/table/3", 392, 33]);
  for (const row of rows) assert.equal(first(row), row.view, `${row.kind} declaring ${row.declared}, plain ${row.plain}, titled ${row.titled}, body ${row.body}`);
});

test("a page's body never selects a view: the same head with and without a body gets the same view", () => {
  for (const held of ["article", "dataset", "list", "images", "none"]) for (const titled of [false, true]) {
    const [without, withBody] = [false, true].map((body) => viewsFor(dataOf(bytes(page(held, titled, body)))));
    assert.deepEqual(withBody, without, `${held}, titled ${titled}`);
  }
});

test("what counts as a stated title is the code's to say, and is held here: an SVG's title is not one", () => {
  // The model takes "the head states a title" as a fact; deciding it is hand-written code outside the model.
  assert.deepEqual(viewsFor(dataOf(bytes('<svg xmlns="http://www.w3.org/2000/svg"><title>A drawing</title><circle r="4"/></svg>'))), []);
  assert.deepEqual(viewsFor(dataOf(bytes("<!doctype html><html><head></head><body><h1>Heading only</h1></body></html>"))), []);
  assert.deepEqual(viewsFor(dataOf(bytes("<!doctype html><html><head><title>A page</title></head></html>"))), [{ view: "preview", type: "page" }]);
});
