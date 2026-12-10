// now.mjs: the Now card of the home page. One stream of headlines from well known publishers, as they publish them.
// Where a headline comes from (./now/brands.json, checked against the address now/sources.mjs names):
//   "post"  the publisher's own verified account on Bluesky. One connection to the network's public stream, narrowed
//           to those accounts, replays the last 90 minutes and then sends each new post the moment it is made.
//   "espn"  ESPN's own news lists, which answer a page; asked every two minutes.
//   "feed"  a publisher's feed that refuses a browser page. In the desktop app the page reads it through the app's
//           reading word (hologramBrowser.read). Elsewhere a stand-in outside the page (lab/now-fetch.mjs) reads it
//           and leaves records in ./now/outside.json on this page's own origin.
// Every headline is one record { profile, brand, category, title, url, picture, at } named by the BLAKE3 address of its
// bytes. The address is how a record from the fetcher is checked, how the same headline arriving twice is seen as one,
// and how the stream kept on this device is checked before it is drawn at the next start, before any network answers.
// The card shows a headline, the publisher's name and picture, and a link to the publisher. Nothing else is copied.
import { recordAddress } from "./kappa.mjs";
import { entries } from "./now/feed.mjs";
import { sources } from "./now/sources.mjs";
/** True when nobody can see this page: the tab is hidden, or the frame that shows it says its tab is not in view (event 16). */
const away = () => document.hidden || window.hologramAway === true;
const KEPT = "hologram.now.kept", LIKES = "hologram.now.interest", ROWS = 6, PACE = 3500, DAY = 864e5;
const STREAMS = ["jetstream2.us-east.bsky.network", "jetstream1.us-east.bsky.network", "jetstream2.us-west.bsky.network", "jetstream1.us-west.bsky.network"];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const https = (u) => { try { const v = new URL(String(u)); return v.protocol === "https:" ? v.href : ""; } catch { return ""; } };
const COMMON = new Set("about after again against also amid been before being between could does down during first from have here into just know last like live more most much news over says said show some than that their them then there these they this those what when where which while will with would year years your video watch photos latest update".split(" "));
const words = (title) => new Set(title.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").split(" ").filter((w) => w.length > 3 && !COMMON.has(w)));
const house = (brand) => brand.replace(/^The /, "").split(" ")[0];   // BBC News and BBC Sport are one house
const age = (at) => { const m = Math.max(0, Math.round((Date.now() - at) / 60000)); return m < 1 ? "now" : m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`; };

export async function mount(frame, anchorOf) {
  const lab = (window.lab ??= {}), stat = (lab.now = { sources: 0, held: 0, shown: 0, fromDevice: 0, live: 0, replayed: 0, espn: 0, outside: 0, refused: 0, stream: "closed", firstMs: null, liveMs: null, breaking: 0, failed: null });
  const t0 = performance.now();
  const box = el("section"); box.id = "now"; box.setAttribute("role", "region"); box.setAttribute("aria-label", "Now");
  const dot = el("span", "n-dot"), head = el("div", "n-head"), says = el("span", "n-says", "Connecting");
  head.append(dot, el("span", "n-title", "Now"), says);
  const strip = el("div", "n-strip"); strip.setAttribute("role", "toolbar"); strip.setAttribute("aria-label", "Publishers in the stream. Press one to see only its headlines.");
  const list = el("div", "n-list"); list.setAttribute("role", "feed"); list.setAttribute("aria-label", "Headlines as they are published");
  box.append(head, strip, list); frame.append(box);

  let placing = false, was = "";
  const place = () => {
    placing = false; const a = anchorOf(); box.hidden = !a; if (box.hidden) return;
    const r = a.getBoundingClientRect(), f = frame.getBoundingClientRect();
    box.style.left = `${r.left - f.left}px`; box.style.top = `${r.bottom - f.top + 16}px`; box.style.width = `${r.width}px`;
    const now = `${box.style.left}${box.style.top}${box.style.width}${box.offsetHeight}`; if (now !== was) { was = now; dispatchEvent(new Event("hologram:placed")); }
  };
  const placeSoon = () => { if (!placing) { placing = true; requestAnimationFrame(place); } };
  new ResizeObserver(placeSoon).observe(frame); addEventListener("resize", placeSoon); addEventListener("hologram:placed", placeSoon);
  placeSoon();

  // ---- the sources: one record, checked against the address this file names ----
  let brands;
  try { brands = await sources();
  } catch (error) { stat.failed = String(error.message); says.textContent = "Not available"; box.classList.add("n-down"); return; }
  stat.sources = brands.length;
  const byName = new Map(brands.map((b) => [b.name, b])), byDid = new Map(brands.filter((b) => b.how === "post").map((b) => [b.did, b]));

  // ---- the stream held in the page: address -> item ----
  const held = new Map(), seen = new Set(), queue = [], fresh = new Set(); let started = Date.now();
  const fit = (r) => r && r.profile === "hologram/now-item/1" && byName.has(r.brand) && byName.get(r.brand).category === r.category && typeof r.title === "string" && r.title.length > 0 && r.title.length <= 300
    && https(r.url) === r.url && (r.picture === "" || https(r.picture) === r.picture) && Number.isFinite(r.at) && r.at > Date.now() - DAY && r.at < Date.now() + 6e5 && Object.keys(r).length === 7;
  /** Takes one record. Returns true when it is new to the stream. */
  function take(record, address, paced) {
    if (!fit(record)) { stat.refused++; return false; }
    address ??= recordAddress(record);
    const key = `${record.brand}|${record.title.toLowerCase()}`; if (held.has(address) || seen.has(key) || seen.has(record.url)) return false;
    seen.add(key); seen.add(record.url);
    const item = { address, record, words: words(record.title) };
    if (paced && record.at > started - 60000) queue.push(item); else held.set(address, item);
    return true;
  }
  const trim = () => { if (held.size <= 400) return; for (const it of [...held.values()].sort((a, b) => a.record.at - b.record.at).slice(0, held.size - 300)) held.delete(it.address); };
  const keep = () => { try { localStorage.setItem(KEPT, JSON.stringify([...held.values()].sort((a, b) => b.record.at - a.record.at).slice(0, 60).map(({ address, record }) => ({ address, record })))); } catch {} };

  // ---- what the person follows: the chosen category of the page, and what they opened here before (kept on this device only) ----
  const likes = (() => { try { const v = JSON.parse(localStorage.getItem(LIKES) ?? "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } })();
  const chosen = () => { const t = document.querySelector('#page .stack > .tab[aria-pressed="true"]')?.textContent.trim() ?? ""; return brands.some((b) => b.category === t) ? t : ""; };

  // ---- stories several publishers report at once ----
  // A story is the oldest headline of the last 45 minutes and every later one that shares three of its words (and four
  // in ten of the shorter headline's). The oldest is the seed, so a story does not change shape as headlines arrive.
  function groups(items) {
    const recent = items.filter((it) => it.record.at > Date.now() - 45 * 60000).sort((x, y) => x.record.at - y.record.at), out = [];
    for (const it of recent) {
      const g = out.find((g) => { let n = 0; for (const w of it.words) if (g.words.has(w)) n++; return n >= 3 && n >= 0.4 * Math.min(it.words.size, g.words.size); });
      if (g) { g.items.unshift(it); g.brands.add(house(it.record.brand)); } else out.push({ items: [it], brands: new Set([house(it.record.brand)]), words: it.words });
    }
    return out.filter((g) => g.brands.size >= 3).sort((x, y) => y.brands.size - x.brands.size || y.items[0].record.at - x.items[0].record.at);
  }

  // ---- drawing: rows are kept by address, so a row already on screen is moved, never made again ----
  const rows = new Map();
  const logoOf = (brand) => { const i = document.createElement("img"); i.className = "n-logo"; i.alt = ""; i.width = 30; i.height = 30; i.decoding = "async"; i.referrerPolicy = "no-referrer"; i.onerror = () => { i.replaceWith(el("span", "n-logo n-mono", brand.name[0])); }; if (brand.logo) i.src = brand.logo; else queueMicrotask(i.onerror); return i; };
  function rowFor(it) {
    let row = rows.get(it.address); if (row) return row;
    const r = it.record, brand = byName.get(r.brand);
    row = el("a", "n-row"); row.href = r.url; row.target = "_blank"; row.rel = "noopener noreferrer"; row.referrerPolicy = "no-referrer"; row.setAttribute("role", "article");
    const by = el("span", "n-by"); by.append(el("b", "", r.brand), el("time", "n-age", age(r.at)), el("span", "n-tag"));
    const body = el("span", "n-body"); body.append(by, el("span", "n-text", r.title));
    row.append(logoOf(brand), body);
    if (r.picture) { const p = document.createElement("img"); p.className = "n-pic"; p.alt = ""; p.width = 56; p.height = 56; p.loading = "lazy"; p.decoding = "async"; p.referrerPolicy = "no-referrer"; p.onerror = () => p.remove(); p.src = r.picture; row.append(p); }
    row.addEventListener("click", () => { likes[r.category] = Math.min(50, (likes[r.category] ?? 0) + 1); try { localStorage.setItem(LIKES, JSON.stringify(likes)); } catch {} });
    rows.set(it.address, row); return row;
  }
  // The strip: the marks of the publishers that spoke most recently, newest first. A press shows that publisher alone.
  let only = "", drawing = false; const marks = new Map();
  function drawStrip(pool) {
    const latest = new Map(); for (const it of pool) { const b = byName.get(it.record.brand), k = b.logo || b.name; if (!latest.has(k) || latest.get(k).at < it.record.at) latest.set(k, { at: it.record.at, brand: b, k, fresh: fresh.has(it.address) || latest.get(k)?.fresh }); }
    const top = [...latest.values()].sort((x, y) => y.at - x.at).slice(0, 8); if (only && !top.some((t) => t.k === only)) { const b = brands.find((b) => (b.logo || b.name) === only); if (b) top.splice(7, 1, { at: 0, brand: b, k: only }); }
    const els = top.map((t) => {
      let m = marks.get(t.k);
      if (!m) { m = el("button", "n-mark"); m.type = "button"; m.append(logoOf(t.brand)); m.onclick = (e) => { e.stopPropagation(); only = only === t.k ? "" : t.k; draw(); }; marks.set(t.k, m); }
      const name = house(t.brand.name) === "BBC" ? "BBC" : t.brand.name; m.title = name; m.setAttribute("aria-label", only === t.k ? `Showing ${name} only. Press to show every publisher.` : `Show ${name} only`); m.setAttribute("aria-pressed", String(only === t.k)); m.classList.toggle("n-pulse", !!t.fresh);
      return m;
    });
    if (els.length !== strip.children.length || els.some((e, i) => strip.children[i] !== e)) strip.replaceChildren(...els);
  }
  function draw() {
    drawing = false;
    const cat = chosen(), pool = [...held.values()].filter((it) => !cat || it.record.category === cat);
    drawStrip(pool);
    const all = only ? [...held.values()].filter((it) => { const b = byName.get(it.record.brand); return (b.logo || b.name) === only; }) : pool;
    // newest first; in "For you" a category the person opens here rises by up to ten minutes
    const rank = (it) => it.record.at + (cat ? 0 : Math.min(likes[it.record.category] ?? 0, 5) * 120000);
    all.sort((a, b) => rank(b) - rank(a));
    const hot = only ? [] : groups(all), tops = hot.slice(0, 2).map((g) => g.items[0]), inHot = new Set(hot.flatMap((g) => g.items.map((it) => it.address)));
    const view = [...tops], per = new Map();
    for (const it of all) { if (view.length >= ROWS) break; if (inHot.has(it.address)) continue; const n = per.get(it.record.brand) ?? 0; if (n >= 2 && !only) continue; per.set(it.record.brand, n + 1); view.push(it); }
    const tagOf = new Map(hot.map((g) => [g.items[0].address, `${g.brands.size} sources`]));
    const els = view.map((it) => { const row = rowFor(it), tag = tagOf.get(it.address) ?? ""; row.classList.toggle("n-hot", !!tag); row.querySelector(".n-tag").textContent = tag; row.querySelector(".n-age").textContent = age(it.record.at); row.classList.toggle("n-new", fresh.has(it.address)); return row; });
    if (els.length !== list.children.length || els.some((e, i) => list.children[i] !== e)) list.replaceChildren(...els);
    const on = new Set(view.map((it) => it.address)); for (const [a] of rows) if (!on.has(a)) rows.delete(a);
    stat.held = held.size; stat.shown = view.length; stat.breaking = hot.length;
    if (view.length && stat.firstMs == null) stat.firstMs = Math.round(performance.now() - t0);
    says.textContent = stat.stream === "open" ? `Live${cat ? ` · ${cat}` : ""} · ${stat.sources} sources` : view.length ? (stat.stream === "waiting" ? "Reconnecting" : "From earlier") : "Connecting";
    box.classList.toggle("n-live", stat.stream === "open");
    placeSoon();
  }
  const drawSoon = () => { if (!drawing) { drawing = true; requestAnimationFrame(draw); } };

  // the stream kept on this device, checked record by record, drawn before any network answers
  try { for (const k of JSON.parse(localStorage.getItem(KEPT) ?? "[]")) if (k && recordAddress(k.record) === k.address && take(k.record, k.address, false)) stat.fromDevice++; } catch {}
  draw();

  // new headlines arrive at a pace a person can read: one every few seconds, none while the page is out of sight
  setInterval(() => {
    if (away() || !queue.length) return;
    queue.sort((a, b) => a.record.at - b.record.at); const cat = chosen();
    const i = Math.max(0, queue.findIndex((it) => !cat || it.record.category === cat)), [it] = queue.splice(i, 1);
    held.set(it.address, it); fresh.add(it.address); setTimeout(() => { fresh.delete(it.address); rows.get(it.address)?.classList.remove("n-new"); }, 6000);
    while (queue.length > 40) { const old = queue.shift(); held.set(old.address, old); }
    trim(); keep(); drawSoon();
  }, PACE);
  setInterval(drawSoon, 20000);
  const page = document.getElementById("page"); if (page) { let cat = chosen(); new MutationObserver(() => { const c = chosen(); if (c !== cat) { cat = c; drawSoon(); } }).observe(page, { subtree: true, attributes: true, attributeFilter: ["aria-pressed"], childList: true }); }

  // ---- "post": the publishers' own accounts, pushed ----
  const dids = [...byDid.keys()]; let cursor = (Date.now() - 90 * 60000) * 1000, tries = 0, socket = null, caught = false;
  const postOf = (m) => {
    const brand = byDid.get(m.did), c = m.commit, r = c?.record; if (!brand || m.kind !== "commit" || c.operation !== "create" || c.collection !== "app.bsky.feed.post" || !r || r.reply) return null;
    const ext = r.embed?.external ?? r.embed?.media?.external, image = r.embed?.images?.[0]?.image ?? r.embed?.media?.images?.[0]?.image;
    const said = String(r.text ?? "").replace(/https?:\/\/\S+|\S+\.\S+\/\S+/g, "").replace(/\s+/g, " ").trim();
    const headline = String(ext?.title ?? "").replace(/\s+/g, " ").trim(), title = (headline.length >= 20 ? headline : said.length >= headline.length ? said : headline).slice(0, 300);   // the publisher's own headline when the post carries one if (title.length < 12) return null;
    const cid = ext?.thumb?.ref?.$link ?? image?.ref?.$link, at = Math.min(Date.parse(r.createdAt) || m.time_us / 1000, Date.now());
    return { profile: "hologram/now-item/1", brand: brand.name, category: brand.category, title, url: https(ext?.uri) || `https://bsky.app/profile/${m.did}/post/${c.rkey}`, picture: /^[a-z0-9]{40,80}$/.test(cid ?? "") ? `https://cdn.bsky.app/img/feed_thumbnail/plain/${m.did}/${cid}@jpeg` : "", at };
  };
  function listen() {
    if (!dids.length) return;
    const host = STREAMS[tries % STREAMS.length]; stat.stream = "waiting"; drawSoon();
    try { socket = new WebSocket(`wss://${host}/subscribe?wantedCollections=app.bsky.feed.post&${dids.map((d) => `wantedDids=${d}`).join("&")}&cursor=${Math.round(cursor)}`); } catch { return again(); }
    const mine = socket;
    mine.onopen = () => { stat.stream = "open"; stat.host = host; drawSoon(); };
    mine.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.time_us > cursor) cursor = m.time_us;
      const live = m.time_us / 1000 > Date.now() - 20000; if (live && !caught) { caught = true; tries = 0; stat.liveMs = Math.round(performance.now() - t0); }
      const record = postOf(m); if (!record) return;
      if (take(record, null, true)) { if (live) stat.live++; else stat.replayed++; trim(); drawSoon(); }
    };
    mine.onclose = mine.onerror = () => { if (socket !== mine) return; socket = null; again(); };
  }
  const again = () => { stat.stream = "waiting"; drawSoon(); tries++; setTimeout(listen, Math.min(30000, 1500 * 2 ** Math.min(tries, 5))); };
  listen();
  setTimeout(() => { caught ||= true; keep(); }, 15000);

  // ---- "espn": lists that answer a page ----
  const lists = brands.filter((b) => b.how === "espn");
  const askLists = () => { if (away()) return; for (const b of lists) fetch(b.address, { credentials: "omit", referrerPolicy: "no-referrer" }).then((a) => (a.ok ? a.json() : null)).then((j) => {
    let any = false;
    for (const a of j?.articles ?? []) { const record = { profile: "hologram/now-item/1", brand: b.name, category: b.category, title: String(a.headline ?? "").slice(0, 300), url: https(a.links?.web?.href), picture: https(a.images?.[0]?.url), at: Math.min(Date.parse(a.published), Date.now()) }; if (take(record, null, true)) { stat.espn++; any = true; } }
    if (any) { trim(); drawSoon(); }
  }).catch(() => {}); };
  askLists(); setInterval(askLists, 120000);

  // ---- "feed": records the fetcher left on this page's own origin, each checked against its address ----
  // In the desktop app the page reads each feed itself through the app's one reading word (hologramBrowser.read: GET
  // only, no cookies, 2 MB, about 6 s), not more often than every five minutes a feed. A refusal is an answer: the
  // feed is left until the next round and nothing is asked again in its place.
  // Framed by the app's window (same origin), the reading word is on the window above: it is used from there, since the
  // app puts it on the top window only. A frame of another origin gives none, and the page falls back as in a tab.
  let above = null; try { if (window.parent !== window) above = window.parent.hologramBrowser ?? null; } catch { above = null; }
  const reader = window.hologramBrowser?.read ?? (typeof above?.read === "function" ? (address) => above.read(address) : undefined), feeds = brands.filter((b) => b.how === "feed"); stat.reader = typeof reader === "function"; stat.read = 0; stat.notNow = 0;
  const textOf = (bytes) => (typeof bytes === "string" ? bytes : new TextDecoder().decode(bytes instanceof ArrayBuffer || ArrayBuffer.isView(bytes) ? bytes : Uint8Array.from(bytes ?? [])));
  const readFeeds = () => { if (away()) return; for (const b of feeds) Promise.resolve().then(() => reader(b.address)).then((a) => {
    if (!a || a.status < 200 || a.status > 299) { stat.notNow++; return; }
    let any = false; for (const record of entries(textOf(a.bytes), b)) if (take(record, null, true)) { stat.read++; any = true; }
    if (any) { trim(); drawSoon(); }
  }).catch(() => { stat.notNow++; }); };
  if (stat.reader) { readFeeds(); setInterval(readFeeds, 300000); }
  let outsideMade = 0;
  const askOutside = () => { if (away()) return; fetch(new URL("./now/outside.json", import.meta.url), { credentials: "omit", cache: "no-store" }).then((a) => (a.ok ? a.json() : null)).then((j) => {
    if (!j || j.profile !== "hologram/now-outside/1" || !Array.isArray(j.records) || j.made === outsideMade) return; outsideMade = j.made; stat.outsideAgeMin = Math.round((Date.now() - j.made) / 60000);
    let any = false;
    for (const k of j.records.slice(0, 300)) { if (!k || byName.get(k.record?.brand)?.how !== "feed" || recordAddress(k.record) !== k.address) { stat.refused++; continue; } if (take(k.record, k.address, true)) { stat.outside++; any = true; } }
    if (any) { trim(); drawSoon(); }
  }).catch(() => {}); };
  if (!stat.reader) { askOutside(); setInterval(askOutside, 60000); }
  addEventListener("visibilitychange", () => { if (!away()) { askLists(); if (!stat.reader) askOutside(); drawSoon(); } });
  lab.now.items = () => [...held.values()].map((it) => it.record); lab.now.queue = () => queue.length;
}
