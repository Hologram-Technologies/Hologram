// catalog.html: search, browse and run any open source app from GitHub. The questions go from this page straight to
// GitHub's repository search (catalog-view.mjs holds their shape); each answer is kept for an hour in this origin's
// Cache storage, and when GitHub's limit is used up a kept answer of any age is shown and marked. A press opens the
// repository in the shell's own project page (project.html?github=owner/repo), in a frame over this one: that page
// imports the files, holds each to its git id, and runs them. Nothing GitHub sends is used as markup.
import { SHELVES, MOST, addressOf, wordsQuery, questionOf, coverOf, runOf, zonesOf, countOf, rowsOf, slimOf } from "./catalog-view.mjs";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const KEPT = "hologram.catalog/1", FRESH = 3600000, OPENED = "hologram.catalog.opened/1";
const stat = ((window.lab ??= {}).catalog = { asks: [], opens: [], shown: 0, firstShownMs: null }), t0 = performance.now();
const params = new URLSearchParams(location.search);
// The frame says the theme in the address for the first paint (&theme=, &ground=<card colour>) and again by message
// on each change: { hologramFrame: 1, type: "theme", theme, tones: { card, line, … } } from this page's own origin.
// Light is light; dark and immersive are both drawn dark here. A colour is taken only when it is #rrggbb.
const HEX = /^#[0-9a-f]{6}$/i, root = document.documentElement;
const themed = (theme, tones) => { root.dataset.theme = theme === "light" ? "light" : "dark"; for (const [name, to] of [["card", "--card"], ["line", "--line"]]) { if (HEX.test(tones?.[name] ?? "")) root.style.setProperty(to, tones[name]); else root.style.removeProperty(to); } };
themed(params.get("theme"), { card: params.has("ground") ? `#${params.get("ground").replace(/^#/, "")}` : "" });
addEventListener("message", (event) => { const d = event.data; if (event.origin === location.origin && event.source === parent && parent !== window && d?.hologramFrame === 1 && d.type === "theme") themed(d.theme, d.tones); });

/** One page of answers: { found, total, rows, kept } where kept is "", "fresh" or "old". */
async function ask(question) {
  const at = questionOf(question), shelf = await caches.open(KEPT).catch(() => null), had = shelf && (await shelf.match(at).catch(() => null));
  const age = had ? Date.now() - Number(had.headers.get("x-kept") ?? 0) : Infinity;
  if (had && age < FRESH) return { ...rowsOf(await had.json()), kept: "fresh" };
  let answer;
  try { answer = await fetch(at, { headers: { accept: "application/vnd.github+json" }, credentials: "omit", referrerPolicy: "no-referrer" }); }
  catch { if (had) return { ...rowsOf(await had.json()), kept: "old" }; throw new Error("GitHub could not be reached."); }
  if (!answer.ok) { if (had) return { ...rowsOf(await had.json()), kept: "old" }; throw new Error(answer.status === 403 || answer.status === 429 ? "GitHub's search limit for this network address is used up for a minute." : `GitHub answered ${answer.status}.`); }
  const slim = slimOf(await answer.json());
  if (shelf) await shelf.put(at, new Response(JSON.stringify(slim), { headers: { "content-type": "application/json", "x-kept": String(Date.now()) } })).catch(() => {});
  return { ...rowsOf(slim), kept: "" };
}
const opened = () => { try { const v = JSON.parse(localStorage.getItem(OPENED) ?? "[]"); return Array.isArray(v) ? v.filter((a) => addressOf(a) === a).slice(0, 200) : []; } catch { return []; } };
const remember = (address) => { try { localStorage.setItem(OPENED, JSON.stringify([address, ...opened().filter((a) => a !== address)].slice(0, 200))); } catch { /* no storage: not remembered */ } };

const page = el("section", "gc"); page.setAttribute("aria-label", "GitHub");
const head = el("header", "gc-head"), field = el("input", "gc-field"), sort = el("select", "gc-sort"), chips = el("nav", "gc-chips"), note = el("p", "gc-note"), grid = el("div", "gc-grid"), more = el("button", "gc-more", "Show more");
field.type = "search"; field.placeholder = "Search GitHub, or paste owner/repo"; field.setAttribute("aria-label", "Search GitHub"); field.autocomplete = "off"; field.spellcheck = false;
sort.setAttribute("aria-label", "Order"); for (const [v, t] of [["stars", "Most stars"], ["updated", "Recently updated"]]) { const o = el("option", null, t); o.value = v; sort.append(o); }
chips.setAttribute("aria-label", "Shelves"); note.setAttribute("role", "status"); grid.setAttribute("aria-label", "Repositories"); more.type = "button"; more.hidden = true;
head.append(el("h1", "gc-title", "GitHub"), el("p", "gc-by", "Any open source app. Press to run."), field, sort); page.append(head, chips, note, grid, more);
document.getElementById("root").append(page);

// The running app: the shell's project page for that repository, in a frame of this origin over the catalogue.
const stage = el("div", "gc-stage"), bar = el("div", "gc-bar"), name = el("span", "gc-name"), close = el("button", "gc-close", "Close"), app = el("iframe", "gc-app");
stage.hidden = true; stage.setAttribute("role", "dialog"); stage.setAttribute("aria-modal", "true"); close.type = "button"; app.title = "App"; app.referrerPolicy = "no-referrer";
bar.append(name, close); stage.append(bar, app); document.body.append(stage);
let back = null;
const shut = () => { if (stage.hidden) return; stage.hidden = true; app.src = "about:blank"; (back ?? field).focus(); };
function open(address, from) {
  const at = runOf(address, zonesOf(params.get("zones"))); if (!at) { note.textContent = `${String(address).slice(0, 80)} is not a repository address.`; return false; }
  back = from ?? null; name.textContent = address; app.src = at; stage.hidden = false; remember(address); from?.classList.add("is-held"); stat.opens.push({ address, at, ms: Math.round(performance.now() - t0) }); close.focus(); return true;
}
close.addEventListener("click", shut);
addEventListener("keydown", (e) => { if (e.key === "Escape") shut(); else if (e.key === "/" && document.activeElement !== field && stage.hidden) { e.preventDefault(); field.focus(); } });

function card(r, held) {
  const b = el("button", "gc-card"); b.type = "button"; b.setAttribute("aria-label", `Run ${r.address}`); if (held) b.classList.add("is-held");
  const shot = el("span", "gc-shot"), pic = document.createElement("img"), src = coverOf(r.address); pic.alt = ""; pic.loading = "lazy"; pic.decoding = "async"; pic.referrerPolicy = "no-referrer"; pic.width = 640; pic.height = 320;
  if (src) { pic.src = src; pic.addEventListener("error", () => pic.remove(), { once: true }); shot.append(pic); }
  const face = document.createElement("img"); face.className = "gc-face"; face.alt = ""; face.width = 28; face.height = 28; face.loading = "lazy"; face.referrerPolicy = "no-referrer"; if (r.avatar) face.src = r.avatar; else face.hidden = true;
  const body = el("span", "gc-body"), top = el("span", "gc-top"), meta = el("span", "gc-meta"); top.append(face, el("b", "gc-name-of", r.title), el("i", "gc-owner", r.owner));
  for (const m of [r.stars ? `${countOf(r.stars)} stars` : "", r.language, r.licence].filter(Boolean)) meta.append(el("span", null, m));
  if (held) meta.append(el("span", "gc-tag", "Opened here"));
  body.append(top, el("span", "gc-about", r.about || "No description."), meta); b.append(shot, body); b.addEventListener("click", () => open(r.address, b)); return b;
}

// One question at a time is shown: an answer that arrives after a newer question was asked is dropped.
let turn = 0, now = { q: SHELVES[0][1], page: 1 };
async function show(q, { append = false } = {}) {
  const mine = ++turn, t = performance.now(); if (append) now.page++; else { now = { q, page: 1 }; grid.setAttribute("aria-busy", "true"); note.textContent = ""; } more.hidden = true;
  let got; try { got = await ask({ q, sort: sort.value, page: now.page }); } catch (error) { if (mine === turn) { grid.removeAttribute("aria-busy"); note.textContent = String(error?.message ?? error).slice(0, 200); stat.asks.push({ q, failed: note.textContent }); } return; }
  if (mine !== turn) return; grid.removeAttribute("aria-busy");
  const held = new Set(opened()); if (!append) grid.replaceChildren(); grid.append(...got.rows.map((r) => card(r, held.has(r.address)))); stat.shown = grid.childElementCount;
  note.textContent = stat.shown ? `${stat.shown.toLocaleString("en")} of ${got.found.toLocaleString("en")} repositories${got.kept === "old" ? " · kept answer, GitHub's limit is used up for a minute" : ""}` : "Nothing found. Try other words, or paste owner/repo.";
  more.hidden = got.rows.length === 0 || stat.shown >= Math.min(got.total, MOST);
  stat.asks.push({ q, page: now.page, rows: got.rows.length, found: got.found, kept: got.kept || "asked", ms: Math.round(performance.now() - t) });
}

let chosen = null; const choose = (b) => { chosen?.removeAttribute("aria-current"); chosen = b; b?.setAttribute("aria-current", "true"); }, first = [];
for (const [label, q] of SHELVES) { const b = el("button", "gc-chip", label); b.type = "button"; b.addEventListener("click", () => { field.value = ""; choose(b); show(q); }); chips.append(b); first.push(b); }
const mine = el("button", "gc-chip", "Opened here"); mine.type = "button"; chips.append(mine);
mine.addEventListener("click", () => { field.value = ""; choose(mine); ++turn; more.hidden = true; const held = opened(); grid.replaceChildren(...held.map((a) => card({ address: a, title: a.split("/")[1], owner: a.split("/")[0], about: "Opened here before.", stars: 0, language: "", licence: "", avatar: "" }, true))); stat.shown = held.length; note.textContent = held.length ? `${held.length} opened here` : "Nothing opened here yet."; });

// Typing: a pasted address is one card and Enter runs it; other words are asked after a short pause.
let pause = 0;
field.addEventListener("input", () => {
  clearTimeout(pause); const v = field.value.trim(); if (!v) { choose(first[0]); show(SHELVES[0][1]); return; }
  choose(null); const a = v.includes("/") ? addressOf(v) : null;
  if (a) { ++turn; more.hidden = true; grid.replaceChildren(card({ address: a, title: a.split("/")[1], owner: a.split("/")[0], about: "Press Enter to run.", stars: 0, language: "", licence: "", avatar: "" }, false)); stat.shown = 1; note.textContent = ""; return; }
  pause = setTimeout(() => show(wordsQuery(v)), 260);
});
field.addEventListener("keydown", (e) => { if (e.key !== "Enter") return; const v = field.value.trim(), a = v.includes("/") ? addressOf(v) : null; if (a) open(a, grid.firstElementChild); else if (v) { clearTimeout(pause); show(wordsQuery(v)); } });
sort.addEventListener("change", () => show(now.q)); more.addEventListener("click", () => show(now.q, { append: true }));

choose(first[0]); await show(SHELVES[0][1]); stat.firstShownMs = Math.round(performance.now() - t0); document.documentElement.dataset.ready = "1";
