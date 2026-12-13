// sources.mjs: adapters from live sources to plain data. Each adapter knows one format, not one site (the feed
// adapter reads any RSS or Atom feed). An adapter returns { items: [{ group, headline, summary, image, alt, url, at }] }
// or throws. Nothing here touches the page: text is extracted as text, addresses are kept only when they are https.
// A static page can read a source only when that source allows a cross-origin read; the others need the app to fetch.
import { readDoc } from "./dom.mjs";
import { politeFetch } from "./polite.mjs";
import { table, where, hostOf } from "./table.mjs";
/** Reads one named request of the model's table. */
const ask = async (name, words, as = "json") => { await table.ready; return read(where(name, words), as); };
const read = async (url, as = "json") => {
  const answer = await politeFetch(url, { credentials: "omit", referrerPolicy: "no-referrer" });
  if (!answer.ok) throw new Error(`status ${answer.status}`);
  return as === "json" ? answer.json() : answer.text();
};
const plain = (html) => readDoc(String(html ?? ""), "text/html").body.textContent.replace(/\s+/g, " ").trim();
const https = (u) => { try { const x = new URL(u); return x.protocol === "https:" ? x.href : null; } catch { return null; } };
const firstImage = (html) => https(readDoc(String(html ?? ""), "text/html").querySelector("img[src]")?.getAttribute("src") ?? "");

/** Any RSS 2.0 or Atom feed. */
export const feed = (name, request, words, limit = 12) => ({
  name, kind: "feed", get from() { return hostOf(request); },
  async read() {
    const doc = readDoc(await ask(request, words, "text"), "application/xml");
    if (doc.querySelector("parsererror")) throw new Error("not a feed");
    const items = [];
    for (const it of [...doc.querySelectorAll("item, entry")].slice(0, limit)) {
      const pick = (...names) => { for (const n of names) { const e = [...it.children].find((c) => c.tagName === n); if (e?.textContent.trim()) return e.textContent.trim(); } return ""; };
      const link = [...it.children].find((c) => c.tagName === "link");
      const body = pick("content:encoded", "content", "description", "summary");
      const heard = [...it.getElementsByTagName("*")].find((e) => /^(enclosure|media:content)$/.test(e.tagName) && /^(audio|video)\//.test(e.getAttribute("type") ?? "") && https(e.getAttribute("url") ?? ""));
      const media = [...it.getElementsByTagName("*")].filter((e) => /^(media:content|media:thumbnail|enclosure)$/.test(e.tagName) && /image|\.(jpe?g|png|webp)(\?|$)/i.test(`${e.getAttribute("type") ?? ""} ${e.getAttribute("medium") ?? ""} ${e.getAttribute("url") ?? ""}`)).sort((x, y) => (Number(y.getAttribute("width")) || 0) - (Number(x.getAttribute("width")) || 0))[0];   // the widest the item offers
      items.push({ group: "stream", headline: plain(pick("title")), summary: plain(pick("description", "summary") || body).slice(0, 280), image: https(media?.getAttribute("url") ?? "") ?? firstImage(body), alt: "", url: https(link?.getAttribute("href") || link?.textContent.trim() || ""), at: Date.parse(pick("pubDate", "published", "updated", "dc:date")) || Date.now(), body: body.length > 600 ? body.slice(0, 80000) : "", media: heard ? { url: https(heard.getAttribute("url")), kind: heard.getAttribute("type").startsWith("video") ? "video" : "audio" } : null });
    }
    return { items };
  },
});

/** Wikimedia's daily feed: the featured article and news go to the top, the most read to the rail. */
export const wikimedia = (name = "Wikipedia") => ({
  name, kind: "daily feed (JSON)", get from() { return hostOf("featured"); },
  async read() {
    const day = (back) => { const d = new Date(Date.now() - back * 86400000); return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCDate()).padStart(2, "0")}`; };
    let j;
    try { j = await ask("featured", { NAME: day(0) }); } catch { j = await ask("featured", { NAME: day(1) }); }
    const page = (p, group, at) => ({ group, headline: p.titles?.normalized ?? p.title, summary: (p.extract ?? "").slice(0, 280), image: https(p.thumbnail?.source ?? ""), alt: p.description ?? "", url: https(p.content_urls?.desktop?.page ?? ""), at });
    const now = Date.now(), items = [];
    for (const n of j.news ?? []) { const p = (n.links ?? []).find((l) => l.thumbnail) ?? n.links?.[0]; if (p) items.push({ ...page(p, "top", now), summary: plain(n.story).slice(0, 280) }); }
    if (j.tfa) items.push(page(j.tfa, "featured", now - 1));
    (j.mostread?.articles ?? []).slice(0, 10).forEach((p, i) => items.push(page(p, "trending", now - i)));
    (j.onthisday ?? []).slice(0, 6).forEach((o, i) => { const p = (o.pages ?? []).find((l) => l.thumbnail) ?? o.pages?.[0]; if (p) items.push({ ...page(p, "onthisday", now - 3600000 * (i + 1)), headline: `${o.year}: ${p.titles?.normalized ?? p.title}`, summary: plain(o.text).slice(0, 280) }); });
    return { items };
  },
});

/** What people are talking about now on Bluesky (its public trends list; it changes within minutes). A topic has no
 *  picture of its own. */
export const trends = (name = "Bluesky", limit = 10) => ({
  name, kind: "AT Protocol (JSON)", get from() { return hostOf("trends"); },
  async read() {
    const j = await ask("trends", { LIMIT: limit }), now = Date.now();
    return { items: (j.trends ?? []).filter((t) => t.displayName && typeof t.link === "string" && t.link.startsWith("/") && t.status !== "stale").map((t, i) => ({ group: "trending", headline: plain(t.displayName), summary: `${t.postCount ?? 0} posts on Bluesky`, image: null, alt: "", url: https(`https://bsky.app${t.link}`), at: now - i, live: true })) };
  },
});

/** Stories on Hacker News that match some words (its public search). No pictures. */
export const storySearch = (words, limit = 10) => ({
  name: "Hacker News", kind: "search (JSON)", get from() { return hostOf("story search"); },
  async read() {
    const j = await ask("story search", { QUERY: words, LIMIT: limit });
    return { items: (j.hits ?? []).filter((h) => h.title && https(h.url ?? "")).map((h) => ({ group: "stream", headline: plain(h.title), summary: `${h.points ?? 0} points, ${h.num_comments ?? 0} comments`, image: null, alt: "", url: https(h.url), at: (h.created_at_i ?? 0) * 1000 || Date.now(), hnId: Number(h.objectID) || undefined })) };
  },
});
/** Wikipedia pages that match some words, each with its lead text and its picture at a stated width. */
export const pageSearch = (words, limit = 8, wide = 1280) => ({
  name: "Wikipedia", kind: "search (JSON)", get from() { return hostOf("page search"); },
  async read() {
    const j = await ask("page search", { QUERY: words, LIMIT: limit, WIDE: wide }), now = Date.now();
    return { items: (j.query?.pages ?? []).sort((x, y) => (x.index ?? 0) - (y.index ?? 0)).filter((p) => p.title && https(p.fullurl ?? "")).map((p, i) => ({ group: "stream", headline: plain(p.title), summary: plain(p.extract ?? "").slice(0, 280), image: https(p.thumbnail?.source ?? ""), alt: "", url: https(p.fullurl), at: now - i * 60000 })) };
  },
});

/** Hacker News: the front page through its public API. No pictures. */
export const hackerNews = (name = "Hacker News", limit = 12) => ({
  name, kind: "API (JSON)", from: "hacker-news.firebaseio.com",
  async read() {
    const ids = (await ask("top stories")).slice(0, limit);
    const got = await Promise.all(ids.map((id) => ask("story", { ID: id }).catch(() => null)));
    return { items: got.filter((s) => s && s.url).map((s) => ({ group: "stream", headline: s.title, summary: `${s.score} points, ${s.descendants ?? 0} comments`, image: null, alt: "", url: https(s.url), at: s.time * 1000, hnId: s.id })) };
  },
});

/** dev.to: recent articles through its public API. */
export const devto = (name = "DEV", limit = 10) => ({
  name, kind: "API (JSON)", from: "dev.to",
  async read() {
    const got = await ask("top articles", { LIMIT: limit });
    return { items: got.map((a) => ({ group: "stream", headline: a.title, summary: (a.description ?? "").slice(0, 280), image: https(a.cover_image ?? a.social_image ?? ""), alt: "", url: https(a.url), at: Date.parse(a.published_timestamp) || Date.now(), devId: a.id })) };
  },
});

/** YouTube videos named by address: title, channel and still through oEmbed. The video itself is not read; the card links to it. */
export const youtube = (name, ids) => ({
  name, kind: "oEmbed (JSON)", get from() { return hostOf("video card"); },
  async read() {
    await table.ready;
    const addresses = ids.map((id) => where("video page", { ID: id }));
    const got = await Promise.all(addresses.map((u) => ask("video card", { QUERY: u }).then((o) => ({ o, u })).catch(() => null)));
    return { items: got.filter((g) => g?.o?.title).map(({ o, u }, i) => ({ group: "stream", headline: o.title, summary: `Video from ${o.author_name}. Opens on YouTube.`, image: https(o.thumbnail_url ?? ""), alt: `Still from the video: ${o.title}`, url: https(u), at: Date.now() - i })) };
  },
});

const SKY = { 0: "Clear", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Freezing fog", 51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle", 61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Freezing rain", 67: "Freezing rain", 71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains", 80: "Showers", 81: "Showers", 82: "Heavy showers", 85: "Snow showers", 86: "Snow showers", 95: "Thunderstorm", 96: "Thunderstorm, hail", 99: "Thunderstorm, hail" };
/** Open-Meteo: now and three more days for one named place. The place is a setting of the page, not the reader's position. */
export const weather = (place, latitude, longitude) => ({
  name: "Open-Meteo", kind: "API (JSON)", from: "api.open-meteo.com",
  async read() {
    const j = await ask("weather", { LAT: latitude, LON: longitude });
    const deg = (x) => `${Math.round(x)}°`;
    const days = [{ name: "Now", sky: SKY[j.current.weather_code] ?? "Unknown", high: deg(j.current.temperature_2m), low: "" }];
    j.daily.time.forEach((t, i) => days.push({ name: i === 0 ? "Today" : new Date(`${t}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long" }), sky: SKY[j.daily.weather_code[i]] ?? "Unknown", high: deg(j.daily.temperature_2m_max[i]), low: deg(j.daily.temperature_2m_min[i]) }));
    return { place: `${place} · from Open-Meteo`, days };
  },
});

const BLOCKS = "p, h2, h3, h4, li, blockquote, pre";
const blocks = (html) => [...readDoc(String(html ?? ""), "text/html").body.querySelectorAll(BLOCKS)].filter((e) => !e.parentElement.closest(BLOCKS))
  .map((e) => ({ kind: /^H\d$/.test(e.tagName) ? 1 : 0, text: e.textContent.replace(/\s+/g, " ").trim() })).filter((b) => b.text.length > 1);
/** An outlet's post often carries a short link that no page can follow. Where the outlet's own front page can be read
 *  (a named request of the model, "front <outlet>"), the story's real address is the link there whose words match the
 *  headline: at least two thirds of the headline's longer words. Null when there is no such request or no such link. */
const fronts = new Map();
const wordsIn = (text) => new Set(String(text).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(" ").filter((w) => w.length > 3));
export async function located(source, headline) {
  await table.ready;
  const name = `front ${source}`; if (!table.asks.has(name)) return null;
  let kept = fronts.get(name);
  if (!kept || Date.now() - kept.at > 300000) { kept = { at: Date.now(), links: ask(name, {}, "text").then((text) => { const base = where(name); return [...readDoc(text, "text/html").querySelectorAll("a[href]")].map((a) => { let url = null; try { url = new URL(a.getAttribute("href"), base); } catch {} return url && url.protocol === "https:" && /\/\d{4}\/\d\d\/\d\d\//.test(url.pathname) ? { url: url.href, words: wordsIn(a.textContent) } : null; }).filter((l) => l && l.words.size > 2); }).catch(() => []) }; fronts.set(name, kept); }
  const want = wordsIn(headline), links = await kept.links; if (want.size < 3) return null;
  let best = null, most = 0;
  for (const l of links) { let n = 0; for (const w of want) if (l.words.has(w)) n++; if (n > most) { most = n; best = l; } }
  return best && most * 3 >= want.size * 2 ? best.url : null;
}

/** The whole text of a story read from its own address, for an outlet that lets any page read its pages (it answers a
 *  cross-origin read; most outlets do not, and then this throws and nothing is shown that was not given). The text is
 *  what the outlet marks as the article: its own structured data first, else the paragraphs inside its article element.
 *  Nothing is sent but the request for the page: no cookie, no referrer. */
/** The story inside one page's markup, as blocks; [] when under 600 characters are found. The markup is read into a
 *  document that is never shown and runs nothing. Used for a page this tab fetched and for one the app fetched for it. */
export function extract(text) {
  const doc = readDoc(text, "text/html");
  const root = doc.querySelector("article") ?? doc.querySelector("main") ?? doc.body;
  for (const junk of root.querySelectorAll("script, style, nav, aside, footer, form, figure, figcaption, button, [aria-hidden=true], [class*=related i], [class*=newsletter i], [class*=promo i], [class*=share i], [class*=comment i], [class*=caption i], [class*=credit i], [class*=byline i], [class*=slug i], [class*=tags i], [class*=breadcrumb i], [class*=dateblock i], [class*=enlarge i], [class*=bucket i], [class*=internallink i], [class*=recommend i], [class*=related i], [class*=read-more i], [class*=readmore i], time")) junk.remove();
  // a heading that is nothing but a link is a pointer to another story, not a part of this one
  for (const h of root.querySelectorAll("h2, h3, h4")) { const link = h.querySelector("a"); if (link && link.textContent.trim().length * 5 >= h.textContent.trim().length * 4) h.remove(); }
  let out = [...root.querySelectorAll(BLOCKS)].filter((e) => !e.parentElement.closest(BLOCKS)).map((e) => ({ kind: /^H\d$/.test(e.tagName) ? 1 : 0, text: e.textContent.replace(/\s+/g, " ").trim() })).filter((b) => b.kind === 1 ? b.text.length > 2 : b.text.length > 40);
  // a heading is kept only when text follows it: one before the first paragraph, or with no paragraph before the
  // next heading or the end, is the outlet's own labelling (a section name, "Related"), not part of the story
  out = out.filter((b, i) => b.kind === 0 || (out.slice(0, i).some((x) => x.kind === 0) && out[i + 1]?.kind === 0));
  out = out.filter((b) => !/(hide|toggle) caption$/i.test(b.text));
  const size = (list) => list.reduce((n, b) => n + b.text.length, 0);
  {
    // the outlet's own structured data names the article's text; the longer of the two readings is taken
    const walk = (v) => { if (!v || typeof v !== "object") return null; if (typeof v.articleBody === "string" && v.articleBody.length > 600) return v.articleBody; for (const k of Object.values(v)) { const got = walk(k); if (got) return got; } return null; };
    for (const tag of doc.querySelectorAll('script[type="application/ld+json"]')) { let text = null; try { text = walk(JSON.parse(tag.textContent)); } catch {} if (text) { const named = text.split(/\n+/).map((t) => ({ kind: 0, text: plain(t) })).filter((b) => b.text.length > 1); if (size(named) > size(out)) out = named; break; } }
  }
  // a page that answers with a notice in place of the story (a paid gate, a sign-in wall, a robot check) is a refusal
  if (size(out) < 3000 && /tollbit|access (is )?(restricted|denied)|not authorized to access|verify (that )?you are (a )?human|enable javascript|subscribe to (continue|read)|sign in to (continue|read)/i.test(doc.body?.textContent ?? "")) return [];
  return size(out) >= 600 ? out : [];
}
export async function article(url) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 7000);
  try {
    const answer = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: stop.signal });
    if (!answer.ok || !/html/.test(answer.headers.get("content-type") ?? "")) return [];
    return extract(await answer.text());
  } finally { clearTimeout(timer); }
}

/** The text of one item, as far as its source gives it to a static page: [{ kind: 0 paragraph | 1 heading, text }]. */
export async function body(it) {
  const u = new URL(it.url);
  await table.ready;
  if (u.host === hostOf("article text") && u.pathname.startsWith("/wiki/")) {
    const j = await ask("article text", { QUERY: decodeURIComponent(u.pathname.slice(6)) });
    const out = [];
    for (const line of String(Object.values(j.query?.pages ?? {})[0]?.extract ?? "").split(/\n+/).map((l) => l.trim()).filter(Boolean)) {
      const head = /^==+\s*(.*?)\s*==+$/.exec(line);
      if (head && /^(See also|References|Notes|Citations|External links|Further reading|Bibliography|Sources)$/i.test(head[1])) break;
      out.push(head ? { kind: 1, text: head[1] } : { kind: 0, text: line });
    }
    return out;
  }
  if (it.devId) return blocks((await ask("article", { ID: it.devId })).body_html);
  if (it.hnId) {
    const story = await ask("story", { ID: it.hnId });
    const kids = await Promise.all((story.kids ?? []).slice(0, 8).map((id) => ask("story", { ID: id }).catch(() => null)));
    const said = kids.filter((k) => k && k.text && !k.deleted && !k.dead).map((k) => ({ kind: 0, text: `${k.by}: ${plain(k.text)}` }));
    return said.length ? [{ kind: 1, text: "From the discussion on Hacker News" }, ...said] : [];
  }
  if (it.body) return blocks(it.body);
  return [];
}

// ---- open protocols that carry every outlet's headlines ----
const pdsOf = new Map();
const pds = (did) => { if (!pdsOf.has(did)) pdsOf.set(did, ask("account server", { ID: did }).then((d) => https(d.service?.find((x) => x.id === "#atproto_pds")?.serviceEndpoint ?? "")?.replace(/\/$/, "") ?? null).catch(() => null)); return pdsOf.get(did); };
/** An outlet's own account on the AT Protocol (Bluesky), read through the public view with no key. Each post that carries
 *  a link card gives headline, summary, address and a picture named by its content hash (CID). Only an account the
 *  network marks as verified is accepted. The picture is read from the account's own data server, which allows it. */
export const bluesky = (name, handle, limit = 8) => {
  const self = {
    name, kind: "AT Protocol (JSON)", get from() { return hostOf("account posts"); }, did: null,
    async read() {
      const j = await ask("account posts", { QUERY: handle });
      const posts = (j.feed ?? []).filter((p) => !p.reason && p.post.embed?.external?.uri && p.post.embed.external.title);
      const author = posts[0]?.post.author;
      if (!author) return { items: [] };
      if (author.verification?.verifiedStatus !== "valid") throw new Error("account not verified");
      self.did = author.did;
      const base = await pds(author.did), items = [], seen = new Set();
      for (const { post } of posts) {
        const x = post.embed.external, url = https(x.uri);
        if (!url || seen.has(url)) continue;
        seen.add(url);
        const m = /\/plain\/([^/]+)\/([^@/]+)/.exec(x.thumb ?? "");
        items.push({ group: "stream", headline: plain(x.title), summary: plain(x.description).slice(0, 280), image: m && base ? `${base}/xrpc/com.atproto.sync.getBlob?did=${m[1]}&cid=${m[2]}` : null, cid: m ? m[2] : null, alt: "", url, at: Date.parse(post.record?.createdAt ?? post.indexedAt) || Date.now() });
        if (items.length >= limit) break;
      }
      return { items };
    },
  };
  return self;
};
/** GDELT's open index of world news, asked for one outlet's domain. It covers outlets that give no readable feed, but
 *  answers in 10 s or more, so the page asks it in the background. */
export const gdelt = (name, domain, limit = 10) => ({
  name, kind: "GDELT index (JSON)", from: "api.gdeltproject.org", slow: true,
  async read() {
    const j = await ask("news of", { DOMAIN: domain, LIMIT: limit });
    const stamp = (d) => Date.parse(String(d).replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, "$1-$2-$3T$4:$5:$6Z")) || Date.now();
    return { items: (j.articles ?? []).map((a) => ({ group: "stream", headline: plain(a.title), summary: "", image: https(a.socialimage ?? ""), alt: "", url: https(a.url), at: stamp(a.seendate) })) };
  },
});
/** The SHA-256 of these bytes as lowercase hex when it is the one a CIDv1 (base32, sha2-256) names; otherwise null. */
export async function matchesCid(cid, bytes) {
  if (!/^b[a-z2-7]+$/.test(cid)) return null;
  const abc = "abcdefghijklmnopqrstuvwxyz234567", out = [];
  let bits = 0, value = 0;
  for (const ch of cid.slice(1)) { value = (value << 5) | abc.indexOf(ch); bits += 5; if (bits >= 8) { bits -= 8; out.push((value >>> bits) & 255); } }
  if (out.length < 36 || out[out.length - 34] !== 0x12 || out[out.length - 33] !== 0x20) return null;
  const want = out.slice(-32), got = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return want.every((b, i) => b === got[i]) ? [...got].map((b) => b.toString(16).padStart(2, "0")).join("") : null;
}
/** Posts by the given accounts, pushed as they are made (Jetstream, a WebSocket; no key). Calls onPost(did). */
export function live(dids, onPost) {
  if (!dids.length) return null;
  const ws = new WebSocket(`${where("new posts", {}, "wss")}&${dids.map((d) => `wantedDids=${encodeURIComponent(d)}`).join("&")}`);
  ws.onmessage = (e) => { try { const m = JSON.parse(e.data); if (m.commit?.operation === "create" && m.commit.record?.embed?.external) onPost(m.did); } catch {} };
  return ws;
}

/** A reading handed over from a browser tab the person opened: { untrusted: true, evidence, url, kappa, data: { site, items } }.
 *  It is data, not trusted: only https item addresses on the same site as the tab are kept, and every item still goes
 *  through the model's guard. This is the shape the app's tab reader returns; here a tab of the embedded browser stands in. */
export const opened = (reading) => {
  const from = new URL(reading.url).host, site = from.split(".").slice(-2).join(".");
  return {
    name: String(reading.data.site || from).slice(0, 40), kind: `opened tab (${reading.evidence})`, from, tab: true,
    async read() {
      const items = [];
      for (const it of reading.data.items.slice(0, 12)) {
        const url = https(it.url);
        if (!url || !it.headline) continue;
        const h = new URL(url).host;
        if (!(h === from || h.endsWith(`.${site}`) || h.endsWith(site))) continue;
        items.push({ group: "stream", headline: plain(it.headline).slice(0, 200), summary: plain(it.summary).slice(0, 280), image: https(it.image ?? ""), alt: "", url, at: Number(it.at) || Number(reading.readAt) || Date.now() });
      }
      return { items };
    },
  };
};

/** Wikimedia Commons: openly licensed sound and film, found by a search. Each item names a file the page can read and play
 *  (an MP3 or WebM copy Commons itself makes), so it plays here from bytes held under their label. */
export const commons = (name, query, limit = 8) => ({
  name, kind: "Commons API (JSON)", get from() { return hostOf("clips"); },
  async read() {
    const j = await ask("clips", { QUERY: query, LIMIT: limit });
    const items = [];
    Object.values(j.query?.pages ?? {}).forEach((p, i) => {
      const v = p.videoinfo?.[0];
      if (!v) return;
      const d = v.derivatives ?? [];
      const film = d.filter((x) => String(x.type).startsWith("video/webm") && x.width >= 320).sort((a, b) => a.width - b.width)[0], sound = d.find((x) => String(x.type).startsWith("audio/mpeg"));
      const rungs = d.filter((x) => String(x.type).startsWith("video/webm") && x.height >= 240 && https(x.src)).map((x) => ({ url: https(x.src), w: x.width, h: x.height, type: String(x.type) })).sort((a, b) => a.h - b.h);
      const media = film ? { url: https(film.src), kind: "video", w: film.width, h: film.height, rungs, seconds: Number(v.duration) || 0 } : sound ? { url: https(sound.src), kind: "audio" } : null;
      if (!media?.url) return;
      items.push({ group: "stream", headline: plain(p.title.replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " ")), summary: plain(v.extmetadata?.ImageDescription?.value ?? "").slice(0, 280), image: film ? https(v.thumburl ?? "") : null, alt: "", url: https(v.descriptionurl ?? ""), at: Date.now() - i * 600000, media, licence: plain(v.extmetadata?.LicenseShortName?.value ?? "") });
    });
    return { items };
  },
});
