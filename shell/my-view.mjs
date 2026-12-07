// My view: a Browser tab's content shown through the names track's views (views.mjs, views-dom.mjs), in the tab's
// place, with one click back to the page as its site draws it.
//
// What is shown is the tab's own structured data as browser_data read it from the rendered page (desktop-tauri's
// browser.rs): its JSON-LD blocks, and its preview tags (og:, twitter:, title, description). That answer is untrusted
// text: it is parsed as JSON by views.mjs's dataOf and placed as text by views-dom.mjs, so nothing of the publisher's
// markup, style or script reaches Hologram's page. Where the page states no article, feed, table or gallery, its own
// preview tags are read as one Article (headline, description, image), which is what the page says of itself: nothing
// is guessed from its markup.
//
// Outside the desktop app there is no rendered tab to read; the page's bytes are read as views.mjs reads any object.
import { dataOf, viewsFor } from "./views.mjs";
import { VIEW_NAMES, viewElement } from "./views-dom.mjs";

const enc = new TextEncoder();
const first = (values) => (Array.isArray(values) ? values.find((v) => typeof v === "string" && v.trim()) : typeof values === "string" ? values : "") ?? "";

/** The page's preview tags read as the one Article it says it is, or null when it says nothing. */
export function previewNode(data, url = "") {
  const og = data?.og ?? {};
  const twitter = data?.twitter ?? {};
  const headline = first(og["og:title"]) || first(twitter["twitter:title"]) || (typeof data?.title === "string" ? data.title : "");
  const description = first(og["og:description"]) || first(twitter["twitter:description"]) || (typeof data?.description === "string" ? data.description : "");
  if (!headline && !description) return null;
  const image = first(og["og:image"]) || first(twitter["twitter:image"]);
  const node = { "@type": "Article", headline, description };
  if (image) node.image = image;
  const site = first(og["og:site_name"]);
  if (site) node.publisher = { name: site };
  if (url) node.url = data?.canonical || url;
  return node;
}

/**
 * A tab's data as views read it: { data, views, preview }. `answer` is browser_data's answer ({ url, kappa, data });
 * its JSON-LD blocks go to dataOf as the blocks of a page, and the preview tags give a reader when nothing else fits.
 */
export function viewsOfAnswer(answer) {
  const page = answer?.data ?? {};
  const blocks = Array.isArray(page.jsonld) ? page.jsonld.filter((b) => typeof b === "string") : [];
  const text = blocks.map((b) => `<script type="application/ld+json">${b}</script>`).join("\n");
  const data = dataOf(enc.encode(text));
  let views = viewsFor(data);
  let preview = false;
  if (!views.some((v) => v.view === "reader" || v.view === "feed")) {
    const node = previewNode(page, answer?.url ?? "");
    if (node) { data.nodes = [...data.nodes, node]; views = viewsFor(data); preview = true; }
  }
  return { data, views, preview };
}

/** A page's bytes as views read them (outside the desktop app): { data, views, preview: false }. */
export function viewsOfBytes(bytes) {
  const data = dataOf(bytes);
  return { data, views: viewsFor(data), preview: false };
}

/** The views' styles, the names track's own sheet, added to this page once. */
export function useViewStyles(doc = document) {
  if (doc.querySelector('link[data-views="names"]')) return;
  const link = doc.createElement("link");
  link.rel = "stylesheet";
  link.href = new URL("./names.css", import.meta.url).href;
  link.dataset.views = "names";
  doc.head.append(link);
}

/**
 * My view of a tab, as an element: a bar with the views that fit, the evidence (where it was read from, discreet),
 * and one control back to the original page; then the chosen view. `chosen` is a view name or null for the first.
 */
export function myViewElement({ data, views, preview }, { url, kappa = "", chosen = null, onPick, onBack, doc = document }) {
  const make = (tag, className, text) => { const n = doc.createElement(tag); if (className) n.className = className; if (text) n.textContent = text; return n; };
  const root = make("div", "my-view");
  const bar = make("div", "my-view-bar");
  const back = make("button", "my-view-back", "Original page");
  back.type = "button";
  back.title = "Show the page as its site draws it";
  back.addEventListener("click", () => onBack?.());
  bar.append(back);
  const view = views.find((v) => v.view === chosen)?.view ?? views[0]?.view ?? null;
  if (views.length > 1) {
    for (const v of views) {
      const b = make("button", "my-view-pick", VIEW_NAMES[v.view] ?? v.view);
      b.type = "button";
      b.setAttribute("aria-pressed", String(v.view === view));
      b.addEventListener("click", () => onPick?.(v.view));
      bar.append(b);
    }
  }
  let host = "";
  try { host = new URL(url).host; } catch {}
  const evidence = make("span", "my-view-evidence", `read from a rendered page${host ? ` · ${host}` : ""}${kappa ? ` · κ ${kappa.replace(/^blake3:/, "").slice(0, 12)}` : ""}${preview ? " · its preview" : ""}`);
  evidence.title = `Untrusted text read from ${url}${kappa ? `, ${kappa}` : ""}`;
  bar.append(evidence);
  root.append(bar);
  const block = make("div", "p-block my-view-body");
  if (view) block.append(viewElement(view, data));
  else block.append(make("p", "my-view-none", "This page states nothing a view can show: no article, feed, table or images, and no preview."));
  root.append(block);
  return root;
}
