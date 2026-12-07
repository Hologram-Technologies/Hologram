// Two more views of an object by what it is (views.mjs has the reader and the table): a feed and a gallery.
//
// A feed is a list of things to read, each with a title, a summary, an image, a time, a source and a link: RSS 2.0,
// Atom (RFC 4287), JSON Feed 1.1, or a page that carries several schema.org articles. A gallery is images: the object
// itself when its bytes are an image, schema.org ImageObject and ImageGallery, or a JSON list of image addresses.
//
// RSS and Atom are read as text, by their own element names, never parsed into a document and never run: an item's
// HTML is reduced to its words, and the only thing kept from its markup is the address of its first image.

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const list = (value) => value === undefined || value === null ? [] : Array.isArray(value) ? value : [value];
const typesOf = (node) => isRecord(node) ? list(node["@type"]).filter((t) => typeof t === "string").map((t) => t.replace(/^https?:\/\/schema\.org\//, "").replace(/^(?:schema|sdo|sc):/, "")) : [];

/** The most items a feed shows and images a gallery shows, and the longest summary. */
export const ITEMS_MAXIMUM = 60;
export const IMAGES_MAXIMUM = 120;
export const SUMMARY_MAXIMUM = 280;

const ARTICLE = /^(?:Article|NewsArticle|BlogPosting|TechArticle|ScholarlyArticle|Report|SocialMediaPosting|LiveBlogPosting|[A-Za-z]*NewsArticle)$/;
const IMAGE_ADDRESS = /^https:\/\/[^\s"'<>]+\.(?:png|jpe?g|gif|webp|avif)(?:\?[^\s"'<>]*)?$/i;

export function imageType(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) return null;
  const at = (i, ...want) => want.every((b, k) => bytes[i + k] === b);
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return "image/gif";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  if (at(4, 0x66, 0x74, 0x79, 0x70) && at(8, 0x61, 0x76, 0x69) && (bytes[11] === 0x66 || bytes[11] === 0x73)) return "image/avif";
  if (at(0, 0x42, 0x4d) && at(6, 0, 0, 0, 0)) return "image/bmp";
  return null;
}

/**
 * What bytes that are sound or moving pictures are, by their first bytes: { kind: "audio" | "video", type }, or null.
 * MP3 (an ID3 tag or a frame header), WAV, Ogg, FLAC, MP4 and its audio-only form, WebM. Whether a device can play
 * a type is the device's to say; the player shows its own message when it cannot.
 */
export function mediaType(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) return null;
  const at = (i, ...want) => want.every((b, k) => bytes[i + k] === b);
  const word = (i, text) => [...text].every((c, k) => bytes[i + k] === c.charCodeAt(0));
  if (word(0, "ID3") || (bytes[0] === 0xff && [0xfb, 0xfa, 0xf3, 0xf2].includes(bytes[1]))) return { kind: "audio", type: "audio/mpeg" };
  if (word(0, "RIFF") && word(8, "WAVE")) return { kind: "audio", type: "audio/wav" };
  if (word(0, "OggS")) return { kind: "audio", type: "audio/ogg" };
  if (word(0, "fLaC")) return { kind: "audio", type: "audio/flac" };
  if (word(0, "FORM") && (word(8, "AIFF") || word(8, "AIFC"))) return { kind: "audio", type: "audio/aiff" };
  if (bytes[0] === 0xff && (bytes[1] === 0xf1 || bytes[1] === 0xf9)) return { kind: "audio", type: "audio/aac" };
  if (word(4, "ftyp") && ["avif", "avis", "heic", "heix", "mif1"].some((brand) => word(8, brand))) return null;
  if (word(4, "ftyp") && word(8, "qt  ")) return { kind: "video", type: "video/quicktime" };
  if (word(4, "ftyp")) return word(8, "M4A ") || word(8, "M4B ") ? { kind: "audio", type: "audio/mp4" } : { kind: "video", type: "video/mp4" };
  if (at(0, 0x1a, 0x45, 0xdf, 0xa3)) return { kind: "video", type: "video/webm" };
  return null;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", hellip: "…", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", copy: "©", reg: "®", trade: "™", middot: "·" };
const decode = (text) => text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (whole, name) => {
  if (name[0] === "#") { const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10); return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ""; }
  return ENTITIES[name.toLowerCase()] ?? whole;
});
const cdata = (text) => text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, inner) => inner.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"));
/** An element's content as plain words: CDATA opened, entities decoded, any markup inside removed, space collapsed. */
const words = (raw) => decode(decode(cdata(raw ?? "")).replace(/<(?:script|style)\b[\s\S]*?<\/(?:script|style)\s*>/gi, " ").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
const short = (text) => text.length > SUMMARY_MAXIMUM ? `${text.slice(0, SUMMARY_MAXIMUM - 1).trimEnd()}…` : text;
const https = (address) => typeof address === "string" && /^https:\/\/[^\s"'<>]+$/.test(address.trim()) ? address.trim() : "";

const inner = (xml, name) => { const found = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}\\s*>`, "i").exec(xml); return found ? found[1] : null; };
const attribute = (tag, name) => { const found = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag ?? ""); return found ? decode(found[1] ?? found[2]) : ""; };
const firstImage = (raw) => { const tag = /<img\b[^>]*>/i.exec(decode(cdata(raw ?? ""))); return tag ? https(attribute(tag[0], "src")) : ""; };

function xmlFeed(text) {
  const rss = /<rss\b|<rdf:RDF\b/i.test(text), atom = /<feed\b[^>]*xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2005\/Atom["']/i.test(text);
  if (!rss && !atom) return null;
  const tag = atom ? "entry" : "item";
  const blocks = text.match(new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}\\s*>`, "gi")) ?? [];
  const head = blocks.length ? text.slice(0, text.indexOf(blocks[0])) : text;
  const source = words(inner(head, "title"));
  const items = blocks.slice(0, ITEMS_MAXIMUM).map((block) => {
    const body = inner(block, "content:encoded") ?? inner(block, "content") ?? inner(block, "description") ?? inner(block, "summary") ?? "";
    const summary = inner(block, "summary") ?? inner(block, "description") ?? body;
    const links = block.match(/<link\b[^>]*>/gi) ?? [];
    const alternate = links.find((link) => /\brel\s*=\s*["']alternate["']/i.test(link)) ?? links.find((link) => !/\brel\s*=/i.test(link)) ?? links[0];
    const media = /<(?:media:content|media:thumbnail|enclosure)\b[^>]*>/i.exec(block);
    const mediaAddress = media && (!/\btype\s*=/i.test(media[0]) || /\btype\s*=\s*["']image\//i.test(media[0])) ? https(attribute(media[0], "url")) : "";
    return {
      title: words(inner(block, "title")),
      summary: short(words(summary)),
      image: mediaAddress || firstImage(body),
      time: words(inner(block, "updated") ?? inner(block, "published") ?? inner(block, "pubDate") ?? inner(block, "dc:date")),
      source,
      link: https(atom ? attribute(alternate, "href") : words(inner(block, "link"))),
    };
  });
  return { title: source, items, more: Math.max(0, blocks.length - ITEMS_MAXIMUM) };
}

const named = (value) => typeof value === "string" ? value : isRecord(value) ? (typeof value.name === "string" ? value.name : "") : Array.isArray(value) ? value.map(named).filter(Boolean).join(", ") : "";
/** The address of an image a schema.org or JSON Feed member names: a string, an ImageObject, or the first of a list. */
export const imageAddress = (value) => typeof value === "string" ? https(value) : Array.isArray(value) ? imageAddress(value[0]) : isRecord(value) ? https(value.contentUrl ?? value.url ?? value["@id"]) : "";

/**
 * The feed these bytes carry: { title, items, more }, each item { title, summary, image, time, source, link } with
 * every member a string ("" when absent); or null when they carry none. `data` is views.mjs's dataOf of the bytes.
 */
const sound = (attachments) => {
  const one = (Array.isArray(attachments) ? attachments : []).find((entry) => isRecord(entry) && typeof entry.mime_type === "string" && entry.mime_type.startsWith("audio/") && https(entry.url));
  return one ? { sound: https(one.url), soundType: one.mime_type } : {};
};
export function feedOf({ value, nodes, text }) {
  if (isRecord(value) && typeof value.version === "string" && value.version.startsWith("https://jsonfeed.org/version/") && Array.isArray(value.items)) {
    const source = typeof value.title === "string" ? value.title : "";
    return {
      title: source,
      items: value.items.filter(isRecord).slice(0, ITEMS_MAXIMUM).map((item) => ({
        title: typeof item.title === "string" ? item.title : "",
        summary: short(words(typeof item.summary === "string" ? item.summary : typeof item.content_text === "string" ? item.content_text : typeof item.content_html === "string" ? item.content_html : "")),
        image: https(item.image) || https(item.banner_image) || firstImage(typeof item.content_html === "string" ? item.content_html : ""),
        time: typeof item.date_published === "string" ? item.date_published : typeof item.date_modified === "string" ? item.date_modified : "",
        source, link: https(item.url) || https(item.external_url),
        // Sound the item carries: its first attachment (JSON Feed 1.1) whose type is audio, at an https address.
        ...sound(item.attachments),
        // The thing's own identifier on the web, when the feed states one (the `_same` extension member).
        ...(typeof item._same === "string" && /^https?:\/\/[^\s"'<>]+$/.test(item._same) ? { same: item._same } : {}),
      })),
      more: Math.max(0, value.items.length - ITEMS_MAXIMUM),
    };
  }
  if (value === null && typeof text === "string") { const feed = xmlFeed(text); if (feed) return feed; }
  const articles = (nodes ?? []).filter((node) => typesOf(node).some((type) => ARTICLE.test(type)));
  if (articles.length >= 2) {
    return {
      title: "",
      items: articles.slice(0, ITEMS_MAXIMUM).map((node) => ({
        title: named(node.headline ?? node.name), summary: short(words(named(node.description ?? node.abstract) || (typeof node.articleBody === "string" ? node.articleBody : ""))),
        image: imageAddress(node.image ?? node.thumbnailUrl), time: named(node.datePublished ?? node.dateModified), source: named(node.publisher ?? node.author), link: https(node.url ?? node.mainEntityOfPage ?? node["@id"]),
      })),
      more: Math.max(0, articles.length - ITEMS_MAXIMUM),
    };
  }
  // A JSON list of records that each have a title: a list of things to read, with whatever of the other parts the
  // records name by the usual member names. Nothing is made up: a member that is not there is "".
  if (Array.isArray(value) && value.length >= 2 && value.every((entry) => isRecord(entry) && typeof (entry.title ?? entry.headline) === "string")) {
    const pick = (entry, names) => { for (const name of names) if (typeof entry[name] === "string" && entry[name] !== "") return entry[name]; return ""; };
    return {
      title: "",
      items: value.slice(0, ITEMS_MAXIMUM).map((entry) => ({
        title: pick(entry, ["title", "headline"]), summary: short(words(pick(entry, ["summary", "description", "excerpt", "abstract"]))),
        image: https(pick(entry, ["thumbnail", "image", "banner_image", "cover", "thumbnailUrl"])), time: pick(entry, ["publishedAt", "date_published", "datePublished", "date", "createdAt", "updatedAt", "lastModified"]),
        source: named(entry.source ?? entry.publisher ?? entry.organization), link: https(pick(entry, ["url", "link", "html_url", "external_url"])),
      })),
      more: Math.max(0, value.length - ITEMS_MAXIMUM),
    };
  }
  return null;
}

/**
 * The gallery these bytes carry: { images, more }, each image { address, caption } where address "" means the object
 * itself (its own bytes are the image); or null when they carry none.
 */
export function galleryOf({ value, nodes, image }) {
  if (image) return { images: [{ address: "", caption: "" }], more: 0 };
  const found = [];
  for (const node of nodes ?? []) {
    const types = typesOf(node);
    if (types.includes("ImageObject")) { const address = imageAddress(node); if (address) found.push({ address, caption: named(node.caption ?? node.name) }); }
    if (types.includes("ImageGallery") || types.includes("MediaGallery")) for (const entry of [...list(node.image), ...list(node.associatedMedia), ...list(node.hasPart)]) { const address = imageAddress(entry); if (address) found.push({ address, caption: named(entry?.caption ?? entry?.name) }); }
  }
  if (found.length === 0 && Array.isArray(value) && value.length > 0) {
    const entries = value.map((entry) => typeof entry === "string" ? { address: entry, caption: "" } : isRecord(entry) ? { address: [entry.image, entry.contentUrl, entry.thumbnail, entry.url, entry.src].find((a) => typeof a === "string" && IMAGE_ADDRESS.test(a)) ?? "", caption: named(entry.caption ?? entry.name ?? entry.title) } : { address: "", caption: "" });
    if (entries.every((entry) => IMAGE_ADDRESS.test(entry.address))) found.push(...entries);
  }
  return found.length === 0 ? null : { images: found.slice(0, IMAGES_MAXIMUM), more: Math.max(0, found.length - IMAGES_MAXIMUM) };
}

// ---- What any web page says of itself ----
// A page with no structured data still states, in its head, what it is: a title, a description, a picture, its own
// address, and the feeds it offers (the HTML standard's <title> and <link rel="alternate">, and the Open Graph and
// Twitter Card fields nearly every publisher writes for link previews). That is read here as text. Nothing of the
// page's body, layout or script is used, and what comes of it is called a preview, never the page.

const headAttribute = (tag, name) => { const found = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(tag); return found ? decode(found[1] ?? found[2] ?? found[3] ?? "").trim() : ""; };
const FEED_TYPES = new Set(["application/rss+xml", "application/atom+xml", "application/feed+json", "application/json+feed"]);
/** The most of a page read for its head, and the most feeds listed. */
export const HEAD_MAXIMUM = 262144;
export const PAGE_FEEDS_MAXIMUM = 8;

/**
 * The preview a page's head gives: { title, description, image, site, address, kind, feeds: [{ title, address, type }] },
 * each a string ("" when absent), every address https and made whole against `name` (the address the bytes were
 * fetched under); or null for text that is not an HTML page or states no title.
 */
export function previewOf(text, name = "") {
  if (typeof text !== "string" || !/<(?:!doctype\s+html|html|head)\b/i.test(text.slice(0, 4096))) return null;
  const head = text.slice(0, HEAD_MAXIMUM).replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "");
  const stated = new Map();
  for (const [tag] of head.matchAll(/<meta\b[^>]*>/gi)) {
    const key = (headAttribute(tag, "property") || headAttribute(tag, "name")).toLowerCase(), content = headAttribute(tag, "content");
    if (key && content && !stated.has(key)) stated.set(key, content);
  }
  const say = (...keys) => { for (const key of keys) if (stated.has(key)) return stated.get(key); return ""; };
  const title = words(say("og:title", "twitter:title") || (/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(head)?.[1] ?? ""));
  if (!title) return null;
  let base = null;
  try { const at = new URL(name); if (at.protocol === "https:") base = at; } catch { /* no address to make others whole against */ }
  const whole = (address) => { if (!address) return ""; try { const url = base ? new URL(address, base) : new URL(address); return url.protocol === "https:" ? url.href : ""; } catch { return ""; } };
  const feeds = [];
  let canonical = "";
  for (const [tag] of head.matchAll(/<link\b[^>]*>/gi)) {
    const rel = headAttribute(tag, "rel").toLowerCase().split(/\s+/), href = whole(headAttribute(tag, "href"));
    if (!href) continue;
    if (rel.includes("canonical") && !canonical) canonical = href;
    const type = headAttribute(tag, "type").toLowerCase();
    if (rel.includes("alternate") && FEED_TYPES.has(type) && feeds.length < PAGE_FEEDS_MAXIMUM && !feeds.some((feed) => feed.address === href)) feeds.push({ title: words(headAttribute(tag, "title")), address: href, type });
  }
  return {
    title: short(title), description: short(words(say("og:description", "description", "twitter:description"))), image: whole(say("og:image:secure_url", "og:image", "twitter:image", "twitter:image:src")),
    site: words(say("og:site_name", "application-name")), address: whole(say("og:url")) || canonical || (base ? base.href : ""), kind: words(say("og:type")), feeds,
  };
}
