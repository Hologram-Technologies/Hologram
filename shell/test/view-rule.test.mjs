// The view rule's LexLean model (test/specs/view-rule) against the code: for every cell of the model's table, bytes
// of that kind carrying that content are given to viewsFor, and the first view must be the model's.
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
const block = (value) => `<html><head><script type="application/ld+json">${JSON.stringify(value)}</script></head><body><p>Page.</p></body></html>`;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52];
const ATOM = '<feed xmlns="http://www.w3.org/2005/Atom"><title>T</title><entry><title>E</title></entry></feed>';
const made = {
  image: () => bytes(PNG), audio: (held) => bytes("ID3", [3, 0, 0, 0, 0, 0, 0], block(content[held])), video: (held) => bytes([0x1a, 0x45, 0xdf, 0xa3], block(content[held])),
  json: (held) => bytes(JSON.stringify(content[held])), feed: () => bytes(ATOM),
  // A page's records are not declared data, so a page "with records" is a page with none; so the model says too.
  text: (held) => bytes(held === "none" || held === "records" ? "<html><body><p>Page.</p></body></html>" : block(content[held])),
  // Bytes that are no text, with a JSON-LD block inside them: nothing is looked for there.
  other: (held) => bytes([0xff, 0xfe, 0x00, 0x80], block(content[held])),
};

test("viewsFor gives every cell of the view rule's model the view the model gives", () => {
  assert.equal(table.rows.length, 42);
  for (const row of table.rows) {
    const first = viewsFor(dataOf(made[row.kind](row.structured)))[0]?.view ?? "none";
    assert.equal(first, row.view, `${row.kind} holding ${row.structured}`);
  }
});

test("where the code is ahead of the model, it is said: plain text is shown as text, a SPARQL result as a table", () => {
  assert.deepEqual(viewsFor(dataOf(bytes("Plain words, no markup, sixteen bytes or more."))), [{ view: "text", type: "text" }]);
  assert.deepEqual(viewsFor(dataOf(bytes(JSON.stringify({ head: { vars: ["a"] }, results: { bindings: [] } })))), [{ view: "table", type: "sparql" }]);
  assert.equal(table.rows.find((row) => row.kind === "text" && row.structured === "none").view, "none");
});
