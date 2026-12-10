// catalog.html: search, browse and run any open source app from GitHub. The page's own words and controls (the
// search field, the orders, the shelves and their questions) are its LexLean model, catalog.lex.tex: this page reads
// that module (surface.mjs readSurface) and draws it with the one renderer every surface is drawn by
// (surface-render.mjs). It reads the model again whenever the page is shown again, and draws only what changed.
// The questions go from this page straight to GitHub's repository search (catalog-view.mjs holds their shape); each
// answer is kept for an hour in this origin's Cache storage, and when GitHub's limit is used up a kept answer of any
// age is shown and marked. A press opens the repository in the shell's own project page (project.html?github=), in a
// frame over this one: that page imports the files, holds each to its git id, and runs them. Nothing GitHub sends is
// used as markup.
import { readSurface } from "./surface.mjs";
import { renderSurface } from "./surface-render.mjs";
import { FIRST, shelvesOf, filtersOf, withFilters, below, recordOf, addressOf, wordsQuery, questionOf, runOf, shellOf, zonesOf, countOf, rowsOf, slimOf } from "./catalog-view.mjs";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const KEPT = "hologram.catalog/2", FRESH = 3600000, OPENED = "hologram.catalog.opened/1", MODEL = "./catalog.lex.tex";
const stat = ((window.lab ??= {}).catalog = { asks: [], opens: [], draws: [], shown: 0, firstShownMs: null }), t0 = performance.now();
const params = new URLSearchParams(location.search);
// The shell, where the frame around this page and the project page live: this origin, or the app's localhost when this
// page has an origin of its own (catalog-view.mjs shellOf).
const SHELL = shellOf(location.href), apart = SHELL !== location.origin;
// The frame says the theme in the address for the first paint (&theme=, &ground=<card colour>) and again by message
// on each change: { hologramFrame: 1, type: "theme", theme, tones: { card, line, … } } from this page's own origin.
// Light is light; dark and immersive are both drawn dark here. A colour is taken only when it is #rrggbb.
const HEX = /^#[0-9a-f]{6}$/i, root = document.documentElement;
const themed = (theme, tones) => { root.dataset.theme = theme === "light" ? "light" : "dark"; for (const [name, to] of [["card", "--card"], ["line", "--line"]]) { if (HEX.test(tones?.[name] ?? "")) root.style.setProperty(to, tones[name]); else root.style.removeProperty(to); } };
themed(params.get("theme"), { card: params.has("ground") ? `#${params.get("ground").replace(/^#/, "")}` : "" });
if (params.has("framed")) root.dataset.framed = "1"; // inside the window frame, whose side list already names this page
addEventListener("message", (event) => { const d = event.data; if (event.origin === SHELL && event.source === parent && parent !== window && d?.hologramFrame === 1 && d.type === "theme") themed(d.theme, d.tones); });

/** One page of answers: { found, total, rows, kept } where kept is "", "fresh" or "old". */
async function ask(question) {
  const at = question.address ? recordOf(question.address) : questionOf(question), shelf = await caches.open(KEPT).catch(() => null), had = shelf && (await shelf.match(at).catch(() => null));
  const age = had ? Date.now() - Number(had.headers.get("x-kept") ?? 0) : Infinity;
  if (had && age < FRESH) return { ...rowsOf(await had.json()), kept: "fresh" };
  let answer;
  try { answer = await fetch(at, { headers: { accept: "application/vnd.github+json" }, credentials: "omit", referrerPolicy: "no-referrer" }); }
  catch { if (had) return { ...rowsOf(await had.json()), kept: "old" }; throw new Error("GitHub could not be reached."); }
  if (!answer.ok) { if (had) return { ...rowsOf(await had.json()), kept: "old" }; throw new Error(answer.status === 403 || answer.status === 429 ? "GitHub's search limit is used up for a minute." : `GitHub answered ${answer.status}.`); }
  const body = await answer.json(), slim = slimOf(question.address ? { total_count: 1, items: [body] } : body);
  if (shelf) await shelf.put(at, new Response(JSON.stringify(slim), { headers: { "content-type": "application/json", "x-kept": String(Date.now()) } })).catch(() => {});
  return { ...rowsOf(slim), kept: "" };
}
const bare = (a) => ({ address: a, title: a.split("/")[1] ?? "", owner: a.split("/")[0], about: "", stars: null, language: "", licence: "", avatar: "" });
const opened = () => { try { const v = JSON.parse(localStorage.getItem(OPENED) ?? "[]"); return (Array.isArray(v) ? v : []).map((r) => (typeof r === "string" ? bare(r) : { ...bare(String(r?.address)), about: String(r?.about ?? "").slice(0, 220), stars: r?.stars == null ? null : Math.max(0, Math.trunc(Number(r.stars)) || 0), language: String(r?.language ?? "").slice(0, 24), licence: String(r?.licence ?? "").slice(0, 24), avatar: String(r?.avatar ?? "").startsWith("https://avatars.githubusercontent.com/") ? String(r.avatar).slice(0, 200) : "" })).filter((r) => addressOf(r.address) === r.address).slice(0, 200); } catch { return []; } };
const remember = (row) => { try { localStorage.setItem(OPENED, JSON.stringify([{ address: row.address, about: row.about, stars: row.stars, language: row.language, licence: row.licence, avatar: row.avatar }, ...opened().filter((r) => r.address !== row.address)].slice(0, 200))); } catch { /* no storage: not remembered */ } };

// The model, drawn. A draw keeps every node that stayed (surface-render.mjs), so the field keeps its words and focus.
const host = document.getElementById("root"), at = (id) => host.querySelector(`[data-surface-id="${id}"]`);
let modelText = "", shelves = [], filters = [];
function draw(text) {
  const t = performance.now(), { elements } = readSurface(text), did = renderSurface(host, elements, { onAction: act });
  modelText = text; shelves = shelvesOf(elements); filters = filtersOf(elements); stat.draws.push({ ...did, ms: Math.round((performance.now() - t) * 10) / 10 });
  at("gh-field").setAttribute("aria-label", "Search GitHub"); at("gh-filters").setAttribute("aria-label", "Filters"); at("gh-filters").setAttribute("role", "group"); at("gh-note").setAttribute("role", "status");
  at("gh-side").setAttribute("role", "navigation"); at("gh-side").setAttribute("aria-label", "Browse"); at("gh-grid").setAttribute("aria-label", "Repositories");
}
const read = async () => { const got = await fetch(MODEL, { cache: "no-cache", credentials: "omit" }); if (!got.ok) throw new Error(`the page's model answered ${got.status}`); return got.text(); };
draw(await read());
const field = at("gh-field"), note = at("gh-note"), grid = at("gh-grid"), more = at("gh-more");
more.hidden = true;
// Shown again: the model is read again, and a model that changed is drawn (one that cannot be read is left as drawn).
addEventListener("visibilitychange", async () => { if (document.hidden) return; try { const text = await read(); if (text !== modelText) draw(text); } catch { /* as drawn */ } });

// The running app: the shell's project page for that repository, in a frame over the catalogue, from the shell's origin.
const stage = el("div", "gc-stage"), bar = el("div", "gc-bar"), name = el("span", "gc-name"), close = el("button", "gc-close", "Close"), clean = el("button", "gc-clean", "Start clean"), app = el("iframe", "gc-app");
stage.hidden = true; stage.setAttribute("role", "dialog"); stage.setAttribute("aria-modal", "true"); close.type = "button"; app.title = "App"; app.referrerPolicy = "no-referrer";
const ends = el("span", "gc-ends"); clean.type = "button"; clean.title = "Open this repository in a new, empty space: what it stored before stays in the old one"; ends.append(clean, close); bar.append(name, ends); stage.append(bar, app); document.body.append(stage);
let back = null, running = "";
const shut = () => { if (stage.hidden) return; stage.hidden = true; app.src = "about:blank"; (back ?? field).focus(); };
// Inside the app's frame, on an origin of its own, a repository opens as a tab of the frame, not in this page: its storage
// and the person's session are then the shell's, not a partition under this origin. Only the name is sent, to the
// parent at the shell's exact origin; the frame checks it and opens or reuses that repository's tab.
const framed = apart && parent !== window;
function open(row, from) {
  const address = row.address;
  if (framed) {
    if (addressOf(address) !== address) { note.textContent = `${String(address).slice(0, 80)} is not a repository address.`; return false; }
    parent.postMessage({ hologramFrame: 1, type: "repo", repo: address }, SHELL); remember(row); from?.classList.add("is-held"); stat.opens.push({ address, posted: true }); return true;
  }
  const to = runOf(address, zonesOf(params.get("zones")), apart ? SHELL : null); if (!to) { note.textContent = `${String(address).slice(0, 80)} is not a repository address.`; return false; }
  back = from ?? null; name.textContent = address; app.src = to; running = to; stage.hidden = false; remember(row); from?.classList.add("is-held"); stat.opens.push({ address, at: to, ms: Math.round(performance.now() - t0) }); close.focus(); return true;
}
close.addEventListener("click", shut);
// "Start clean": the next space for this repository and this person is a new one (space-source.mjs), and the app opens in it.
// The count is kept by the project page, on the shell's origin where the person's session is: it is asked once with clean=1.
clean.addEventListener("click", () => { if (!addressOf(name.textContent) || !running) return; app.src = "about:blank"; requestAnimationFrame(() => { app.src = `${running}&clean=1`; }); stat.cleans = (stat.cleans ?? 0) + 1; });
addEventListener("keydown", (e) => { if (e.key === "Escape") shut(); else if (e.key === "/" && document.activeElement !== field && stage.hidden) { e.preventDefault(); field.focus(); } });

function card(r, held) {
  const b = el("button", "gc-card"); b.type = "button"; b.setAttribute("aria-label", `Run ${r.address}`); if (held) b.classList.add("is-held");
  const face = document.createElement("img"); face.className = "gc-face"; face.alt = ""; face.width = 34; face.height = 34; face.loading = "lazy"; face.referrerPolicy = "no-referrer"; if (r.avatar) face.src = r.avatar; else face.hidden = true;
  const body = el("span", "gc-body"), top = el("span", "gc-top"), meta = el("span", "gc-meta"); top.append(face, el("b", "gc-name-of", r.title), el("i", "gc-owner", r.owner));
  for (const m of [r.stars !== null ? `★ ${countOf(r.stars)}` : "", r.licence].filter(Boolean)) meta.append(el("span", null, m));
  body.append(el("span", "gc-kind", r.language || "Repository"), top, el("span", "gc-about", r.about), meta); b.append(body); b.addEventListener("click", () => open(r, b)); return b;
}

// One question at a time is shown: an answer that arrives after a newer question was asked is dropped. Every question
// is ranked by stars. GitHub gives the first 1000 answers of a question; past them the same question is asked again
// for repositories with at most the last star count shown (catalog-view.mjs below), so "More" goes on to the end.
let turn = 0, now = { q: FIRST, asked: FIRST, page: 1, seen: new Set(), least: 0, found: 0, total: 0 };
const on = new Map(); // filter key -> [button id, "key:value"]
// "Runs here" (the model's button whose action is "only pages"), on from the start: only repositories GitHub publishes a
// page for are shown, since those hold a site that can be served as it is. Asked of each answer on this device; a
// page of answers that leaves fewer than 12 cards is followed by the next, three at most.
let onlyPages = true, extra = 0;
// Whether a repository runs as it is: its default branch holds an index.html at the root and no package.json, so its
// files can be served with nothing built. Asked of raw.githubusercontent.com (two HEAD requests a repository, none
// counted against GitHub's API limits), and remembered on this device.
const RUNS = "hologram.catalog.runs/1", RAW = "https://raw.githubusercontent.com";
const runs = new Map(Object.entries((() => { try { return JSON.parse(localStorage.getItem(RUNS)) ?? {}; } catch { return {}; } })()));
const has = (address, file) => fetch(`${RAW}/${address}/HEAD/${file}`, { method: "HEAD", signal: AbortSignal.timeout(6000) }).then((r) => r.ok);
// A shelf under "Runs here" is asked for HTML repositories unless a language is chosen: measured on the first 30 of each
// shelf, 0 to 4 held a ready page without it. Typed words are never narrowed.
const narrow = (q) => onlyPages && !q.includes(" in:name") && ![...on.values()].some(([, f]) => f.startsWith("language:"));
async function kept(rows) {
  if (!onlyPages) return rows;
  const asked = rows.filter((r) => !runs.has(r.address));
  await Promise.all(asked.map(async (r) => { try { runs.set(r.address, (await has(r.address, "index.html")) && !(await has(r.address, "package.json")) ? 1 : 0); } catch { /* not known: asked again next time */ } }));
  if (asked.length) try { localStorage.setItem(RUNS, JSON.stringify(Object.fromEntries([...runs].slice(-4000)))); } catch { /* storage full or refused */ }
  return rows.filter((r) => runs.get(r.address) === 1);
}
at("gh-runs")?.setAttribute("aria-pressed", "true");
async function show(q, { append = false } = {}) {
  const mine = ++turn, t = performance.now(); more.hidden = true;
  if (!append) { now = { q, asked: withFilters(q, [...[...on.values()].map(([, f]) => f), ...(narrow(q) ? ["language:HTML"] : [])]), page: 1, seen: new Set(), least: 0, found: 0, total: 0 }; grid.removeAttribute("data-home"); grid.setAttribute("aria-busy", "true"); note.textContent = ""; }
  else if (now.page >= 34 || now.page * 30 >= now.total) { now.asked = below(now.asked, now.least); now.page = 1; } else now.page++;
  let got; try { got = await ask({ q: now.asked, page: now.page }); } catch (error) { if (mine === turn) { grid.removeAttribute("aria-busy"); if (!append) { grid.replaceChildren(); stat.shown = 0; } note.textContent = String(error?.message ?? error).slice(0, 200); more.hidden = !append; stat.asks.push({ q: now.asked, failed: note.textContent }); } return; }
  if (mine !== turn) return;
  const can = await kept(got.rows); if (mine !== turn) return; grid.removeAttribute("aria-busy");
  const held = new Set(opened().map((r) => r.address)), fresh = can.filter((r) => !now.seen.has(r.address)); if (!append) extra = 0; for (const r of fresh) now.seen.add(r.address);
  if (!append) { grid.replaceChildren(); now.found = got.found; } now.total = got.total; if (got.rows.length) now.least = got.rows[got.rows.length - 1].stars;
  grid.append(...fresh.map((r) => card(r, held.has(r.address)))); stat.shown = grid.childElementCount;
  const moreThere = got.rows.length > 0 && now.seen.size < now.found && (now.page * 30 < now.total || now.total >= 1000);
  note.textContent = got.kept === "old" ? "Kept answer: GitHub's search limit is used up for a minute." : !stat.shown && !moreThere ? "Nothing found." : onlyPages ? "" : now.found.toLocaleString("en");
  more.hidden = !moreThere;
  if (onlyPages && moreThere && stat.shown < 12 && extra < 2 && got.kept !== "old") { extra += 1; stat.asks.push({ q: now.asked, page: now.page, rows: got.rows.length, fresh: fresh.length, found: got.found, kept: got.kept || "asked", ms: Math.round(performance.now() - t) }); return show(now.q, { append: true }); }
  stat.asks.push({ q: now.asked, page: now.page, rows: got.rows.length, fresh: fresh.length, found: got.found, kept: got.kept || "asked", ms: Math.round(performance.now() - t) });
}

let chosen = null;
const choose = (id) => { if (chosen) at(chosen)?.removeAttribute("aria-current"); chosen = id; if (id) at(id)?.setAttribute("aria-current", "true"); };
const shelf = (id, q) => { field.value = ""; choose(id); return show(q); };
// The first view ("home"): a section for each of the first four shelves of the model, under the shelf's own name, with
// the four most starred of its first page of answers and a "View all" that opens the shelf. One question a section.
const SECTIONS = 4, EACH = 4;
async function home() {
  const mine = ++turn; field.value = ""; choose("gh-home"); more.hidden = true; note.textContent = ""; grid.setAttribute("data-home", "1"); grid.setAttribute("aria-busy", "true");
  const held = new Set(opened().map((r) => r.address)), parts = [];
  await Promise.all(shelves.slice(0, SECTIONS).map(async ([id, q], i) => {
    const t = performance.now(), asked = withFilters(q, [...[...on.values()].map(([, f]) => f), ...(narrow(q) ? ["language:HTML"] : [])]);
    try { const got = await ask({ q: asked, page: 1 }), can = (await kept(got.rows)).slice(0, EACH); parts[i] = { id, q, can }; stat.asks.push({ q: asked, page: 1, rows: got.rows.length, fresh: can.length, found: got.found, kept: got.kept || "asked", ms: Math.round(performance.now() - t) }); }
    catch (error) { parts[i] = { id, q, can: [] }; stat.asks.push({ q: asked, failed: String(error?.message ?? error).slice(0, 200) }); }
  }));
  if (mine !== turn) return; grid.removeAttribute("aria-busy");
  grid.replaceChildren(...parts.filter((p) => p.can.length).map(({ id, q, can }) => {
    const part = el("section", "gc-part"), head = el("header", "gc-part-head"), all = el("button", "gc-all", "View all"), row = el("div", "gc-row");
    all.type = "button"; all.addEventListener("click", () => shelf(id, q)); head.append(el("h2", null, at(id)?.textContent ?? ""), all); row.append(...can.map((r) => card(r, held.has(r.address)))); part.append(head, row); return part;
  }));
  stat.shown = grid.querySelectorAll(".gc-card").length; if (!stat.shown) note.textContent = "Nothing to show: GitHub's search limit may be used up for a minute.";
}
const again = () => (chosen === "gh-home" ? home() : chosen === "gh-opened" ? shelf(first()[0], first()[1]) : show(now.q));
/** What a press on the model's controls does: its action is one line, "shelf <question>", "opened" or "more". */
function act(line, id) {
  if (line === "home") return void home();
  if (line.startsWith("shelf ")) return void shelf(id, line.slice(6).trim());
  if (line === "more") { extra = 0; return void show(now.q, { append: true }); }
  if (line === "only pages") { onlyPages = !onlyPages; if (onlyPages) at(id)?.setAttribute("aria-pressed", "true"); else at(id)?.removeAttribute("aria-pressed"); return void again(); }
  if (line.startsWith("filter ")) {
    const f = filters.find(([fid]) => fid === id); if (!f) return; const had = on.get(f[1]);
    if (had) { at(had[0])?.removeAttribute("aria-pressed"); on.delete(f[1]); } if (had?.[0] !== id) { on.set(f[1], [id, f[2]]); at(id)?.setAttribute("aria-pressed", "true"); }
    return void again();
  }
  if (line !== "opened") return;
  field.value = ""; choose(id); ++turn; more.hidden = true; grid.removeAttribute("data-home"); const held = opened();
  grid.replaceChildren(...held.sort((x, y) => (y.stars ?? 0) - (x.stars ?? 0)).map((r) => card(r, true))); stat.shown = held.length; note.textContent = held.length ? "" : "Nothing opened here yet.";
}

// Typing: a pasted address is one card and Enter runs it; other words are asked after a short pause.
let pause = 0, pasted = null;
const first = () => shelves[0] ?? ["", FIRST];
field.addEventListener("input", () => {
  clearTimeout(pause); const v = field.value.trim(); if (!v) { home(); return; }
  choose(null); const a = v.includes("/") ? addressOf(v) : null;
  if (a) { const mine = ++turn; more.hidden = true; grid.removeAttribute("data-home"); pasted = bare(a); grid.replaceChildren(card(pasted, false)); stat.shown = 1; note.textContent = "Enter runs it.";
    pause = setTimeout(async () => { try { const got = await ask({ address: a }); if (mine === turn && got.rows[0]) { pasted = got.rows[0]; grid.replaceChildren(card(pasted, false)); } } catch (error) { if (mine === turn && String(error?.message).includes("404")) { pasted = null; grid.replaceChildren(); stat.shown = 0; note.textContent = "GitHub has no such repository."; } /* any other failure: the card stays as typed */ } }, 260); return; }
  pause = setTimeout(() => show(wordsQuery(v)), 260);
});
field.addEventListener("keydown", (e) => { if (e.key !== "Enter") return; const v = field.value.trim(), a = v.includes("/") ? addressOf(v) : null; if (a) { if (grid.firstElementChild) open(pasted?.address === a ? pasted : bare(a), grid.firstElementChild); } else if (v) { clearTimeout(pause); show(wordsQuery(v)); } });

await home(); stat.firstShownMs = Math.round(performance.now() - t0); document.documentElement.dataset.ready = "1";
