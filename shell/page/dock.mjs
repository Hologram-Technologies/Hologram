// dock.mjs: what a player of this page says to a frame that shows the page, and what it takes back.
// A frame may hold a card for whatever plays here while the page is not in view. The player says what plays, whose it
// is, its cover, where it is and whether it is playing; the frame may answer play, pause, next, prev, seek, search and
// pick. Everything goes to the parent only, and only to a parent of this page's own origin. Alone in a browser nothing
// is sent. A cover held on another host is sent as its own small picture's bytes (the frame loads no other host).
import { kappa } from "./vendor/prism-code-0.11.14/src/blake3.mjs";

const framed = (() => { try { return parent !== window && parent.location.origin === location.origin; } catch { return false; } })();
const cut = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const SIDE = 128, LIMIT = 400000;
const seen = {}, show = () => { const lab = (window.lab ??= {}); if (lab.dock !== seen) lab.dock = seen; };   // the page may make its lab after a player is loaded

/** A picture as a small square of its own bytes: `from` is an address, or a video element whose frame is taken. */
const made = new Map();
function draw(source, w, h) {
  const c = document.createElement("canvas"), side = Math.min(w, h); c.width = c.height = SIDE;
  c.getContext("2d").drawImage(source, (w - side) / 2, (h - side) / 2, side, side, 0, 0, SIDE, SIDE);
  const data = c.toDataURL("image/jpeg", 0.82);          // throws when the host does not let a page read the picture
  return data.length <= LIMIT ? data : null;
}
function small(address) {
  if (typeof address !== "string" || !address) return Promise.resolve(null);
  if (!made.has(address)) made.set(address, new Promise((done) => {
    const img = new Image(); img.crossOrigin = "anonymous"; img.referrerPolicy = "no-referrer"; img.decoding = "async";
    img.onload = () => { try { done(draw(img, img.naturalWidth, img.naturalHeight)); } catch { done(null); } };
    img.onerror = () => done(null); img.src = address;
  }).then((data) => { made.set(address, data); return data; }));
  const have = made.get(address); return have instanceof Promise ? have : Promise.resolve(have);
}
const still = (video) => { try { return video && video.videoWidth ? draw(video, video.videoWidth, video.videoHeight) : null; } catch { return null; } };

/**
 * One widget. `id` names it on this page ("music", "video"); `read()` answers null when nothing is loaded, else
 * { playing, title, by, art, video, rect, at, length, next, prev, search }; `act(what, message)` does what the frame asked,
 * and for "search" answers a list of { id, title, by, art }.
 */
/** A widget's address: the BLAKE3 label of the text that names it. The same every visit and every release. */
export const keyOf = (id) => kappa(new TextEncoder().encode(`hologram/widget/1 home ${id}`));
/** Every widget of the home page: its name, and whether it says what plays (a card with controls) as well. */
export const WIDGETS = [["music", "Music", true], ["video", "Video", true], ["now", "Now", false], ["films", "Films", false], ["games", "Games", false], ["wallet", "Wallet", false], ["github", "GitHub", false], ["markets", "Markets", false], ["weather", "Weather", false]]
  .map(([id, name, plays]) => ({ id, name, plays, key: keyOf(id) }));
/** Says to the frame which widgets this page has and the address that shows each one alone; said again when asked. */
export function announce(addressOf) {
  if (!framed) return;
  const say = () => parent.postMessage({ hologramFrame: 1, type: "widgets", items: WIDGETS.map((w) => ({ key: w.key, name: w.name, plays: w.plays, address: addressOf(w.key) })) }, location.origin);
  addEventListener("message", (e) => { if (e.source === parent && e.origin === location.origin && e.data?.hologramFrame === 1 && e.data.type === "widgets" && !e.data.items) say(); });
  say();
}
/** Shown alone (?widget=<address>), a widget also says how tall it is: what it needs at this width to show all it
 *  has with no scrolling inside it. Measured from its own parts, since the rest of the page is only out of sight. */
const BOX = { music: "#frame > #player", video: "#frame > #film", now: "#frame > #now", films: "#frame > #video", games: "#frame > #games", wallet: "#frame > #wallet", github: "#frame > #github", markets: "#frame > #markets", weather: "#page aside.weather" };
function tallOf(id) {
  const box = document.querySelector(BOX[id]); if (!box) return null;
  const r = box.getBoundingClientRect(); if (!r.width) return null;
  if (id === "video") return Math.round((r.width * 9) / 16);
  const cs = getComputedStyle(box); let bottom = 0;
  for (const part of box.children) { const p = getComputedStyle(part); if (p.display === "none" || p.position === "absolute" || p.position === "fixed") continue; const b = part.getBoundingClientRect(); if (b.height > 0) bottom = Math.max(bottom, b.bottom + (parseFloat(p.marginBottom) || 0)); }
  if (!bottom) return null;
  return Math.min(2000, Math.max(40, Math.ceil(bottom - r.top + box.scrollTop + (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderBottomWidth) || 0))));
}
export function widget(id, name, read, act) {
  const key = keyOf(id);
  const stat = (seen[id] = { key, framed, sent: 0, last: null, asked: [] }); show();
  if (!framed) return { key, tell() {} };
  let fixed = "", sentAt = -1, sentTime = 0, timer = 0, live = false, grabbed = null, grabbedFor = "";
  const post = (m) => { stat.sent++; stat.last = { ...m, art: m.art ? `${m.art.slice(0, 30)}… (${m.art.length})` : undefined }; parent.postMessage({ hologramFrame: 1, type: "widget", key, name, ...m }, location.origin); };
  const now = () => {
    const alone = document.body.dataset.solo === id, tall = alone ? tallOf(id) : null;
    const s = read() ?? (tall ? { playing: false, title: name, by: "" } : null); if (!s) return null;   // alone, a widget with nothing loaded still says its size
    const own = typeof s.art === "string" && ["png", "jpeg", "webp", "avif"].some((kind) => s.art.startsWith(`data:image/${kind};base64,`)) && s.art.length <= LIMIT;   // a mark the widget drew itself
    let art = own ? s.art : typeof s.art === "string" ? made.get(s.art) : null;
    if (!own && typeof s.art === "string" && art === undefined) small(s.art).then(tell);
    if (art instanceof Promise || art === undefined) art = null;
    if (!art && s.video) { const what = cut(s.title, 120); if (grabbedFor !== what || !grabbed) { grabbed = still(s.video); grabbedFor = what; } art = grabbed; }
    const m = { state: s.playing ? "playing" : "paused", title: cut(s.title, 120), by: cut(s.by, 120), at: Math.max(0, Math.round(Number(s.at) || 0)), length: Math.max(0, Math.round(Number(s.length) || 0)), next: !!s.next, prev: !!s.prev, search: !!s.search };
    if (art) m.art = art;
    if (tall) m.tall = tall;
    if (Array.isArray(s.rect) && s.rect.length === 4 && s.rect.every(Number.isFinite) && s.rect[2] > 0 && s.rect[3] > 0) m.rect = s.rect.map(Math.round);   // where a film's picture is in this page's view
    return m;
  };
  function tell() {
    clearTimeout(timer); timer = 0; show();
    const solo = document.body.dataset.solo; if (solo && solo !== id) return;   // a page that shows one widget speaks for that one only
    const m = now();
    if (!m) { if (live) { live = false; fixed = ""; post({ state: "gone" }); } return; }
    live = true;
    const f = JSON.stringify([m.state, m.title, m.by, m.art?.length ?? 0, m.length, m.next, m.prev, m.search, m.rect ?? 0, m.tall ?? 0]), t = performance.now();
    if (f === fixed) {                                     // only the position moved: said at most once a second
      if (m.at === sentAt) return;
      if (t - sentTime < 1000) { timer = setTimeout(tell, 1000 - (t - sentTime)); return; }
    }
    fixed = f; sentAt = m.at; sentTime = t; post(m);
  }
  addEventListener("message", async (e) => {
    if (e.source !== parent || e.origin !== location.origin) return;
    const d = e.data; if (!d || d.hologramFrame !== 1) return;
    if (d.type === "widgets" && !d.items) { fixed = ""; sentAt = -1; tell(); return; }   // asked what is here: said again in full
    if (d.type !== "widget" || d.key !== key || typeof d.do !== "string") return;
    stat.asked.push(d.do); if (stat.asked.length > 20) stat.asked.shift();
    if (d.do === "search") {
      const text = cut(d.text, 80); let items = [];
      try { items = ((await act("search", { text })) ?? []).slice(0, 6); } catch {}
      const arts = await Promise.all(items.map((it) => Promise.race([small(it.art), new Promise((r) => setTimeout(r, 2500, null))])));
      const m = now() ?? { state: "paused", title: "", by: "", at: 0, length: 0, next: false, prev: false, search: true };
      post({ ...m, found: { text, items: items.map((it, i) => ({ id: cut(it.id, 120), title: cut(it.title, 120), by: cut(it.by, 120), ...(arts[i] ? { art: arts[i] } : {}) })) } });
      return;
    }
    if (!["play", "pause", "next", "prev", "seek", "pick"].includes(d.do)) return;
    try { await act(d.do, { at: Math.max(0, Number(d.at) || 0), id: cut(d.id, 120) }); } catch {}
    tell();
  });
  setInterval(tell, 1000);                                  // a player that says nothing of its own is still heard
  return { key, tell };
}
