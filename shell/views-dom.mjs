// The views as HTML: what views.mjs read from an object, placed in the page as a designed document.
//
// Every piece is placed as text or as an attribute this module sets itself: no markup of the publisher's is ever
// inserted, so none of its layout or script runs. An image is shown from the object's own image address only when
// that address is on a host this page shows images from (IMAGE_HOSTS, the same hosts names.html's policy lists); an
// object whose own bytes are an image is shown from those bytes, the ones the store holds under its κ.
import { feedOf, galleryOf, readerOf, tableOf } from "./views.mjs";

/** The hosts an image is shown from. names.html's img-src lists the same; anything else is named, not loaded. */
export const IMAGE_HOSTS = Object.freeze(["cdn.jsdelivr.net", "huggingface.co"]);

const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined && text !== "") node.textContent = text; return node; };
const hostOf = (address) => { try { return new URL(address).host; } catch { return ""; } };

/** An <img> for an address on a host images are shown from, else null. Never an address of another scheme or host. */
function picture(address, alt = "") {
  if (!address || !IMAGE_HOSTS.includes(hostOf(address)) || !address.startsWith("https://")) return null;
  const img = el("img");
  img.src = address;
  img.alt = alt;
  img.loading = "lazy";
  img.decoding = "async";
  img.referrerPolicy = "no-referrer";
  return img;
}

/** A link out, to an https address only, opened apart from this page and told nothing of it. */
function link(address, text) {
  if (!address.startsWith("https://")) return el("span", "", text);
  const a = el("a", "", text);
  a.href = address;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}

/** A time as a person reads it, when it is one the platform can read; else as it was written. */
function when(text) {
  const at = Date.parse(text);
  if (!text || Number.isNaN(at)) return text;
  try { return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(at)); } catch { return text; }
}

function reader(data) {
  const { title, author, date, text, image } = readerOf(data);
  const article = el("article", "v-reader");
  const hero = picture(image, title);
  if (hero) article.append(hero);
  if (title) article.append(el("h1", "v-title", title));
  const byline = [author, when(date)].filter(Boolean).join(" · ");
  if (byline) article.append(el("p", "v-byline", byline));
  for (const paragraph of text.split(/\n\s*\n/)) if (paragraph.trim()) article.append(el("p", "", paragraph.trim()));
  return article;
}

function card(item, lead) {
  const node = el("article", lead ? "v-card v-lead" : "v-card");
  const img = picture(item.image, item.title);
  if (img) node.append(img);
  const body = el("div", "v-card-body");
  const meta = [item.source, when(item.time)].filter(Boolean).join(" · ");
  if (meta) body.append(el("p", "v-meta", meta));
  const heading = el(lead ? "h2" : "h3", "v-headline");
  heading.append(link(item.link, item.title || item.link || "Untitled"));
  body.append(heading);
  if (item.summary) body.append(el("p", "v-summary", item.summary));
  node.append(body);
  return node;
}

function feed(data) {
  const { title, items, more } = feedOf(data);
  const node = el("div", "v-feed");
  if (title) node.append(el("h2", "v-feed-title", title));
  if (items.length > 0) node.append(card(items[0], true));
  const grid = el("div", "v-cards");
  for (const item of items.slice(1)) grid.append(card(item, false));
  node.append(grid);
  if (more) node.append(el("p", "v-more", `Not shown: ${more} more items.`));
  return node;
}

function gallery(data, bytes) {
  const { images, more } = galleryOf(data);
  const node = el("div", "v-gallery");
  for (const image of images) {
    const figure = el("figure");
    let img = null;
    if (image.address === "" && data.image && bytes) {
      // The object itself: shown from the bytes the store holds, the ones its κ names.
      img = el("img");
      img.src = URL.createObjectURL(new Blob([bytes], { type: data.image }));
      img.alt = "";
    } else img = picture(image.address, image.caption);
    figure.append(img ?? el("p", "v-unshown", `An image at ${hostOf(image.address) || "another address"}: not a host this page shows images from.`));
    if (image.caption) figure.append(el("figcaption", "", image.caption));
    node.append(figure);
  }
  if (more) node.append(el("p", "v-more", `Not shown: ${more} more images.`));
  return node;
}

function table(data) {
  const { title, columns, rows, more } = tableOf(data);
  const wrap = el("div", "v-table");
  const node = el("table");
  if (title) node.append(el("caption", "", title));
  const head = el("thead"), headRow = el("tr");
  for (const column of columns) headRow.append(el("th", "", column));
  head.append(headRow);
  const body = el("tbody");
  for (const row of rows) { const tr = el("tr"); for (const cell of row) tr.append(el("td", "", cell)); body.append(tr); }
  node.append(head, body);
  wrap.append(node);
  if (more.rows || more.columns) wrap.append(el("p", "v-more", `Not shown: ${more.rows} more rows, ${more.columns} more columns.`));
  return wrap;
}

/** The view of `data` as one element. `bytes` are the object's own, for a gallery of the object itself. */
export function viewElement(view, data, bytes = null) {
  return view === "reader" ? reader(data) : view === "feed" ? feed(data) : view === "gallery" ? gallery(data, bytes) : table(data);
}

/** What a view is called on a button. */
export const VIEW_NAMES = Object.freeze({ feed: "Feed", reader: "Reader", gallery: "Gallery", table: "Table" });
