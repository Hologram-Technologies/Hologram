// Views of an object by what it says it is: the viewer's own rendering of content kept under a κ.
//
// A first try (the owner, 2026-12-07: "lets try it"). An object that carries schema.org data is offered the views
// that fit its type, and the person picks one. Two views: a reader (an Article and its kin: title, author, date,
// text) and a table (a Dataset, an ItemList, or any list of records). The view is computed here from the bytes the
// store holds, so the publisher's layout and scripts are never run and an object kept before is viewed with no
// network. Content that carries no structured data gets no view: nothing is guessed from its markup.
//
// Made from what exists: JSON.parse, and schema.org's own type names. What is read is JSON (a record, a list, or
// JSON-LD) and the JSON-LD blocks of a page or any other text (<script type="application/ld+json">), found as text and never
// parsed as a document, so this runs the same in a page and in Node and nothing of the page is executed.
//
// Written plainly, not as a projection of a LexLean model: the names kernel has no word for a view yet.

import { feedOf, galleryOf, imageAddress, imageType, mediaType, previewOf } from "./views-feed.mjs";
import { translate, unwrap } from "./sources.mjs";
export { feedOf, galleryOf, imageType, mediaType, previewOf };

/** The most text the text view shows. */
export const TEXT_MAXIMUM = 200_000;

const dec = new TextDecoder("utf-8", { fatal: false });

/** The most bytes read for a view. */
export const VIEW_MAXIMUM = 8 * 1024 * 1024;
/** The most rows and columns a table shows; the rest are counted, never dropped silently. */
export const ROWS_MAXIMUM = 500;
export const COLUMNS_MAXIMUM = 24;

/** schema.org types the reader fits: an Article and what schema.org lists under it, and the posts and reports like it. */
const READER = new Set(["Article", "NewsArticle", "BlogPosting", "TechArticle", "ScholarlyArticle", "Report", "SocialMediaPosting", "AdvertiserContentArticle", "SatiricalArticle", "LiveBlogPosting", "APIReference", "OpinionNewsArticle", "ReportageNewsArticle", "AnalysisNewsArticle", "BackgroundNewsArticle", "ReviewNewsArticle", "AskPublicNewsArticle"]);
/** schema.org types the table fits. */
const TABLE = new Set(["Dataset", "ItemList", "DataCatalog", "BreadcrumbList", "OfferCatalog"]);

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const list = (value) => value === undefined || value === null ? [] : Array.isArray(value) ? value : [value];

/** A node's schema.org types, without the vocabulary's address: "https://schema.org/Article" and "Article" are one. */
export function typesOf(node) {
  if (!isRecord(node)) return [];
  return list(node["@type"]).filter((type) => typeof type === "string").map((type) => type.replace(/^https?:\/\/schema\.org\//, "").replace(/^(?:schema|sdo|sc):/, ""));
}

/** The JSON-LD blocks of an HTML text, each parsed; a block that is not JSON is left out. Nothing else of the page is read. */
function blocksOf(text) {
  const found = [];
  const block = /<script\b[^>]*\btype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json)[^>]*>([\s\S]*?)<\/script\s*>/gi;
  for (let match = block.exec(text); match !== null; match = block.exec(text)) {
    try { found.push(JSON.parse(match[1])); } catch { /* not JSON: not data this reads */ }
  }
  return found;
}

/**
 * What the bytes carry as data: { value, nodes }. `value` is the JSON itself when the bytes are JSON, else null;
 * `nodes` are the records found, a JSON-LD @graph opened into its members. Bytes that are neither JSON nor a page
 * with JSON-LD carry nothing: { value: null, nodes: [] }.
 */
export function dataOf(bytes, name = "") {
  const none = { value: null, nodes: [], text: null, image: null, media: null, plain: false, page: null };
  if (!(bytes instanceof Uint8Array)) return none;
  // A block of the IPFS network is read as what it holds: a file's own bytes, or a folder as a list of names.
  const held = name ? unwrap(name, bytes) : null;
  if (held?.value) return { ...none, value: held.value, nodes: [] };
  if (held?.bytes && held.bytes !== bytes) return dataOf(held.bytes);
  // Sound and moving pictures are known by their first bytes, whatever their size: the player reads the rest.
  const media = mediaType(bytes);
  if (media) return { ...none, media };
  if (bytes.length > VIEW_MAXIMUM) return none;
  const image = imageType(bytes);
  if (image) return { ...none, image };
  const text = dec.decode(bytes).replace(/^﻿/, "");
  // Bytes that are not UTF-8 are no text at all: nothing is looked for inside them (the view rule's `other`).
  // Plain text: bytes that are UTF-8 through and through, with no control bytes a text does not have.
  let plain = false;
  try { plain = !/[\u0000-\u0008\u000e-\u001f]/.test(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { return none; }
  const first = text.trimStart()[0];
  let value = null, roots = [];
  if (first === "{" || first === "[") { try { value = JSON.parse(text); roots = [value]; } catch { value = null; } }
  // An answer from one of the open sources (sources.mjs) is read as the feed it is, by the name it was fetched under.
  const read = value !== null && name ? translate(name, value) : null;
  if (read) { value = read; roots = [read]; }
  // Any other text is searched for JSON-LD blocks only: a block states what it is, so finding one is not a guess.
  if (value === null) roots = blocksOf(text);
  const nodes = [];
  const open = (root) => {
    for (const node of list(root)) {
      if (!isRecord(node)) continue;
      if (Array.isArray(node["@graph"])) open(node["@graph"]); else nodes.push(node);
    }
  };
  for (const root of roots) open(root);
  // Text a person reads: not markup, not JSON, and not empty.
  plain = plain && value === null && text.trim() !== "" && text.trimStart()[0] !== "<";
  // A page says what it is in its head: read as a preview, for when nothing structured is found (views-feed.mjs).
  const page = value === null && !plain ? previewOf(text, name) : null;
  return { value, nodes, text, image: null, media: null, plain, page };
}

const records = (value) => Array.isArray(value) && value.length > 0 && value.every(isRecord);

/**
 * The views that fit: [{ view, type }], `type` being what the choice is kept under. A reader for a node of an
 * article type; a table for a Dataset or ItemList node, and for JSON that is a list of records (type "records").
 * Nothing fits content without structured data: the list is empty, and the page says so.
 */
export function viewsFor({ value, nodes, text = null, image = null, media = null, plain = false, page = null }) {
  const fit = [];
  if (media) return [{ view: "player", type: media.kind }];
  // A feed first: a list of things to read is shown as one. Then the reader, the gallery and the table.
  if (feedOf({ value, nodes, text })) fit.push({ view: "feed", type: "feed" });
  const article = nodes.find((node) => typesOf(node).some((type) => READER.has(type)));
  if (article) fit.push({ view: "reader", type: typesOf(article).find((type) => READER.has(type)) });
  const tabular = nodes.find((node) => typesOf(node).some((type) => TABLE.has(type)));
  if (tabular) fit.push({ view: "table", type: typesOf(tabular).find((type) => TABLE.has(type)) });
  if (!tabular && sparql(value)) fit.push({ view: "table", type: "sparql" });
  if (galleryOf({ value, nodes, image })) fit.push({ view: "gallery", type: image ? "image" : "images" });
  if (!tabular && records(value) && !fit.some((entry) => entry.view === "gallery")) fit.push({ view: "table", type: "records" });
  // Text that is nothing else is shown as the text it is.
  if (fit.length === 0 && plain) fit.push({ view: "text", type: "text" });
  // A web page with nothing structured in it is shown by what its head says of it: a preview, and called one.
  if (fit.length === 0 && page) fit.push({ view: "preview", type: "page" });
  return fit;
}

/** A value as the text a person reads: a string as it is, a named thing by its name, anything else as JSON. */
function textOf(value) {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(textOf).filter((part) => part !== "").join(", ");
  if (typeof value.name === "string") return value.name;
  if (typeof value["@value"] === "string") return value["@value"];
  if (typeof value.url === "string") return value.url;
  if (typeof value["@id"] === "string") return value["@id"];
  return JSON.stringify(value);
}

/** The reader's four parts, from the first article node: { title, author, date, text }, each a string, "" when absent. */
export function readerOf({ nodes }) {
  const node = nodes.find((candidate) => typesOf(candidate).some((type) => READER.has(type)));
  if (!node) return null;
  return {
    title: textOf(node.headline ?? node.name),
    author: textOf(node.author ?? node.creator),
    date: textOf(node.datePublished ?? node.dateCreated ?? node.dateModified),
    text: textOf(node.articleBody ?? node.text ?? node.description ?? node.abstract),
    image: imageAddress(node.image ?? node.thumbnailUrl),
  };
}

/**
 * The table: { title, columns, rows, more } with every cell a string. From a list of records, the records; from an
 * ItemList, its elements (each one's `item` when it has one); from a Dataset, its distributions, since a Dataset's
 * description names its downloads and not its rows. Columns are the members the rows have, in first-seen order;
 * `more` counts the rows and columns left out by the limits.
 */
/** A SPARQL 1.1 query result in JSON (W3C): the variables asked for, and a binding of each per row. */
const sparql = (value) => isRecord(value) && isRecord(value.head) && Array.isArray(value.head.vars) && value.head.vars.every((name) => typeof name === "string") && isRecord(value.results) && Array.isArray(value.results.bindings);
/** A bound term as text: a literal or an address as written; a date written with midnight as its time, as the date. */
const termText = (term) => !isRecord(term) || typeof term.value !== "string" ? "" : /^\d{4}-\d{2}-\d{2}T00:00:00Z$/.test(term.value) ? term.value.slice(0, 10) : term.value;

export function tableOf({ value, nodes }) {
  const node = nodes.find((candidate) => typesOf(candidate).some((type) => TABLE.has(type)));
  let title = "", source;
  if (node) {
    title = textOf(node.name ?? node.headline);
    const types = typesOf(node);
    source = types.includes("Dataset") || types.includes("DataCatalog") ? list(node.distribution ?? node.dataset) : list(node.itemListElement);
    source = source.map((entry) => isRecord(entry) && isRecord(entry.item) ? { position: entry.position, ...entry.item } : isRecord(entry) ? entry : { item: entry });
  } else if (records(value)) source = value;
  else if (sparql(value)) source = value.results.bindings.filter(isRecord).map((binding) => Object.fromEntries(value.head.vars.map((name) => [name, termText(binding[name])])));
  else return null;
  const columns = [];
  for (const row of source.slice(0, ROWS_MAXIMUM)) for (const key of Object.keys(row)) if (!key.startsWith("@") && !columns.includes(key)) columns.push(key);
  const shown = columns.slice(0, COLUMNS_MAXIMUM);
  return {
    title, columns: shown,
    rows: source.slice(0, ROWS_MAXIMUM).map((row) => shown.map((key) => textOf(row[key]))),
    more: { rows: Math.max(0, source.length - ROWS_MAXIMUM), columns: columns.length - shown.length },
  };
}

// ---- A page of one's own: several objects, each with the view chosen for it, as one record ----
// The record lists objects by the κ of their bytes, with the name each was bound under and the view picked. It is
// canonical JSON, so the record has a κ of its own: kept in the store it reopens from what the device holds, with no
// network, and whoever is given it can hold every part to its κ. Nothing of the objects is copied into it.

/** The schema a page record names, and the most parts it lists. */
export const PAGE_SCHEMA = "holospace/page/1";
export const PARTS_MAXIMUM = 32;

/** The views there are, and the places a part can take on a page: across the top, in the main columns, or down the side. */
export const VIEWS = Object.freeze(["feed", "reader", "gallery", "table", "player", "text", "preview"]);
export const PLACES = Object.freeze(["lead", "main", "side"]);
const LABEL = /^blake3:[0-9a-f]{64}$/;
const soundPart = (part) => isRecord(part) && LABEL.test(part.kappa ?? "") && typeof part.name === "string" && part.name.length > 0 && part.name.length <= 2048
  && VIEWS.includes(part.view) && typeof part.type === "string" && part.type.length <= 64 && (part.place === undefined || PLACES.includes(part.place));

/** A page record from its parts ({ kappa, name, view, type } each), or null when a part is not one or there are none or too many. */
export function pageOf(parts, title = "") {
  if (!Array.isArray(parts) || parts.length === 0 || parts.length > PARTS_MAXIMUM || !parts.every(soundPart) || typeof title !== "string") return null;
  return { schema: PAGE_SCHEMA, title, parts: parts.map(({ kappa, name, view, type, place }) => ({ kappa, name, view, type, place: place ?? "main" })) };
}

/** The page record these bytes are, or null: JSON of this schema whose every part is sound. Anything else is not a page. */
export function readPage(bytes) {
  const { value } = dataOf(bytes);
  if (!isRecord(value) || value.schema !== PAGE_SCHEMA) return null;
  return pageOf(value.parts, value.title);
}
