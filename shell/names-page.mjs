// names.html's script (docs/prompts/INTERNET-OS-PROMPT.md, section 9, Phase 1): one box. A name pasted into it is
// read, fetched, hashed and bound by names.mjs, and this page shows what came back: the κ, the binding, and the reason
// it is believed, or the refusal by its name. It decides nothing and holds no rule: every line here is a field of the
// result. A file, not inline: the page's policy runs no inline script.
//
// The kernels are opened as api.mjs opens them when it has no worker (the pinned bytes, verified, by kernel.mjs), and
// the store is the page's own, on the same backing an install in a project writes its packages to (api.mjs's package
// cache), so a package installed there is found here.
import { onDemandOf, openKernels } from "./kernel.mjs";
import { bestBacking, labelOf, openStore } from "./store.mjs";
import { canonical } from "./agent-context.mjs";
import { ready as hashReady } from "./hash.mjs";
import { envelopeOf, linkedOf, openNames, structured } from "./names.mjs";
import { scriptURL } from "./trusted-types.mjs";
import { dataOf, feedOf, pageOf, readPage, viewsFor } from "./views.mjs";
import { FORMATS, VIEW_NAMES, furtherElement, pageElement, pageSkeleton, viewElement } from "./views-dom.mjs";
import { MORE, domainNames, editsName, embedName, factsName, moreName, ipfsName, searchNames, sourceOf, todayNames, unwrap, weatherName } from "./sources.mjs";
import { fileOf } from "./ipfs.mjs";
import { record } from "./asked.mjs";
import { holdAfter, standing } from "./freshness.mjs";

const $ = (id) => document.getElementById(id);
const say = (text, state) => { $("status").textContent = text; $("status").dataset.state = state; };
// A value is an <output>: shell.css sets it in the mono face and lets a long digest wrap, where <code> ran off the page.
const item = (list, label, value) => {
  const li = document.createElement("li");
  const b = document.createElement("b");
  b.textContent = `${label}: `;
  const shown = document.createElement("output");
  shown.textContent = value;
  li.append(b, shown);
  list.append(li);
  return li;
};

if ("serviceWorker" in navigator) navigator.serviceWorker.register(scriptURL("./sw.js")).catch(() => {});
const showOffline = () => { $("offline").hidden = navigator.onLine; };
addEventListener("online", showOffline);
addEventListener("offline", showOffline);
showOffline();

/** What the page holds, for the person's own inspection and for the tests: the names over the store, and the last result. */
window.names = { ready: false, last: null, error: null };
// A record of what this page asked: every asking of a source is recorded as it happens (asked.mjs), and nothing about the
// asking changes for being watched. `window.names.observed()` is the record as OTLP/JSON.
const watch = record();
window.names.observed = (trace = null) => watch.otlp(trace);
const hostOfName = (name) => { try { return new URL(name).host; } catch { return ""; } };
/** A name asked of the web through the names kernel, watched. `why` says what the asking was for. */
const ask = (name, why, options) => watch.watch(`${why} ${sourceOf(name)?.id ?? (hostOfName(name) || "name")}`, () => opened.names.bind(name, options),
  { "http.request.method": "GET", "url.full": name, "server.address": hostOfName(name), "hologram.why": why },
  (result) => ({ "hologram.kappa": result.kappa ?? "", "hologram.from": result.from ?? "", "hologram.answer": result.answer ?? "" }));
/** The record of one page's askings, as a block for "Checked": when, whom, how long, and the κ of what answered. */
function observedElement(trace) {
  const spans = watch.spans(trace).filter((span) => span.end !== null);
  const node = document.createElement("details");
  node.className = "p-linked p-observed";
  const summary = document.createElement("summary");
  summary.textContent = `What this page observed: ${spans.length} askings (OpenTelemetry, trace ${trace}). Kept in this page only, sent nowhere.`;
  const table = document.createElement("table");
  const time = new Intl.DateTimeFormat(undefined, { timeStyle: "medium" });
  for (const span of spans.slice(-60)) {
    const row = table.insertRow();
    for (const cell of [time.format(new Date(span.start)), span.name, `${Math.round(span.end - span.start)} ms`, span.ok ? (span.attributes["hologram.from"] === "store" ? "from this device" : "from the web") : "no answer", String(span.attributes["hologram.kappa"] ?? "").slice(0, 19)]) row.insertCell().textContent = cell;
  }
  const out = document.createElement("output");
  out.textContent = JSON.stringify(watch.otlp(trace), null, 1);
  node.append(summary, table, out);
  return node;
}

// Every line of the result panel that says what happened is the say word's: a model in the names kernel
// (tools/kernel-words/names_say.py), one proved line a key. The page asks for a key and places the answer; it holds
// none of that text. A key the model does not have is shown as the key, so a missing line is seen, not papered over.
const line = async (key) => (await opened.names.kernel.say(key)) ?? key;
let exported = null;

function showBinding(list, { binding, bindingKappa }) {
  item(list, "Name", binding.object.name);
  item(list, "Bound as", binding.evidence.answer);
  for (const check of binding.evidence.checks) item(list, check.from === "name" ? (check.of ? `The name's ${check.algorithm} of the data` : `The name's ${check.algorithm}`) : `Integrity from ${check.from} (${check.algorithm})`, check.digest);
  // One κ, of two kinds (the owner, 2026-12-07: "Yes, one κ"): of the bytes as given, and of the data whatever its
  // bytes. Each names its kind and its hash, and neither is ever compared with the other.
  item(list, "κ of the bytes (BLAKE3 of the bytes as given)", binding.subject.kappa);
  item(list, "SHA-256 of the bytes, kept beside it", binding.subject.sha256);
  if (binding.subject.structure) item(list, "κ of the data (SHA-256 of its canonical JSON, whatever its bytes)", `sha256:${binding.subject.structure.sha256}`);
  if (binding.subject.structure && binding.object.url) item(list, "A name for this data, in whatever bytes a host serves it", `${binding.object.url}#data-sha256-${binding.subject.structure.sha256}`);
  if (binding.subject.structure?.kappa) item(list, "κ of the data (BLAKE3 of the same canonical JSON)", binding.subject.structure.kappa);
  item(list, "Size", `${binding.subject.size} bytes`);
  if (binding.evidence.at) item(list, "Bound at", binding.evidence.at);
  item(list, "Binding", bindingKappa);
}

// ---- Views: the viewer's own rendering of what was bound, by what it is (views.mjs, views-dom.mjs) ----
// Computed here from the bytes the store holds under the κ. Every piece of text is placed as text: nothing of the
// publisher's markup, layout or script is run. The first view that fits is shown at once; the choice among them is
// the viewer's, kept on this device for each type.
const CHOICE = "hologram.names.view.";
const chosen = (type) => { try { return localStorage.getItem(CHOICE + type); } catch { return null; } };
const choose = (type, view) => { try { localStorage.setItem(CHOICE + type, view); } catch { /* shown, not kept */ } };
const el = (tag, text) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; return node; };

function render(view, data, bytes, into = $("view")) {
  into.replaceChildren(viewElement(view, data, bytes));
  into.dataset.view = view;
  into.hidden = false;
}

// ---- A page of one's own: the objects added, each with its view and its place, saved as one record with a κ ----
const DRAFT = "hologram.names.page.draft";
const TITLE = "hologram.names.page.title";
const PLACE_NAMES = { lead: "Top", main: "Main", side: "Side" };
const draft = () => { try { const parts = JSON.parse(localStorage.getItem(DRAFT) ?? "[]"); return Array.isArray(parts) ? parts : []; } catch { return []; } };
const keepDraft = (parts) => { try { localStorage.setItem(DRAFT, JSON.stringify(parts)); } catch { /* shown, not kept */ } showDraft(); };
function showDraft() {
  const parts = draft();
  $("page").hidden = parts.length === 0;
  $("page-parts").replaceChildren(...parts.map((part, index) => {
    const li = el("li");
    li.dataset.kappa = part.kappa;
    const place = document.createElement("select");
    place.setAttribute("aria-label", "Place on the page");
    for (const [value, text] of Object.entries(PLACE_NAMES)) { const option = el("option", text); option.value = value; option.selected = (part.place ?? "main") === value; place.append(option); }
    place.addEventListener("change", () => keepDraft(draft().map((other) => other.kappa === part.kappa ? { ...other, place: place.value } : other)));
    const up = el("button", "Up"); up.type = "button"; up.disabled = index === 0;
    up.addEventListener("click", () => { const all = draft(); [all[index - 1], all[index]] = [all[index], all[index - 1]]; keepDraft(all); });
    const remove = el("button", "Remove"); remove.type = "button";
    remove.addEventListener("click", () => keepDraft(draft().filter((other) => other.kappa !== part.kappa)));
    li.append(el("span", `${part.name} (${VIEW_NAMES[part.view] ?? part.view})`), " ", place, " ", up, " ", remove);
    return li;
  }));
  $("page-saved").hidden = true;
}

// ---- The page as a web page: it fills the tab at its own address, names.html#page=<its κ> ----
// Shown at once from what this device holds, as saved. Then every part whose name can lead to new bytes is asked
// again, all at once, and each that answers is shown as of now. The saved record and its κ never change by this.
const PAGE_HASH = "page=";
const TAB_TITLE = document.title;
let at = location.hash; // the address last acted on: a traversal is followed once, whichever event reports it
let front = 0; // counts openings: an answer that arrives for a page already left paints nothing
function enterFront(node) { document.body.classList.add("page-mode"); $("front").replaceChildren(node); $("front").hidden = false; }
function leaveFront() { front++; document.body.classList.remove("page-mode"); $("front").hidden = true; $("front").replaceChildren(); document.title = TAB_TITLE; }
function editFront(record) {
  $("page-title").value = record.title ?? "";
  try { localStorage.setItem(TITLE, $("page-title").value); } catch { /* not kept */ }
  keepDraft(record.parts.map((part) => ({ ...part })));
  history.pushState(null, "", location.pathname + location.search);
  at = location.hash;
  leaveFront();
  $("page").scrollIntoView();
}

/** A thing an encyclopedia page is about is followed in place: the web is asked about it, as if its name were typed. */
function follows(item) {
  // An entry of a folder, or what a domain's DNSLink names, is a block: it is opened here, checked against its name.
  if (sourceOf(item.link ?? "")?.id === "ipfs") { bind(item.link); return true; }
  if (!/^https:\/\/en\.wikipedia\.org\/wiki\//.test(item.link ?? "") || !item.title) return false;
  compose(searchNames(item.title), item.title);
  return true;
}

// The pages this device has opened, newest first: one's own index, kept here and nowhere else.
const KEPT = "hologram.names.pages";
const kept = () => { try { const list = JSON.parse(localStorage.getItem(KEPT) ?? "[]"); return Array.isArray(list) ? list.filter((one) => one && typeof one.kappa === "string" && typeof one.title === "string") : []; } catch { return []; } };
function keep(kappa, title) {
  try { localStorage.setItem(KEPT, JSON.stringify([{ kappa, title }, ...kept().filter((one) => one.kappa !== kappa && one.title !== title)].slice(0, 24))); } catch { /* shown, not kept */ }
  showKept();
}
function showKept() {
  const list = kept();
  $("kept").hidden = list.length === 0;
  $("kept-list").replaceChildren(...list.map((one) => { const li = document.createElement("li"); const a = document.createElement("a"); a.href = `#page=${one.kappa}`; a.textContent = one.title || "My page"; li.append(a); return li; }));
}

/** One part of a page as a block to show: its bytes read by its name, in the view chosen for it, or the reason there is none. */
function blockOf(part, bytes, label, live) {
  const data = bytes === null ? null : dataOf(bytes, part.name);
  const fits = data !== null && viewsFor(data).some((entry) => entry.view === part.view);
  return { part, bytes, kappa: label, live, data: fits ? data : null, note: bytes === null ? "Not kept on this device." : fits ? "" : "These bytes no longer fit the view chosen for them." };
}

/**
 * Every thing a page lists is an object addressed by its attributes: its schema.org record (type, name, address,
 * image, date) is given the κ of the data, the SHA-256 and BLAKE3 of its canonical JSON (RFC 8785), as any JSON
 * bound here is. Two records with the same attributes have the same address, whichever source listed them.
 */
async function addressThings(linked, element, state) {
  const enc = new TextEncoder();
  const things = linked.hasPart.flatMap((part) => part.itemListElement ?? []).map((entry) => entry.item);
  await Promise.all(things.map(async (thing) => {
    const address = await structured(enc.encode(JSON.stringify({ "@context": "https://schema.org", ...thing })));
    if (address) thing.identifier = [`sha256:${address.sha256}`, address.kappa];
  }));
  state.things = things.length;
  const shown = element.querySelector(".p-linked output");
  if (shown) shown.textContent = JSON.stringify(linked, null, 1);
}

/** How often, in milliseconds, a page in front asks its live sources again. */
const LIVE = 60000;
// The page that does not end: how far ahead of its foot more is asked for, the least time between two askings, and
// how many sections of more are held at once, after how many askings in a row that brought nothing new it stops, and how long it holds off after one that failed (doubled each time, five at most).
const FURTHER_AHEAD = 1400, FURTHER_PAUSE = 4000, FURTHER_HOLD = 15000, FURTHER_HELD = 16, FURTHER_DRY = 8, FURTHER_FAILED = 5;
// The format a page is shown in is the person's choice, kept on this device; the saved page does not hold it.
const FORMAT = "hologram.names.format";
const formatNow = () => { try { const kept = localStorage.getItem(FORMAT); return FORMATS.includes(kept) ? kept : "front"; } catch { return "front"; } };
const setFormat = (format) => { try { localStorage.setItem(FORMAT, format); } catch { /* not kept */ } };
async function showFront(kappa, record, { started = performance.now(), aside = "", again = true, read = 0, replace = false } = {}) {
  const mine = ++front;
  // Every part's bytes are asked of the store at once: nothing here waits on the network. The store hashes what it
  // holds again on the way out: what is shown is the bytes that κ names, or nothing.
  const held = await Promise.all(record.parts.map((part) => opened.store.getBlob(part.kappa)));
  if (mine !== front) return;
  const blocks = record.parts.map((part, index) => blockOf(part, held[index], part.kappa, false));
  const state = { kappa, refreshed: false, movable: 0, reached: 0, changed: 0 };
  // What is known of each part's source: when the answer shown arrived, when an answer last differed, and when an
  // asking last went unanswered (freshness.mjs). A page composed just now was answered just now.
  const born = Date.now();
  const seen = record.parts.map(() => read ? { first: born, answered: born, changed: born, failed: null } : { first: null, answered: null, changed: null, failed: null });
  const heard = (index, kappaNow) => { const now = Date.now(), one = seen[index]; if (one.first === null) one.first = now; if (one.answered === null || kappaNow !== blocks[index].kappa) one.changed = now; one.answered = now; };
  const stand = () => {
    if (mine !== front) return;
    for (const [index, part] of record.parts.entries()) {
      const node = $("front").querySelector(`#p-${index + 1} .p-stand`);
      if (!node) continue;
      const said = standing(seen[index], Date.now(), sourceOf(part.name));
      node.textContent = said.text;
      node.dataset.state = said.state;
    }
  };
  state.seen = seen;
  // Calm: the page is not redrawn under a person who is listening to something on it or typing in its box.
  const calm = () => ![...$("front").querySelectorAll("audio")].some((audio) => !audio.paused) && !(document.activeElement?.closest?.(".p-ask") && document.activeElement.value !== (record.title ?? ""));
  let waiting = false;
  state.calm = calm;
  state.title = record.title ?? "";
  state.parts = record.parts.map((part) => ({ ...part }));
  // One trace is one page: a page composed just now keeps the trace its sources were asked under.
  const trace = read ? watch.trace : watch.begin();
  state.trace = trace;
  window.names.front = state;
  let status = "";
  // ---- The page does not end ----
  // Under the page, things like the one it is about go on for as long as the reader does: when the foot of the page
  // comes near, the encyclopedia is asked once for more like it, what was not shown yet is added below, and after two
  // askings the walk goes on from a thing just shown. Kept frugal the way a renderer keeps its frame: nothing is
  // asked before the reader first moves, one asking at a time, none while the page is hidden, an answer for a page
  // already left is dropped, and only the newest sections are held (what scrolled far above is let go, in place).
  const more = document.createElement("div");
  more.className = "p p-more";
  const going = document.createElement("p");
  going.className = "p-going";
  const mark = document.createElement("div");
  mark.className = "p-mark";
  more.append(going, mark);
  const told = new Set(), walked = new Set();
  let seed = null, asking = false, dry = 0, moved = false, failed = 0, due = 0, last = 0;
  state.further = 0;
  const begin = () => {
    if (seed) return;
    for (const [index, block] of blocks.entries()) {
      if (sourceOf(record.parts[index].name)?.id !== "wikipedia" || !block?.data) continue;
      const items = feedOf(block.data)?.items ?? [];
      for (const item of items) told.add(item.title);
      if (items[0]?.title) { seed = { title: items[0].title, offset: 0 }; walked.add(seed.title); return; }
    }
  };
  const near = () => mark.isConnected && mark.getBoundingClientRect().top < innerHeight + FURTHER_AHEAD;
  const further = async () => {
    begin();
    if (asking || !moved || !seed || dry >= FURTHER_DRY || failed >= FURTHER_FAILED || Date.now() < due || mine !== front || document.visibilityState !== "visible" || !near()) return;
    const name = moreName(seed.title, seed.offset);
    if (!name) return;
    asking = true;
    last = Date.now();
    going.textContent = "Going on…";
    try {
      const result = await ask(name, "more");
      const bytes = await opened.store.getBlob(result.kappa);
      if (mine !== front) return;
      const items = (feedOf(dataOf(bytes, name))?.items ?? []).filter((item) => item.title && !told.has(item.title));
      seed.offset += MORE;
      failed = 0;
      if (items.length > 0) {
        dry = 0;
        for (const item of items) told.add(item.title);
        more.insertBefore(furtherElement(seed.title, items), going);
        state.further++;
        // Only the newest sections are held: one far above is let go, and the reader's place does not move.
        const held = more.querySelectorAll(".p-further");
        if (held.length > FURTHER_HELD) { const keep = held[1].getBoundingClientRect().top; held[0].remove(); const shift = held[1].getBoundingClientRect().top - keep; if (shift) scrollBy(0, shift); }
      } else dry++;
      // After two askings that brought something, the walk goes on from the last thing that came (the least like
      // the one before, so the walk widens). A thing whose nearest are all shown already is asked deeper, and after
      // three askings left for the earliest thing shown that has not been walked from.
      const next = items.length > 0 && seed.offset >= 2 * MORE ? items.map((item) => item.title).reverse().find((title) => !walked.has(title))
        : items.length === 0 && seed.offset >= 3 * MORE ? [...told].find((title) => !walked.has(title)) : null;
      if (next) { seed = { title: next, offset: 0 }; walked.add(next); }
    } catch { failed++; } // an asking that failed (the encyclopedia limits how often it is searched) is not pressed: the wait doubles
    finally {
      asking = false;
      const wait = failed > 0 ? holdAfter(failed, FURTHER_HOLD) : FURTHER_PAUSE;
      due = Date.now() + wait;
      going.textContent = dry >= FURTHER_DRY || failed >= FURTHER_FAILED ? "Nothing further came. Ask about anything above to go on from there." : failed > 0 ? `The encyclopedia asked for a pause. Going on in ${Math.round(wait / 1000)} s.` : "";
      if (mine === front) setTimeout(further, wait + 50);
    }
  };
  const stir = (event) => {
    if (mine !== front) { for (const kind of ["scroll", "wheel", "touchmove", "keydown"]) removeEventListener(kind, stir); return; }
    if (event.type === "scroll" && scrollY < 300 && !moved) return;
    moved = true;
    // Stopped for want of anything new, the walk is tried again when the reader comes back to it a minute later.
    if ((dry >= FURTHER_DRY || failed >= FURTHER_FAILED) && Date.now() - last > 60000) { dry = 0; failed = 0; }
    further();
  };
  for (const kind of ["scroll", "wheel", "touchmove", "keydown"]) addEventListener(kind, stir, { passive: true });
  const paint = (must = true) => {
    if (mine !== front) return;
    if (!must && !calm()) { waiting = true; return; }
    waiting = false;
    const checked = $("front").querySelector(".p-checked") !== null;
    const { element, parts, linked } = pageElement(record, blocks, { onEdit: () => editFront(record), onAsk: enter, onOpen: follows, onFormat: (next) => { setFormat(next); paint(); }, format: formatNow(), status, kappa });
    state.format = formatNow();
    state.linked = linked;
    addressThings(linked, element, state);
    element.append(observedElement(trace));
    if (checked) element.classList.add("p-checked");
    enterFront(element);
    $("front").append(more);
    stand();
    window.names.view = { ...window.names.view, fit: [{ view: "page", type: "page" }], shown: { view: "page", type: "page" }, parts };
  };
  // What each part says of itself ages as time passes; a redraw held back is made when the page is calm again.
  const tick = () => setTimeout(() => { if (mine !== front) return; if (waiting) paint(false); else stand(); tick(); }, 15000);
  tick();
  const ms = Math.round(performance.now() - started);
  status = read
    ? `${record.parts.length} of ${read} sources answered in ${ms} ms, each kept on this device under its κ. This page is saved under ${kappa}.${aside ? ` ${aside}` : ""}`
    : `Shown in ${ms} ms from what this device holds, as saved under ${kappa}.${aside ? ` ${aside}` : ""}`;
  paint();
  window.names.view.ms = ms;
  document.title = record.title || "My page";
  keep(kappa, record.title || "My page");
  // The framing page is told what is shown, so its tab can be named for it: `words` open this page again when typed.
  if (framed) window.parent.postMessage({ type: "hologram.at", title: record.title || "My page", words: record.title ?? "", kappa }, location.origin);
  if (location.hash !== `#${PAGE_HASH}${kappa}`) history[replace ? "replaceState" : "pushState"](null, "", `#${PAGE_HASH}${kappa}`);
  at = location.hash;
  // The web moves: while this page is the one in front and seen, the sources that carry posts as of now are asked
  // again once a minute, and a part whose answer changed is shown anew. Each answer is bound and kept like any other.
  const live = () => setTimeout(async () => {
    if (mine !== front) return;
    if (document.visibilityState === "visible") {
      await Promise.allSettled(record.parts.map(async (part, index) => {
        if (!sourceOf(part.name)?.live) return;
        // A source that did not answer is left alone for longer each time, and asked again when that time has passed.
        const one = seen[index];
        if (one.due > Date.now()) return;
        let result;
        try { result = await ask(part.name, "live", { fresh: true }); } catch (error) { one.failed = Date.now(); one.failures = (one.failures ?? 0) + 1; one.due = one.failed + holdAfter(one.failures, LIVE); throw error; }
        one.failures = 0; one.due = null;
        if (mine !== front) return;
        heard(index, result.kappa);
        if (result.kappa === blocks[index].kappa) return;
        blocks[index] = blockOf(part, await opened.store.getBlob(result.kappa), result.kappa, true);
        state.streamed = (state.streamed ?? 0) + 1;
        status = `Live: new posts arrived at ${new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(new Date())}, each kept on this device under its κ. The saved page is unchanged, under ${kappa}.`;
        paint(false);
      }));
      stand();
    }
    live();
  }, LIVE);
  // Just read, a page has nothing newer to ask for.
  if (!again) { state.refreshed = true; live(); return; }
  // The refresh is not waited for: the page is there already.
  (async () => {
    await Promise.allSettled(record.parts.map(async (part, index) => {
      let result = await ask(part.name, "open");
      const movable = result.answer === "movable";
      if (movable) state.movable++;
      if (movable && result.from === "store") { try { result = await ask(part.name, "again", { fresh: true }); } catch (error) { seen[index].failed = Date.now(); throw error; } }
      if (movable) state.reached++;
      if (movable && mine === front) heard(index, result.kappa);
      // A name that fixes its bytes belongs here only with the κ the page was saved with.
      if (mine !== front || result.kappa === blocks[index].kappa || (!movable && result.kappa !== part.kappa)) return;
      blocks[index] = blockOf(part, await opened.store.getBlob(result.kappa), result.kappa, movable && result.kappa !== part.kappa);
      if (blocks[index].live) state.changed++;
      paint();
    }));
    if (mine !== front) return;
    const at = new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(new Date());
    status = state.movable === 0
      ? `Every part is fixed by its name: nothing here can have changed. Saved under ${kappa}.${aside ? ` ${aside}` : ""}`
      : `Asked again at ${at}: ${state.reached} of ${state.movable} sources that can change answered, ${state.changed} with new content, shown as of now. The saved page is unchanged, under ${kappa}.${aside ? ` ${aside}` : ""}`;
    paint();
    state.refreshed = true;
    live();
  })();
}

/**
 * Several names at once: each is bound, given the first view that fits and a place by what it is, and the page fills
 * in as each answers. When all have, the page is saved as one record under its own κ and that becomes its address.
 * `entries` are { name, place? }; a place given (a source's) is kept, else the first feed leads and the rest go aside.
 */
const DEADLINE = 4000;
async function compose(entries, title = $("page-title").value.trim(), { replace = false, under = false } = {}) {
  asked++;
  // Made under a page already shown (`under`, that page's κ), the page shown stays the one in front, its askings
  // join that page's trace, and nothing is drawn unless what is made differs from it.
  const mine = under ? front : ++front;
  $("go").disabled = true;
  if (!under) watch.begin();
  const started = performance.now();
  if (!under) { enterFront(pageSkeleton()); say("Reading the names", "wait"); }
  document.title = title || "My page";
  try {
    const found = entries.map(() => null), left = [], slow = [];
    let done = 0;
    const partsNow = () => {
      const parts = [];
      let feeds = 0;
      for (const [index, entry] of entries.entries()) {
        const part = found[index];
        if (!part || parts.some((other) => other.kappa === part.kappa)) continue;
        // The first feed leads and the others go down the side as the latest; an article, a table or images fill the main column.
        parts.push({ ...part, first: entry.first === true, place: entry.place ?? (part.view === "feed" ? (feeds++ === 0 ? "lead" : "side") : "main") });
      }
      // What is known of the answer stands at the head of the side column.
      parts.sort((a, b) => Number(b.first) - Number(a.first));
      for (const part of parts) delete part.first;
      return parts;
    };
    // A source that has not answered in time is left out of this page. Its answer is still kept when it comes, so
    // the same word asked again finds it on this device.
    const late = (name) => new Promise((_, refuse) => setTimeout(() => refuse(new Error(`${name} did not answer in ${DEADLINE} ms`)), DEADLINE));
    const read = async (entry, index) => {
      try {
        const reading = ask(entry.name, "ask");
        reading.catch(() => {});
        const result = await Promise.race([reading, late(entry.name).catch((error) => { slow.push(reading); throw error; })]);
        const bytes = result.binding ? await opened.store.getBlob(result.kappa) : null;
        const fit = bytes ? viewsFor(dataOf(bytes, entry.name)) : [];
        const view = fit.find((other) => chosen(other.type) === other.view) ?? fit[0];
        // A feed with nothing in it is left out: an empty section says nothing.
        if (!view || (view.view === "feed" && feedOf(dataOf(bytes, entry.name))?.items.length === 0)) left.push(entry.name);
        else found[index] = { kappa: result.kappa, name: result.binding.object.name, view: view.view, type: view.type, bytes };
        // The thing the top answer is about, when the answer names it by its Wikidata entity: its facts are asked too.
        const facts = entry.source === "wikipedia" && found[index] ? factsName(feedOf(dataOf(bytes, entry.name))?.items[0]?.same) : null;
        if (facts) { entries.push({ name: facts, place: "side", first: true }); found.push(null); more.push(read(entries.at(-1), entries.length - 1)); }
        // The article the top answer is: its latest edits are asked too, and again each minute.
        const edits = entry.source === "wikipedia" && found[index] ? editsName(feedOf(dataOf(bytes, entry.name))?.items[0]?.link) : null;
        if (edits) { entries.push({ name: edits, place: "side" }); found.push(null); more.push(read(entries.at(-1), entries.length - 1)); }
        // A town the word names: its weather as of now is asked too.
        let weather = null;
        try { weather = entry.source === "places" && found[index] ? weatherName(entry.name, JSON.parse(new TextDecoder().decode(bytes))) : null; } catch { weather = null; }
        if (weather) { entries.push({ name: weather, place: "side", first: true }); found.push(null); more.push(read(entries.at(-1), entries.length - 1)); }
      } catch { left.push(entry.name); }
      done++;
      // Shown as it arrives: the page is not held back by its slowest source.
      const parts = partsNow();
      if (under || mine !== front || parts.length === 0 || done === entries.length) return;
      const { element } = pageElement({ title, parts }, parts.map((part) => blockOf(part, part.bytes, part.kappa, true)), { onAsk: enter, onOpen: follows, status: `${done} of ${entries.length} sources have answered.` });
      enterFront(element);
    };
    const more = [];
    await Promise.all(entries.map(read));
    await Promise.all(more);
    if (mine !== front) return;
    const parts = partsNow().map(({ bytes: _, ...part }) => part);
    const record = pageOf(parts, title);
    if (!record) throw Object.assign(new Error("none of these leads to something this page has a view for"), { code: "page.empty" });
    const bytes = new TextEncoder().encode(canonical(record));
    // The page shown is not replaced under a reader who has gone down it, is listening to it or is typing in it.
    if (under && (under === labelOf(bytes) || scrollY > 300 || window.names.front?.calm?.() === false)) return;
    await opened.store.putBlob(bytes);
    // A page made by hand is kept in the composer; a word's page is its own, opened again by the word or from Your pages.
    if (!entries.some((entry) => entry.source)) keepDraft(parts);
    window.names.page = { kappa: labelOf(bytes), record };
    const hosts = left.map((name) => { try { return new URL(name).host; } catch { return name; } });
    await showFront(labelOf(bytes), record, { started, again: false, replace, read: entries.length, aside: left.length ? `Left out, with nothing to show or not reached: ${hosts.join(", ")}.` : "" });
    say("Ready", "good");
    window.names.error = null;
    // A source that answered after the page was shown joins it: the page is made again from what the device now
    // holds, in place, with no entry added to the tab's history.
    const shownAs = front;
    if (slow.length) Promise.allSettled(slow).then((late) => { if (front === shownAs && late.some((one) => one.status === "fulfilled")) compose(entries, title, { replace: true }); });
  } catch (error) {
    // Under a page already shown, a page that could not be made leaves the one shown where it is.
    if (mine !== front || under) return;
    leaveFront();
    await showRefusal(error);
    say(await line("status-refused"), "bad");
    window.names.error = { code: error?.code ?? null, message: String(error?.message ?? error) };
  } finally { $("go").disabled = false; }
}

/**
 * A word asked before: the page this device kept for it is shown at once, from its own bytes, with no source waited
 * for, and each of its parts is then asked again in place (showFront). When a source the word is asked of is not in
 * it (left out last time), the word's page is also made again under the one shown, and takes its place only when it
 * differs.
 */
async function wordPage(text, title) {
  const names = searchNames(text);
  const before = kept().find((one) => one.title === title);
  if (before) {
    const started = performance.now(), mine = ++asked;
    let record = null;
    try { const bytes = await opened.store.getBlob(before.kappa); record = bytes ? readPage(bytes) : null; } catch { record = null; }
    // Something entered since is not drawn over by this.
    if (mine !== asked) return;
    if (record && record.parts.length > 0) {
      const whole = names.every((entry) => record.parts.some((part) => part.name === entry.name));
      await showFront(before.kappa, record, { started });
      window.names.error = null;
      window.names.page = { kappa: before.kappa, record };
      say("Ready", "good");
      // Not waited for: the page is there already.
      if (!whole) compose(names, title, { replace: true, under: before.kappa }).catch(() => {});
      return;
    }
  }
  return compose(names, title);
}

/**
 * The one way in. A name (an address, a package, a label) is bound and shown with how it was checked; several names
 * open as one page; anything else is a word, asked of the open sources and shown as one page of what they answer.
 */
const isName = (text) => /^[a-z][a-z0-9+.-]*:/i.test(text);
const today = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; };
function enter(text) {
  const tokens = text.trim().split(/[\s,]+/).filter(Boolean);
  if (tokens.length === 0 || !opened) return;
  // A video on YouTube or a post on X is asked by the name its site answers a page by (oEmbed), and opens as a page.
  if (tokens.length === 1 && embedName(tokens[0])) return compose([{ name: embedName(tokens[0]), place: "lead" }], "");
  // Content named by its own bytes (ipfs://<CID>) is asked as the fixed name its CID makes: the digest is in the name.
  if (tokens.length === 1 && ipfsName(tokens[0])) return bind(ipfsName(tokens[0]));
  if (tokens.length === 1 && isName(tokens[0])) return bind(tokens[0]);
  // A domain typed alone is asked of the name system itself: what the internet's own directory holds under it.
  // Inside Hologram's Browser a domain typed alone is the site: the framing page opens it. Alone, it is asked of the name system.
  if (tokens.length === 1 && domainNames(tokens[0]) && handOff(`https://${tokens[0].toLowerCase()}/`)) { say("Opened as the site itself.", "good"); return; }
  if (tokens.length === 1 && domainNames(tokens[0])) return compose(domainNames(tokens[0]), tokens[0].toLowerCase());
  if (tokens.every(isName)) return compose(tokens.map((name) => ({ name })));
  return wordPage(text, text.trim().replace(/\s+/g, " "));
}

async function showViews(result, started) {
  for (const id of ["views-title", "views", "view-none", "view", "page-row", "view-time"]) $(id).hidden = true;
  $("views").replaceChildren();
  window.names.view = { fit: [], shown: null };
  const fetched = await opened.store.getBlob(result.kappa);
  if (fetched === null || showing !== result) return;
  // A block that is, or begins, a file is shown as the file: its own bytes, put together from its blocks when it has
  // several. Each block is asked by its own address and checked against it like any fixed name, and kept.
  let bytes = fetched, whole = false, unread = "";
  const held = unwrap(result.binding?.object.name ?? "", fetched);
  if (held?.bytes) { bytes = held.bytes; whole = bytes !== fetched; }
  if (held?.file) {
    say(`Reading a file of ${held.file.blocks} blocks`, "wait");
    try {
      bytes = await fileOf(held.file, async (cid) => opened.store.getBlob((await ask(ipfsName(`/ipfs/${cid}`), "ask")).kappa));
      whole = true;
      await opened.store.putBlob(bytes);
    } catch (error) { unread = `This file was not put together: ${error?.code === "ipfs.file" ? error.message : "one of its blocks did not come, or was not the block its address names"}.`; }
    if (showing !== result) return;
  }
  const timed = () => {
    const ms = Math.round(performance.now() - started);
    window.names.view.ms = ms;
    $("view-time").textContent = `${unread ? `${unread} ` : ""}Shown in ${ms} ms, from ${result.from === "store" ? "what this device holds" : "the network"}.`;
    $("view-time").hidden = false;
  };
  const record = readPage(bytes);
  if (record) return showFront(result.kappa, record, { started });
  leaveFront();
  const data = whole ? dataOf(bytes) : dataOf(bytes, result.binding?.object.name ?? "");
  const fit = viewsFor(data);
  window.names.view.fit = fit;
  $("views-title").hidden = false;
  if (fit.length === 0) { $("view-none").hidden = false; return; }
  const pick = (entry, kept) => {
    // The choice is kept for every type this object offered: the one picked, and that the others were not.
    if (kept) for (const other of fit) choose(other.type, other === entry ? entry.view : "none");
    render(entry.view, data, bytes);
    window.names.view.shown = entry;
    for (const button of $("views").querySelectorAll("button")) button.setAttribute("aria-pressed", String(button.dataset.view === entry.view && button.dataset.type === entry.type));
    // A view that is showing can be added to one's own page, under the name it was bound by.
    // A file put together from several blocks is not added to a page: a page keeps one name and its bytes.
    $("page-row").hidden = !result.binding || Boolean(held?.file);
    $("page-add").onclick = () => keepDraft([...draft().filter((part) => part.kappa !== result.kappa), { kappa: result.kappa, name: result.binding.object.name, view: entry.view, type: entry.type, place: draft().length === 0 ? "lead" : "main" }]);
  };
  for (const entry of fit) {
    const button = el("button", fit.filter((other) => other.view === entry.view).length > 1 ? `${VIEW_NAMES[entry.view]} (${entry.type})` : VIEW_NAMES[entry.view]);
    button.type = "button";
    button.dataset.view = entry.view;
    button.dataset.type = entry.type;
    button.addEventListener("click", () => pick(entry, true));
    $("views").append(button, " ");
  }
  const hide = el("button", "No view");
  hide.type = "button";
  hide.dataset.view = "none";
  hide.addEventListener("click", () => { for (const entry of fit) choose(entry.type, "none"); $("view").hidden = true; $("page-row").hidden = true; $("view-time").hidden = true; window.names.view.shown = null; });
  $("views").append(hide);
  $("views").hidden = false;
  // Shown at once: the view this person chose before for this type; else the first that fits, unless they chose none.
  const before = fit.find((entry) => chosen(entry.type) === entry.view);
  const first = before ?? (fit.every((entry) => chosen(entry.type) === "none") ? null : fit.find((entry) => chosen(entry.type) !== "none"));
  if (first) { pick(first, false); timed(); }
}

let showing = null;
async function show(result) {
  showing = result;
  $("refusal").hidden = true;
  $("result").hidden = false;
  $("kappa").textContent = result.kappa;
  $("facts").replaceChildren();
  $("bindings").replaceChildren();
  Object.assign($("result").dataset, { kappa: result.kappa, answer: result.answer, from: result.from, requests: String(result.requests), binding: result.bindingKappa ?? "" });
  if (result.binding) {
    showBinding($("facts"), result);
    $("reason").textContent = await line(`reason-${result.binding.evidence.answer}`);
    const ready = result.ready;
    $("ready").hidden = !ready;
    if (ready) {
      $("ready").dataset.answer = ready.answer;
      $("ready").dataset.state = ready.answer === "ready" ? "good" : "bad";
      const facts = await Promise.all(["authentic", "current", "authorized"].map((fact) => line(`${fact}-${ready[fact]}`)));
      $("ready").textContent = `${await line(`ready-${ready.answer}`)}: ${facts.join(", ")}.`;
    }
    $("same-title").hidden = !(result.same?.length > 0);
    $("same").replaceChildren();
    for (const other of result.same ?? []) { const li = item($("same"), other.binding.object.name, other.binding.subject.kappa); li.dataset.kappa = other.binding.subject.kappa; }
    $("warning").hidden = result.answer !== "movable";
    $("warning").textContent = result.answer === "movable" ? await line("warning-movable") : "";
  } else {
    item($("facts"), "Label", result.kappa);
    item($("facts"), "Size", `${result.size} bytes`);
    $("ready").hidden = true;
    $("same-title").hidden = true;
    $("same").replaceChildren();
    $("reason").textContent = await line("reason-label");
    $("warning").hidden = true;
    for (const bound of result.bindings) { const li = document.createElement("li"); const inner = document.createElement("ul"); showBinding(inner, bound); li.append(inner); $("bindings").append(li); }
  }
  $("bindings-title").hidden = !(result.bindings?.length > 0);
  item($("facts"), "From", await line(`from-${result.from}`));
  item($("facts"), "Network requests for this name", String(result.requests));
  $("export-row").hidden = !result.binding;
  $("linked").hidden = !result.binding;
  $("linked-text").textContent = "";
  if (result.binding) linkedOf(result.binding).then((linked) => { window.names.linked = linked; if (showing === result) $("linked-text").textContent = JSON.stringify(linked, null, 1); });
  $("export-link").hidden = true;
}

async function showRefusal(error) {
  $("result").hidden = true;
  $("refusal").hidden = false;
  $("refusal").dataset.code = error?.code ?? "";
  // The kernel's own refusals have a line in the model; one that came from the network or the store has only its detail.
  const said = /^name\.[a-z]+$/.test(error?.code ?? "") ? await opened.names.kernel.say(`refused-${error.code.slice(5)}`) : null;
  $("refusal").textContent = `${await line("status-refused")} ${error?.code ?? "name.error"}: ${said ? `${said} (${error?.message ?? error})` : (error?.message ?? error)}. ${await line("kept-nothing")}`;
}

async function open() {
  const base = new URL("./", import.meta.url);
  const bytes = async (path) => { const response = await fetch(new URL(path, base)); if (!response.ok) throw new Error(`${path} answered ${response.status}`); return new Uint8Array(await response.arrayBuffer()); };
  const pinned = JSON.parse(new TextDecoder().decode(await bytes("kernels/kernel.json")));
  await hashReady;
  const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
  const store = openStore(await bestBacking(), kernels);
  return { names: openNames({ store, kernels }), store };
}

let opened = null;
let asked = 0; // counts requests: an answer to one that a newer request replaced is kept by the store and not shown
async function bind(text) {
  const mine = ++asked;
  $("go").disabled = true;
  say("Reading the name", "wait");
  try {
    const started = performance.now();
    const result = await opened.names.bind(text);
    if (mine !== asked) return;
    exported = result.binding ?? null;
    await show(result);
    await showViews(result, started);
    say(await line(`status-${result.from}`), "good");
    // Set last: a reader that waits for the result finds the panel already filled.
    window.names.error = null;
    window.names.last = result;
  } catch (error) {
    if (mine !== asked) return;
    exported = null;
    leaveFront();
    // Inside Hologram's Browser, an address this page may not read, or could not, is the site's own to show: it is
    // handed to the framing page, which opens the site itself. The refusal is still shown here, as it is.
    // First the app is asked to read it, when the address is on a host the app's list names: its bytes come back
    // with their κ, are checked against it here, and are shown by the same rule as any other bytes.
    const read = await throughApp(text);
    if (mine !== asked) return;
    if (read) { asked--; await bind(read); if (window.names.error === null) say("Read by the app, not by this page. Kept on this device under its κ.", "good"); return; }
    if (handOff(text)) { say("This page does not read that address. Opened as the site itself.", "good"); window.names.last = null; window.names.error = { code: error?.code ?? null, message: String(error?.message ?? error) }; await showRefusal(error); return; }
    await showRefusal(error);
    say(await line("status-refused"), "bad");
    window.names.last = null;
    window.names.error = { code: error?.code ?? null, message: String(error?.message ?? error) };
  } finally { if (mine === asked) $("go").disabled = false; }
}

// Save: the page record as canonical JSON, kept in the store under its own κ. Nothing is sent anywhere.
$("page-save").addEventListener("click", async () => {
  const record = pageOf(draft(), $("page-title").value.trim());
  if (!record || !opened) return;
  const bytes = new TextEncoder().encode(canonical(record));
  await opened.store.putBlob(bytes);
  $("page-kappa").textContent = labelOf(bytes);
  $("page-saved").hidden = false;
  window.names.page = { kappa: labelOf(bytes), record };
});
$("page-clear").addEventListener("click", () => keepDraft([]));
try { $("page-title").value = localStorage.getItem(TITLE) ?? ""; } catch { /* not kept */ }
$("page-title").addEventListener("input", () => { try { localStorage.setItem(TITLE, $("page-title").value); } catch { /* not kept */ } });
$("page-open").addEventListener("click", () => { const label = $("page-kappa").textContent; if (label && opened) { $("name").value = label; bind(label); } });
showDraft();
showKept();

$("bind").addEventListener("submit", (event) => { event.preventDefault(); enter($("name").value); });
// In a view, a link that names a block (an entry of a folder) is opened here, checked against its name, not at the gateway.
$("view").addEventListener("click", (event) => {
  const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || sourceOf(link.href)?.id !== "ipfs") return;
  event.preventDefault();
  $("name").value = link.href;
  bind(link.href);
});
$("today").addEventListener("click", () => { if (opened) compose([...todayNames(today()), { name: "https://huggingface.co/api/daily_papers?limit=12", place: "main" }], "Today"); });
// A pasted list keeps its names apart: a line break in a one-line box would otherwise join them.
$("name").addEventListener("paste", (event) => {
  const text = event.clipboardData?.getData("text") ?? "";
  if (!/[\r\n]/.test(text)) return;
  event.preventDefault();
  $("name").setRangeText(text.trim().split(/\s+/).join(" "), $("name").selectionStart, $("name").selectionEnd, "end");
});

// The exported file: the binding as an in-toto Statement v1 in a DSSE envelope. It carries no signature here.
$("export").addEventListener("click", async () => {
  if (!exported) return;
  const envelope = await envelopeOf(exported);
  window.names.exported = envelope;
  const link = $("export-link");
  if (link.href.startsWith("blob:")) URL.revokeObjectURL(link.href);
  link.href = URL.createObjectURL(new Blob([JSON.stringify(envelope, null, 1) + "\n"], { type: "application/vnd.dsse.envelope.v1+json" }));
  link.download = `binding-${window.names.last.bindingKappa.slice(7, 23)}.intoto.jsonl.json`;
  link.textContent = "Save the statement (in-toto v1, DSSE, unsigned)";
  link.hidden = false;
  link.click();
});

// Shown inside Hologram's own page (its Browser tab frames this page, same origin), a link to the web is handed to
// that page, which opens it as a tab of its Browser. Alone in a browser tab nothing changes: a link is a link. The
// message goes to this page's own origin only, so no other framer receives it; what opens is the framer's to decide.
const framed = (() => { try { return window.parent !== window && window.parent.location.origin === location.origin; } catch { return false; } })();
window.names.framed = framed;
// A site is handed over only where the framing page can show one: in the app, whose tabs are the device's own web
// views (the app gives its page `hologramBrowser`). In a browser a link opens as a link does, in a tab of its own.
const shows = (() => { try { return framed && Boolean(window.parent.hologramBrowser); } catch { return false; } })();
window.names.shows = shows;
/** An https address handed to the framing page to open as the site itself; false when not framed, or for anything else. */
function handOff(address) {
  let url = null;
  try { url = new URL(String(address).trim()); } catch { return false; }
  if (!shows || url.protocol !== "https:" || url.hash.startsWith("#sha256-") || url.hash.startsWith("#data-sha256-") || url.origin === location.origin) return false;
  window.parent.postMessage({ type: "hologram.open", url: url.href }, location.origin);
  handed = url.href;
  return true;
}
let handed = null;

/**
 * The one way in for a program: an agent driving this page, or the page that frames it. It is the way a person has,
 * no other: the text is entered as if typed, the same page is shown to whoever is looking, and the answer says what
 * was shown, as data.
 *   { ok: true, kind: "page", kappa, title, parts: [{ name, kappa, view, type, place }], things, linked, trace }
 *   { ok: true, kind: "name", kappa, answer, from, binding }      one name, bound
 *   { ok: true, kind: "site", url }                               handed to the app to open as the site itself
 *   { ok: false, error: { code, message } }                       refused, or overtaken by a later asking
 * `linked` is the page as schema.org data, each thing with the κ of its own record. Nothing is said to have
 * succeeded that did not: a refusal comes back as the refusal the person sees.
 */
let programs = 0;
window.names.ask = async (text) => {
  const mine = ++programs, before = window.names.front;
  if (!opened) return { ok: false, error: { code: "names.closed", message: "the page is not ready" } };
  handed = null;
  window.names.error = null;
  window.names.last = null;
  try { await enter(String(text ?? "")); } catch (error) { return { ok: false, error: { code: error?.code ?? null, message: String(error?.message ?? error) } }; }
  if (mine !== programs) return { ok: false, error: { code: "ask.overtaken", message: "a later asking took this one's place" } };
  if (handed) return { ok: true, kind: "site", url: handed };
  if (window.names.error) return { ok: false, error: window.names.error };
  const state = window.names.front;
  if (state && state !== before && !$("front").hidden) {
    // Each thing's own address is worked out just after the page is drawn: waited for, briefly.
    for (let waited = 0; state.things === undefined && waited < 2000; waited += 20) await new Promise((done) => setTimeout(done, 20));
    return { ok: true, kind: "page", kappa: state.kappa, title: state.title, parts: state.parts, things: state.things ?? 0, linked: state.linked ?? null, trace: state.trace };
  }
  const last = window.names.last;
  if (last) return { ok: true, kind: "name", kappa: last.kappa, answer: last.answer ?? null, from: last.from ?? null, binding: last.binding ?? null };
  return { ok: false, error: { code: "ask.nothing", message: "nothing was entered" } };
};
// The same, asked by message by the page that frames this one: { type: "hologram.ask", ask, text } from this origin,
// answered { type: "hologram.ask.answer", ask, ...the answer above }.
if (framed) addEventListener("message", async (event) => {
  if (event.source !== window.parent || event.origin !== location.origin || event.data?.type !== "hologram.ask" || typeof event.data.text !== "string") return;
  const answer = await window.names.ask(event.data.text);
  window.parent.postMessage(JSON.parse(JSON.stringify({ type: "hologram.ask.answer", ask: event.data.ask ?? null, ...answer })), location.origin);
});
// ---- Through the app: a page on a host the app's list names, read by the app's core for this page ----
// The framing page (Hologram's own, in the app) passes the asking to the core, which fetches only hosts named in
// web-hosts.json: no cookies, no sign-in. This page reads the same list, so it asks for nothing the core would refuse,
// and in a plain browser tab, where no one answers, nothing is asked at all. What comes back is bytes and their κ;
// the bytes are hashed here and kept only when they are the bytes that κ names.
const APP_WAIT = 20000;
let appHosts = null, appAsked = 0;
async function appNames(host) {
  if (appHosts === null) {
    try { const answer = await fetch("web-hosts.json"); const list = answer.ok ? await answer.json() : []; appHosts = Array.isArray(list) ? list.map((entry) => String(entry?.host ?? "").toLowerCase()).filter(Boolean) : []; }
    catch { appHosts = []; }
  }
  return appHosts.some((named) => host === named || host.endsWith(`.${named}`));
}
/** The κ of a page read through the app and kept here, or null: not framed, not a plain https address, a host not named, a refusal, or bytes that are not what their κ names. */
async function throughApp(address) {
  let url = null;
  try { url = new URL(String(address).trim()); } catch { return null; }
  if (!framed || url.protocol !== "https:" || url.hash || !(await appNames(url.hostname.toLowerCase()))) return null;
  const ask = ++appAsked;
  try {
    return await watch.watch(`app ${url.hostname}`, () => new Promise((answer, refuse) => {
      const stop = () => { clearTimeout(late); removeEventListener("message", heard); };
      const late = setTimeout(() => { stop(); refuse(Object.assign(new Error("the app did not answer"), { code: "web.unreadable" })); }, APP_WAIT);
      const heard = async (event) => {
        if (event.source !== window.parent || event.origin !== location.origin || event.data?.type !== "hologram.read.answer" || event.data.ask !== ask) return;
        stop();
        if (event.data.error || !(event.data.bytes instanceof ArrayBuffer)) { refuse(Object.assign(new Error(String(event.data.error?.message ?? "the app sent no bytes")), { code: String(event.data.error?.code ?? "web.failed") })); return; }
        const bytes = new Uint8Array(event.data.bytes);
        if (labelOf(bytes) !== event.data.kappa) { refuse(Object.assign(new Error("the bytes are not the bytes their κ names"), { code: "web.kappa" })); return; }
        try { await opened.store.putBlob(bytes); answer({ kappa: event.data.kappa, from: "app", answer: "movable" }); } catch (error) { refuse(error); }
      };
      addEventListener("message", heard);
      window.parent.postMessage({ type: "hologram.read", ask, url: url.href }, location.origin);
    }), { "http.request.method": "GET", "url.full": url.href, "server.address": url.hostname, "hologram.why": "app" }, (result) => ({ "hologram.kappa": result.kappa, "hologram.from": "app", "hologram.answer": "movable" })).then((result) => result.kappa);
  } catch { return null; }
}

if (framed) document.addEventListener("click", (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
  let url = null;
  try { url = anchor ? new URL(anchor.href) : null; } catch { /* no address: left as it is */ }
  if (!url || url.protocol !== "https:" || url.origin === location.origin) return;
  if (handOff(url.href)) event.preventDefault();
});

// A link that names something after # is bound as if pasted (home.mjs sends gethologram.ai/#<name> here); one that
// says #page=<κ> is a saved page's own address, so back and forward move between a page and the box.
const linked = () => { let name = location.hash.slice(1); try { name = decodeURIComponent(name); } catch { /* as written */ } return name; };
const pageLabel = (name) => name.startsWith(PAGE_HASH) ? name.slice(PAGE_HASH.length) : null;
async function follow() {
  const name = linked();
  const label = pageLabel(name);
  if (label === null) leaveFront();
  if (!name || !opened) return;
  $("name").value = label ?? name;
  await (label === null ? enter(name) : bind(label));
}
// Back and forward between entries this page pushed report as popstate; an address typed or linked, as hashchange.
const moved = () => { if (location.hash === at) return; at = location.hash; follow(); };
addEventListener("hashchange", moved);
addEventListener("popstate", moved);
// A page's address shows the shape of a page at once, before the kernels are open.
if (pageLabel(linked()) !== null) enterFront(pageSkeleton());

try {
  opened = await open();
  Object.assign(window.names, opened, { ready: true });
  $("go").disabled = false;
  say("Ready", "good");
  await follow();
} catch (error) {
  leaveFront();
  window.names.error = { code: error?.code ?? null, message: String(error?.message ?? error) };
  say(`The kernels could not be opened: ${error?.message ?? error}`, "bad");
}
