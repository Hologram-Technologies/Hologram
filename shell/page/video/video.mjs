// video.mjs: the Video page. Fixed code: it fetches, keeps, and hands values to the model and trees to the renderer.
// What it does not decide: which add-on is asked for what (model `asks`), the order streams are offered in and whether
// one can be pressed (`ranked`, `rung`), which titles are one title (`merged`), where a film resumes and when it
// counts as watched (`resume`, `stage`), the watch state and library (`turn`, `continuing`), which piece of a film is
// read next (`wanted`), and every tree drawn in a row, a title page, the lead, the card and the add-on list.
// What has no address: a YouTube frame, a file the browser's own reader opens, and a picture whose host does not let
// a page read its bytes (such a picture is not shown; the tile is drawn with the title's name instead).
import { createRenderer } from "../render.mjs";
import { loadModel, Need, Addon, Stream, Step, Title, Episode, Tab, Offer, Shown, stateRecord, stateValue } from "./lib/model.mjs";
import * as store from "./lib/store.mjs";
import * as addons from "./lib/addons.mjs";
import { createPlayer } from "./lib/player.mjs";
import { kappa } from "../vendor/prism-code-0.11.14/src/blake3.mjs";

const $ = (id) => document.getElementById(id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const now = () => performance.now(), framed = window.parent !== window;
const lab = (window.lab = { marks: {}, pictures: 0, picturesFetched: 0, picturesRefused: 0, pictureBytes: 0, titleMs: [], violations: [], rows: [], store: store.stat, asked: addons.stat });
const mark = (name) => { if (lab.marks[name] == null) lab.marks[name] = Math.round(now()); };
document.addEventListener("securitypolicyviolation", (e) => lab.violations.push(`${e.violatedDirective} ${e.blockedURI}`.slice(0, 160)));
const DEFAULTS = [new URL("./test-addon/manifest.json", import.meta.url).href, "https://v3-cinemeta.strem.io/manifest.json"];
const ROW = 24, SLOT = 100;

// ---- pictures: bytes are fetched, hashed, kept under their address, and drawn from the device by that address
const imageType = (b) => (b[0] === 0xff && b[1] === 0xd8 ? "image/jpeg" : b[0] === 0x89 && b[1] === 0x50 ? "image/png" : b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 ? "image/webp" : b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70 ? "image/avif" : null);
const wants = new WeakMap(), urls = new WeakMap();
async function show(e) {
  const w = wants.get(e); if (!w) return;
  const bytes = await store.getPiece(w.label); if (!bytes || wants.get(e) !== w) return;
  const type = imageType(bytes); if (!type) return;
  const img = new Image(), url = URL.createObjectURL(new Blob([bytes], { type }));
  img.alt = ""; img.decoding = "async"; img.src = url; urls.set(e, url);
  img.addEventListener("load", () => { e.classList.add("in"); lab.pictures++; mark("firstPicture"); }, { once: true });
  e.replaceChildren(img);
}
const due = []; let showing = 0;
function showNext() { while (showing < 8 && due.length) { const e = due.shift(); showing++; show(e).finally(() => { showing--; showNext(); }); } }
const media = {
  lazy(e, { label }) { const old = urls.get(e); if (old) URL.revokeObjectURL(old); e.classList.remove("in"); wants.set(e, { label }); due.push(e); showNext(); },
  forget(e) { for (const m of [e, ...e.querySelectorAll?.(".media") ?? []]) { const u = urls.get(m); if (u) URL.revokeObjectURL(u); wants.delete(m); } },
  play() {}, font() {},
};
const pictureCandidates = (meta, big = false) => {
  const out = [], add = (u) => { const s = typeof u === "string" ? addons.secureUrl(u) : null; if (s && !out.includes(s)) out.push(s); };
  if (big) add(meta.background);
  if (meta.posterShape === "landscape") add(meta.poster);
  if (typeof meta.background === "string") add(meta.background.replace("/background/medium/", "/background/small/"));
  add(meta.banner); add(meta.poster);
  return out;
};
const pictureOf = (meta, big = false) => { for (const u of pictureCandidates(meta, big)) { const a = store.named(`pic:${u}`); if (a) return a; } return ""; };
// A host that does not let a page read a picture is not asked again for a week, and a kind of address that failed four
// times running without one success is not tried again in this visit.
const WEEK = 7 * 86400000, asking = new Map(), fails = new Map(); let busy = 0; const line = [];
const kindOf = (u) => { const x = new URL(u); return `${x.host}/${x.pathname.split("/").slice(1, 3).join("/")}`; };
const unreadable = { has: (u) => (fails.get(kindOf(u)) ?? 0) >= 4 || Date.now() - Number(store.named(`nopic:${u}`) ?? 0) < WEEK, add: (u) => { fails.set(kindOf(u), (fails.get(kindOf(u)) ?? 0) + 1); store.name(`nopic:${u}`, String(Date.now())); } };
function wantPicture(meta, then, big = false) {
  if (big ? store.named(`pic:${pictureCandidates(meta, true)[0]}`) : pictureOf(meta)) return;
  const list = pictureCandidates(meta, big).filter((u) => !unreadable.has(u)); if (!list.length) return;
  const key = list[0]; if (asking.has(key)) { asking.get(key).push(then); return; }
  asking.set(key, [then]); line.push(async () => {
    let got = false;
    for (const u of list) {
      try {
        const answer = await fetch(u, { credentials: "omit", referrerPolicy: "no-referrer" }); if (!answer.ok) throw new Error("status");
        const bytes = new Uint8Array(await answer.arrayBuffer()), type = imageType(bytes); if (!type || bytes.length > 1500000) throw new Error("not a picture");
        store.name(`pic:${u}`, await store.putPiece(bytes, { type })); lab.picturesFetched++; lab.pictureBytes += bytes.length; fails.set(kindOf(u), -1000); got = true; break;
      } catch { unreadable.add(u); lab.picturesRefused++; }          // a host that does not let a page read the bytes: no address, so no picture
    }
    const waiting = asking.get(key); asking.delete(key); if (got) for (const f of waiting) f();
  });
  drain();
}
function drain() { while (busy < 6 && line.length) { busy++; line.shift()().finally(() => { busy--; drain(); }); } }

// ---- model, state, add-ons
const M = await loadModel(new URL("./model/", import.meta.url)); mark("model");
let st = M.start(), L = [], values = [], remembered = {}, way = "home", page = null, pageTurn = 0, stateSaving = 0, titlesSaving = 0;
{ const [kept, titles] = await Promise.all([store.recordNamed("state"), store.recordNamed("titles")]); if (kept?.profile === "hologram/video-state/1") st = stateValue(kept); if (titles?.titles) remembered = titles.titles; }
const saveState = () => { clearTimeout(stateSaving); stateSaving = setTimeout(() => store.keepNamed("state", stateRecord(st)), 300); };
const slim = (m) => ({ id: m.id, type: m.type, name: m.name, poster: m.poster, posterShape: m.posterShape, background: m.background, banner: m.banner, description: m.description, releaseInfo: m.releaseInfo ?? (m.year ? String(m.year) : undefined), imdbRating: m.imdbRating, runtime: m.runtime, genres: m.genres ?? m.genre });
const remember = (m) => { if (!m?.id) return; remembered[m.id] = slim(m); clearTimeout(titlesSaving); titlesSaving = setTimeout(() => store.keepNamed("titles", { profile: "hologram/video-titles/1", titles: remembered }), 400); };
const say = (e, argument) => { if (framed) try { parent.postMessage({ hologram: 1, event: e, argument, text: "" }, location.origin); } catch {} };
const facts = (m) => [m.releaseInfo ?? m.year, m.runtime, m.imdbRating ? `★ ${m.imdbRating}` : "", ...(Array.isArray(m.genres ?? m.genre) ? (m.genres ?? m.genre).slice(0, 2) : [])].filter(Boolean).join(" · ");
const titleValue = (m, seenPart = 0, note = null, big = false) => Title({ id: m.id, type: m.type, name: m.name ?? m.id, note: note ?? [m.releaseInfo ?? m.year, m.imdbRating ? `★ ${m.imdbRating}` : ""].filter(Boolean).join(" · "), poster: pictureOf(m, big), seen: seenPart });
async function loadAddons() {
  L = await addons.loaded();
  if (!L.length && (await store.recordNamed("addons")) === null) { for (const u of DEFAULTS) try { await addons.install(u); } catch (e) { lab.installFailed = String(e.message); } L = await addons.loaded(); }   // first run on this device only
  values = L.map((a) => Addon(a.needs.map((n) => Need(n.name, n.types, n.prefixes))));
}

// ---- rows
const rows = []; const rowsEl = $("rows");
const near = new IntersectionObserver((entries) => { for (const x of entries) if (x.isIntersecting) { const r = rows.find((y) => y.section === x.target); if (r) { r.near = true; fill(r); } } }, { rootMargin: "500px" });
function makeRow(heading, source, into = rowsEl, cls = "row") {
  const section = el("section", cls), head = el("div", "head"), mount = el("div", "strip");
  head.append(el("h2", "", heading), el("p", "source", source)); section.append(head, mount); section.hidden = true; into.append(section);
  const r = { section, mount, metas: [], parts: null, base: rows.length * SLOT, near: false, drawn: 0, queued: false };
  r.renderer = createRenderer(mount, { hosts: [], media, fragment: true, scope: `r${rows.length}n`, onEvent: onEvent });
  rows.push(r); if (rows.length <= 3) r.near = true; near.observe(section);
  return r;
}
function draw(r) {
  r.queued = false; r.section.hidden = r.metas.length === 0; if (!r.metas.length) return;
  const got = r.renderer.render(M.row(r.metas.slice(0, r.limit ?? ROW).map((m, i) => titleValue(m, r.parts?.[i] ?? 0, r.notes?.[i] ?? null)), r.base));
  r.drawn++; lab.lastRow = got.ms;
}
const soon = (f) => { let ran = false; const run = () => { if (!ran) { ran = true; f(); } }; requestAnimationFrame(run); setTimeout(run, 50); };   // a page out of sight gets no animation frame
const redraw = (r) => { if (!r.queued) { r.queued = true; soon(() => draw(r)); } };
function fill(r) { if (r.near) for (const m of r.metas.slice(0, r.limit ?? ROW)) wantPicture(m, () => redraw(r)); }
function setRow(r, metas) { r.metas = metas.filter((m) => m && typeof m.id === "string" && typeof m.type === "string"); draw(r); fill(r); }
const itemAt = (n) => { const r = rows[Math.floor((n - 1) / SLOT)]; return r?.metas[(n - 1) % SLOT] ?? null; };

let continueRow = null, leadMeta = null, leadRenderer = null;
function drawContinue() {
  const list = M.continuing(st).map((w) => ({ w, m: remembered[w.title] })).filter((x) => x.m);
  continueRow.parts = list.map((x) => Math.max(1, Math.min(99, Math.round((x.w.position / Math.max(1, x.w.length)) * 100))));
  continueRow.notes = list.map((x) => { const left = Math.max(0, x.w.length - x.w.position); return `${Math.ceil(left / 60)} min left`; });
  continueRow.watch = list.map((x) => x.w);
  setRow(continueRow, list.map((x) => x.m));
}
function drawLead() {
  if (!leadMeta) return;
  leadRenderer ??= createRenderer($("lead"), { hosts: [], media, fragment: true, scope: "ln", onEvent });
  leadRenderer.render(M.lead(titleValue(leadMeta, 0, null, true), String(leadMeta.description ?? "").slice(0, 260), facts(leadMeta)));
}
async function home() {
  const t = now(); rowsEl.replaceChildren(); rows.length = 0; lab.rows = [];
  for (const id of ["found", "library", "discovered"]) $(id).replaceChildren(); libraryRow = foundRow = disc.row = null;   // rows are numbered from here on, so the other views make theirs again
  continueRow = makeRow("Continue watching", "On this device"); drawContinue();
  const jobs = [];
  for (const [i, a] of L.entries()) for (const c of a.manifest.catalogs ?? []) {
    if (!M.asks("catalog", c.type, "", [values[i]]).length || (c.extra ?? []).some((x) => x.isRequired) || (c.extraRequired ?? []).length) continue;
    const r = makeRow(c.name ? (L.some((b) => b !== a && (b.manifest.catalogs ?? []).some((d) => d.name === c.name)) || /^(top|popular|new|featured)$/i.test(c.name) ? `${c.name} ${c.type === "series" ? "series" : c.type === "movie" ? "films" : c.type}` : c.name) : c.id, a.manifest.name);
    r.addon = a; r.catalog = c;
    const take = (record, from) => { setRow(r, Array.isArray(record.metas) ? record.metas : []); if (!leadMeta && r.metas[0]) { leadMeta = r.metas[0]; drawLead(); wantLead(); } lab.rows.push({ name: c.name, addon: a.manifest.name, titles: r.metas.length, from, ms: Math.round(now() - t) }); if (from === "network") mark("firstRowNetwork"); else mark("firstRowDevice"); mark("firstRow"); };
    jobs.push(addons.ask(a, "catalog", c.type, c.id, null, (fresh) => setRow(r, fresh.metas ?? [])).then((got) => { if (got?.record) take(got.record, got.from); }));
  }
  await Promise.allSettled(jobs);
  $("empty").hidden = rows.some((r) => r.metas.length); $("empty").textContent = L.length ? "No installed add-on answered with a catalogue." : "No add-on is installed. Add one under Add-ons.";
  mark("rowsDone");
}
function wantLead() { if (leadMeta) wantPicture(leadMeta, drawLead, true); }

// ---- views
function go(next) {
  way = next; for (const id of ["home", "found", "discover", "library", "calendar", "title", "addons"]) $(id).hidden = id !== next;
  for (const b of $("ways").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.way === next));
  scrollTo(0, 0);
}
$("ways").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; $("find").value = ""; if (b.dataset.way === "library") drawLibrary(); if (b.dataset.way === "discover") drawDiscover(); if (b.dataset.way === "calendar") drawCalendar(); if (b.dataset.way === "addons") drawAddons(""); if (b.dataset.way === "home") drawContinue(); go(b.dataset.way); });
let back = "home";
$("up").addEventListener("click", () => { st = M.turn(st, 4, 0, ""); page = null; go(back); if (back === "home") drawContinue(); if (back === "library") drawLibrary(); if (back === "calendar") drawCalendar(); });

let libraryRow = null;
function drawLibrary() {
  if (!libraryRow) { libraryRow = makeRow("Library", "Kept on this device", $("library"), "row wrap"); libraryRow.near = true; }
  setRow(libraryRow, stateRecord(st).library.map((id) => remembered[id]).filter(Boolean));
  libraryRow.section.hidden = false; libraryRow.section.classList.toggle("none", !libraryRow.metas.length);
  if (!libraryRow.metas.length) libraryRow.mount.replaceChildren(el("p", "quiet", "Nothing is in your library yet. Open a title and press Add to library."));
}
let foundRow = null, findTurn = 0, findTimer = 0;
$("find").addEventListener("input", () => { clearTimeout(findTimer); findTimer = setTimeout(find, 260); });
// An address in the find box is not searched for. Enter acts on it: an add-on manifest is installed, a video file is played.
const linkOf = (words) => (/^(https?|stremio):\/\//i.test(words) ? addons.secureUrl(words) : null);
const isFile = (u) => /\.(webm|mp4|m4v|mov|ogv|m3u8)(\?|$)/i.test(u);
$("find").addEventListener("keydown", (e) => {
  const words = $("find").value.trim(), link = e.key === "Enter" ? linkOf(words) : null; if (!link) return;
  e.preventDefault(); const t = now(); $("find").value = "";
  if (/\/manifest\.json(\?.*)?$/.test(link)) { drawAddons(""); go("addons"); onEvent(53, 0, JSON.stringify([["", link]])); }
  else if (isFile(link)) { const u = new URL(link); lab.pasted = link; playerEl.hidden = false; document.body.classList.add("playing"); playerEl.focus(); player.open({ title: decodeURIComponent(u.pathname.split("/").pop()), note: u.host, kind: /\.webm(\?|$)/i.test(link) ? "pieces" : "plain", url: link, at: 0, seconds: 0, bytes: 0, captions: [], height: 0, video: null, pressAt: t }); }
  else { drawAddons("That address is neither an add-on manifest (it must end in /manifest.json) nor a video file."); go("addons"); }
});
async function find() {
  const words = $("find").value.trim(), mine = ++findTurn;
  if (/^(https?|stremio):\/\//i.test(words)) return;
  if (!words) { if (way === "found") go("home"); return; }
  if (!foundRow) { foundRow = makeRow("", "", $("found"), "row wrap"); foundRow.near = true; }
  foundRow.section.querySelector("h2").textContent = `Found for “${words}”`; if (way !== "found" ) { back = "found"; go("found"); }
  const low = words.toLowerCase(), local = rows.filter((r) => r.catalog).flatMap((r) => r.metas.filter((m) => String(m.name ?? "").toLowerCase().includes(low)));
  const put = (metas, source) => { if (mine !== findTurn) return; setRow(foundRow, M.merged(metas.filter((m) => m?.id && m.type).map((m) => titleValue(m))).map((t) => metas.find((m) => m.id === t.f0))); foundRow.section.hidden = false; foundRow.section.querySelector(".source").textContent = foundRow.metas.length ? source : "Nothing found in the installed add-ons."; };
  put(local, "From catalogues on this device");
  const asked = [];
  for (const [i, a] of L.entries()) for (const c of a.manifest.catalogs ?? []) if ((c.extra ?? []).some((x) => x.name === "search") || (c.extraSupported ?? []).includes("search")) asked.push(addons.ask(a, "catalog", c.type, c.id, { search: words }).then((got) => got?.record?.metas ?? []).catch(() => []));
  const t = now(), answers = await Promise.all(asked); lab.findMs = Math.round(now() - t);
  put([...local, ...answers.flat()], `${asked.length} catalogue${asked.length === 1 ? "" : "s"} asked`);
}

// ---- discover: one catalogue at a time, with the kind, the genre and the paging its add-on declares
const disc = { type: "", at: 0, genre: "", skip: 0, metas: [], turn: 0, row: null, list: [] };
const extrasOf = (c) => [...(c.extra ?? []), ...(c.extraSupported ?? []).filter((n) => !(c.extra ?? []).some((x) => x.name === n)).map((n) => ({ name: n, isRequired: (c.extraRequired ?? []).includes(n), options: n === "genre" ? c.genres : undefined }))];
const options = (select, list, chosen) => { select.replaceChildren(...list.map(([value, label]) => new Option(label, value, false, value === chosen))); select.hidden = list.length < 2; };
async function drawDiscover(more = false) {
  const all = L.flatMap((a, i) => (a.manifest.catalogs ?? []).filter((c) => M.asks("catalog", c.type, "", [values[i]]).length && !extrasOf(c).some((x) => x.isRequired && x.name !== "genre")).map((c) => ({ a, c })));
  const types = [...new Set(all.map((x) => x.c.type))]; if (!types.includes(disc.type)) disc.type = types[0] ?? "";
  disc.list = all.filter((x) => x.c.type === disc.type); if (disc.at >= disc.list.length) disc.at = 0;
  const here = disc.list[disc.at], genres = here ? (extrasOf(here.c).find((x) => x.name === "genre")?.options ?? []).filter((g) => typeof g === "string") : [], must = here && extrasOf(here.c).some((x) => x.name === "genre" && x.isRequired);
  if (!genres.includes(disc.genre)) disc.genre = must ? genres[0] ?? "" : "";
  options($("pickType"), types.map((t) => [t, t === "movie" ? "Films" : t === "series" ? "Series" : t === "tv" ? "Live channels" : t === "channel" ? "Channels" : t]), disc.type);
  options($("pickCatalogue"), disc.list.map((x, i) => [String(i), `${x.c.name ?? x.c.id} · ${x.a.manifest.name}`]), String(disc.at));
  options($("pickGenre"), [...(must ? [] : [["", "Every genre"]]), ...genres.map((g) => [g, g])], disc.genre);
  if (!disc.row) { disc.row = makeRow("", "", $("discovered"), "row wrap"); disc.row.near = true; disc.row.limit = SLOT; }
  if (!here) { disc.row.section.hidden = false; disc.row.mount.replaceChildren(el("p", "quiet", "No installed add-on offers a catalogue.")); $("more").hidden = true; return; }
  const mine = ++disc.turn, t = now(); if (!more) { disc.skip = 0; disc.metas = []; }
  const extra = {}; if (disc.genre) extra.genre = disc.genre; if (disc.skip) extra.skip = disc.skip;
  const got = await addons.ask(here.a, "catalog", here.c.type, here.c.id, Object.keys(extra).length ? extra : null); if (mine !== disc.turn) return;
  const fresh = (got?.record?.metas ?? []).filter((m) => m?.id && !disc.metas.some((x) => x.id === m.id));
  disc.metas = [...disc.metas, ...fresh].slice(0, SLOT); setRow(disc.row, disc.metas); disc.row.section.hidden = false;
  disc.row.section.querySelector("h2").textContent = `${here.c.name ?? here.c.id}${disc.genre ? ` · ${disc.genre}` : ""}`; disc.row.section.querySelector(".source").textContent = `${disc.metas.length} titles · ${here.a.manifest.name}`;
  if (!disc.metas.length) disc.row.mount.replaceChildren(el("p", "quiet", "This catalogue answered with nothing."));
  $("more").hidden = !fresh.length || disc.metas.length >= SLOT || !extrasOf(here.c).some((x) => x.name === "skip");
  lab.discover = { catalogue: here.c.id, type: disc.type, genre: disc.genre, skip: disc.skip, got: fresh.length, shown: disc.metas.length, from: got?.from ?? "none", ms: Math.round(now() - t) };
}
$("pickType").addEventListener("change", () => { disc.type = $("pickType").value; disc.at = 0; disc.genre = ""; drawDiscover(); });
$("pickCatalogue").addEventListener("change", () => { disc.at = Number($("pickCatalogue").value); disc.genre = ""; drawDiscover(); });
$("pickGenre").addEventListener("change", () => { disc.genre = $("pickGenre").value; drawDiscover(); });
$("more").addEventListener("click", () => { disc.skip = disc.metas.length; drawDiscover(true); });

// ---- calendar: the dated episodes, from a week ago on, of the series in the library
async function drawCalendar() {
  const box = $("calendarList"), t = now(), from = Date.now() - WEEK, items = []; box.replaceChildren(el("p", "quiet", "Reading"));
  const series = stateRecord(st).library.map((id) => remembered[id]).filter((m) => m && m.type !== "movie");
  await Promise.all(series.map(async (m) => { for (const i of M.asks("meta", m.type, m.id, values)) { const got = await addons.ask(L[i], "meta", m.type, m.id), videos = got?.record?.meta?.videos; if (!Array.isArray(videos)) continue; for (const v of videos) { const d = Date.parse(v.released ?? v.firstAired ?? ""); if (d >= from) items.push({ m, v, d }); } break; } }));
  items.sort((a, b) => a.d - b.d); box.replaceChildren(); let day = "", list = null;
  for (const x of items.slice(0, 120)) {
    const date = new Date(x.d).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    if (date !== day) { day = date; const part = el("section", "day" + (x.d < Date.now() ? " past" : "")); list = el("div", "dates"); part.append(el("h2", "", date), list); box.append(part); }
    const b = el("button", "date"); b.type = "button"; b.append(el("span", "name", x.m.name), el("span", "what", `${x.v.season ? `Season ${x.v.season}, episode ${x.v.episode ?? x.v.number ?? ""}` : ""}${x.v.title ?? x.v.name ? ` · ${x.v.title ?? x.v.name}` : ""}`));
    b.addEventListener("click", () => openTitle(x.m)); list.append(b);
  }
  if (!items.length) box.append(el("p", "quiet", series.length ? "No series in your library has an episode dated from the last week on." : "Add a series to your library and its dated episodes are listed here."));
  lab.calendar = { series: series.length, episodes: items.length, ms: Math.round(now() - t) };
}

// ---- another device: library, watch state and add-on list as one file named by the address of its content
$("carryOut").addEventListener("click", async () => {
  const record = { profile: "hologram/video-carry/1", addons: (await addons.installed()).map((a) => a.url), state: stateRecord(st), titles: remembered }, address = store.addressOf(record);
  const a = el("a"), url = URL.createObjectURL(new Blob([JSON.stringify({ address, record })], { type: "application/json" })); a.href = url; a.download = `hologram-video-${address.slice(7, 19)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  lab.carried = { address, addons: record.addons.length, library: record.state.library.length, watches: record.state.watches.length }; $("carrySaid").textContent = `Saved as ${address.slice(0, 19)}: ${record.addons.length} add-ons, ${record.state.library.length} in the library, ${record.state.watches.length} watch places.`;
});
$("carryIn").addEventListener("click", () => $("carryFile").click());
$("carryFile").addEventListener("change", async () => { const file = $("carryFile").files[0]; $("carryFile").value = ""; if (file) $("carrySaid").textContent = await carryIn(await file.text()); });
async function carryIn(text) {
  let file; try { file = JSON.parse(text); } catch { return "Not loaded: the file is not JSON."; }
  const r = file?.record; if (r?.profile !== "hologram/video-carry/1" || r.state?.profile !== "hologram/video-state/1") return "Not loaded: this is not a Video file.";
  if (store.addressOf(r) !== file.address) return "Not loaded: the content does not match the address the file names.";
  let added = 0; for (const u of Array.isArray(r.addons) ? r.addons : []) if (!L.some((a) => a.url === u)) try { await addons.install(u); added++; } catch {}
  st = stateValue(r.state); remembered = { ...(r.titles ?? {}), ...remembered }; await store.keepNamed("state", stateRecord(st)); await store.keepNamed("titles", { profile: "hologram/video-titles/1", titles: remembered });
  lab.carriedIn = { address: file.address, added }; await changed(""); return `Loaded ${file.address.slice(0, 19)}: ${added} add-ons added, ${r.state.library.length} in the library, ${r.state.watches.length} watch places. The watch state on this device was replaced.`;
}
lab.carryIn = carryIn;

// ---- a title
const heightOf = (s) => { const text = `${s.name ?? ""} ${s.title ?? ""} ${s.description ?? ""}`; return Number(s.behaviorHints?.hologram?.height) || Number(/\b(2160|1440|1080|720|480|360|240)p\b/i.exec(text)?.[1] ?? 0) || (/\b4k\b/i.test(text) ? 2160 : 0); };
function sortOut(s, base, from) {
  const label = String(s.name ?? from).replace(/\s+/g, " ").slice(0, 60), note = String(s.description ?? s.title ?? "").replace(/\s+/g, " ").slice(0, 140), height = heightOf(s);
  const abs = (u) => { try { return addons.secureUrl(new URL(u, base).href); } catch { return null; } };
  if (typeof s.url === "string") { const url = abs(s.url), ready = url && s.behaviorHints?.notWebReady !== true && !s.behaviorHints?.proxyHeaders ? 1 : 0; return { raw: s, from, base, kind: 0, ready, url, height, bytes: Number(s.behaviorHints?.hologram?.bytes) || Number(s.behaviorHints?.videoSize) || 0, seconds: Number(s.behaviorHints?.hologram?.seconds) || 0, label, note: note || (url ? new URL(url).host : ""), held: url && store.named(`film:${url}`) ? 1 : 0, why: ready ? "" : "Not in a form a browser plays." }; }
  if (typeof s.ytId === "string") return { raw: s, from, kind: 1, ready: 1, ytId: s.ytId, height: 0, label: label || "YouTube", note: note || "Plays in YouTube's own player", held: 0 };
  if (typeof s.externalUrl === "string") { const url = abs(s.externalUrl); return { raw: s, from, kind: 2, ready: 0, url, height: 0, label: url ? `Open on ${new URL(url).host}` : label, note: note || "Opens in a new tab", held: 0 }; }
  return { raw: s, from, kind: 3, ready: 0, height, label, note, held: 0, why: s.infoHash ? "A torrent. A page cannot reach torrent peers, so it is not offered here." : "A form a page cannot open." };
}
const trailerOf = (m) => { const id = m?.trailerStreams?.find((t) => typeof t.ytId === "string")?.ytId ?? m?.trailers?.find((t) => typeof t.source === "string")?.source ?? null; return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null; };
const watchOf = (videoId) => stateRecord(st).watches.find((w) => w.video === videoId) ?? null;
const phaseOf = (videoId) => { const w = watchOf(videoId); return w ? M.stage(w.position, w.length) : 0; };
let detailRenderer = null;
function drawTitle() {
  const p = page; if (!p) return;
  const m = p.full ?? p.preview, inSeason = p.videos.filter((v) => p.season === null || v.season === p.season);
  p.shown = inSeason;
  const tabs = p.seasons.length > 1 ? p.seasons.map((s) => Tab(s === 0 ? "Specials" : `Season ${s}`, s === p.season ? 1 : 0)) : [];
  const episodes = p.series ? inSeason.map((v) => Episode(`${v.episode ? `${v.episode}. ` : ""}${v.title}`, [v.released ? String(v.released).slice(0, 10) : "", v.id === p.video ? "Selected" : ""].filter(Boolean).join(" · "), phaseOf(v.id))) : [];
  const offers = p.order.map((i) => { const s = p.streams[i], level = M.rung(s.kind, s.ready, 0); return Offer(i, [s.label, s.height && !s.label.includes(String(s.height)) ? `${s.height}p` : "", s.held ? "on this device" : ""].filter(Boolean).join(" · "), level === 0 ? s.why : `${s.note}${s.from && s.kind !== 2 ? ` · ${s.from}` : ""}`, level); });
  const lib = stateRecord(st).library.includes(m.id) ? 1 : 0, about = String(m.description ?? "").slice(0, 600);
  detailRenderer ??= createRenderer($("detail"), { hosts: [], media, fragment: true, scope: "dn", onEvent });
  detailRenderer.render(M.detail(titleValue(m, 0, null, true), about, facts(m), lib, p.trailer ? 1 : 0, p.video ? phaseOf(p.video) : 0, tabs, episodes, offers, p.waiting));
}
async function openTitle(preview, then = null) {
  const t = now(), p = (page = { preview, full: null, series: false, seasons: [], season: null, videos: [], video: null, streams: [], order: [], captions: [], waiting: "Reading", trailer: trailerOf(preview), mine: ++pageTurn });
  st = M.turn(st, 20, 0, preview.id); if (way !== "title") back = way; go("title"); drawTitle(); wantPicture(preview, drawTitle, true);
  soon(() => lab.titleMs.push(Math.round(now() - t)));
  say(13, 1);
  const apply = (meta) => {
    if (page !== p || !meta || typeof meta !== "object") return;
    p.full = { ...preview, ...meta, id: preview.id, type: preview.type }; p.trailer = trailerOf(meta) ?? p.trailer; wantPicture(p.full, drawTitle, true);
    const list = (Array.isArray(meta.videos) ? meta.videos : []).filter((v) => v && typeof v.id === "string").map((v) => ({ id: v.id, title: String(v.title ?? v.name ?? v.id), season: Number(v.season ?? 0) || 0, episode: Number(v.episode ?? v.number ?? 0) || 0, released: v.released ?? v.firstAired ?? "", streams: Array.isArray(v.streams) ? v.streams : [], overview: v.overview ?? v.description ?? "" }));
    list.sort((a, b) => a.season - b.season || a.episode - b.episode);
    p.series = list.length > 1 || (list.length === 1 && preview.type === "series");
    p.videos = p.series ? list : [{ id: meta.behaviorHints?.defaultVideoId ?? list[0]?.id ?? preview.id, title: preview.name, season: 0, episode: 0, streams: list[0]?.streams ?? [] }];
    p.seasons = p.series ? [...new Set(list.map((v) => v.season))].sort((a, b) => (a === 0) - (b === 0) || a - b) : [];
    p.season = p.series ? p.seasons[0] ?? null : null;
  };
  let got = null;
  for (const i of M.asks("meta", preview.type, preview.id, values)) { got = await addons.ask(L[i], "meta", preview.type, preview.id, null, (fresh) => { if (page !== p) return; apply(fresh.meta); if (!p.series && p.videos[0]) chooseVideo(p, p.videos[0].id); else drawTitle(); }); if (page !== p) return; if (got?.record?.meta) { p.metaFrom = { base: addons.resourceUrl(L[i], "meta", preview.type, preview.id), name: L[i].manifest.name }; break; } got = null; }
  lab.lastMeta = got ? { from: got.from, address: got.address, ms: Math.round(now() - t) } : { from: "none", ms: Math.round(now() - t) };
  apply(got?.record?.meta ?? preview);
  if (p.series) { p.waiting = "Choose an episode."; drawTitle(); } else await chooseVideo(p, p.videos[0].id);
  if (then && page === p) then(p);
}
async function chooseVideo(p, videoId) {
  const t = now(), type = p.preview.type, v = p.videos.find((x) => x.id === videoId); p.video = videoId; p.streams = []; p.order = []; p.captions = []; p.waiting = "Asking the add-ons"; drawTitle();
  const from = M.asks("stream", type, videoId, values), subs = M.asks("subtitles", type, videoId, values);
  const [streams, captions] = await Promise.all([
    Promise.all(from.map((i) => addons.ask(L[i], "stream", type, videoId).then((a) => (a?.record?.streams ?? []).map((s) => sortOut(s, addons.resourceUrl(L[i], "stream", type, videoId), L[i].manifest.name))).catch(() => []))),
    Promise.all(subs.map((i) => addons.ask(L[i], "subtitles", type, videoId).then((a) => (a?.record?.subtitles ?? []).map((s) => ({ ...s, base: addons.resourceUrl(L[i], "subtitles", type, videoId) }))).catch(() => []))),
  ]);
  if (page !== p || p.video !== videoId) return;
  p.streams = [...(v?.streams ?? []).map((s) => sortOut(s, p.metaFrom?.base ?? location.href, p.metaFrom?.name ?? "the title's own list")), ...streams.flat()];
  p.captions = captions.flat().map((s) => { try { return { label: s.label ?? s.lang, lang: s.lang, url: addons.secureUrl(new URL(s.url, s.base).href), address: store.named(`cap:${s.id ?? s.url}`), keep: (a) => store.name(`cap:${s.id ?? s.url}`, a) }; } catch { return null; } }).filter((c) => c?.url);
  order(p);
  p.waiting = p.streams.length ? "" : p.trailer ? "No installed add-on offers a stream for this title. Its trailer plays through YouTube." : "No installed add-on offers a stream for this title.";
  lab.lastStreams = { asked: from.length, streams: p.streams.length, captions: p.captions.length, order: p.order, ms: Math.round(now() - t) };
  drawTitle();
}

// The order streams are offered in. The model's `reach` names the tallest rendition this screen shows and this link
// carries (a rendition's need is its bytes divided by its seconds; the link's rate is what the player last measured,
// 0 when nothing was measured yet); `ranked` then orders the streams for that height.
const RATE = "hologram.video.rate";
function order(p) {
  const px = Math.round(screen.height * (devicePixelRatio || 1)), rate = Number(localStorage.getItem(RATE)) || 0;
  const steps = p.streams.filter((s) => s.kind === 0 && s.ready && s.height && s.bytes && s.seconds).map((s) => Step(s.height, Math.ceil(s.bytes / s.seconds)));
  p.bound = steps.length ? M.reach(steps, px, rate) : px;
  p.order = M.ranked(p.streams.map((s, i) => Stream(i, s.kind, s.ready, s.height, s.held)), p.bound, 0);
  lab.lastOrder = { screen: px, rate, bound: p.bound, heights: p.order.map((i) => p.streams[i].height) };
}

// ---- playing
const playerEl = $("player");
const player = createPlayer(playerEl, {
  wanted: (playhead, fed, count, ahead) => M.wanted(playhead, fed, count, ahead),
  onTime(item, seconds, length) {
    if (!item.video) return;
    if (Math.round(length) !== item.sentLength && length > 0) { item.sentLength = Math.round(length); st = M.turn(st, 21, item.sentLength, item.video); }
    st = M.turn(st, 22, Math.round(seconds), ""); saveState();
  },
  onRate(rate) { try { localStorage.setItem(RATE, String(rate)); } catch {} },
  // The film ran dry: the link carries less than this rendition needs. The model is asked again with the measured rate,
  // and if it now puts another stream first, that one is opened where this one stopped.
  onStarve(item) { const p = page; if (!p || p.video !== item.video) return; const was = p.order[0]; order(p); const next = p.order.find((i) => M.rung(p.streams[i].kind, p.streams[i].ready, 0) > 1); if (next != null && p.streams[next].url !== item.url && p.streams[next].height < (item.height || Infinity)) { lab.stepped = { from: item.height, to: p.streams[next].height, rate: Number(localStorage.getItem(RATE)) }; playStream(p, p.streams[next], performance.now()); } },
  onClose() { playerEl.hidden = true; document.body.classList.remove("playing"); st = M.turn(st, 4, 0, ""); saveState(); if (page) drawTitle(); drawContinue(); },
});
lab.player = player; lab.forget = store.forgetAll; lab.state = () => stateRecord(st); lab.page = () => page;
function playStream(p, s, pressAt) {
  const m = p.full ?? p.preview, v = p.videos.find((x) => x.id === p.video);
  if (s.kind === 2) { if (s.url) window.open(s.url, "_blank", "noopener,noreferrer"); return; }
  remember(m);
  const w = watchOf(p.video), seconds = Number(s.raw.behaviorHints?.hologram?.seconds) || w?.length || 0;
  st = M.turn(st, 20, 0, m.id); st = M.turn(st, 21, Math.round(seconds), p.video);
  const at = w ? M.resume(w.position, w.length) : 0;
  playerEl.hidden = false; document.body.classList.add("playing"); playerEl.focus();
  player.open({ title: p.series && v ? `${m.name} · ${v.title}` : m.name, note: s.kind === 1 ? "YouTube's own player" : `${s.label}${s.height && !s.label.includes(String(s.height)) ? ` · ${s.height}p` : ""}`, kind: s.kind === 1 ? "frame" : s.webm ?? /\.webm(\?|$)/i.test(s.url) ? "pieces" : "plain", url: s.url, ytId: s.ytId, at, seconds, bytes: Number(s.raw.behaviorHints?.hologram?.bytes) || Number(s.raw.behaviorHints?.videoSize) || 0, captions: [...(Array.isArray(s.raw.subtitles) ? s.raw.subtitles.map((c) => ({ label: c.label ?? c.lang, lang: c.lang, url: (() => { try { return addons.secureUrl(new URL(c.url, s.base ?? location.href).href); } catch { return null; } })() })).filter((c) => c.url) : []), ...p.captions], height: s.height, video: s.kind === 1 ? null : p.video, sentLength: Math.round(seconds), pressAt });
  say(13, 1);
}
function playTrailer(p, pressAt) {
  const m = p.full ?? p.preview; playerEl.hidden = false; document.body.classList.add("playing"); playerEl.focus();
  player.open({ title: `${m.name} · Trailer`, note: "YouTube's own player", kind: "frame", ytId: p.trailer, pressAt, video: null });
}

// ---- add-ons
let addonRenderer = null;
function drawAddons(said) {
  addonRenderer ??= createRenderer($("addonList"), { hosts: [], media, fragment: true, scope: "an", onEvent });
  addonRenderer.render(M.addons(L.map((a) => Shown(`${a.manifest.name} ${a.manifest.version}`, `${String(a.manifest.description ?? "").slice(0, 160)} · ${a.needs.map((n) => n.name).join(", ")} · ${new URL(a.url).host}${a.manifest.behaviorHints?.adult ? " · adult" : ""}${a.manifest.behaviorHints?.p2p ? " · offers torrents, which a page cannot play" : ""}`)), said));
  $("kept").textContent = `Each manifest is kept on this device under the BLAKE3 address of its text. ${L.map((a) => `${a.manifest.name}: ${a.address.slice(0, 19)}`).join(" · ")}`;
}
async function changed(said) { await loadAddons(); drawAddons(said); leadMeta = null; await home(); }

// ---- every event a tree can send
async function onEvent(event, argument, text) {
  const t = now(), p = page;
  if (event === 11) { const m = itemAt(argument); if (!m) return; const r = rows[Math.floor((argument - 1) / SLOT)]; if (r === continueRow) { const w = r.watch[(argument - 1) % SLOT]; return openTitle(m, async (q) => { if (q.series) { const v = q.videos.find((x) => x.id === w.video); if (v) { q.season = v.season; await chooseVideo(q, v.id); } } const first = q.order.find((i) => M.rung(q.streams[i].kind, q.streams[i].ready, 0) > 1); if (first != null) playStream(q, q.streams[first], t); }); } return openTitle(m); }
  if (event === 46 && leadMeta) return openTitle(leadMeta, (q) => { const first = q.order.find((i) => M.rung(q.streams[i].kind, q.streams[i].ready, 0) > 1); if (first != null) playStream(q, q.streams[first], t); else if (q.trailer) playTrailer(q, t); });
  if (event === 47 && leadMeta) return openTitle(leadMeta);
  if (event === 53) { let url = ""; try { url = JSON.parse(text)[0]?.[1] ?? ""; } catch {} drawAddons("Reading the manifest"); try { const got = await addons.install(url); lab.lastInstall = { name: got.manifest.name, address: got.address, ms: Math.round(now() - t) }; await changed(`Installed ${got.manifest.name}. Its manifest is kept as ${got.address.slice(0, 19)}.`); } catch (e) { drawAddons(`Not installed: ${String(e.message ?? e)}.`); } return; }
  if (event === 50 && L[argument - 1]) { const a = L[argument - 1]; await addons.remove(a.url); return changed(`Removed ${a.manifest.name}.`); }
  if ((event === 51 || event === 52) && L[argument - 1]) { await addons.move(L[argument - 1].url, event === 51 ? -1 : 1); return changed("Order changed. Add-ons are asked in this order."); }
  if (!p) return;
  const m = p.full ?? p.preview;
  if (event === 40) { const s = p.streams[argument - 1]; if (s) playStream(p, s, t); }
  else if (event === 41) { p.season = p.seasons[argument - 1] ?? p.season; drawTitle(); }
  else if (event === 42) { const v = p.shown[argument - 1]; if (v) await chooseVideo(p, v.id); $("detail").querySelector(".part:last-of-type")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  else if (event === 43) { const has = stateRecord(st).library.includes(m.id); remember(m); st = M.turn(st, has ? 26 : 25, 0, m.id); saveState(); drawTitle(); }
  else if (event === 44 && p.video) { remember(m); st = M.turn(st, phaseOf(p.video) === 2 ? 24 : 23, 0, p.video); saveState(); drawTitle(); }
  else if (event === 45 && p.trailer) playTrailer(p, t);
}

// ---- the frame channel and the states a frame may ask for
const closeAll = () => { if (!playerEl.hidden) { player.close(); playerEl.hidden = true; document.body.classList.remove("playing"); st = M.turn(st, 4, 0, ""); saveState(); } };
$("done").hidden = !framed; $("done").addEventListener("click", () => { closeAll(); say(13, 0); });
addEventListener("message", (e) => { if (e.origin !== location.origin || e.source !== parent) return; const d = e.data; if (d && d.hologram === 1 && d.event === 4) { closeAll(); say(13, 0); } });
addEventListener("keydown", (e) => { if (e.key !== "Escape") return; if (!playerEl.hidden) { closeAll(); if (page) drawTitle(); drawContinue(); } else if (way === "title") $("up").click(); else if (framed) say(13, 0); });
let shelf = null;
const readShelf = async () => (shelf ??= await (await fetch(new URL("./shelf.json", import.meta.url), { credentials: "omit" })).json());
async function shelfPictures(list) { await Promise.all(list.map(async (v) => { if (!store.isAddress(v.picture) || (await store.getPiece(v.picture))) return; const bytes = new Uint8Array(await (await fetch(new URL(`./kappa/${v.picture.slice(7)}.wasm`, import.meta.url), { credentials: "omit" })).arrayBuffer()); if (kappa(bytes) === v.picture) await store.putPiece(bytes, { type: "image/jpeg", address: v.picture }); })); }
async function card() {
  const t = now(), from = (await store.recordNamed("shelf")) ? "device" : "network", s = (await store.recordNamed("shelf")) ?? (await readShelf()); if (from === "network") { await shelfPictures(s.videos.slice(0, 3)); await store.keepNamed("shelf", s); }
  const mount = $("card"); mount.hidden = false; document.body.classList.add("card-only");
  const r = createRenderer(mount, { hosts: [], media, fragment: true, scope: "cn", onEvent: (e, n) => { location.hash = `#open=${s.videos[n - 1].address}`; } });
  r.render(M.card(s.videos.map((v) => Title({ id: v.id, type: v.type, name: v.title, note: v.about, poster: v.picture ?? "", seen: 0 }))));
  await new Promise((yes) => { const check = () => (mount.querySelectorAll(".media.in").length >= Math.min(3, s.videos.filter((v) => v.picture).length) || now() - t > 4000 ? yes() : setTimeout(check, 4)); check(); });
  lab.card = { from, ms: Math.round(now() - t), sinceStart: Math.round(now()), pictures: mount.querySelectorAll(".media.in").length };
}
async function route() {
  const h = location.hash;
  if (h === "#card") return card();
  document.body.classList.remove("card-only"); $("card").hidden = true;
  const open = /^#open=(blake3:[0-9a-f]{64})$/.exec(h);
  if (open) { const s = await readShelf().catch(() => null), v = s?.videos?.find((x) => x.address === open[1]); if (v) return openTitle({ id: v.id, type: v.type, name: v.title, ...(remembered[v.id] ?? {}) }); }
  if (h === "#shelf" || open) { closeAll(); page = null; go("home"); drawContinue(); say(13, 1); }
}
addEventListener("hashchange", route);

await loadAddons(); mark("addons");
if (location.hash === "#card") await card();
else { const first = home(); await route(); await first; }
lab.ready = Math.round(now());
addons.refreshManifests().then((n) => { lab.manifestsChanged = n; if (n) changed(""); });
