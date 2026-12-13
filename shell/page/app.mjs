// app.mjs: the page's own logic. Model text in, a drawn page and a status out.
//
// Path of one edit: label the text -> one `lexlean serve` ask in a worker (check + ts-std projection of the
// roots start, step, view) -> remove the types from the model part -> evaluate -> call view(width, state) ->
// the fixed renderer changes the DOM nodes whose label changed. Beside it: a snapshot ask, then Lean's kernel
// judges the model's theorems in a second worker.
//
// The one status rule: every answer carries the label (BLAKE3) of the model text it was computed from, and a
// status is read only from answers whose label equals the label of the text now on screen.
import { setMarkup, scriptURL } from "./dom.mjs";
import { filmLoud, filmStarts, reducedMotion } from "./film-rule.mjs";
import { politeFetch, politeState } from "./polite.mjs";
import { createArrange } from "./arrange.mjs";
import { kappa } from "./vendor/prism-code-0.11.14/src/blake3.mjs";
import { eraseModelPart, parts } from "./erase.mjs";
import { RUNTIME, RUNTIME_KAPPA, RUNTIME_LENGTH } from "./ts-runtime.mjs";
import { createRenderer, toMarkup, NotInVocabulary } from "./render.mjs";
import { createMedia } from "./media.mjs";
import { canonical, recordAddress } from "./kappa.mjs";
import { sender, receiver } from "./stream.mjs";
import { search as musicSearch, albumTracks, videoFor, player } from "./music.mjs";
import { WIDGETS, announce } from "./dock.mjs";
import { table, where } from "./table.mjs";
import { storySearch, pageSearch, trends, feed, wikimedia, hackerNews, devto, youtube, weather, body, article, extract, located, bluesky, gdelt, matchesCid, live, opened, commons } from "./sources.mjs";
/** True when nobody can see this page: the tab is hidden, or the frame that shows it says its tab is not in view (event 16). */
const away = () => document.hidden || window.hologramAway === true;

const BUILD = { wasm: "lexlean-8cc842abbc.wasm", commit: "8cc842abbc", prism: "0.11.14", lean: "4.32.2" };
const FILES = ["src/Model.lex.tex", "src/Content.lex.tex"];
const ROOTS = ["anyhost", "asks", "calm", "chart", "charted", "finest", "form", "framing", "fresh", "heat", "home", "hosts", "item", "joined", "labelled", "loud", "opening", "pictured", "read", "roomy", "rows", "sources", "span", "start", "step", "taller", "ticked", "ticket", "turn", "view", "welcome", "whole", "window"];
const HOSTS = ["example.org", "example.net"];         // the granted list. Reserved names: nothing real is linked.
const TICK_MS = 3000;
const $ = (id) => document.getElementById(id);
const enc = new TextEncoder();
const short = (k) => (k ? k.slice(7, 19) : "none");
const ms = (x) => (x == null ? "n/a" : `${x.toFixed(1)} ms`);
const viewOnly = new URLSearchParams(location.search).has("view");
if (viewOnly) document.body.classList.add("viewonly");
// the home page when asked for by ?home, and always when served from anywhere but this computer (a hosted copy has no query string to ask with)
const homeMode = new URLSearchParams(location.search).has("home") || !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
// Framed: the page is the home of a frame that has its own field. The model then draws no field of its own, search text
// comes in from the frame as event 2, and a link that leaves is reported to the frame as event 10 instead of followed.
const framed = homeMode && new URLSearchParams(location.search).has("framed") && window.parent !== window;
if (homeMode) { document.body.classList.add("viewonly", "homeonly"); if (new URLSearchParams(location.search).has("details")) document.body.classList.add("details");
  // One widget alone (?widget=<its address>): the same page with only that widget in view, filling the window, so a
  // frame can show it in a column or on a desktop and it works there as it does here. home.css does the showing.
  { const one = WIDGETS.find((w) => w.key === new URLSearchParams(location.search).get("widget")); if (one) document.body.dataset.solo = one.id; }
  announce((key) => `${location.pathname}?home&framed&widget=${key}`); $("page").classList.add("home"); document.title = "Hologram"; }

// A key for matching an answer to the text that was sent. It is local to this page and is not the model's address:
// the address is LexLean's own source ID, which comes back with the projection (see `code.sourceId`).
const labelOf = (texts) => kappa(enc.encode(FILES.map((p) => `${p}\n${kappa(enc.encode(texts[p]))}`).join("\n")));

const s = { texts: null, original: null, kappa: null, file: 0, check: null, code: null, verdict: null, fail: null, editAt: 0, sentAt: 0, snapshotMs: null, verdictAt: null, drawn: null };
let worker = null, ready = false, busy = false, queued = false, seq = 0, compiler = null;
let kernel = { open: false, info: null, error: null, busy: false, waiting: null };
let model = null;            // the model's own state value, opaque to this page: start() makes it, step() changes it
let width = 0;
const lab = window.lab = { samples: [], events: [], history: [], first: null, calls: { serveAsks: 0, serveAnsweredFromTab: 0, snapshots: 0, proves: 0 } };

// ---- media and the renderer ----
const media = createMedia({ base: "./media/", onChange: () => { mediaDirty = true; requestAnimationFrame(showMedia); } });
let mediaDirty = false;
// Items a source plays in its own player, held by the address of their record: BLAKE3 of its framed canonical JSON. A tree
// names such an item by that address only; the renderer looks the record up here and re-hashes it before drawing.
const playerItems = new Map();
async function playerItem(provider, identifier) {
  const record = { "@context": "https://schema.org", "@type": "VideoObject", provider, identifier }, address = structural(record);
  playerItems.set(address, record);
  return address;
}
const renderer = createRenderer($("page"), { hosts: HOSTS, media, onEvent, items: (address) => playerItems.get(address) ?? null });

// ---- the home page as a stream of addressed pieces (stream.mjs) ----
// Every tree the model gives goes out as a frame of the pieces not sent before and comes back checked by address.
// The last tree is kept in this browser and drawn at the next start, before the model, its code or any source exists.
const KEPT_KEY = framed ? "hologram.home.kept.framed" : "hologram.home.kept";   // the framed tree has no field of its own, so it is kept apart
const VISIT_KEY = "hologram.home.visit";     // when this browser last read the page: a time, nothing else
const SCROLL_KEY = "hologram.home.scroll";   // per tab: { root, top }
const scrollBox = () => [$("stage"), document.scrollingElement].find((e) => e && e.scrollHeight > e.clientHeight + 4) ?? document.scrollingElement;
// While the tree on screen is the kept one it is old: it is marked so, it takes no press, and nothing is told to the
// frame. A press on a link waits (5 s at most) and is made again on the live tree if the same link is there.
const old = { on: false, pressed: null, note: null };
function oldOver() {
  if (!old.on) return;
  old.on = false; document.body.classList.remove("kept-old"); $("page").removeAttribute("aria-busy"); old.note?.remove();
  const p = old.pressed; old.pressed = null;
  if (p && performance.now() - p.at < 5000) requestAnimationFrame(() => { const a = [...$("page").querySelectorAll("a.link")].find((x) => x.href === p.href); lab.stream2.kept.pressRedone = !!a; a?.click(); });
}
for (const type of ["click", "auxclick"]) $("page").addEventListener(type, (e) => {
  if (!old.on) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const a = e.target.closest?.("a.link");
  if (a && type === "click" && e.button === 0) old.pressed = { href: a.href, at: performance.now() };
  lab.stream2.kept.pressesHeld = (lab.stream2.kept.pressesHeld ?? 0) + 1;
}, true);
lab.stream2 = { kept: null, liveAtMs: null, frames: 0, pieces: 0 };
let wire2 = null;
if (homeMode) {
  let kept = null; try { kept = JSON.parse(localStorage.getItem(KEPT_KEY)); } catch {}
  let rx;
  // a link names its host by number, so the host list of that tree is kept with it and restored in the same order
  if (kept && Array.isArray(kept.hosts) && kept.hosts.every((h) => typeof h === "string" && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(h)) && kept.hosts[0] === HOSTS[0] && kept.hosts[1] === HOSTS[1]) HOSTS.splice(0, HOSTS.length, ...kept.hosts); else kept = null;
  try { rx = receiver(kept); if (kept && !location.hash.startsWith("#read=")) { const t = performance.now(); renderer.render(rx.take({ root: kept.root, nodes: [] })); lab.stream2.kept = { pieces: kept.nodes.length, checkAndDrawMs: +(performance.now() - t).toFixed(1), drawnAtMs: +performance.now().toFixed(1), model: kept.model ?? null, sameModel: null, scrollRestored: null };
      old.on = true; document.body.classList.add("kept-old"); $("page").setAttribute("aria-busy", "true");
      old.note = Object.assign(document.createElement("p"), { id: "keptnote", textContent: "From your last visit. Updating." }); old.note.setAttribute("role", "status"); document.body.append(old.note);
      try { const sc = JSON.parse(sessionStorage.getItem(SCROLL_KEY)); if (sc && sc.root === kept.root && sc.top > 0) { scrollBox().scrollTop = sc.top; lab.stream2.kept.scrollRestored = scrollBox().scrollTop; } } catch {}
      requestAnimationFrame(() => requestAnimationFrame(() => window.hologramWindow?.painted?.()));
    } }
  catch (error) { lab.stream2.kept = { refused: String(error.message) }; kept = null; rx = receiver(); try { localStorage.removeItem(KEPT_KEY); } catch {} }
  wire2 = { tx: sender(), rx, root: kept?.root ?? null };
  if (kept) wire2.tx.has(kept.nodes.map(([address]) => address));
}
let keeping = 0;
const keepSoon = () => { if (keeping || home.reading) return; keeping = setTimeout(() => { keeping = 0; if (!wire2?.root || home.reading) return; try { const k = { ...wire2.rx.keep(wire2.root), hosts: [...HOSTS], model: s.code?.sourceId ?? null }, text = JSON.stringify(k); localStorage.setItem(KEPT_KEY, text); lab.stream2.keptBytes = text.length; lab.stream2.keptPieces = k.nodes.length; } catch {} }, 1500); };

// ---- projected TypeScript -> callable functions ----
const names = Object.keys(RUNTIME), values = names.map((n) => RUNTIME[n]);
let liveMake = null;        // the maker in live.mjs of a function from projected text; loaded only in the live mode
let made = null;            // the functions of the module made ahead, by root; null in the live mode
let runtimeSeen = null;      // the runtime text last admitted, so an unchanged runtime is compared, not labelled again
function compile(roots) {
  const fns = {}, t0 = performance.now();
  for (const root of ROOTS) {
    const file = roots[root];
    if (typeof file !== "string") throw new Error(`the projection has no root named ${root}`);
    const p = parts(file, RUNTIME_LENGTH);
    if (p.runtime !== runtimeSeen) {
      if (kappa(enc.encode(p.runtime)) !== RUNTIME_KAPPA) throw new Error("the runtime part of the projected file is not the one this page holds as JavaScript");
      runtimeSeen = p.runtime;
    }
    // Code made ahead arrives as a module whose bytes were checked against their address: nothing is evaluated from text.
    // Only the live mode (?live), which compiles in this tab, turns projected text into a function, in live.mjs, a file
    // that a copy under the security policy leaves out.
    fns[root] = made ? made[root](...values) : liveMake(names, values, eraseModelPart(p.model));
    if (root === "view") fns.source = p.model;
  }
  fns.compileMs = performance.now() - t0;
  return fns;
}
const stopped = (v) => v === RUNTIME.OVERFLOW;

// ---- draw: call the model's view on the state and hand the tree to the renderer ----
function draw(reason) {
  const code = s.code;
  if (!code || !code.fns) return null;
  if (width === 0) width = Math.floor($("page").clientWidth);
  if (width === 0) return null;            // not laid out yet; the size observer draws when a width is known
  if (homeMode && !home.on) return null;   // the home page is drawn once its first items are in
  const t0 = performance.now();
  let tree;
  try {
    if (model === null) model = code.fns.start();
    try { tree = home.reading ? readTree(code.fns) : home.on ? homeTree(code.fns) : stream.on ? streamTree(code.fns) : code.fns.view(BigInt(width), model); }
    catch (error) { if (stream.on || home.on) throw error; model = code.fns.start(); tree = code.fns.view(BigInt(width), model); code.restarted = String(error.message); }
    if (stopped(tree)) throw new Error("view stopped with an overflow");
    const t1 = performance.now();
    let frame = null, t2 = t1, t3 = t1;
    if (wire2) { frame = wire2.tx.frame(tree); t2 = performance.now(); tree = wire2.rx.take(frame); t3 = performance.now(); wire2.root = frame.root; }
    const info = renderer.render(tree);
    info.ms.view = t1 - t0;
    if (frame) { info.ms.frame = t2 - t1; info.ms.check = t3 - t2; info.frame = { pieces: frame.nodes.length, held: wire2.rx.held() }; lab.stream2.frames++; lab.stream2.pieces += frame.nodes.length; if (lab.stream2.liveAtMs === null) { lab.stream2.liveAtMs = +performance.now().toFixed(1); if (lab.stream2.kept && !lab.stream2.kept.refused) lab.stream2.kept.sameModel = lab.stream2.kept.model === (code.sourceId ?? null); oldOver(); } keepSoon(); }
    s.drawn = { kappa: code.kappa, info, reason, error: null };
    if (lab.first === null) lab.first = { ms: performance.now(), nodes: info.nodes };
    return info;
  } catch (error) {
    s.drawn = { kappa: code.kappa, info: s.drawn?.info ?? null, reason, error: error instanceof NotInVocabulary ? `the value view returned is not a tree of the vocabulary: ${error.message}` : `the projected code stopped: ${error.message}` };
    return null;
  }
}

// ---- outside content: items that arrived as data, handed to the model's `window` root as typed values ----
// The page holds every admitted item; the model is asked (`rows`) how many to draw from an offset, and only
// that slice is passed to `window`. Text stays text, a picture is held under the label of the bytes that came.
const stream = { on: false, items: [], clips: [], offset: 0, moves: [], admitted: null };
const TYPES = { "image/svg+xml": 0, "image/png": 1, "image/jpeg": 2, "image/webp": 3 };
const PLAYED = { "video/mp4": 4, "video/webm": 5, "audio/mpeg": 6, "audio/mp3": 6, "audio/webm": 5 };
const CLIP_LIMIT = 32 * 1048576, CLIPS_SHOWN = 12;
const clip = (text, n) => { const t = String(text ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
function streamTree(fns) {
  const total = stream.items.length;
  const count = Number(fns.rows(BigInt(total), BigInt(stream.offset)));
  let list = null;
  for (let i = stream.offset + count - 1; i >= stream.offset; i--) list = { h: stream.items[i], t: list };
  stream.count = count;
  let clips = null;
  for (let i = Math.min(stream.clips.length, CLIPS_SHOWN) - 1; i >= 0; i--) clips = { h: stream.clips[i], t: clips };
  return fns.window(BigInt(width), list, clips);
}
function move(by) {
  const total = stream.items.length, to = Math.max(0, Math.min(Math.max(0, total - 24), stream.offset + by));
  if (to === stream.offset) return null;
  // A card that is on screen now and stays in the window keeps its element (same label), so the scroll position
  // is corrected by how far that element moved: what the reader is looking at stays where it is.
  const el = viewOnly ? document.scrollingElement : $("stage"), edge = viewOnly ? 0 : el.getBoundingClientRect().top;
  const anchor = [...document.querySelectorAll("#page article.card, #page article.entry")].find((c) => c.getBoundingClientRect().bottom > edge + 40);
  const before = anchor?.getBoundingClientRect().top;
  const t0 = performance.now();
  stream.offset = to;
  const info = draw("stream");
  if (anchor?.isConnected) el.scrollTop += anchor.getBoundingClientRect().top - before;
  const sample = { offset: to, ms: performance.now() - t0, nodes: info?.nodes, kept: info?.kept, made: info?.made, removed: info?.removed, cards: document.querySelectorAll("#page article.card").length, error: s.drawn?.error ?? null };
  stream.moves.push(sample);
  return sample;
}
/** raw: [{ headline, summary, image, alt, section, slug }]. Returns counts only. */
async function admit(given, { pictures = true } = {}) {
  const raw = Array.isArray(given) ? given : given.items ?? [], played = Array.isArray(given) ? [] : given.media ?? [];
  const t0 = performance.now();
  const none = enc.encode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#d9dde3"/></svg>`);
  const noneLabel = kappa(none);
  media.adopt(noneLabel, 0, none, "made here");
  const out = { offered: raw.length, admitted: 0, refusedByGuard: 0, pictures: { asked: 0, held: 0, failed: 0, bytes: 0, labelMs: 0 }, reasons: {}, hostsAdded: [] };
  const picture = async (item) => {
    const blank = { c: 0, f0: noneLabel, f1: 0n, f2: 16n, f3: 9n, f4: "No picture was admitted for this item." };
    if (!pictures || !item.image) return blank;
    out.pictures.asked++;
    try {
      const answer = await fetch(item.image, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer" });
      if (!answer.ok) throw new Error(`status ${answer.status}`);
      const blob = await answer.blob(), format = TYPES[blob.type];
      if (format === undefined) throw new Error(`type ${blob.type || "unknown"}`);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const t1 = performance.now(), label = kappa(bytes);
      out.pictures.labelMs += performance.now() - t1;
      const bitmap = await createImageBitmap(blob).catch(() => ({ width: 16, height: 9 }));   // a drawing with no size of its own
      media.adopt(label, format, bytes, "outside");
      out.pictures.held++; out.pictures.bytes += bytes.length;
      return { c: 0, f0: label, f1: BigInt(format), f2: BigInt(bitmap.width), f3: BigInt(bitmap.height), f4: clip(item.alt || item.headline, 200) };
    } catch (error) { out.pictures.failed++; const why = String(error.message).slice(0, 40); out.reasons[why] = (out.reasons[why] ?? 0) + 1; return blank; }
  };
  // A link is still an index into the granted list. A source host joins the list only here, from the host of the page
  // the items were read on, and only as a plain host name; an item with no host links to the first granted host.
  const hostIndex = (host) => {
    if (typeof host !== "string" || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host)) return 0;
    let at = HOSTS.indexOf(host);
    if (at < 0) { HOSTS.push(host); at = HOSTS.length - 1; out.hostsAdded.push(host); }
    return at;
  };
  const stories = await Promise.all(raw.map(async (item) => ({ c: 0, f0: BigInt(Number.isInteger(item.section) ? item.section : 0), f1: clip(item.headline, 200), f2: clip(item.summary, 300), f3: await picture(item), f4: clip(item.slug, 200), f5: BigInt(hostIndex(item.host)), f6: clip(item.kicker, 40), f7: "" })));
  for (const story of stories) {
    try { const tree = s.code.fns.window(1280n, { h: story, t: null }, null); if (stopped(tree)) throw new Error("overflow"); stream.items.push(story); out.admitted++; }
    catch { out.refusedByGuard++; }
  }
  // Clips and sounds the page played: the first address that answers with a type the renderer knows, within the size
  // limit, is fetched once, labelled from the bytes that came, and held under that label.
  out.played = { offered: played.length, held: 0, failed: 0, refusedByGuard: 0, bytes: 0, labelMs: 0, kinds: {}, reasons: {} };
  for (const item of played) {
    let done = false, why = "no address";
    for (const address of (item.srcs ?? []).slice(0, 4)) {
      try {
        const answer = await fetch(address, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer" });
        if (!answer.ok) throw new Error(`status ${answer.status}`);
        const type = (answer.headers.get("content-type") ?? "").split(";")[0].trim(), format = PLAYED[type];
        if (!format) { answer.body?.cancel(); throw new Error(`type ${type || "unknown"}`); }
        if (Number(answer.headers.get("content-length") ?? 0) > CLIP_LIMIT) { answer.body?.cancel(); throw new Error("over 32 MB"); }
        const bytes = new Uint8Array(await answer.arrayBuffer());
        if (bytes.length > CLIP_LIMIT) throw new Error("over 32 MB");
        const t1 = performance.now(), label = kappa(bytes);
        out.played.labelMs += performance.now() - t1;
        media.adopt(label, format, bytes, "outside", format === 6 ? "audio" : "video");
        const poster = await picture({ image: item.poster, headline: item.title });
        const value = { c: 0, f0: label, f1: BigInt(format), f2: BigInt(item.w || 640), f3: BigInt(item.h || 360), f4: BigInt(Math.max(0, Math.round(item.seconds || 0))), f5: poster, f6: clip(item.title, 120) || "Untitled" };
        try { const tree = s.code.fns.window(1280n, null, { h: value, t: null }); if (stopped(tree)) throw new Error("overflow"); stream.clips.push(value); out.played.held++; out.played.bytes += bytes.length; out.played.kinds[type] = (out.played.kinds[type] ?? 0) + 1; }
        catch { out.played.refusedByGuard++; }
        done = true; break;
      } catch (error) { why = String(error.message).slice(0, 40); }
    }
    if (!done) { out.played.failed++; out.played.reasons[why] = (out.played.reasons[why] ?? 0) + 1; }
  }
  out.pictures.kinds = {};
  for (const o of media.objects.values()) if (o.source === "outside" && o.kind === "image") { const k = ["svg", "png", "jpg", "webp"][o.format]; out.pictures.kinds[k] = (out.pictures.kinds[k] ?? 0) + 1; }
  out.ms = performance.now() - t0;
  stream.admitted = out;
  return out;
}
lab.stream = {
  admit,
  show(on = true) { stream.on = on; stream.offset = 0; const t0 = performance.now(); const info = draw("stream"); render(); return { ms: performance.now() - t0, nodes: info?.nodes, total: stream.items.length, drawn: stream.count, error: s.drawn?.error ?? null }; },
  move,
  state: () => ({ on: stream.on, total: stream.items.length, clips: stream.clips.length, offset: stream.offset, drawn: stream.count, moves: stream.moves, admitted: stream.admitted }),
  clear() { stream.items = []; stream.clips = []; stream.offset = 0; stream.moves = []; },
};
// Scrolling near the end moves the window on by one row of cards; near the start, back. The DOM never holds more.
const scroller = viewOnly ? window : $("stage");
let scrollNoted = 0;
scroller.addEventListener("scroll", () => {
  if (homeMode && !home.reading && !scrollNoted) scrollNoted = setTimeout(() => { scrollNoted = 0; if (home.reading) return; try { sessionStorage.setItem(SCROLL_KEY, JSON.stringify({ root: wire2?.root ?? null, top: Math.round(scrollBox().scrollTop) })); } catch {} }, 200);
  if (home.reading || (!stream.on && !(home.on && !home.filtered))) return;
  const el = viewOnly ? document.scrollingElement : $("stage");
  if (el.scrollHeight - el.scrollTop - el.clientHeight < 500) move(4);
  else if (el.scrollTop < 300 && stream.offset > 0) move(-4);
}, { passive: true });
// A list handed over in the address fragment (after #stream=, base64 of UTF-8 JSON) is admitted when the model is ready.
lab.fromFragment = async () => {
  const m = /^#stream=(.+)$/.exec(location.hash);
  if (!m) return null;
  const raw = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0))));
  history.replaceState(null, "", location.pathname + location.search);
  const out = await admit(raw);
  return { ...out, shown: lab.stream.show() };
};

// ---- home: one page from several live sources. The page reads, the model lays out, the renderer draws. ----
// Every item becomes a `Story` value admitted by the model's guard. A picture is fetched once, labelled from the bytes
// that came and held under that label; an item with none gets a plain tile made here. A link's host joins the granted
// list only from an item's own https address.
const home = { order: [], bindings: [], routes: new Map(), values: new Map(), slow: {}, all: [], lateSources: new Set(["BBC"]), pushes: 0, on: false, tabs: [], briefs: [], top: [], strip: [], trending: [], place: "", days: [], seen: new Map(), byHref: new Map(), filtered: false, chosen: 0, query: "", reads: 0, last: null };
const CATEGORIES = ["News", "Business", "Sport", "Technology", "Science", "Music", "Video", "Knowledge"];
// [category, adapter]. Every source here allowed a cross-origin read when it was probed.
const SOURCES = [
  [8, trends("Bluesky", 12)], [8, wikimedia()],
  [1, bluesky("CNN", "cnn.com", 6)], [1, bluesky("Al Jazeera", "aljazeera.com", 6)], [1, bluesky("Euronews", "euronews.com", 6)], [1, bluesky("Reuters", "reuters.com", 6)], [1, bluesky("AP", "apnews.com", 6)], [1, bluesky("The Guardian", "theguardian.com", 6)],
  [1, feed("Fox News", "feed fox", {}, 6)], [1, gdelt("BBC", "bbc.co.uk", 10)],
  [1, feed("The New York Times", "feed nyt", { NAME: "World" }, 8)], [1, feed("The Independent", "feed independent", {}, 8)], [1, feed("DW", "feed dw", {}, 6)],
  [2, feed("The New York Times", "feed nyt", { NAME: "Business" }, 8)], [2, feed("MarketWatch", "feed marketwatch", {}, 8)],
  [3, feed("ESPN", "feed espn", {}, 8)],
  [4, hackerNews("Hacker News", 10)], [4, devto("DEV", 6)], [4, feed("Wired", "feed wired", {}, 8)],
  [5, feed("NASA", "feed nasa", {}, 8)], [5, feed("The New York Times", "feed nyt", { NAME: "Science" }, 6)], [5, feed("Quanta Magazine", "feed quanta", {}, 5)],
  [1, feed("The New York Times", "feed nyt", { NAME: "Arts" }, 8)], [6, feed("Pitchfork", "feed pitchfork", {}, 6)],
  [7, commons("Wikimedia Commons", 'filetype:video incategory:"Media of the day"', 10)], [6, commons("Wikimedia Commons", 'filetype:audio incategory:"Audio files of music by Johann Sebastian Bach"', 10)],
  [7, youtube("YouTube", ["aqz-KE-bpKQ", "21X5lGlDOfg"])],
  // General outlets added 2026-12-08 so that one story can show several of them. Each is the outlet's own verified
  // account, read through the same named request as the six above: no new host. All 28 answered when probed.
  [1, bluesky("The Washington Post", "washingtonpost.com", 6)], [1, bluesky("NPR", "npr.org", 6)], [1, bluesky("NBC News", "nbcnews.com", 6)], [1, bluesky("CBS News", "cbsnews.com", 6)], [1, bluesky("Politico", "politico.com", 6)], [1, bluesky("The Atlantic", "theatlantic.com", 6)], [1, bluesky("The Economist", "economist.com", 6)], [1, bluesky("France 24", "france24.com", 6)], [1, bluesky("USA Today", "usatoday.com", 6)], [1, bluesky("Los Angeles Times", "latimes.com", 6)], [1, bluesky("PBS News", "pbsnews.org", 6)], [1, bluesky("Semafor", "semafor.com", 6)], [1, bluesky("HuffPost", "huffpost.com", 6)], [1, bluesky("Newsweek", "newsweek.com", 6)], [1, bluesky("Global News", "globalnews.ca", 6)],
  [2, bluesky("Bloomberg", "bloomberg.com", 6)], [2, bluesky("The Wall Street Journal", "wsj.com", 6)], [2, bluesky("CNBC", "cnbc.com", 6)], [2, bluesky("Financial Times", "financialtimes.com", 6)], [2, bluesky("Forbes", "forbes.com", 6)], [2, bluesky("Business Insider", "businessinsider.com", 6)], [2, bluesky("Fortune", "fortune.com", 6)],
  [4, bluesky("The Verge", "theverge.com", 6)], [4, bluesky("TechCrunch", "techcrunch.com", 6)], [4, bluesky("Ars Technica", "arstechnica.com", 6)],
  [5, bluesky("New Scientist", "newscientist.com", 6)], [5, bluesky("Nature", "nature.com", 6)],
  [6, bluesky("Rolling Stone", "rollingstone.com", 6)],
];
// ---- readings handed over from opened tabs: kept in this browser, added to News as sources of their own ----
const TABS_KEY = "hologram.home.tabs";
const tabReadings = (() => { try { return JSON.parse(localStorage.getItem(TABS_KEY)) ?? {}; } catch { return {}; } })();
(() => {
  const m = /^#tab=(.+)$/.exec(location.hash);
  if (!m) return;
  try {
    const r = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0))));
    if (r?.untrusted === true && typeof r.url === "string" && typeof r.evidence === "string" && Array.isArray(r.data?.items)) { tabReadings[new URL(r.url).host] = r; localStorage.setItem(TABS_KEY, JSON.stringify(tabReadings)); }
  } catch {}
  history.replaceState(null, "", location.pathname + location.search);
})();
for (const r of Object.values(tabReadings)) { try { r.here = structural(r.data); SOURCES.push([1, opened(r)]); } catch {} }
const WEATHER = weather("London", 51.5, -0.12);
const REFRESH_MS = 120000;
const two = (n) => String(n).padStart(2, "0");
const listOf = (a) => { let l = null; for (let i = a.length - 1; i >= 0; i--) l = { h: a[i], t: l }; return l; };
const grant = (host) => { if (typeof host !== "string" || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host)) return 0; let at = HOSTS.indexOf(host); if (at < 0) { HOSTS.push(host); at = HOSTS.length - 1; } return at; };
// The age of an item in words; an item older than 20 hours shows its date.
const when = (at) => { const d = new Date(at), m = Math.max(0, Math.round((Date.now() - at) / 60000)); if (m < 1) return "just now"; if (m < 60) return `${m} min ago`; if (m < 1200) { const h = Math.round(m / 60); return `${h} hour${h === 1 ? "" : "s"} ago`; } return Date.now() - at > 20 * 3600000 ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : `${two(d.getHours())}:${two(d.getMinutes())}`; };
const tiles = new Map(), held = new Map();
function tile(name) {
  if (tiles.has(name)) return tiles.get(name);
  let hue = 0; for (const ch of name) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  const bytes = enc.encode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 32% 30%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 36% 18%)"/></linearGradient></defs><rect width="160" height="90" fill="url(#g)"/><text x="80" y="58" font-family="system-ui, sans-serif" font-size="38" font-weight="600" fill="#ffffff" fill-opacity=".82" text-anchor="middle">${name.replace(/[^A-Za-z0-9]/g, "").slice(0, 1).toUpperCase()}</text></svg>`);
  const label = kappa(bytes);
  media.adopt(label, 0, bytes, "made here");
  const value = { c: 0, f0: label, f1: 0n, f2: 160n, f3: 90n, f4: `No picture from ${name}.` };
  tiles.set(name, value);
  return value;
}
// ---- pictures: the sharpest the source offers, held under the address of its bytes, and a real picture wherever one can be had.
// A picture already held is opened from this device by its address and checked against it: no request leaves for it.
const PICS_KEY = "hologram.home.pics", WIDE = 1280;
const pics = (() => { try { return JSON.parse(localStorage.getItem(PICS_KEY)) ?? {}; } catch { return {}; } })();
home.pics = { kept: 0, fetched: 0, sharper: 0, named: 0, bytes: 0, keptMs: 0 };
let picsTimer = 0;
const remember = (key, v) => { pics[key] = v; clearTimeout(picsTimer); picsTimer = setTimeout(() => { const keys = Object.keys(pics); for (const k of keys.slice(0, Math.max(0, keys.length - 600))) delete pics[k]; try { localStorage.setItem(PICS_KEY, JSON.stringify(pics)); } catch {} }, 800); };
/** Addresses to try, sharpest first. Where an address states its own size, a larger size of that picture at the same host comes first. */
const sharper = (url) => { const out = [], m = /\/(\d+)px-[^/?]+/.exec(url); if (m && Number(m[1]) < WIDE) out.push(url.replace(`/${m[1]}px-`, `/${WIDE}px-`)); if (url.includes("/hqdefault.jpg")) out.push(url.replace("/hqdefault.jpg", "/maxresdefault.jpg")); out.push(url); return out; };
// A picture host that refuses a page's read is remembered on this device for 7 days and not asked in that time: a
// refusal is the host's standing setting, and asking again on every start only fills the console.
const PIC_SHUT_KEY = "hologram.pics.refusing";
const picShutAt = (() => { try { return JSON.parse(localStorage.getItem(PIC_SHUT_KEY)) ?? {}; } catch { return {}; } })();
const picShut = (host) => Date.now() - (picShutAt[host] ?? 0) < 7 * 86400000;
const picRefused = (host) => { if (!navigator.onLine) return; picShutAt[host] = Date.now(); try { localStorage.setItem(PIC_SHUT_KEY, JSON.stringify(picShutAt)); } catch {} };
function hold(url, alt, cid = null) {
  if (held.has(url)) return held.get(url);
  const say = clip(alt, 200) || "Picture from the source."; home.pics.from ??= performance.now();
  const job = (async () => {
    try {
      const known = pics[url];
      if (Array.isArray(known)) {
        const t0 = performance.now(), kept = await (await caches.open("hologram.kappa")).match(`/kappa/${known[0]}`).catch(() => null);
        if (kept) { const bytes = new Uint8Array(await kept.arrayBuffer()); if (kappa(bytes) === known[0]) { media.adopt(known[0], known[1], bytes, "outside"); home.pics.kept++; home.pics.keptMs += performance.now() - t0; home.pics.to = performance.now(); return { c: 0, f0: known[0], f1: BigInt(known[1]), f2: BigInt(known[2]), f3: BigInt(known[3]), f4: say }; } }
      }
      const tries = cid ? [url] : sharper(url);
      for (const u of tries) {
        try {
          const host = new URL(u).host;
          if (picShut(host)) throw new Error("this host gives its pictures to no page");
          const answer = await fetch(u, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer" }).catch((error) => { picRefused(host); throw error; });
          if (!answer.ok) throw new Error(`status ${answer.status}`);
          const blob = await answer.blob(), format = TYPES[blob.type];
          if (format === undefined) throw new Error(`type ${blob.type}`);
          const bytes = new Uint8Array(await blob.arrayBuffer()), label = kappa(bytes);
          if (cid) {
            const digest = await matchesCid(cid, bytes);
            if (!digest) { home.cidBad = (home.cidBad ?? 0) + 1; throw new Error("bytes do not match their content address"); }
            home.cidGood = (home.cidGood ?? 0) + 1;
            // a binding in the shape the names page uses (as described to this session; not checked against its code)
            home.bindings.push({ subject: { kappa: label, kind: "blob", size: bytes.length, sha256: digest }, relation: "named", object: { name: cid, kind: "cid" }, evidence: { grade: "recomputed", word: "bind", answer: "fixed", checks: [{ algorithm: "sha256", digest, from: "name" }] } });
          }
          const bitmap = await createImageBitmap(blob).catch(() => ({ width: 16, height: 9 }));
          media.adopt(label, format, bytes, "outside");
          home.pics.fetched++; home.pics.to = performance.now(); home.pics.bytes += bytes.length; if (u !== url) home.pics.sharper++;
          remember(url, [label, format, bitmap.width, bitmap.height]);
          return { c: 0, f0: label, f1: BigInt(format), f2: BigInt(bitmap.width), f3: BigInt(bitmap.height), f4: say };
        } catch {}
      }
      return null;
    } catch { return null; }
  })();
  held.set(url, job);
  return job;
}
/** The subjects an item names in its own words: runs of capitalised words, the headline's first. Nothing is guessed:
 *  a name that is not written in the item is never asked for. */
const DULL = new Set("Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December The A An In On At For Why How What Who When Where Is Are Was Has Have Been Will Can After Before With From And But Or Not No New It He She They We This That Show Ask Tell Mr Mrs Ms Dr Live Video Watch Breaking Top Best Here There".split(" "));
function subjects(it) {
  const runs = (text) => [...String(text ?? "").matchAll(/(^|[.!?:;]\s+|\s[-–—|]\s+)?(\p{Lu}[\p{L}\p{N}’'-]*(?:\s+\p{Lu}[\p{L}\p{N}’'-]*)*)/gu)].map((m) => { const words = m[2].replace(/[’']s\b/g, "").split(/\s+/); while (words.length && DULL.has(words[0])) words.shift(); while (words.length && DULL.has(words.at(-1))) words.pop(); return { words: words.slice(0, 4), first: m[1] !== undefined || m.index === 0 }; }).filter((r) => r.words.length);
  const head = String(it.headline ?? ""), all = head.split(/\s+/).filter((w) => /\p{L}/u.test(w)), titled = all.length >= 4 && all.filter((w) => /^\P{L}*\p{Lu}/u.test(w)).length / all.length > 0.7;
  const marked = (w) => /\p{Ll}\p{Lu}|\d/u.test(w) || (/^\p{Lu}{3,}$/u.test(w));
  const h = titled ? all.map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")).filter(marked).map((w) => ({ words: [w], first: false, sure: true })) : runs(head), b = runs(it.summary);
  if (head === head.toUpperCase()) return [];                      // a headline all in capitals names nothing reliably
  // A name counts only when the headline itself carries it: a run of words in the headline, or a fuller name in the
  // summary that shares a word with the headline ("Messi" in the headline, "Lionel Messi" below it).
  const inHead = new Set(h.flatMap((r) => r.words)), fuller = b.filter((r) => r.words.length > 1 && r.words.some((w) => inHead.has(w)));
  const many = [...h.filter((r) => r.words.length > 1), ...fuller], covered = new Set(fuller.flatMap((r) => r.words));
  const one = h.filter((r) => r.words.length === 1 && !covered.has(r.words[0]) && (r.sure || ((it.live || !r.first) && r.words[0].length > 3) || marked(r.words[0])));
  return [...new Set([...many, ...one].map((r) => r.words.join(" ")))].slice(0, 8);
}
/** A picture of a subject the item names, from the model's "subject picture" request. Its text says what it shows and
 *  that it is not the source's own. */
async function subject(it) {
  const key = `named ${it.url}`;
  let found = pics[key];
  if (found === undefined) {
    const names = subjects(it);
    found = "";
    if (names.length) {
      const answer = await politeFetch(where("subject picture", { QUERY: names.join("|"), WIDE }), { credentials: "omit", referrerPolicy: "no-referrer" });
      if (!answer.ok) return null;   // refused or failing: not remembered, so it is asked again on a later refresh, once the gate opens
      const j = await answer.json();
      const to = new Map(); for (const r of [...(j.query?.normalized ?? []), ...(j.query?.redirects ?? [])]) to.set(r.from, r.to);
      const page = (name) => { let n = name; for (let i = 0; i < 3 && to.has(n); i++) n = to.get(n); return (j.query?.pages ?? []).find((p) => p.title === n && p.thumbnail?.source && p.thumbnail.width >= 300 && !/name|surname|disambiguation|same term|list of/i.test(p.description ?? "")); };
      const name = names.find(page);
      if (name) found = [page(name).thumbnail.source, page(name).title];
    }
    remember(key, found);
  }
  if (!found) return null;
  const p = await hold(found[0], `${found[1]}. A picture from Wikipedia of a subject this item names, not ${it.source}'s own picture.`);
  if (p) home.pics.named++;
  return p;
}
/** Which picture an item shows is the model's `pictured` rule: the source's own, else one of a named subject, else a made tile. */
async function pictureOf(it) {
  // A picture that has not come within 8 s gives way to the source's own tile, so no box stays blank; if it comes later
  // it still replaces the tile. Either way the change streams in on its own (drawn()).
  const late = setTimeout(() => { if (it.pic === undefined) { it.pic = null; it.picKind = 2; it.dirty = true; drawn(); } }, 8000);
  try {
    const own = it.image ? await hold(it.image, it.alt || it.headline, it.cid) : null;
    const named = own ? null : await subject(it).catch(() => null);
    const kind = table.pictured ? table.pictured(own ? 1 : 0, named ? 1 : 0) : own ? 0 : named ? 1 : 2;
    if (kind === 2 && it.pic === null) return;   // the tile is already shown
    it.picKind = kind; it.pic = kind === 0 ? own : kind === 1 ? named : null; it.dirty = true;
    drawn();
  } finally { clearTimeout(late); }
}
// A picture that arrives after its story was drawn streams in on its own (a short wait gathers the pictures that come
// together): only the parts it changes are drawn again, under their new κ names, so nothing waits for the next reading.
function drawn() {
  if (!home.on || home.reading || home.loading) return;
  clearTimeout(home.picTimer);
  home.picTimer = setTimeout(() => { const fns = s.code?.fns; if (fns && !home.reading && !home.loading) compose(home.all, fns); }, 250);
}
// What the reader opens is counted per category and kept in this browser only. It moves that category up in "For you".
// ---- one κ, with kinds. An item's κ is of its value (a schema.org record in canonical JSON), never of the route it came
// by: the route, the time read and the picture stay outside the hashed value, so two routes that give the same value agree.
// One hash and no second: BLAKE3 throughout (owner, 2026-12-08). A file is addressed by BLAKE3 of its raw bytes; a
// record (an item, a tab reading, a player item) by BLAKE3 of its canonical text under the app's profile holospace/structure/1 (kappa.mjs).
const structural = recordAddress;
const thing = (raw) => { const t = { "@context": "https://schema.org", "@type": raw.type ?? "NewsArticle", headline: clip(raw.headline, 200), url: raw.url }, d = clip(raw.summary, 300); if (d) t.description = d; return t; };
const valueKappa = (raw) => structural(thing(raw));
function routed(raw, src) {
  if (!raw.url || !raw.headline) return;
  const k = valueKappa(raw), by = `${src.name} by ${src.tab ? "opened tab" : src.kind}`;
  if (!home.routes.has(k)) home.routes.set(k, new Set());
  home.routes.get(k).add(by);
  if (!home.values.has(raw.url)) home.values.set(raw.url, new Set());
  home.values.get(raw.url).add(k);
}
const TASTE_KEY = "hologram.home.taste", CACHE_KEY = "hologram.home.last";
const taste = (() => { try { return JSON.parse(localStorage.getItem(TASTE_KEY)) ?? {}; } catch { return {}; } })();
const liked = (section) => { taste[section] = (taste[section] ?? 0) + 1; try { localStorage.setItem(TASTE_KEY, JSON.stringify(taste)); } catch {} };
const share = (section) => { const total = Object.values(taste).reduce((x, y) => x + y, 0); return total ? (taste[section] ?? 0) / total : 0; };
const timed = (job, ms) => Promise.race([job, new Promise((_, no) => setTimeout(() => no(new Error("too slow")), ms))]);
const wait = (ms) => new Promise((yes) => setTimeout(yes, ms));
let blankValue = null;
function blank() {
  if (blankValue) return blankValue;
  const bytes = enc.encode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="#16181d"/></svg>`), label = kappa(bytes);
  media.adopt(label, 0, bytes, "made here");
  return (blankValue = { c: 0, f0: label, f1: 0n, f2: 160n, f3: 90n, f4: "Picture loading." });
}
function take(raw, source, cat) {
  if (!raw.url || !raw.headline) return null;
  let known = home.seen.get(raw.url);
  if (known) { for (const k of ["body", "devId", "hnId", "media", "licence", "music"]) if (raw[k] && !known[k]) known[k] = raw[k]; if (raw.media?.rungs && !known.media?.rungs) known.media = raw.media; }
  if (!known) { known = { ...raw, kappa: valueKappa(raw), source, section: raw.group === "top" ? 1 : cat, value: null, pic: undefined, dirty: true, fresh: true }; home.seen.set(raw.url, known); }
  return known;
}
function valueOf(it, fns) {
  const to = new URL(it.url), slug = to.pathname + to.search;
  if (slug.length > 300) return null;
  const value = { c: 0, f0: BigInt(it.section), f1: clip(it.headline, 200), f2: clip(it.summary, 300), f3: it.pic ?? (it.pic === undefined ? blank() : tile(it.source)), f4: slug, f5: BigInt(grant(to.host)), f6: clip(`${it.source} · ${it.age = when(it.at)}`, 40), f7: clip(it.also ?? "", 120) };
  try { if (stopped(fns.window(1280n, { h: value, t: null }, null))) return null; } catch { return null; }
  home.byHref.set(new URL(`https://${to.host}${slug}`).href, it);
  return value;
}
const setSky = (sky) => { if (sky) { home.sky = sky; home.place = sky.place; home.days = sky.days.map((d) => ({ c: 0, f0: d.name, f1: d.sky, f2: d.high, f3: d.low })); home.greet?.facts(); } };
/** Chooses what goes where from the admitted items, hands the lists to the model's home root and draws. */
// One story, many sources. The page only counts: how many words two headlines share, how many words the shorter one
// has, and whether both come from one outlet. Whether that makes them one story is the model's `joined` rule. A story
// folded under another is drawn once, under the one that leads, which names the other outlets.
const SMALL = new Set("the and for with from that this was were are has have had its his her their our your you they will not but about how why what who when where more than into over after amid says say said new can could would may out off all one two".split(" "));
const wordsOf = (it) => (it.words ??= new Set((it.headline.toLowerCase().normalize("NFKD").match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter((w) => !SMALL.has(w)).map((w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))));
function gather(all, fns) {
  const t0 = performance.now(), pool = all.filter((it) => (it.group === "top" || it.group === "stream") && it.url && it.headline && !it.music).sort((x, y) => (y.group === "top") - (x.group === "top") || (y.image ? 1 : 0) - (x.image ? 1 : 0) || y.at - x.at);
  const under = new Map(), others = new Map(), near = []; let asked = 0;
  for (let i = 0; i < pool.length; i++) {
    const lead = pool[i]; if (under.has(lead)) continue;
    const a = wordsOf(lead);
    for (let j = i + 1; j < pool.length; j++) {
      const it = pool[j]; if (under.has(it) || Math.abs(it.at - lead.at) > 48 * 3600000) continue;
      const b = wordsOf(it), small = a.size < b.size ? a : b, large = small === a ? b : a; let shared = 0;
      for (const w of small) if (large.has(w)) shared++;
      if (!shared) continue;
      asked++; if (shared >= 2 && lead.source !== it.source) near.push([shared, small.size, large.size, lead.headline, it.headline]);
      if (Number(fns.joined(BigInt(shared), BigInt(small.size), BigInt(large.size), lead.source === it.source ? 1n : 0n)) === 1) { under.set(it, lead); (others.get(lead) ?? others.set(lead, []).get(lead)).push(it); }
    }
  }
  let stories = 0, folded = 0;
  for (const it of pool) {
    const lead = under.get(it) ?? null, list = others.get(it) ?? [], names = [...new Set(list.map((x) => x.source))].filter((n) => n !== it.source);
    const also = names.length ? `${names.length + 1} sources · also ${names.slice(0, 2).join(", ")}${names.length > 2 ? ` and ${names.length - 2} more` : ""}` : "";
    if (list.length) stories++; if (lead) folded++;
    if (also !== (it.also ?? "")) { it.also = also; it.dirty = true; }
    it.under = lead; it.others = list;
  }
  home.gathered = { pool: pool.length, asked, stories, folded, near, ms: +(performance.now() - t0).toFixed(1) };
}
function compose(all, fns) {
  if (home.music?.length) all = [...new Set([...all, ...home.music])];
  let refused = 0;
  if (fns.joined) gather(all, fns);
  for (const it of all) if (!it.dirty && it.age && it.value && when(it.at) !== it.age) it.dirty = true;   // the age in words moved on
  for (const it of all) if (it.dirty) { it.value = valueOf(it, fns); it.dirty = false; if (!it.value) refused++; }
  const good = all.filter((it) => it.value && !it.under), used = new Set(), newest = (x, y) => y.at - x.at, widest = (x, y) => opens(y) - opens(x) || (y.others?.length ?? 0) - (x.others?.length ?? 0) || y.at - x.at,   /* a story several outlets report leads its category */ shows = (it) => it.pic !== null;
  const top = good.filter((x) => x.group === "top" && shows(x)).slice(0, 2);
  for (const c of [1, 2, 4, 5, 6, 3]) { const it = good.filter((x) => x.group === "stream" && x.section === c && shows(x) && !top.includes(x)).sort(widest)[0]; if (it && top.length < 6) top.push(it); }
  top.forEach((it) => used.add(it));
  const strip = [];
  for (const c of [1, 4, 5, 6, 2]) { const it = good.filter((x) => x.group === "stream" && x.section === c && shows(x) && !used.has(x) && !top.some((t) => t.source === x.source && t.section === c)).sort(newest)[0] ?? good.filter((x) => x.group === "stream" && x.section === c && shows(x) && !used.has(x)).sort(newest)[0]; if (it && strip.length < 3) { strip.push(it); used.add(it); } }
  const brief = (it, name) => (it ? [{ ...it.value, f6: name }] : []);
  home.briefs = [...brief(good.find((x) => x.group === "onthisday"), "On this day"), ...brief(good.find((x) => x.group === "featured"), "Featured article"), ...brief(good.find((x) => x.source === "Hacker News"), "Top on Hacker News"), ...brief(good.find((x) => x.source === "YouTube"), "Watch"), ...brief(good.filter((x) => x.section === 3).sort(newest)[0], "Sport")].slice(0, 5);
  if (["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) || framed) (window.requestIdleCallback ?? setTimeout)(() => readAhead([...top, ...strip, ...good.filter((it) => it.group === "stream" && !used.has(it)).sort((x, y) => y.at - x.at).slice(0, 12)]));
  home.top = top.map((it) => it.value);
  home.strip = strip.map((it) => it.value);
  home.trending = good.filter((it) => it.group === "trending" && shows(it)).sort((x, y) => (y.live ? 1 : 0) - (x.live ? 1 : 0)).slice(0, 5).map((it) => it.value);
  const score = (it) => it.at + share(it.section) * 6 * 3600000 + Math.min(3, it.others?.length ?? 0) * 6 * 3600000 + opens(it) * 24 * 3600000;   // a story that opens whole counts as a day newer;   // each further outlet counts as six hours newer, up to three
  stream.items = good.filter((it) => it.group !== "trending" && !used.has(it)).sort((x, y) => score(y) - score(x)).map((it) => it.value);
  stream.offset = Math.min(stream.offset, Math.max(0, stream.items.length - 24));
  home.tabs = CATEGORIES.map((name, i) => ({ c: 0, f0: 0n, f1: BigInt(i + 1), f2: name })).filter((w) => good.some((it) => BigInt(it.section) === w.f1 && it.group !== "trending"));
  if (!home.on) model = fns.fresh();
  home.on = true;
  const now = new Date();
  model = fns.turn(model, 1n, BigInt(now.getHours() * 60 + now.getMinutes()), "");
  const info = draw("home");
  render();
  return { info, refused, items: good.length, pictured: good.filter((it) => it.pic).length };
}
async function refresh() {
  const fns = s.code?.fns;
  if (!fns) return null;
  const t0 = performance.now(), report = {}, first = !home.on;
  home.loading = true;   // a reading composes its own pictures; one that arrives later composes on its own (pictureOf)
  let firstDrawMs = null, fromCache = 0;
  if (first) {
    try { const kept = JSON.parse(localStorage.getItem(CACHE_KEY)); if (kept?.items?.length) { setSky(kept.sky); const all = kept.items.map((r) => take(r, r.source, r.cat)).filter(Boolean); fromCache = all.length; home.all = all; compose(all, fns); firstDrawMs = performance.now() - t0; } } catch {}
  }
  const skyJob = timed(WEATHER.read(), 4000).then(setSky).catch(() => null);
  // Each source adds its items as it answers. The first draw does not wait for the slowest source.
  const all = [], jobs = [];
  const reading = Promise.all(SOURCES.map(async ([cat, src]) => {
    const t = performance.now(), key = `${src.name} · ${CATEGORIES[cat - 1]}`;
    if (src.slow) {
      timed(src.read(), 30000).then(async (r) => {
        home.slow[key] = { read: true, items: r.items.length, ms: Math.round(performance.now() - t), kind: src.kind, from: src.from };
        const late = r.items.map((raw) => { routed(raw, src); return take(raw, src.name, cat); }).filter(Boolean);
        await Promise.race([Promise.all(late.filter((it) => it.pic === undefined).map((it) => pictureOf(it))), wait(5000)]);
        for (const it of late) { it.fresh = false; if (it.pic === undefined) { it.pic = null; it.dirty = true; } if (!home.all.includes(it)) home.all.push(it); }
        if (!home.reading) compose(home.all, fns);
      }).catch((error) => { home.slow[key] = { read: false, why: String(error.message).slice(0, 60), ms: Math.round(performance.now() - t), kind: src.kind, from: src.from }; });
      return;
    }
    try {
      const r = await timed(src.read(), 3500);
      report[key] = { read: true, items: r.items.length, ms: Math.round(performance.now() - t), kind: src.kind, from: src.from };
      for (const raw of r.items) { routed(raw, src); const it = take(raw, src.name, cat); if (!it || all.includes(it)) continue; all.push(it); if (it.pic === undefined) jobs.push(pictureOf(it)); }
    } catch (error) { report[key] = { read: false, why: String(error.message).slice(0, 60), ms: Math.round(performance.now() - t), kind: src.kind, from: src.from }; }
  }));
  // The page keeps drawing from the last whole reading until this one is in: a source that answers early, or a slow one,
  // composes from that list, so nothing on screen goes missing while the others are still being read.
  home.all ??= [];
  const before = home.all, slowNames = new Set(SOURCES.filter(([, src]) => src.slow).map(([, src]) => src.name));
  if (first && !fromCache) home.all = all;
  for (const it of home.seen.values()) if ((home.lateSources.has(it.source) || it.found) && it.value && !all.includes(it)) all.push(it);
  let out = null;
  if (first && !fromCache) { await Promise.race([reading, wait(300)]); if (all.length) { out = compose(all, fns); firstDrawMs = performance.now() - t0; } }
  await reading;
  // A slow source's items, and the items of a source that did not answer this time, stay until it answers again: one
  // failed reading never takes stories off the screen.
  const failed = new Set(SOURCES.filter(([cat, src]) => report[`${src.name} · ${CATEGORIES[cat - 1]}`]?.read === false).map(([cat, src]) => `${src.name}|${cat}`));
  for (const it of before) if ((slowNames.has(it.source) || failed.has(`${it.source}|${it.section}`)) && !all.includes(it)) all.push(it);
  home.all = all;
  const readMs = performance.now() - t0;
  const fresh = all.filter((it) => it.fresh).length;
  // What is new since the last visit: the stories whose own time is later than when this browser last read the page
  // (kept as a time only). A first visit has nothing to compare with and says nothing; a count too large to mean
  // anything to a person (100 or more) is not said either.
  if (home.sinceVisit === undefined) {
    let last = 0; try { last = Number(localStorage.getItem(VISIT_KEY)) || 0; } catch {}
    const n = last > 0 ? all.filter((it) => Number.isFinite(it.at) && it.at > last && it.at <= Date.now()).length : 0;
    home.sinceVisit = n < 100 ? n : 0;
  }
  try { localStorage.setItem(VISIT_KEY, String(Date.now())); } catch {}
  home.heads = [...all.filter((it) => it.group === "top"), ...all.filter((it) => it.group !== "top")].filter((it) => typeof it.headline === "string" && it.headline).slice(0, 5).map((it) => ({ headline: it.headline, source: it.source }));
  setTimeout(() => home.greet?.facts(), 600);   // once this reading is composed and drawn
  for (const it of all) it.fresh = false;
  out = compose(all, fns);
  if (firstDrawMs === null) firstDrawMs = performance.now() - t0;
  if (jobs.length) { await Promise.race([Promise.all(jobs), wait(500)]); out = compose(all, fns); await Promise.race([Promise.all(jobs), wait(6000)]); }
  await Promise.race([skyJob, wait(1500)]);
  const t1 = performance.now();
  out = compose(all, fns);
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ sky: home.sky ?? null, items: all.slice(0, 200).map((it) => ({ group: it.group, headline: it.headline, summary: it.summary, image: it.image, alt: it.alt, url: it.url, at: it.at, source: it.source, cat: it.section, cid: it.cid ?? null, media: it.media ?? null, licence: it.licence ?? "" })) })); } catch {}
  home.reads++;
  home.loading = false;
  // Hacker News sends its front page again the moment it changes (an event stream on the same named request).
  if (!home.hn && window.EventSource) { try { let first = true; home.hnPushes = 0; home.hn = new EventSource(where("top stories")); home.hn.addEventListener("put", () => { if (first) { first = false; return; } home.hnPushes++; home.hnLast = Date.now(); if (performance.now() - (home.hnRead ?? 0) < 20000) return; home.hnRead = performance.now(); clearTimeout(home.pushTimer); home.pushTimer = setTimeout(() => { if (!home.reading) refresh(); }, 1500); }); } catch {} }
  if (!home.ws) { const dids = SOURCES.map(([, src]) => src.did).filter(Boolean); home.ws = live(dids, () => { home.pushes++; clearTimeout(home.pushTimer); home.pushTimer = setTimeout(() => { if (!home.reading) refresh(); }, 1500); }); home.watching = dids.length; }
  home.last = { readMs: Math.round(readMs), firstDrawMs: Math.round(firstDrawMs), fromCache, totalMs: Math.round(performance.now() - t0), drawMs: +(performance.now() - t1).toFixed(1), items: out.items, fresh, refused: out.refused, pictured: out.pictured, hosts: HOSTS.length, nodes: out.info?.nodes, kept: out.info?.kept, made: out.info?.made, first, weather: home.days.length > 0, report, error: s.drawn?.error ?? null };
  return home.last;
}
function homeTree(fns) {
  let slice;
  if (home.filtered) slice = stream.items.slice(0, 240);
  else { const count = Number(fns.rows(BigInt(stream.items.length), BigInt(stream.offset))); slice = stream.items.slice(stream.offset, stream.offset + count); stream.count = count; }
  return fns.home(BigInt(width), framed ? 1n : 0n, model, listOf(home.tabs), listOf(home.briefs), listOf(home.top), listOf(home.strip), listOf(home.trending), listOf(slice), home.place, listOf(home.days));
}
// ---- reading in place: a link to an item this page knows opens that item here, drawn by the model's read root ----
const pane = () => [$("stage"), document.scrollingElement].find((e) => e && e.scrollHeight > e.clientHeight + 4) ?? document.scrollingElement;
const wire = (kind, text) => ({ c: 0, f0: 0n, f1: BigInt(kind), f2: clip(text, 1400) });
function readTree(fns) {
  const r = home.reading;
  return fns.read(BigInt(width), r.it.value, listOf(home.tabs), listOf(r.lines), listOf(r.clips), listOf(r.more));
}
// ---- the whole story. The text is read once, from the story's own address or from another outlet's report of the same
// story, made a record, given its BLAKE3 address and kept on this device under that address. Opened again it comes from
// the device, is checked against its address before it is shown, and needs no network. ----
const TEXT_KEY = "hologram.read.kept.3";
// Outlets whose stories this device has read whole, kept across visits. A story from one of them (or reported by one
// of them too) is ranked ahead of a story that can only show its summary (the owner: "Rank readable first"). The list
// starts from the outlets seen to give their text to a page on 2026-12-08 and then follows what this device finds.
const READS_KEY = "hologram.read.outlets";
const reads = new Set((() => { try { return JSON.parse(localStorage.getItem(READS_KEY)) ?? null; } catch { return null; } })() ?? ["NPR", "The Independent", "Fox News", "Newsweek", "DW", "Wikipedia", "Hacker News", "DEV"]);
const readsKeep = () => { try { localStorage.setItem(READS_KEY, JSON.stringify([...reads])); } catch {} };
const opens = (it) => ((framed && frameStat.reader !== false) || reads.has(it.source) || (it.others ?? []).some((o) => reads.has(o.source)) ? 1 : 0);
const noRead = new Map();   // outlet -> times in a row its story could not be read by this page
// Stories on screen are read ahead, three at a time, so that opening one shows its whole text at once.
const ahead = { queue: [], running: 0, done: 0, kept: 0 };
function readAhead(items) {
  // Only a story expected to open whole is read ahead: one from an outlet this device has read before, or any story
  // when the app reads for the page. An outlet that refuses pages is not asked again on every start.
  for (const it of items) if (it && !it.ahead && !it.music && !it.media?.url && opens(it)) { it.ahead = true; ahead.queue.push(it); }
  const next = () => { if (ahead.running >= 3 || !ahead.queue.length) return; const it = ahead.queue.shift(); ahead.running++; timed(wholeText(it), 9000).catch(() => null).then((got) => { ahead.done++; if (got) ahead.kept++; ahead.running--; next(); }); next(); };
  next();
}
let framingList = null;   // outlets the model names as letting their page be shown in a frame
// The outlet's own page inside the story, for an outlet the model's `framing` list names. The frame may run the
// outlet's scripts and nothing else: it cannot move this page, and it gets no referrer.
function storyFrame() {
  const r = home.reading, story = document.querySelector("#page .story"), old = document.getElementById("story-frame");
  if (!r?.frame || !story) { old?.remove(); return; }
  if (old && old.dataset.url === r.frame && old.parentElement === story) return;
  old?.remove();
  const f = document.createElement("iframe"); f.id = "story-frame"; f.dataset.url = r.frame; f.title = `The story on ${new URL(r.frame).host}`; f.referrerPolicy = "no-referrer"; f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-popups"); f.loading = "eager"; f.src = r.frame;
  const t0 = performance.now(); f.addEventListener("load", () => { if (home.reading === r) r.frameMs = Math.round(performance.now() - t0); }, { once: true });
  const after = story.querySelector(":scope > .stack"); if (after) after.after(f); else story.append(f);
}
// hosts that only pass a reader on to a story: a page cannot follow them, so the story is looked for on the outlet's own front page
const SHORT = /^(n\.pr|reut\.rs|bit\.ly|nbcnews\.to|apne\.ws|wapo\.st|nyti\.ms|cnn\.it|bbc\.in|trib\.al|on\.wsj\.com|aje\.io|t\.co|ow\.ly|buff\.ly|dlvr\.it)$/;
// Event 15: ask the frame to read one address. The answer is { hologram: 1, answer: 15, argument: <the same number>,
// text: <markup> | null, url: <the address after redirects> }. Waits 6 s at most; at most 3 at once are outstanding
// because the caller (reading, read-ahead) runs 3 at once.
const frameAsks = new Map(), frameBegun = []; let frameAskNext = 1;
const frameStat = { reader: null, asked: 0, answered: 0, empty: 0, late: 0, ms: [] };
// A frame with no reader (a plain browser tab hosting the frame) answers null to everything. It is taken as having no
// reader when it says so (reader: false in an answer) or when its first three asks all come back empty or late; then
// it is not asked again this session and stories are ranked and read ahead as in a plain tab. One good answer settles
// that a reader exists, and later nulls are then single refusals (a paywall, a gate, a site that is down).
function noReaderCheck() { if (frameStat.reader === null && frameStat.answered === 0 && frameStat.empty + frameStat.late >= 3) frameStat.reader = false; }
function frameRead(url) {
  if (!framed || frameStat.reader === false) return Promise.resolve(null);
  // The frame refuses, with null, an ask over its budget (3 under way, 30 begun in a minute), so asks are paced here:
  // at most 24 begun in any minute; one over that is not sent.
  const now = Date.now(); while (frameBegun.length && now - frameBegun[0] > 60000) frameBegun.shift();
  if (frameBegun.length >= 24) { frameStat.held = (frameStat.held ?? 0) + 1; return Promise.resolve(null); }
  frameBegun.push(now);
  return new Promise((done) => {
    const n = frameAskNext++, t0 = performance.now(); frameStat.asked++;
    const timer = setTimeout(() => { frameAsks.delete(n); frameStat.late++; noReaderCheck(); done(null); }, 6000);
    frameAsks.set(n, (m) => { clearTimeout(timer); frameAsks.delete(n); frameStat.ms.push(Math.round(performance.now() - t0)); if (typeof m.text === "string" && m.text.length && m.text.length <= 4000000) { frameStat.answered++; frameStat.reader = true; done({ text: m.text, url: typeof m.url === "string" && /^https:/.test(m.url) ? m.url : null }); } else { frameStat.empty++; if (m.reader === false) frameStat.reader = false; noReaderCheck(); done(null); } });
    parent.postMessage({ hologram: 1, event: 15, argument: n, text: url }, "*");
  });
}
if (framed) addEventListener("message", (e) => { if (e.source !== parent) return; const m = e.data; if (m && m.hologram === 1 && m.answer === 15) frameAsks.get(m.argument)?.(m); });
const keptIndex = () => { try { return JSON.parse(localStorage.getItem(TEXT_KEY)) ?? {}; } catch { return {}; } };
const sizeOf = (blocks) => blocks.reduce((n, b) => n + b.text.length, 0);
async function wholeText(it) {
  const t0 = performance.now(), index = keptIndex(), known = index[it.url], store = "caches" in window ? await caches.open("hologram.kappa").catch(() => null) : null;
  if (known && store) {
    const record = await store.match(`/kappa/${known}`).then((a) => a?.json()).catch(() => null);
    if (record && recordAddress(record) === known) return { record, address: known, device: true, ms: Math.round(performance.now() - t0) };
    delete index[it.url];   // what the device held is not what the address names: read it again
  }
  for (const from of [it, ...(it.others ?? [])]) {
    if (!(framed && frameStat.reader !== false) && (noRead.get(from.source) ?? 0) >= 2 && !from.body && !from.devId && !from.hnId) continue;   // this outlet refused twice: not asked again this session
    let blocks = from === it ? await body(it).catch(() => []) : [];
    // a feed often carries only the opening of a story: the story's own page is read too, and the longer text is kept
    if (!(from === it && (it.devId || it.hnId || /(^|\.)wikipedia\.org$/.test(new URL(it.url).host))) && sizeOf(blocks) < 6000) { const short = SHORT.test(new URL(from.url).host), at = short ? await located(from.source, from.headline).catch(() => null) : from.url; if (at) { const page = await article(at).catch(() => []); if (sizeOf(page) > sizeOf(blocks)) { blocks = page; from.at = at; } } }
    // Inside the Hologram app, a page this tab may not read is read by the app itself (event 15 of the contract): the
    // app fetches the address as any browser tab would, with no sign-in, and hands back the markup. The same extractor
    // then takes the story out of it. A plain browser tab has no such reader and stops at the summary.
    if (!blocks.length && framed) { const got = await frameRead(from.url); if (got) { const page = extract(got.text); if (page.length) { blocks = page; from.at = got.url ?? from.url; from.byApp = true; } } }
    if (!blocks.length) { const n = (noRead.get(from.source) ?? 0) + 1; noRead.set(from.source, n); if (n >= 2 && reads.delete(from.source)) readsKeep(); continue; }
    noRead.delete(from.source); if (!reads.has(from.source)) { reads.add(from.source); readsKeep(); }
    const record = { profile: "hologram/story-text/1", url: from.at ?? from.url, post: from.url, readBy: from.byApp ? "app" : "page", source: from.source, headline: from.headline, blocks: blocks.slice(0, 400).map((b) => ({ kind: b.kind, text: b.text })) }, address = recordAddress(record);
    if (store) { await store.put(`/kappa/${address}`, new Response(JSON.stringify(record), { headers: { "content-type": "application/json" } })).catch(() => {}); index[it.url] = address; const keys = Object.keys(index); for (const k of keys.slice(0, Math.max(0, keys.length - 200))) delete index[k]; try { localStorage.setItem(TEXT_KEY, JSON.stringify(index)); } catch {} }
    return { record, address, device: false, ms: Math.round(performance.now() - t0) };
  }
  return null;
}
// A paragraph longer than one line of the model holds is split at the end of a sentence, never cut.
const pieces = (text) => { const out = []; let rest = text; while (rest.length > 1300) { let at = rest.lastIndexOf(". ", 1300); if (at < 400) at = rest.lastIndexOf(" ", 1300); if (at < 1) at = 1300; out.push(rest.slice(0, at + 1).trim()); rest = rest.slice(at + 1); } if (rest.trim()) out.push(rest.trim()); return out; };

function openStory(it, push = true) {
  if (!it?.value) return;
  const t0 = performance.now(), from = home.reading ? home.reading.from : pane().scrollTop;
  const more = [...(it.others ?? []).filter((x) => x.value), ...[...home.seen.values()].filter((x) => x.value && x !== it && !x.under && x.section === it.section && x.pic).sort((x, y) => y.at - x.at)].slice(0, 6).map((x) => x.value);
  const tube = /^https:\/\/(?:www\.|m\.)?youtube\.com\/watch\?(?:.*&)?v=([\w-]{11})/.exec(it.url) ?? /^https:\/\/youtu\.be\/([\w-]{11})/.exec(it.url);
  const head = [...(it.licence ? [wire(2, `Licence stated by the source: ${it.licence}.`)] : [])];
  const r = home.reading = { it, head, clips: [], played: null, lines: [...head, wire(2, "Loading the full story")], more, from, openMs: 0, textMs: null, blocks: 0 };
  if (tube) playerItem("YouTube", tube[1]).then((address) => { if (home.reading !== r) return; const line = wire(3, address); r.head.unshift(line); r.lines.unshift(line); r.item = address; draw("read"); render(); });
  if (push) history.pushState({ read: it.url }, "", `#read=${encodeURIComponent(it.url)}`);
  draw("read"); render();
  pane().scrollTop = 0;
  r.openMs = +(performance.now() - t0).toFixed(1);
  const local = framed || ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);   // full text is a local experiment until the owner decides the rights question
  const address = null;                            // a reader is not shown the item's address; lab.read.state() gives it
  if (it.media?.url) holdClip(it, s.code.fns).then(({ value, info }) => { r.played = info; if (home.reading !== r) return; if (value) r.clips = [value]; else r.lines = [...r.lines, wire(2, `The file could not be played here (${info.why}).`)]; draw("read"); render(); });
  if (it.music) playMusic(it, r, address);
  timed(local && !it.music ? wholeText(it) : Promise.resolve(null), 9000).catch(() => null).then((got) => {
    if (home.reading !== r || it.music) return;
    // which way the whole story is shown is the model's `whole` rule: 1 its text here, 2 the site's own page shown by
    // Hologram's frame, 3 (a plain tab that cannot read the text) the summary and the way to the original.
    // No outlet's page is shown inside this one (the owner: "all Hologram native"), so the rule is asked with no frame.
    const way = Number(s.code.fns.whole(got ? 1n : 0n, 0n, framed ? 1n : 0n)), host = new URL(it.url).host.replace(/^www\./, "");
    r.blocks = got ? got.record.blocks.length : 0; r.way = way; r.text = got ? { address: got.address, fromDevice: got.device, ms: got.ms, chars: sizeOf(got.record.blocks), source: got.record.source } : null;
    const other = got && got.record.source !== it.source ? [wire(2, `Full report from ${got.record.source}`)] : [];
    const text = got ? got.record.blocks.flatMap((b) => (b.kind === 1 ? [wire(1, b.text)] : pieces(b.text).map((t) => wire(0, t)))) : [];
    r.lines = [...head, ...other, ...(way === 1 ? text : way === 3 ? [wire(2, `Opening the full story from ${it.source}`)] : [wire(2, `${it.source} publishes the full story on its own site only`)]), ...(address ? [address] : [])];
    r.frame = null;
    if (way === 3) linkOut(0, it.url);   // inside Hologram the app shows the original itself, whole, in this tab
    r.textMs = Math.round(performance.now() - t0);
    draw("read"); render();
  });
}
/** The item's own sound or film file: read once, labelled from the bytes that came, held under that label, played here. */
const HELD_KEY = "hologram.home.held";
async function holdClip(it, fns) {
  const t0 = performance.now();
  try {
    // Held before? The bytes are kept under their label (as the native host's web cache does) and re-checked against it on every read.
    const names = JSON.parse(localStorage.getItem(HELD_KEY) ?? "{}"), store = await caches.open("hologram.kappa").catch(() => null);
    const kept = names[it.media.url] && store ? await store.match(`/kappa/${names[it.media.url]}`) : null;
    let answer = kept, from = "held";
    if (kept) { const b = new Uint8Array(await kept.clone().arrayBuffer()); if (kappa(b) !== names[it.media.url]) { await store.delete(`/kappa/${names[it.media.url]}`); answer = null; } }
    if (!answer) { answer = await fetch(it.media.url, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer" }); from = "source"; }
    if (!answer.ok) throw new Error(`status ${answer.status}`);
    const type = (answer.headers.get("content-type") ?? "").split(";")[0].trim(), format = PLAYED[type];
    if (!format) { answer.body?.cancel(); throw new Error(`type ${type || "unknown"}`); }
    if (Number(answer.headers.get("content-length") ?? 0) > CLIP_LIMIT) { answer.body?.cancel(); throw new Error("over 32 MB"); }
    const bytes = new Uint8Array(await answer.arrayBuffer());
    if (bytes.length > CLIP_LIMIT) throw new Error("over 32 MB");
    const label = kappa(bytes);
    if (from === "source" && store) { try { await store.put(`/kappa/${label}`, new Response(bytes, { headers: { "content-type": type } })); names[it.media.url] = label; localStorage.setItem(HELD_KEY, JSON.stringify(names)); } catch {} }
    media.adopt(label, format, bytes, "outside", format === 6 ? "audio" : "video");
    const value = { c: 0, f0: label, f1: BigInt(format), f2: BigInt(it.media.w || 640), f3: BigInt(it.media.h || 360), f4: 0n, f5: it.pic ?? tile(it.source), f6: clip(it.headline, 120) || "Untitled" };
    if (stopped(fns.window(1280n, null, { h: value, t: null }))) throw new Error("refused by the model");
    return { value, info: { held: true, from, type, bytes: bytes.length, ms: Math.round(performance.now() - t0), label: label.slice(0, 23) } };
  } catch (error) { return { value: null, info: { held: false, why: String(error.message).slice(0, 50), ms: Math.round(performance.now() - t0) } }; }
}
// ---- music: one search over open sources; a track starts from the source's stream and is kept under its label meanwhile ----
const MUSIC = 6;
async function musicFind(query) {
  const fns = s.code?.fns, seq = (home.musicSeq = (home.musicSeq ?? 0) + 1), t0 = performance.now();
  if (!fns) return null;
  const found = await musicSearch(query.trim());
  if (seq !== home.musicSeq) return null;
  const items = [];
  for (const raw of found.items) { home.seen.delete(raw.url); const it = take(raw, raw.music.source, MUSIC); if (it) { it.music = raw.music; items.push(it); } }
  home.music = items;
  if (!home.reading) compose(home.all, fns);
  const shownMs = Math.round(performance.now() - t0);
  await Promise.race([Promise.all(items.filter((it) => it.pic === undefined).map((it) => pictureOf(it))), wait(4000)]);
  for (const it of items) if (it.pic === undefined) { it.pic = null; it.dirty = true; }
  if (seq === home.musicSeq && !home.reading) compose(home.all, fns);
  return (home.musicLast = { query, items: items.length, report: found.report, searchMs: found.ms, shownMs, picturedMs: Math.round(performance.now() - t0) });
}
async function playMusic(it, r, address) {
  const say = (texts) => { if (home.reading !== r) return; r.lines = [...r.head, ...texts.map((t) => wire(t[0], t[1])), ...(address ? [address] : [])]; draw("read"); render(); };
  try {
    if (it.music.lookup) {
      player.play([{ title: it.headline, artist: it.summary.split(" · ")[0], seconds: it.music.seconds, lookup: it.music.lookup, art: it.image, quality: "YouTube" }], 0); player.open();
      return say([[2, "Playing in the player below, in YouTube's own player, found by name. The frame is YouTube's page: its bytes are not labelled or kept here, and it shows what YouTube shows."]]);
    }
    const tracks = await albumTracks(it.music);
    if (!tracks.length) throw new Error("no playable file");
    player.play(tracks.map((t) => ({ ...t, art: t.art ?? it.image })), 0, it.image);
    say([[2, `Playing here from ${it.music.source}: ${tracks[0].quality}. Each track is read whole while it plays, labelled from its bytes and kept, so it plays again at once and offline.`], ...(tracks.length > 1 ? [[1, `${tracks.length} tracks`], ...tracks.slice(0, 40).map((t, i) => [0, `${i + 1}. ${t.title}${t.seconds ? ` · ${Math.floor(t.seconds / 60)}:${String(Math.round(t.seconds % 60)).padStart(2, "0")}` : ""}`])] : [])]);
  } catch (error) { say([[2, `This could not be played here (${String(error.message).slice(0, 60)}).`]]); }
}
lab.music = { widget: player, find: musicFind, last: () => home.musicLast, player: player.state, pause: player.pause, keepNow: player.keepNow };
// the side cards are blocks a person can move, remove and put back (arrange.mjs); each card asks it where to sit
const arrange = homeMode ? createArrange($("frame")) : null;
if (homeMode) { player.mount(document.body); player.dock($("frame"), () => arrange.anchor("music", () => document.querySelector("#page aside.weather"))); }
// the Video card sits under the Music card (or under the weather when the Music card is the bar at the foot)
// the Now card: the live stream of publishers' headlines, first in the right column; no seat in a narrow window
if (homeMode) import("./now.mjs").then((m) => m.mount($("frame"), () => arrange.anchor("now", () => null))).catch((e) => { lab.nowError = String(e.message); });
// publishers' own marks beside their names on the page's stories
if (homeMode) import("./logos.mjs").then((m) => m.mount($("page"))).catch((e) => { lab.logosError = String(e.message); });
// The top line as a greeting (greeting.mjs). To a frame the page also says, as event 22, the public facts the line was
// made from (time of day, the weather, the first headlines), so a line Q writes can be about what is on the page; and,
// as event 21, that the greeting was pressed. Only what any visitor's page shows is said: nothing of the wallet, the
// account, or anything typed.
const dayPart = () => { const h = new Date().getHours(); return h >= 5 && h < 12 ? "morning" : h >= 12 && h < 18 ? "afternoon" : "evening"; };
const greetFacts = () => ({ fresh: home.sinceVisit ?? 0, now: home.sky?.days?.[0]?.high ?? "", sky: home.sky?.days?.[0]?.sky ?? "", place: String(home.sky?.place ?? "").split(" · ")[0] });
let factsTold = "";
function tellFacts() {
  if (!framed) return;
  const f = greetFacts(), lines = [`Time of day: ${dayPart()}`];
  if (f.now && f.sky && f.place) lines.push(`Weather: ${f.now}, ${f.sky}, ${f.place}`);
  if (f.fresh > 0) lines.push(`New stories since the last visit: ${f.fresh}`);
  for (const it of home.heads ?? []) if (typeof it?.headline === "string") lines.push(`Headline: ${it.headline.slice(0, 160)}${typeof it.source === "string" ? ` (${it.source.slice(0, 40)})` : ""}`);
  const text = lines.join("\n"); if (text === factsTold) return; factsTold = text;
  lab.out.push({ event: 22, argument: 0, text }); window.parent.postMessage({ hologram: 1, event: 22, argument: 0, text }, location.origin);
}
if (homeMode) import("./greeting.mjs").then((m) => {
  const g = m.mount($("page"), greetFacts, (text) => { if (framed) { lab.out.push({ event: 21, argument: 0, text }); window.parent.postMessage({ hologram: 1, event: 21, argument: 0, text }, location.origin); } });
  home.greet = { name: g.name, say: g.say, facts: () => { g.facts(); tellFacts(); } };
  if (framed) $("page").classList.add("pressable");
  home.greet.facts();
}).catch((e) => { lab.greetingError = String(e.message); });
if (homeMode) import("./video.mjs").then((m) => m.mount($("frame"), () => arrange.anchor("video", () => document.querySelector("#frame > #player.docked:not([hidden])") ?? document.querySelector("#page aside.weather")))).catch((e) => { lab.videoError = String(e.message); });
// the Games card sits under the Video card, else as the Video card would
if (homeMode) import("./games.mjs").then((m) => m.mount($("frame"), () => arrange.anchor("games", () => document.querySelector("#frame > #video:not([hidden])") ?? document.querySelector("#frame > #player.docked:not([hidden])") ?? document.querySelector("#page aside.weather")))).catch((e) => { lab.gamesError = String(e.message); });
// the Wallet card sits under the Games card, else as the Games card would (wallet.mjs is the wallet session's; sample data only today)
if (homeMode) import("./wallet.mjs").then((m) => m.mount($("frame"), () => arrange.anchor("wallet", () => document.querySelector("#frame > #games:not([hidden])") ?? document.querySelector("#frame > #video:not([hidden])") ?? document.querySelector("#frame > #player.docked:not([hidden])") ?? document.querySelector("#page aside.weather")))).catch((e) => { lab.walletError = String(e.message); });
// the GitHub card sits under the Wallet card. It is the apps session's; a repository's code runs only in a sandboxed frame of the app origin, and the engine has an origin of its own. Both are local addresses in this prototype.
if (homeMode) import("./github.mjs").then((m) => m.mount($("frame"), () => arrange.anchor("github", () => document.querySelector("#frame > #wallet:not([hidden])") ?? document.querySelector("#frame > #games:not([hidden])") ?? document.querySelector("#frame > #video:not([hidden])") ?? document.querySelector("#frame > #player.docked:not([hidden])") ?? document.querySelector("#page aside.weather")), { origin: "http://127.0.0.1:8395", engine: "http://127.0.0.1:8396" })).catch((e) => { lab.githubError = String(e.message); });
// What a made category looks for is also asked of the sources that can be searched: stories, pages and films with
// those words. What comes back joins the items the page holds; the model's own rule still decides what is listed.
const looked = new Map();
function lookFor(words) {
  const key = words.toLowerCase(), before = looked.get(key);
  if (before && performance.now() - before.at < 300000) return before.job;
  const t0 = performance.now(), fns = s.code?.fns, report = { words, sources: {}, added: 0, ms: 0, picturesMs: 0 };
  const job = (async () => {
    if (!fns || !home.on) return report;
    const fresh = [];
    await Promise.all([[4, storySearch(words, 10)], [8, pageSearch(words, 8)], [7, commons("Wikimedia Commons", `filetype:video ${words}`, 6)]].map(async ([cat, src]) => {
      const t = performance.now();
      try { const r = await timed(src.read(), 5000); let n = 0; for (const raw of r.items) { routed(raw, src); const known = home.seen.has(raw.url), it = take(raw, src.name, cat); if (!it) continue; it.found = true; if (!known) { fresh.push(it); n++; } if (!home.all.includes(it)) home.all.push(it); } report.sources[`${src.name} · ${CATEGORIES[cat - 1]}`] = { items: r.items.length, added: n, ms: Math.round(performance.now() - t) }; }
      catch (error) { report.sources[`${src.name} · ${CATEGORIES[cat - 1]}`] = { failed: String(error.message).slice(0, 50), ms: Math.round(performance.now() - t) }; }
    }));
    report.added = fresh.length; report.ms = Math.round(performance.now() - t0);
    for (const it of fresh) it.fresh = false;
    if (fresh.length && !home.reading) compose(home.all, fns);            // listed at once, pictures still loading
    const jobs = fresh.filter((it) => it.pic === undefined).map((it) => pictureOf(it));
    await Promise.race([Promise.all(jobs), wait(6000)]);
    for (const it of fresh) if (it.pic === undefined) { it.pic = null; it.dirty = true; }
    if (fresh.length && !home.reading) compose(home.all, fns);
    report.picturesMs = Math.round(performance.now() - t0);
    return report;
  })();
  looked.set(key, { at: performance.now(), job });
  return job;
}
// Categories a person makes: a name that is also what it looks for, sent to the model as its own tab and search events.
if (homeMode) import("./live/categories.mjs").then((m) => m.mount($("page"), onEvent, lookFor)).catch((e) => { lab.categoriesError = String(e.message); });
// The centre frame as a player: a film is read in pieces, each labelled with BLAKE3, and drawn by the Hologram GPU layer.
let film = null;
const centre = () => document.querySelector("#page article.hero") ?? document.querySelector("#page .grid > .stack:nth-child(2)");   // the centre frame, or the top of the centre column where a view has none
if (homeMode) import("./live/video.mjs").then((m) => m.mount($("frame"), centre)).then((h) => { film = h; h.onClose = () => { watch.shut = watch.key; }; h.onFail = (it) => { if (!it.media?.list || watch.failed.has(it.url) || it.url !== watch.channel) return; watch.failed.add(it.url); watch.key = null; matchFilmSoon(); }; h.onEnd = (it) => { const next = watch.list[(watch.list.indexOf(it) + 1) % (watch.list.length || 1)]; if (next) h.open(next, { quiet: true, kick: watch.name }); }; matchFilmSoon(); setInterval(matchFilmSoon, 1500); setInterval(() => { const m = player.state(); h.duck(m.queue > 0 && !m.paused); }, 500); }).catch((e) => { lab.videoError = String(e.message); });
// The film in the centre frame is always one of the category that is on. In order: a live channel the model names for
// that category; a film the page already holds in it; a film found for its name at the one source a page may search
// for films. It starts without sound. A film a person presses stays until the category changes.
const VISITS_KEY = "hologram.home.visits";
const watch = { welcomed: false, key: null, shut: null, timer: 0, found: new Map(), failed: new Set(), channel: null, turn: {}, many: false, last: null, list: [], name: "" };
const bestFilm = (list) => { watch.next = films(list); return watch.next[0] ?? null; };
const films = (list) => list.filter((it) => it.media?.rungs?.length).sort((a, b) => { const fit = (it) => (it.media.seconds >= 15 && it.media.seconds <= 1500 ? 1 : 0), top = (it) => it.media.rungs[it.media.rungs.length - 1].h; return fit(b) - fit(a) || top(b) - top(a); });
async function filmOf(name, cat, words) {
  const channels = words ? [] : [...table.asks.keys()].filter((k) => k.startsWith(`live ${name} · `) && !watch.failed.has(where(k))), channel = channels[(watch.turn[name] ?? 0) % (channels.length || 1)];
  watch.many = channels.length > 1;
  if (channel) { const at = where(channel); watch.channel = at; return { headline: `${channel.split(" · ")[1]}, live`, url: at, section: cat, media: { kind: "video", list: at } }; }
  const low = words.toLowerCase(), held = home.all.filter((it) => it.media?.rungs?.length && (words ? it.headline.toLowerCase().includes(low) : cat ? it.section === cat : true));
  if (held.length || (!cat && !words)) return bestFilm(held);
  const before = watch.found.get(name.toLowerCase()); if (before !== undefined) { watch.next = before.list; return before.list[0] ?? null; }
  let it = null;
  try { const src = commons("Wikimedia Commons", `filetype:video ${name}`, 8), r = await timed(src.read(), 6000); it = bestFilm(r.items); if (it) it.section = cat || 7; } catch {}
  watch.found.set(name.toLowerCase(), { list: it ? watch.next : [] }); if (!it) watch.next = [];
  return it;
}
function matchFilm() {
  if (!film || !home.on || home.reading || !s.code?.fns) return;
  // No film starts by itself for a person whose system asks for reduced motion (film-rule.mjs); they press play.
  if (!filmStarts({ reducedMotion: reducedMotion() })) return;
  const words = home.query.trim(), cat = home.chosen, name = words || (cat ? CATEGORIES[cat - 1] : "For you"), key = `${cat}|${words.toLowerCase()}`;
  if (key === watch.key) return;
  const t0 = performance.now();
  // A first visit is played the opening film, with sound: which visit, which film and whether it is loud are the model's
  // (roots `welcome`, `opening`, `loud`; three claims). The page counts the visits on this device and asks.
  if (!watch.welcomed) {
    watch.welcomed = true;
    const fns = s.code.fns; let visits = 0; try { visits = Number(localStorage.getItem(VISITS_KEY)) || 0; localStorage.setItem(VISITS_KEY, String(visits + 1)); } catch {}
    if (fns.welcome && fns.opening && Number(fns.welcome(BigInt(visits))) === 1 && centre()) {
      const id = fns.opening(), loud = filmLoud({ loud: fns.loud ? Number(fns.loud(BigInt(visits))) === 1 : false, framed });
      watch.key = key; watch.shut = null; watch.name = "Welcome"; watch.list = [];
      const it = { headline: "", url: where("video page", { ID: id }), section: 7, media: { kind: "video", frame: { ask: "player frame", words: { ID: id, ORIGIN: location.origin } } } };
      timed(youtube("YouTube", [id]).read(), 1200).then((r) => { it.headline = r.items[0]?.headline ?? ""; }).catch(() => {}).then(() => {
        if (watch.key !== key) return;
        film.open(it, { quiet: true, loud, kick: "Welcome" });
        watch.last = { name: "Welcome", film: it.headline, source: "opening film", loud, visits, ms: Math.round(performance.now() - t0) };
      });
      return;
    }
  }
  filmOf(name, cat, words).then((it) => {
    if (watch.timer || key !== `${home.chosen}|${home.query.trim().toLowerCase()}`) return;
    if (!it && !cat && !words) return;                  // "For you" before anything is read: asked again when the items are in
    watch.key = key; watch.shut = null; watch.name = name; watch.list = it?.media.list ? [] : watch.next ?? [];
    if (!it || !centre()) { film.close(); watch.last = { name, film: null, ms: Math.round(performance.now() - t0) }; return; }
    film.open(it, { quiet: true, kick: name, next: it.media.list && watch.many ? () => { watch.turn[name] = (watch.turn[name] ?? 0) + 1; watch.key = null; matchFilmSoon(); } : null });
    watch.last = { name, film: it.headline, source: it.media.list ? "live channel" : home.all.includes(it) ? "held" : "found", ms: Math.round(performance.now() - t0) };
  }).catch(() => {});
}
function matchFilmSoon() { if (watch.timer) return; watch.timer = setTimeout(() => { watch.timer = 0; matchFilm(); }, home.query ? 350 : 0); }
lab.watch = watch;
// The live map of prices beside the page: pushed by the exchange, drawn by the model's heat and span rules.
if (homeMode) import("./live/markets.mjs").then((m) => m.mount($("frame"), () => arrange.anchor("markets", () => document.querySelector("#frame > #github:not([hidden])") ?? document.querySelector("#frame > #wallet:not([hidden])") ?? document.querySelector("#frame > #games:not([hidden])") ?? document.querySelector("#frame > #video:not([hidden])") ?? document.querySelector("#frame > #player.docked:not([hidden])") ?? document.querySelector("#page aside.weather")))).catch((e) => { lab.marketsError = String(e.message); });
// Opt-in (?marks): a band of moving characters above the page, its rules projected from a model, on the addressed stream.
if (homeMode && new URLSearchParams(location.search).has("marks")) import("./marks/band.mjs").then((m) => m.mount($("page"))).catch((e) => { lab.marksError = String(e.message); });
function closeStory() {
  const r = home.reading;
  if (!r) return;
  home.reading = null;
  draw("home"); render();
  pane().scrollTop = r.from;
}
addEventListener("popstate", () => {
  const m = /^#read=(.+)$/.exec(location.hash), it = m && home.seen.get(decodeURIComponent(m[1]));
  if (s.code?.fns && model !== null && home.on) { try { const next = s.code.fns.turn(model, it?.value ? 11n : 4n, BigInt(it?.value ? numberOf(it) : 0), ""); if (!stopped(next)) model = next; } catch {} showOpened(false); draw("event"); render(); }
  else if (it?.value) openStory(it, false); else closeStory();
});
/** Event 10, to the frame: a link that leaves. argument 0 this tab, 1 a new tab, 2 a new tab behind; text the address. */
/** True when the reading view can show the whole item: its source gives the text, or the item is something played. */
const fullHere = (it) => { const u = new URL(it.url); return !!(it.body || it.devId || it.hnId || it.music || it.media?.url || (/(^|\.)wikipedia\.org$/.test(u.host) && u.pathname.startsWith("/wiki/")) || /^(www\.|m\.)?youtube\.com$|^youtu\.be$/.test(u.host)); };
const linkOut = (how, address) => { lab.out.push({ event: 10, argument: how, text: address }); window.parent.postMessage({ hologram: 1, event: 10, argument: how, text: address }, location.origin); };
const howOf = (e) => ((e.ctrlKey || e.metaKey) ? (e.shiftKey ? 1 : 2) : e.button === 1 ? 2 : 0);
lab.out = [];
// The frame's theme, when it tells one ({hologramFrame:1, type:"theme", theme, tones}): the page then shows dark or light as
// the frame does, not as the system setting says, and in dark takes the frame's card colour (tones.card) as its ground.
// "immersive" is shown as dark. The work is theme.js's, the page's first script, which also reads the same from the
// address before anything is drawn.
function followTheme(theme, tones) { lab.theme = window.hologramTheme?.(theme, tones?.card) ?? null; }
if (framed) {
  // The frame's own messages only: from the parent window and from this page's own origin (the prototype's stand-in
  // for the app's channel). Event 4 is back.
  addEventListener("message", (e) => {
    const d = e.data;
    if (e.source !== window.parent || e.origin !== location.origin || !d) return;
    if (d.hologramFrame === 1 && d.type === "theme") { followTheme(d.theme, d.tones); return; }
    if (d.hologram !== 1) return;
    // Event 16: whether the frame has this page's tab in view (argument 1) or not (0). A frame keeps the page while
    // another tab is shown, hidden in a way the browser does not report, so the page is told; it then stops asking for
    // news and lists as it does in a hidden tab, and catches up when it is in view again.
    if (d.event === 16) { const was = window.hologramAway === true; window.hologramAway = d.argument === 0; lab.away = window.hologramAway; if (was !== window.hologramAway) dispatchEvent(new Event("visibilitychange")); return; }
    // Events 19 and 20: the person's name, and a line of Q's for the greeting (an empty one takes it away again). Both
    // are text, shown as text; the name is held in memory only.
    if (d.event === 19) { home.greet?.name(typeof d.text === "string" ? d.text : ""); return; }
    if (d.event === 20) { home.greet?.say(typeof d.text === "string" ? d.text : ""); return; }
    if (d.event === 4) onEvent(4, 0, "");            // back. Search text is not taken from the frame: its field searches the web only (owner, 2026-12-08).
  });
  $("page").addEventListener("auxclick", (e) => { const a = e.target.closest?.("a.link"); if (a && e.button === 1) { e.preventDefault(); linkOut(2, a.href); } });
}
$("page").addEventListener("click", (e) => {
  const a = e.target.closest?.("a.link"), it = a && home.byHref.get(a.href);
  if (a && framed && !e.defaultPrevented && e.button === 0 && (!it || howOf(e) !== 0)) { e.preventDefault(); linkOut(howOf(e), a.href); return; }   // a link that leaves, or one asked for in a new tab
  if (!it || e.defaultPrevented || e.button !== 0) return;
  e.preventDefault();
  if (home.reading?.it === it) { if (framed) linkOut(1, a.href); else window.open(a.href, "_blank", "noopener"); return; }   // the one way out: the original, in a new tab
  liked(it.section);
  if (film && !home.reading && it.media?.kind === "video" && it.media.rungs?.length && centre() && film.open(it, { kick: CATEGORIES[it.section - 1] ?? "" })) { pane().scrollTop = 0; return; }   // a film the page may read plays in the centre frame; the model's open item does not change
  /* inside Hologram too the story opens here first: the model's `whole` rule then shows its text, or hands the original to the app */   // no full text here: the app shows the original itself, in this tab
  onEvent(11, numberOf(it), "");                     // open in place: the model records which item is open
});
lab.polite = politeState;
lab.read = { outlets: () => [...reads], opens: () => { const all = [...home.seen.values()].filter((x) => x.value && !x.under && x.group === "stream"); return { stories: all.length, whole: all.filter(opens).length }; }, frame: () => ({ ...frameStat, ms: [...frameStat.ms] }), ahead: () => ({ waiting: ahead.queue.length, running: ahead.running, done: ahead.done, kept: ahead.kept, refusing: [...noRead].filter(([, n]) => n >= 2).map(([k]) => k) }), full: (url) => { const it = home.seen.get(url); return it ? fullHere(it) : null; }, state: () => home.reading && { way: home.reading.way ?? null, frame: home.reading.frame ?? null, frameMs: home.reading.frameMs ?? null, text: home.reading.text ?? null, url: home.reading.it.url, address: home.reading.it.kappa, openMs: home.reading.openMs, textMs: home.reading.textMs, blocks: home.reading.blocks, played: home.reading.played, embed: !!home.reading.head.find((w) => w.f1 === 3n), video: home.reading.video ?? null, lines: home.reading.lines.length, more: home.reading.more.length }, open: (url) => { const it = home.seen.get(url); if (it?.value) onEvent(11, numberOf(it), ""); }, close: () => onEvent(4, 0, "") };
lab.home = { gathered: () => ({ ...home.gathered, list: home.all.filter((it) => it.others?.length).map((it) => [it.source, it.headline.slice(0, 70), it.others.map((x) => [x.source, x.headline.slice(0, 70)]), { drawn: !!it.value, picture: it.pic === null ? "none" : it.pic ? "held" : "loading", section: it.section, place: stream.items.indexOf(it.value) }]) }), live: () => ({ hackerNewsPushes: home.hnPushes ?? 0, hackerNewsOpen: home.hn?.readyState === 1, blueskyPushes: home.pushes, reads: home.reads, rail: home.all.filter((it) => it.group === "trending" && it.pic).sort((x, y) => (y.live ? 1 : 0) - (x.live ? 1 : 0)).slice(0, 5).map((it) => [it.source, it.headline.slice(0, 40), it.pic.f4.split(".")[0].slice(0, 30)]) }), pictures: () => { const kinds = [0, 0, 0], sizes = []; for (const it of home.all) { if (it.picKind != null) kinds[it.picKind]++; if (it.pic) sizes.push(Number(it.pic.f2)); } sizes.sort((x, y) => x - y); return { ...home.pics, keptMs: Math.round(home.pics.keptMs), wallMs: Math.round((home.pics.to ?? 0) - (home.pics.from ?? 0)), items: home.all.length, own: kinds[0], named: kinds[1], tile: kinds[2], rule: table.pictured ? "model" : "built in", medianWide: sizes[sizes.length >> 1] ?? 0, under600: sizes.filter((w) => w < 600).length, examples: home.all.filter((it) => it.picKind === 1).slice(0, 8).map((it) => [it.headline.slice(0, 50), it.pic.f4.split(".")[0]]) }; }, kappa: () => { const two = [...home.routes.entries()].filter(([, v]) => v.size > 1), split = [...home.values.entries()].filter(([, v]) => v.size > 1); return { values: home.routes.size, reachedByTwoRoutes: two.length, example: two[0] && { kappa: two[0][0].slice(0, 23), routes: [...two[0][1]] }, addressesWithTwoValues: split.length, bindings: home.bindings.length, binding: home.bindings[0] }; }, tabs: () => Object.fromEntries(Object.entries(tabReadings).map(([k, r]) => [k, { site: r.data.site, items: r.data.items.length, evidence: r.evidence, recomputedHere: String(r.here).slice(0, 23), url: r.url }])), forgetTabs: () => localStorage.removeItem(TABS_KEY), open: () => ({ slow: home.slow, cidGood: home.cidGood ?? 0, cidBad: home.cidBad ?? 0, watching: home.watching ?? 0, pushes: home.pushes, socket: home.ws?.readyState }), refresh, counts: () => { const c = {}; for (const it of home.seen.values()) { const k = `${CATEGORIES[it.section - 1]}/${it.source}/${it.value ? (it.pic ? 'pictured' : 'tile') : 'no value'}`; c[k] = (c[k] ?? 0) + 1; } return c; }, state: () => ({ on: home.on, reads: home.reads, last: home.last, stream: stream.items.length, offset: stream.offset, filtered: home.filtered }) };
if (homeMode) {
  const begin = async () => { if (!s.code?.fns || width === 0) { setTimeout(begin, 30); return; } await refresh(); setInterval(() => { if (!away()) refresh(); }, REFRESH_MS); };
  begin();
  let minute = -1;
  setInterval(() => { const d = new Date(), m = d.getHours() * 60 + d.getMinutes(); if (home.on && m !== minute) { minute = m; onEvent(1, m, ""); home.greet?.facts(); } }, 5000);
  const strip = document.createElement("p");
  strip.id = "homestatus";
  document.body.append(strip);
  setInterval(() => {
    const st = status(), v = st.verdict, proved = v && v.theorems ? v.theorems.filter((t) => t.status.startsWith("proved")).length : null;
    strip.textContent = `${st.tree === "projected" ? "Projected from" : "Waiting for"} model ${short(s.code?.sourceId ?? s.kappa)} · ${proved === null ? "claims being judged" : `${proved} of ${v.theorems.length} layout claims proved by Lean's kernel ${v.ahead ? "when this code was made" : "in this tab"}`}${home.last ? ` · ${Object.values({ ...home.last.report, ...home.slow }).filter((r) => r.read).length} of ${SOURCES.length} sources read · ${home.last.items} items` : ""}`;
  }, 1000);
}

// ---- events: state in, state out. Nothing but step() changes the model's state. ----
// An item's number for the model: its place in the order items were first opened, from 1. 0 means nothing is open.
const numberOf = (it) => { let n = home.order.indexOf(it); if (n < 0) n = home.order.push(it) - 1; return n + 1; };
/** Makes the page show what the model says is open: the model's `item` root answers 0 or an item's number. */
function showOpened(push = true) {
  if (!home.on || !s.code?.fns?.item || model === null) return;
  const n = Number(s.code.fns.item(model)), it = n > 0 ? home.order[n - 1] : null;
  // Event 13, to the frame: what the model says is open changed. argument 0 nothing, else the item's number; text is that item's headline ("" when nothing is open), for the frame to title its tab.
  if (framed && n !== home.told) { home.told = n; const said = it && typeof it.headline === "string" ? it.headline.slice(0, 200) : ""; lab.out.push({ event: 13, argument: n, text: said }); window.parent.postMessage({ hologram: 1, event: 13, argument: n, text: said }, location.origin); }
  if (it && home.reading?.it !== it) openStory(it, push);
  else if (!it && home.reading) { if (push && history.state?.read) history.back(); else closeStory(); }
}
function onEvent(event, argument, text) {
  const code = s.code;
  if (!code || !code.fns || model === null) return;
  const t0 = performance.now();
  try {
    if (home.on) {
      if (event === 0) { home.chosen = argument; if (argument > 0) liked(argument); } else if (event === 2) home.query = text;
      if (home.chosen === MUSIC && (event === 0 || event === 2)) { clearTimeout(home.musicTimer); home.musicTimer = setTimeout(() => musicFind(home.query), event === 0 ? 0 : 250); }
      const filtered = home.chosen !== 0 || home.query !== "";
      if (filtered !== home.filtered) { home.filtered = filtered; stream.offset = 0; }
    }
    const next = (home.on ? code.fns.turn : code.fns.step)(model, BigInt(event), BigInt(argument), text);
    if (stopped(next)) return;
    model = next;
    if (home.on && (event === 4 || event === 11)) showOpened();
  } catch { return; }
  const info = draw("event");
  if (info) lab.events.push({ event, ms: performance.now() - t0, nodes: info.nodes, kept: info.kept, updated: info.updated, made: info.made, removed: info.removed });
  render();
}
setInterval(() => { if (!homeMode && $("clock").checked && !away()) onEvent(1, 0, ""); }, TICK_MS);

// ---- width: an input the page observes and hands to view ----
new ResizeObserver((entries) => {
  const w = Math.floor(entries[0].contentRect.width);
  if (w === width || w === 0) return;
  width = w;
  if (draw("width")) render();
}).observe($("page"));
for (const b of document.querySelectorAll("[data-width]")) b.addEventListener("click", () => {
  for (const o of document.querySelectorAll("[data-width]")) o.setAttribute("aria-pressed", String(o === b));
  $("frame").style.width = b.dataset.width === "0" ? "" : `${b.dataset.width}px`;
  $("frame").style.maxWidth = b.dataset.width === "0" ? "100%" : "none";
});

// ---- the status, read off labelled answers ----
function status() {
  if (s.kappa == null) return { tree: "none", text: "Loading LexLean." };
  const check = s.check && s.check.kappa === s.kappa ? s.check : null;
  const code = s.code && s.code.kappa === s.kappa ? s.code : null;
  const drawn = s.drawn && s.drawn.kappa === s.kappa ? s.drawn : null;
  const verdict = s.verdict && s.verdict.kappa === s.kappa ? s.verdict : null;
  if (check && !check.ok) return { tree: "refused", text: `LexLean's check refuses this text: ${check.diagnostics.length} diagnostic${check.diagnostics.length === 1 ? "" : "s"}. No page was projected from it.`, verdict: null };
  if (s.fail && s.fail.kappa === s.kappa) return { tree: "refused", text: `The projected code could not be run: ${s.fail.error}`, verdict };
  if (drawn && drawn.error) return { tree: "refused", text: `No page for this text: ${drawn.error}`, verdict };
  if (drawn) return { tree: "projected", text: `The page on screen is computed from this exact text (tree ${short(drawn.info.label)}, ${drawn.info.nodes} nodes).${code.restarted ? " The state was started again, because the new model did not accept the old state." : ""}`, verdict };
  return { tree: "waiting", text: "Text changed. The page for this text is on its way; nothing about it is judged.", verdict: null };
}
const reason = (status) => {
  const r = status.replace(/^not proved: /, "");
  if (/not covered/.test(r)) return `outside what the in-tab prover handles (${r}). A limit of the prover, not a verdict on the claim.`;
  if (/no proof found/.test(r)) return `the in-tab prover found no proof (${r}). It cannot tell a false claim from a true one beyond its reach.`;
  return r;
};
const sentence = (name) => { const t = name.split(".").pop().replace(/_/g, " "); return `${t[0].toUpperCase()}${t.slice(1)}.`; };

function row(table, word, cls, cells) {
  const tr = table.insertRow();
  const first = tr.insertCell(), pill = document.createElement("span");
  pill.className = `pill ${cls}`; pill.textContent = word; first.append(pill);
  for (const c of cells) { const td = tr.insertCell(); td.textContent = c; }
}

function render() {
  matchFilmSoon(); queueMicrotask(storyFrame);
  const st = status(), v = st.verdict;
  const last = lab.history[lab.history.length - 1];
  const proved = v && !v.error && !v.refusal ? v.theorems.filter((t) => t.status.startsWith("proved")).length : 0;
  const total = v && !v.error && !v.refusal ? v.theorems.length : 0;
  const word = `${st.tree}/${v ? (v.error || v.refusal ? "prover-refused" : `${proved}of${total}`) : "unjudged"}`;
  if (!last || last.word !== word || last.kappa !== s.kappa) lab.history.push({ word, kappa: s.kappa, at: Math.round(performance.now()) });

  const pills = $("pills");
  pills.textContent = "";
  const pill = (cls, text) => { const p = document.createElement("span"); p.className = `pill ${cls}`; p.textContent = text; pills.append(p); };
  if (st.tree === "projected") pill("projected", "projected");
  else if (st.tree === "refused") pill("refused", "refused");
  else pill("none", st.tree === "waiting" ? "…" : "loading");
  if (v && (v.error || v.refusal)) pill("refused", "claims refused");
  else if (v) { if (proved) pill("proved", `${proved} proved`); if (total - proved) pill("refused", `${total - proved} refused`); }
  else if (st.tree === "projected") pill("none", kernel.error ? "claims not judged" : kernel.open ? "claims being judged" : "kernel opening");
  $("evidence").textContent = st.text;
  $("textlabel").textContent = s.kappa ? `text ${short(s.kappa)}` : "";

  // The page on screen may be from an earlier text. Say so.
  const stale = s.drawn && s.drawn.kappa !== s.kappa;
  $("stale").style.display = stale ? "block" : "none";
  if (stale) $("stale").textContent = `This page is from an earlier text (${short(s.drawn.kappa)}), the last one that projected. It is not the page of the text on the left.`;

  const d = s.drawn && s.drawn.kappa === s.kappa && s.drawn.info ? s.drawn : null;
  const sample = lab.samples[lab.samples.length - 1];
  const partsOf = [];
  if (sample && sample.kappa === s.kappa) partsOf.push(`edit to DOM ${ms(sample.ms)}`, `LexLean ${ms(sample.serveMs)}${sample.kept ? " (seen before)" : ""}`, `types off + evaluate ${ms(sample.compileMs)}`, `view ${ms(sample.viewMs)}`, `label ${ms(sample.labelMs)}`, `DOM ${ms(sample.domMs)}`);
  if (v && !v.error) partsOf.push(`kernel ${ms(v.ms)} (${v.judged} judged, ${v.remembered} remembered)`, `edit to verdict ${ms(s.verdictAt)}`);
  $("times").textContent = partsOf.join(" · ");
  $("layout").textContent = d ? `${width} px · ${d.info.nodes} nodes: ${d.info.kept} kept, ${d.info.updated} changed, ${d.info.made} new, ${d.info.removed} removed` : "";

  const claims = $("claims");
  claims.textContent = "";
  if (!v) row(claims, "…", "none", [st.tree === "refused" ? "No claims are judged for a text that does not check." : "Not yet judged for this text.", ""]);
  else if (v.error) row(claims, "refused", "refused", [`The in-tab prover failed on this text: ${v.error}`, ""]);
  else if (v.refusal) row(claims, "refused", "refused", [`Outside what the in-tab prover handles: ${v.refusal}. A limit of the prover, not a verdict on the model.`, ""]);
  else for (const t of v.theorems) {
    const good = t.status.startsWith("proved");
    row(claims, good ? "proved" : "refused", good ? "proved" : "refused", [sentence(t.name), good ? `${t.proof}${t.remembered ? ", remembered by its key" : `, ${t.ms} ms`}; axioms: ${(t.axioms ?? []).join(", ") || "none"}` : reason(t.status)]);
  }
  const checks = $("checks");
  checks.textContent = "";
  if (s.drawn && s.drawn.info) for (const c of s.drawn.info.checks) row(checks, c.ok ? "checked" : "refused", c.ok ? "checked" : "refused", [c.name, c.detail]);
  showMedia(true);
  if (s.code && s.code.fns) { const pre = $("code"); if (pre.dataset.kappa !== s.code.kappa && pre.closest("details").open) { pre.textContent = s.code.fns.source; pre.dataset.kappa = s.code.kappa; } }
}
$("code").closest("details").addEventListener("toggle", render);

function showMedia(force) {
  if (!mediaDirty && force !== true) return;
  mediaDirty = false;
  const table = $("media");
  table.textContent = "";
  for (const o of media.objects.values()) {
    const cls = o.state === "admitted" ? "checked" : o.state === "refused" ? "refused" : "none";
    const word = o.state === "admitted" ? "admitted" : o.state === "refused" ? "refused" : o.state === "fetching" ? "fetching" : "not needed yet";
    const detail = o.state === "admitted" ? `${o.bytes.toLocaleString("en")} bytes, label equal, labelled in ${o.labelMs.toFixed(1)} ms` : o.state === "refused" ? (o.found ? `stored bytes are ${short(o.found)}…, not the label named` : o.reason) : "";
    row(table, word, cls, [`${o.kind} ${short(o.label)}…`, detail]);
  }
}

// ---- editor ----
const path = () => FILES[s.file];
function gutter() {
  if (AHEAD) return;
  const n = $("editor").value.split("\n").length, bad = new Set();
  if (s.check && s.check.kappa === s.kappa && !s.check.ok) for (const d of s.check.diagnostics) if (d.primary && d.primary.path === path()) for (let l = d.primary.line_start; l <= Math.min(d.primary.line_end, d.primary.line_start + 400); l++) bad.add(l);
  const g = $("gutter");
  g.textContent = "";
  const frag = document.createDocumentFragment();
  for (let i = 1; i <= n; i++) { const e = document.createElement("span"); e.textContent = i; if (bad.has(i)) e.className = "bad"; frag.append(e); }
  g.append(frag);
  g.scrollTop = $("editor").scrollTop;
}
function problems() {
  if (AHEAD) return;
  const list = $("problems");
  list.textContent = "";
  const shown = s.check && s.check.kappa === s.kappa && !s.check.ok;
  list.style.display = shown ? "block" : "none";
  if (!shown) return;
  for (const d of s.check.diagnostics) {
    const li = document.createElement("li"), b = document.createElement("button"), p = d.primary;
    const where = p ? `${p.path.split("/").pop()} ${p.line_start === p.line_end ? `line ${p.line_start}, columns ${p.column_start} to ${p.column_end}` : `lines ${p.line_start} to ${p.line_end}`}` : "no place given";
    b.textContent = `${where}: ${d.code ?? ""} ${d.message ?? ""}`;
    if (p) b.addEventListener("click", () => {
      const at = FILES.indexOf(p.path);
      if (at >= 0 && at !== s.file) openFile(at);
      const ed = $("editor"), bytes = enc.encode(ed.value), dec = new TextDecoder();
      ed.focus(); ed.setSelectionRange(dec.decode(bytes.slice(0, p.byte_start)).length, dec.decode(bytes.slice(0, p.byte_end)).length);
    });
    li.append(b); list.append(li);
  }
}
function openFile(at) {
  s.file = at;
  FILES.forEach((_, i) => $(`file-${i}`).setAttribute("aria-pressed", String(i === at)));
  $("editor").value = s.texts[path()];
  gutter();
}
function edited() {
  s.editAt = performance.now(); s.verdictAt = null;
  s.texts[path()] = $("editor").value;
  s.kappa = labelOf(s.texts);
  send();                                  // the worker starts while this thread repaints the status
  render(); gutter(); problems();
}
function send() {
  if (!ready) return;
  if (busy) { queued = true; return; }
  busy = true;
  s.sentAt = s.editAt;
  worker.postMessage({ save: { texts: { ...s.texts }, seq: ++seq, kappa: s.kappa } });
}

function fromWorker({ data }) {
  if (data.error) { $("evidence").textContent = `LexLean worker failed: ${data.error}`; return; }
  if (data.ready) {
    ready = true;
    s.original = { ...data.ready.sources }; s.texts = { ...data.ready.sources }; s.kappa = labelOf(s.texts);
    lab.opened = { fetchMs: data.ready.fetchMs, compileMs: data.ready.compileMs, wasmBytes: data.ready.wasmBytes, at: performance.now() };
    $("editor").disabled = false; $("reset").disabled = false;
    openFile(0);
    s.editAt = performance.now();
    render(); send();
    return;
  }
  if (data.saved) {
    const a = data.saved;
    busy = false;
    compiler = a.compiler ?? compiler; versions();
    if (a.kept) lab.calls.serveAnsweredFromTab += 1; else lab.calls.serveAsks += a.asks;
    s.check = { kappa: a.kappa, ok: a.ok, ms: a.ms, diagnostics: a.diagnostics ?? [] };
    if (a.ok) {
      const code = { kappa: a.kappa, ms: a.ms, kept: a.kept, certified: a.certified, sourceId: a.sourceId, semanticId: a.semanticId, packages: a.packages, fns: null };
      try { code.fns = compile(a.roots); s.fail = null; player.useModel(code.fns, a.sourceId ?? a.kappa); } catch (error) { s.fail = { kappa: a.kappa, error: String(error.message) }; }
      if (code.fns) {
        s.code = code;
        const info = draw("edit");
        const now = performance.now();
        if (a.kappa === s.kappa) {
          const sample = { kappa: a.kappa, ms: now - s.sentAt, serveMs: a.ms, kept: a.kept, compileMs: code.fns.compileMs, viewMs: info?.ms.view ?? null, labelMs: info?.ms.label ?? null, domMs: info?.ms.dom ?? null, nodes: info?.nodes, keptNodes: info?.kept, updated: info?.updated, made: info?.made, removed: info?.removed, ok: !!info, frameMs: null };
          lab.samples.push(sample);
          const sentAt = s.sentAt;
          requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => { sample.frameMs = performance.now() - sentAt; }; c.port2.postMessage(0); });
        }
      }
    }
    gutter(); problems(); render();
    if (queued) { queued = false; send(); }
    return;
  }
  if (data.snapshot) {
    const sn = data.snapshot;
    lab.calls.snapshots += 1;
    if (sn.kappa === s.kappa) s.snapshotMs = sn.ms;
    if (sn.body == null) { s.verdict = { kappa: sn.kappa, error: "LexLean wrote no snapshot for this text" }; render(); return; }
    prove({ body: sn.body, seq: sn.seq, kappa: sn.kappa, model: "page" });
  }
}

// ---- the kernel: one worker; while it is busy only the newest request waits ----
// The home page runs code LexLean projected ahead of time (model/ahead.json, checked against its BLAKE3 address), so no
// compiler and no kernel are downloaded. `?live` keeps the older way: both run in the tab, and the model can be edited.
const AHEAD = homeMode && !new URLSearchParams(location.search).has("live");
if (!AHEAD) liveMake = (await import("./live.mjs")).make;
const prover = AHEAD ? { postMessage() {} } : new Worker(scriptURL(new URL("./prove-worker.mjs", import.meta.url)), { type: "module" });
function prove(job) {
  if (!kernel.open || kernel.busy) { kernel.waiting = job; return; }
  kernel.busy = true; lab.calls.proves += 1;
  prover.postMessage({ prove: job });
}
prover.onmessage = ({ data }) => {
  if (data.kernel) { kernel.open = true; kernel.info = data.kernel; versions(); }
  else if (data.error && data.model == null) { kernel.error = data.error.split("\n")[0]; }
  else if (data.proved || data.error) {
    kernel.busy = false;
    const p = data.proved ?? { kappa: data.kappa, error: data.error.split("\n")[0] };
    s.verdict = p;
    if (p.kappa === s.kappa) { s.verdictAt = performance.now() - s.editAt; lab.verdicts = (lab.verdicts ?? []).concat({ kappa: p.kappa, ms: s.verdictAt, kernelMs: p.ms, judged: p.judged, remembered: p.remembered }); }
  } else return;
  if (kernel.open && !kernel.busy && kernel.waiting) { const job = kernel.waiting; kernel.waiting = null; prove(job); }
  render();
};
prover.onerror = (e) => { kernel.error = e.message || "the kernel worker did not start"; render(); };
prover.postMessage({ open: true });

function versions() {
  const k = kernel.info;
  $("versions").textContent = `LexLean build ${BUILD.commit} (pull request 688's head, the unreleased 0.5 line; it reports itself as "${compiler ?? "…"}") as WebAssembly, doing the check and the ts-std projection. `
    + `prism-code ${BUILD.prism}, unchanged, with its Lean ${BUILD.lean} kernel as WebAssembly`
    + (k ? ` (opened in ${(k.ms / 1000).toFixed(1)} s, ${k.resumed ? "resumed from the copy kept in this browser" : "from its base library"}).` : kernel.error ? ` (did not open: ${kernel.error}).` : " (opening).")
    + (homeMode ? " The compiler, the kernel and the renderer come from this folder only. The home page reads its sources live from other sites and keeps one WebSocket open." : " Nothing is fetched from another site.");
}

// ---- route 2, for timing only: the same tree as markup text set with innerHTML into a second mount ----
lab.markup = () => {
  const tree = s.code.fns.view(BigInt(width), model);
  const t0 = performance.now();
  const html = toMarkup(tree, HOSTS);
  const t1 = performance.now();
  const mount = document.createElement("div");
  mount.className = "lp"; mount.style.cssText = "position:absolute;left:-99999px;top:0;width:" + width + "px";
  document.body.append(mount);
  const t2 = performance.now();
  setMarkup(mount, html);                  // timing harness only; the page's own path never does this
  const t3 = performance.now();
  void mount.offsetHeight;
  const t4 = performance.now();
  mount.remove();
  return { textMs: t1 - t0, setMs: t3 - t2, layoutMs: t4 - t3, bytes: html.length };
};
// Programmatic edit, as a keystroke would make it: change the text of one file, fire the same handler.
lab.edit = (file, change) => new Promise((resolve) => {
  const at = FILES.indexOf(file);
  if (at !== s.file) openFile(at);
  const ed = $("editor"), before = lab.samples.length, next = change(ed.value);
  if (next === ed.value) { resolve({ unchanged: true }); return; }
  ed.value = next;
  edited();
  const want = s.kappa, started = performance.now();
  const wait = () => {
    const sample = lab.samples.slice(before).find((x) => x.kappa === want);
    if (sample && sample.frameMs !== null) resolve(sample);
    else if (s.check && s.check.kappa === want && !s.check.ok) resolve({ refused: true, diagnostics: s.check.diagnostics.map((d) => `${d.code} ${d.message}`), ms: performance.now() - started });
    else if (performance.now() - started > 15000) resolve({ timeout: true });
    else setTimeout(wait, 1);
  };
  wait();
});
lab.state = () => ({ kappa: s.kappa, model: s.code && { sourceId: s.code.sourceId, semanticId: s.code.semanticId, certified: s.code.certified, packages: s.code.packages }, status: status().tree, text: status().text, width, verdict: s.verdict && s.verdict.kappa === s.kappa ? s.verdict : null, drawn: s.drawn, kernel: { open: kernel.open, error: kernel.error, info: kernel.info } });
lab.event = onEvent;

$("file-0").addEventListener("click", () => openFile(0));
$("file-1").addEventListener("click", () => openFile(1));
$("editor").addEventListener("input", edited);
$("editor").addEventListener("scroll", () => { $("gutter").scrollTop = $("editor").scrollTop; });
$("reset").addEventListener("click", () => { s.texts = { ...s.original }; $("editor").value = s.texts[path()]; edited(); });
versions();
async function startAhead() {
  const t0 = performance.now();
  try {
    const [want, answer] = await Promise.all([fetch("./model/ahead.address.txt").then((r) => (r.ok ? r.text() : Promise.reject(new Error("no address")))).then((t) => t.trim()), fetch("./model/ahead.json")]);
    const bytes = new Uint8Array(await answer.arrayBuffer()), fetchMs = performance.now() - t0, t1 = performance.now();
    if (!answer.ok || kappa(bytes) !== want) throw new Error("the code made ahead is not what its address names");
    const a = JSON.parse(new TextDecoder().decode(bytes));
    const code = new Uint8Array(await (await fetch("./model/ahead.mjs")).arrayBuffer());
    if (kappa(code) !== a.code) throw new Error("the module made ahead is not what its record names");
    // This checks the bytes downloaded, then imports the same address, which the browser serves from its cache. It does
    // not check the running module itself: a cache could in principle hold other bytes for that address.
    const labelMs = performance.now() - t1, m = await import("./model/ahead.mjs");
    if (m.names.join() !== names.join()) throw new Error("the module made ahead was made for another runtime");
    made = m.roots;
    ready = true; s.kappa = a.model; s.texts = {}; s.original = {}; s.editAt = performance.now(); s.sentAt = performance.now();
    s.verdict = { kappa: a.model, judged: a.verdict.judged, ms: a.verdict.ms, theorems: a.verdict.theorems, ahead: true };
    lab.ahead = { address: want, bytes: bytes.length, code: a.code, codeBytes: code.length, fetchMs: +fetchMs.toFixed(1), labelMs: +labelMs.toFixed(1), model: a.model, sourceId: a.sourceId, madeAt: a.madeAt, build: a.build, certified: a.certified };
    fromWorker({ data: { saved: { seq: 0, kappa: a.model, ms: 0, asks: 0, kept: true, ok: true, compiler: `lexlean ${a.build}, made ahead ${a.madeAt}`, certified: a.certified, sourceId: a.sourceId, semanticId: a.semanticId, packages: null, roots: a.roots } } });
    lab.ahead.readyMs = +(performance.now() - t0).toFixed(1);
  } catch (error) { lab.aheadError = String(error.message); const to = new URL(location.href); to.searchParams.set("live", ""); location.replace(to); }
}
if (AHEAD) startAhead();
else {
worker = new Worker(scriptURL(new URL("./project-worker.mjs", import.meta.url)), { type: "module" });
worker.onmessage = fromWorker;
worker.onerror = (e) => { $("evidence").textContent = `LexLean worker did not start: ${e.message || "unknown"}`; };
worker.postMessage({ start: { wasm: BUILD.wasm, project: "./model/", roots: ROOTS } });
}
