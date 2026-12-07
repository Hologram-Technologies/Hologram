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
const SPARQL = { head: { vars: ["a"] }, results: { bindings: [{ a: { type: "literal", value: "x" } }] } };
const page = (held) => held === "none" || held === "records" || held === "sparql" ? "<html><body><p>Page.</p></body></html>" : block(content[held]);
const made = {
  image: () => bytes(PNG), audio: () => bytes("ID3", [3, 0, 0, 0, 0, 0, 0], block(article)), video: () => bytes([0x1a, 0x45, 0xdf, 0xa3], block(article)),
  json: (held) => bytes(JSON.stringify(held === "sparql" ? SPARQL : content[held])), feed: () => bytes(ATOM),
  // Text: plain words; a page (markup), with a JSON-LD block when it carries structured content; plain words that
  // carry such a block; and text that is neither plain nor a page (it holds a control byte no text has).
  text: (held, plain, markup) => markup ? bytes(plain ? "Plain words first. " : "", page(held)) : plain ? bytes("Plain words, no markup, sixteen bytes or more.") : bytes("Words with a control byte", [1], " in them."),
  // Bytes that are no text, with a JSON-LD block inside them: nothing is looked for there.
  other: () => bytes([0xff, 0xfe, 0x00, 0x80], block(article)),
};

const rows = table.rows.filter((row) => row.possible_in_code);
const first = (row) => viewsFor(dataOf(made[row.kind](row.structured, row.plain, row.markup)))[0]?.view ?? "none";

test("viewsFor gives every cell the code can be given the view the model gives, but for the markup rule", () => {
  assert.deepEqual([table.spec, table.rows.length, rows.length], ["view-rule/table/2", 196, 24]);
  for (const row of rows.filter((one) => one.agrees)) assert.equal(first(row), row.view, `${row.kind} holding ${row.structured}, plain ${row.plain}, markup ${row.markup}`);
});

test("the model states that publisher markup never selects a view; the code does not meet it, in these eight cells", () => {
  // The code reads JSON-LD out of a page. The model proves the view must not depend on markup. Whether the code or
  // the rule changes is the owner's to decide; until then the difference is held here so that it cannot grow unseen.
  const differ = rows.filter((row) => !row.agrees);
  assert.deepEqual(differ.map((row) => `${row.structured}/${row.plain ? "plain" : "page"}`), ["article/page", "article/plain", "dataset/page", "dataset/plain", "list/page", "list/plain", "images/page", "images/plain"]);
  for (const row of differ) {
    assert.equal(row.kind, "text");
    assert.equal(first(row), row.code_view, `${row.structured}, plain ${row.plain}`);
    assert.notEqual(row.code_view, row.view);
  }
});

test("where the code is ahead of the model, it is said: a page that states a title in its head is shown as a preview", () => {
  // The model gives text that is not plain no view. The code reads a page's head (title, description, picture,
  // feeds) and shows a preview, called one. The owner asked for this on 2026-12-07; the model is to be restated.
  const titled = bytes("<!doctype html><html><head><title>A page</title></head><body><p>Page.</p></body></html>");
  assert.deepEqual(viewsFor(dataOf(titled)), [{ view: "preview", type: "page" }]);
  assert.equal(table.rows.find((row) => row.kind === "text" && row.structured === "none" && !row.plain && row.markup).view, "none");
});
