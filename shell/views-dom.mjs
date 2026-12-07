// The views as HTML: what views.mjs read from an object, placed in the page as a designed document.
//
// Every piece is placed as text or as an attribute this module sets itself: no markup of the publisher's is ever
// inserted, so none of its layout or script runs. An image is shown from the object's own image address only when
// that address is on a host this page shows images from (IMAGE_HOSTS, the same hosts names.html's policy lists); an
// object whose own bytes are an image is shown from those bytes, the ones the store holds under its κ.
import { TEXT_MAXIMUM, feedOf, galleryOf, readerOf, tableOf } from "./views.mjs";
import { SOURCE_IMAGE_HOSTS, SOURCE_MEDIA_HOSTS, sourceOf } from "./sources.mjs";

/** The hosts an image is shown from. names.html's img-src lists the same; anything else is named, not loaded. */
export const IMAGE_HOSTS = Object.freeze(["cdn.jsdelivr.net", "huggingface.co", "cdn-thumbnails.huggingface.co", ...SOURCE_IMAGE_HOSTS]);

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
/** Sound or moving pictures, played from the bytes the store holds under the κ: the device's own player, nothing fetched. */
function player(data, bytes) {
  const node = el("div", `v-player v-${data.media.kind}`);
  const media = document.createElement(data.media.kind);
  media.controls = true;
  media.preload = "metadata";
  if (data.media.kind === "video") media.playsInline = true;
  if (bytes) media.src = URL.createObjectURL(new Blob([bytes], { type: data.media.type }));
  node.append(media, el("p", "v-meta", `${data.media.type}${bytes ? ` · ${bytes.length} bytes` : ""}`));
  return node;
}

/** Plain text, as written: placed as text, in the reading column, with its line breaks kept. */
function plainText(data) {
  const node = el("div", "v-text");
  const text = data.text ?? "";
  node.append(el("pre", "", text.slice(0, TEXT_MAXIMUM)));
  if (text.length > TEXT_MAXIMUM) node.append(el("p", "v-more", `${text.length - TEXT_MAXIMUM} more characters are not shown.`));
  return node;
}

/**
 * A page's preview: what its head says of it, and the feeds it offers. A feed's link opens that feed here, as a name
 * (names.html#<its address>): where the feed's host lets this page read it, it is shown as a feed.
 */
function preview(data) {
  const page = data.page;
  const node = el("article", "v-preview");
  if (page.image) node.append(picture(page.image, page.title) ?? el("p", "v-unshown", `Its picture is at ${hostOf(page.image) || "another address"}: not a host this page shows images from.`));
  if (page.site || page.kind) node.append(el("p", "v-kicker", [page.site, page.kind].filter(Boolean).join(" · ")));
  node.append(el("h1", "", page.title));
  if (page.description) node.append(el("p", "v-lede", page.description));
  if (page.address) { const at = el("p", "v-at"); at.append(link(page.address, page.address)); node.append(at); }
  if (page.feeds.length) {
    node.append(el("h2", "", "Feeds this page offers"));
    const listing = el("ul", "v-feeds");
    for (const feed of page.feeds) { const item = el("li"); const open = el("a", "", feed.title || feed.address); open.href = `#${encodeURIComponent(feed.address)}`; item.append(open, el("span", "v-kicker", ` ${feed.type.replace("application/", "").replace("+xml", "").replace("+json", "")} · ${hostOf(feed.address)}`)); listing.append(item); }
    node.append(listing);
  }
  node.append(el("p", "v-note", "A preview: what this page says of itself in its head (title, description, picture, feeds). The page's own text, layout and scripts are not read or run."));
  return node;
}

export function viewElement(view, data, bytes = null) {
  return view === "preview" ? preview(data) : view === "reader" ? reader(data) : view === "feed" ? feed(data) : view === "gallery" ? gallery(data, bytes) : view === "player" ? player(data, bytes) : view === "text" ? plainText(data) : table(data);
}

/** What a view is called on a button. */
export const VIEW_NAMES = Object.freeze({ feed: "Feed", reader: "Reader", gallery: "Gallery", table: "Table", player: "Player", text: "Text", preview: "Preview" });

// ---- A page of one's own, as a front page: a top bar, a strip of image tiles, stories, and a rail of latest items ----
// The structure is the familiar one of a news front page; nothing of any publisher's style or mark is used. It is
// built from the parts' own data: feeds give the tiles, the stories and the rail's items; an article, a table or a
// gallery is a block of its own.

const shown = (address) => Boolean(address) && address.startsWith("https://") && IMAGE_HOSTS.includes(hostOf(address));

/** A time as "23 min ago", "5 h ago", "3 d ago" when it is recent and readable; else as a date; else as written. */
export function ago(text, now = Date.now()) {
  const at = Date.parse(text);
  if (!text || Number.isNaN(at)) return text ?? "";
  const minutes = Math.round((now - at) / 60000);
  if (minutes < 0) return when(text);
  if (minutes < 60) return `${Math.max(1, minutes)} min ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h ago`;
  if (minutes < 60 * 24 * 7) return `${Math.round(minutes / 1440)} d ago`;
  return when(text);
}

/** An image at a fixed shape, or a neutral block of the same shape when there is none to show: a card never collapses. */
function frame(address, alt, className) {
  const box = el("div", `p-frame ${className}`);
  const img = picture(address, alt);
  if (img) box.append(img); else box.classList.add("p-empty");
  // An image that does not arrive leaves the plain block, never a broken-image mark.
  if (img) img.addEventListener("error", () => { img.remove(); box.classList.add("p-empty"); });
  return box;
}

// A thing can be followed in place: the page's owner says which (onOpen), and a plain click on its headline asks it
// instead of leaving. The address stays on the link, so a new tab or a copied link still goes to the source.
let opening = null;
const headline = (item, tag) => {
  const node = el(tag, "p-head");
  node.append(link(item.link, item.title || "Untitled"));
  const anchor = node.querySelector("a"), open = opening;
  if (anchor && open) anchor.addEventListener("click", (event) => { if (event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && open(item)) event.preventDefault(); });
  return node;
};
const label = (text) => el("p", "p-label", text);

function tile(item) {
  const node = el("article", "p-tile");
  node.append(frame(item.image, item.title, "p-wide"), headline(item, "h3"));
  if (item.source) node.append(el("p", "p-kicker", item.source));
  return node;
}

function story(item) {
  const node = el("article", "p-story");
  const text = el("div", "p-story-text");
  text.append(headline(item, "h2"));
  if (item.summary) text.append(el("p", "p-sum", item.summary));
  const meta = [item.source, ago(item.time)].filter(Boolean).join(" · ");
  if (meta) text.append(el("p", "p-kicker", meta));
  const photo = el("div", "p-story-photo");
  photo.append(frame(item.image, item.title, "p-photo"));
  if (shown(item.image)) photo.append(el("p", "p-credit", hostOf(item.image)));
  node.append(text, photo);
  return node;
}

/**
 * The device's own player for an item's sound, or null. Only from a host names.html's media-src lists; nothing is
 * fetched until the person presses play.
 */
function listen(item) {
  if (!item.sound || !SOURCE_MEDIA_HOSTS.includes(hostOf(item.sound))) return null;
  const audio = el("audio", "p-sound");
  audio.controls = true;
  audio.preload = "none";
  audio.src = item.sound;
  // One sound at a time: starting one stops the others on the page.
  audio.addEventListener("play", () => { for (const other of document.querySelectorAll("audio.p-sound")) if (other !== audio) other.pause(); });
  return audio;
}

function latest(item) {
  const node = el("li", "p-item");
  const time = ago(item.time);
  const player = listen(item);
  if (player && shown(item.image)) { const cover = picture(item.image, ""); if (cover) { cover.className = "p-cover"; node.append(cover); } }
  if (time && !player) node.append(el("span", "p-time", time));
  node.append(headline(item, "h3"));
  // A line with nowhere to lead (the weather, a place, a record) says the rest of what it has here.
  if ((player || !item.link) && item.summary) node.append(el("p", "p-by", item.summary));
  if (player) node.append(player);
  return node;
}

/** More of the same kind, under a page: a section of stories like `seed`, each followed in place like any other. */
export function furtherElement(seed, items) {
  const section = el("section", "p-block p-further");
  section.append(label(`Further · like ${seed}`));
  const stories = el("div", "p-further-stories");
  for (const item of items) stories.append(story(item));
  section.append(stories);
  return section;
}

/**
 * The page as one element, from its record and what each part's bytes carry: `blocks` is, per part, { part, data,
 * bytes } with data null for a part this device does not hold. Returns { element, parts } where parts says, per
 * part, whether it was held and shown. `onEdit` and `status` fill the bar's control and the foot's line.
 */
/** The formats one page can be shown in: the same parts and the same bytes, arranged another way. */
export const FORMATS = Object.freeze(["front", "stream", "media"]);
const FORMAT_NAMES = { front: "Front", stream: "Stream", media: "Media" };

/** One item of the stream: when, from where, what, and its picture or sound when it has one. */
function drop(item) {
  const node = el("article", "p-drop");
  const when = Date.parse(item.time);
  if (Number.isFinite(when) && Date.now() - when < 3600000) node.classList.add("p-fresh");
  const meta = el("p", "p-kicker");
  const time = ago(item.time);
  if (time) meta.append(el("span", "p-time", time));
  if (item.source) meta.append(el("span", "", item.source));
  const text = el("div", "p-drop-text");
  text.append(meta, headline(item, "h3"));
  if (item.summary) text.append(el("p", "p-sum", item.summary));
  const player = listen(item);
  if (player) text.append(player);
  node.append(text);
  const img = picture(item.image, item.title);
  if (img) { img.className = "p-drop-photo"; img.addEventListener("error", () => img.remove()); node.append(img); }
  return node;
}

/** One item of the media wall: its picture at the picture's own shape, with its name and source over the foot. */
function brick(item) {
  const node = el("figure", "p-brick");
  const img = picture(item.image, item.title);
  img.addEventListener("error", () => node.remove());
  const caption = el("figcaption");
  caption.append(headline(item, "h3"));
  if (item.source) caption.append(el("p", "p-kicker", item.source));
  node.append(img, caption);
  return node;
}

export function pageElement(record, blocks, { onEdit = null, onAsk = null, onOpen = null, onFormat = null, format = "front", status = "", kappa = "" } = {}) {
  opening = onOpen;
  const page = el("div", "p");
  const bar = el("header", "p-bar");
  bar.append(el("span", "p-word", record.title || "My page"));
  const nav = el("nav", "p-nav");
  const tools = el("span", "p-tools");
  const checked = el("button", "", "Checked");
  checked.type = "button";
  checked.addEventListener("click", () => { page.classList.toggle("p-checked"); checked.setAttribute("aria-pressed", String(page.classList.contains("p-checked"))); });
  // A page with a source that carries posts as of now says so: it is asked again while it is in front.
  if (blocks.some((block) => sourceOf(block.part.name)?.live)) { const live = el("span", "p-live", "Live"); live.title = "Sources that change are asked again each minute while this page is in front"; tools.prepend(live); }
  // The same page in another format: the front page, one stream of everything newest first, or a wall of its media.
  if (onFormat) {
    const pick = el("span", "p-formats");
    pick.setAttribute("role", "group");
    pick.setAttribute("aria-label", "Format");
    for (const one of FORMATS) { const button = el("button", "", FORMAT_NAMES[one]); button.type = "button"; button.setAttribute("aria-pressed", String(one === format)); button.addEventListener("click", () => onFormat(one)); pick.append(button); }
    tools.append(pick);
  }
  tools.append(checked);
  if (onEdit) { const edit = el("button", "", "Edit"); edit.type = "button"; edit.addEventListener("click", onEdit); tools.append(edit); }
  bar.append(nav);
  // The box is on every page: the next word or address is typed where the last one is shown.
  if (onAsk) {
    const ask = el("form", "p-ask");
    const box = el("input");
    box.type = "search"; box.autocomplete = "off"; box.spellcheck = false; box.value = record.title ?? ""; box.placeholder = "A word or an address";
    box.setAttribute("aria-label", "A word or an address");
    ask.addEventListener("submit", (event) => { event.preventDefault(); if (box.value.trim()) onAsk(box.value); });
    ask.append(box);
    bar.append(ask);
  }
  bar.append(tools);

  const feeds = blocks.map((block) => block.data && block.part.view === "feed" ? feedOf(block.data) : null);
  // The strip: four items that have an image this page shows, one from each part in turn, the top parts first.
  const order = [...blocks.keys()].sort((a, b) => (blocks[a].part.place === "lead" ? 0 : 1) - (blocks[b].part.place === "lead" ? 0 : 1));
  const used = new Set();
  const tiles = [];
  // The first item of the part that leads is the answer itself: it stays at the head of its column, never in the strip.
  const pictured = order.map((index) => (feeds[index]?.items ?? []).filter((item, at) => shown(item.image) && !(at === 0 && blocks[index].part.place === "lead")));
  for (let turn = 0; tiles.length < 4 && pictured.some((items) => items.length > turn); turn++) for (const items of pictured) if (tiles.length < 4 && items[turn]) { tiles.push(items[turn]); used.add(items[turn]); }
  const strip = el("section", "p-strip");
  if (tiles.length >= 2) for (const item of tiles) strip.append(tile(item)); else used.clear();

  const main = el("div", "p-main"), rail = el("aside", "p-rail");
  const parts = [];
  blocks.forEach(({ part, data, bytes, kappa = part.kappa, live = false, note = "" }, index) => {
    const section = el("section", part.place === "lead" ? "p-block p-lead" : "p-block");
    section.id = `p-${index + 1}`;
    section.dataset.kappa = kappa;
    const side = part.place === "side";
    const fits = data !== null;
    const feed = feeds[index];
    const name = feed?.title || sourceOf(part.name)?.title || hostOf(part.name) || part.name;
    // Where the part says how fresh it is (filled by the page that knows when its source last answered).
    const stand = el("p", "p-stand");
    if (!fits) section.append(label(name), el("p", "p-kicker", note || "Not kept on this device."));
    else if (feed) {
      section.append(label(name), stand);
      const items = feed.items.filter((item) => !used.has(item));
      if (side) { const listing = el("ol", "p-latest"); for (const item of items.slice(0, 10)) listing.append(latest(item)); section.append(listing); }
      else for (const item of items.slice(0, part.place === "lead" ? 2 : 3)) section.append(story(item));
    } else {
      if (sourceOf(part.name)) section.append(label(name), stand);
      const shownAs = viewElement(part.view, data, bytes);
      // A fact's value is a thing too: it links to that thing's own page here (names.html#<its name>), so the web's
      // graph of things is walked by clicking. Dates and addresses are left as they are.
      if (sourceOf(part.name)?.id === "wikidata") for (const cell of shownAs.querySelectorAll("tbody td:nth-child(2)")) {
        const value = cell.textContent.trim();
        if (value === "" || /^[0-9-]/.test(value) || /^https?:/.test(value)) continue;
        const door = el("a", "p-door", value);
        door.href = `#${encodeURIComponent(value)}`;
        cell.replaceChildren(door);
      }
      // What a thing is said to be in several ways (instance of: a city, a capital, …) is one row with every value,
      // not the same label down the column.
      if (sourceOf(part.name)?.id === "wikidata") {
        const rows = new Map();
        for (const row of [...shownAs.querySelectorAll("tbody tr")]) {
          const [said, value] = row.children;
          if (!said || !value) continue;
          const first = rows.get(said.textContent.trim());
          if (!first) { rows.set(said.textContent.trim(), value); continue; }
          first.append(", ", ...value.childNodes);
          row.remove();
        }
      }
      section.append(shownAs);
    }
    // What stands behind the block: its name, the κ of the bytes shown, and whether they are the saved ones or newer.
    section.append(el("p", "p-src", `${part.name} · κ of the bytes ${kappa} · ${live ? "as of now" : "as saved"}`));
    const anchor = el("a", "", name);
    anchor.href = `#p-${index + 1}`;
    anchor.addEventListener("click", (event) => { event.preventDefault(); section.scrollIntoView({ behavior: "smooth", block: "start" }); });
    nav.append(anchor);
    (side ? rail : main).append(section);
    parts.push({ kappa, held: bytes !== null && bytes !== undefined, shown: fits, place: part.place ?? "main" });
  });
  const cols = el("div", "p-cols");
  cols.append(main, rail);
  if (format === "stream" || format === "media") {
    page.classList.add(`p-as-${format}`);
    const every = feeds.flatMap((feed) => feed?.items ?? []);
    // What is not a list of things (a table of facts) keeps its place at the side; the lists become one.
    for (const section of [...rail.children]) if (feeds[Number(section.id.slice(2)) - 1]) section.remove();
    strip.replaceChildren();
    nav.replaceChildren();
    if (format === "stream") {
      // One stream: every thing from every source, the newest first; things that state no time come after, in the order their sources gave them.
      const timed = every.filter((item) => Number.isFinite(Date.parse(item.time))).sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
      const river = el("div", "p-river");
      for (const item of [...timed, ...every.filter((item) => !Number.isFinite(Date.parse(item.time)))]) river.append(drop(item));
      main.replaceChildren(river);
    } else {
      const wall = el("div", "p-wall");
      for (const item of every.filter((item) => shown(item.image))) wall.append(brick(item));
      const sounds = every.filter((item) => listen(item));
      const heard = el("ol", "p-latest p-heard");
      for (const item of sounds) heard.append(latest(item));
      const rest = every.length - wall.children.length - sounds.filter((item) => !shown(item.image)).length;
      main.replaceChildren(wall, ...(sounds.length ? [label("Sound"), heard] : []), ...(rest > 0 ? [el("p", "p-kicker", `${rest} more things here have no picture or sound: they are in the Front and Stream formats.`)] : []));
    }
  }
  const foot = el("footer", "p-foot", status);
  // The same page for an agent: schema.org JSON-LD, each part by its name and the κ of its bytes (an RFC 6920 ni:
  // address needs SHA-256, which the binding holds; here the κ is given as the identifier it is).
  const linked = {
    "@context": "https://schema.org", "@type": "CollectionPage", name: record.title || "My page", ...(kappa ? { identifier: kappa } : {}),
    hasPart: blocks.map(({ part, kappa: label = part.kappa }, index) => ({
      "@type": feeds[index] ? "ItemList" : "CreativeWork", name: feeds[index]?.title || hostOf(part.name) || part.name, url: part.name, identifier: label,
      ...(feeds[index] ? { itemListElement: feeds[index].items.map((item, at) => ({ "@type": "ListItem", position: at + 1, item: { "@type": sourceOf(part.name)?.type ?? "CreativeWork", name: item.title, ...(item.link ? { url: item.link } : {}), ...(item.image ? { image: item.image } : {}), ...(item.time ? { datePublished: item.time } : {}), ...(item.same ? { sameAs: item.same } : {}) } })) } : {}),
    })),
  };
  const data = el("details", "p-linked");
  data.append(el("summary", "", "As linked data (schema.org JSON-LD): every thing on this page as an object"), el("output", "", JSON.stringify(linked, null, 1)));
  page.append(bar, strip, cols, foot, data);
  return { element: page, parts, linked };
}

/** A page-shaped placeholder shown while names are being read: the shapes of the content, nothing that moves it later. */
export function pageSkeleton() {
  const page = el("div", "p p-skel");
  const strip = el("section", "p-strip");
  for (let i = 0; i < 4; i++) { const t = el("div", "p-tile"); t.append(el("div", "p-frame p-wide p-empty"), el("div", "p-line"), el("div", "p-line p-short")); strip.append(t); }
  const cols = el("div", "p-cols"), main = el("div", "p-main"), rail = el("aside", "p-rail");
  for (let i = 0; i < 3; i++) { const s = el("div", "p-story"); const text = el("div", "p-story-text"); text.append(el("div", "p-line"), el("div", "p-line"), el("div", "p-line p-short")); s.append(text, el("div", "p-frame p-photo p-empty")); main.append(s); }
  for (let i = 0; i < 6; i++) rail.append(el("div", "p-line"));
  cols.append(main, rail);
  page.append(el("header", "p-bar"), strip, cols);
  return page;
}
