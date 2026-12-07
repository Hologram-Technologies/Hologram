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
import { envelopeOf, linkedOf, openNames } from "./names.mjs";
import { scriptURL } from "./trusted-types.mjs";
import { dataOf, pageOf, readPage, viewsFor } from "./views.mjs";
import { VIEW_NAMES, viewElement } from "./views-dom.mjs";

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

/** A saved page, opened: each part read from the store by its κ and shown in its view, in its place. A part this device does not hold is said so. */
async function showPage(record) {
  const into = $("view");
  const page = el("div");
  page.className = "v-page";
  const masthead = el("header");
  masthead.className = "v-masthead";
  masthead.append(el("h1", record.title || "My page"), el("p", new Intl.DateTimeFormat(undefined, { dateStyle: "full" }).format(new Date())));
  const places = Object.fromEntries(["lead", "main", "side"].map((place) => { const node = el("div"); node.className = `v-place v-place-${place}`; return [place, node]; }));
  const parts = [];
  // Every part's bytes are asked of the store at once: nothing here waits on the network.
  const held = await Promise.all(record.parts.map((part) => opened.store.getBlob(part.kappa)));
  record.parts.forEach((part, index) => {
    const section = el("section");
    section.className = "v-part";
    section.dataset.kappa = part.kappa;
    // The store hashes what it holds again on the way out: what is shown is the bytes this κ names, or nothing.
    const bytes = held[index];
    const data = bytes === null ? null : dataOf(bytes);
    const fits = data !== null && viewsFor(data).some((entry) => entry.view === part.view);
    if (fits) section.append(viewElement(part.view, data, bytes));
    else section.append(el("p", bytes === null ? "Not kept on this device. Bind the name below to fetch it; it belongs here only if its κ is the one shown." : "These bytes no longer fit the view chosen for them."));
    const source = el("p", `${part.name} · ${part.kappa}`);
    source.className = "v-source";
    section.append(source);
    parts.push({ kappa: part.kappa, held: bytes !== null, shown: fits, place: part.place ?? "main" });
    places[part.place ?? "main"].append(section);
  });
  const body = el("div");
  body.className = "v-body";
  body.append(places.main, places.side);
  page.append(masthead, places.lead, body);
  into.replaceChildren(page);
  into.dataset.view = "page";
  into.hidden = false;
  window.names.view = { fit: [{ view: "page", type: "page" }], shown: { view: "page", type: "page" }, parts };
}

async function showViews(result, started) {
  for (const id of ["views-title", "views", "view-none", "view", "page-row", "view-time"]) $(id).hidden = true;
  $("views").replaceChildren();
  window.names.view = { fit: [], shown: null };
  const bytes = await opened.store.getBlob(result.kappa);
  if (bytes === null || showing !== result) return;
  const timed = () => {
    const ms = Math.round(performance.now() - started);
    window.names.view.ms = ms;
    $("view-time").textContent = `Shown in ${ms} ms, from ${result.from === "store" ? "what this device holds" : "the network"}.`;
    $("view-time").hidden = false;
  };
  const record = readPage(bytes);
  if (record) { await showPage(record); return timed(); }
  const data = dataOf(bytes);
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
    $("page-row").hidden = !result.binding;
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
async function bind(text) {
  $("go").disabled = true;
  say("Reading the name", "wait");
  try {
    const started = performance.now();
    const result = await opened.names.bind(text);
    exported = result.binding ?? null;
    await show(result);
    await showViews(result, started);
    say(await line(`status-${result.from}`), "good");
    // Set last: a reader that waits for the result finds the panel already filled.
    window.names.error = null;
    window.names.last = result;
  } catch (error) {
    exported = null;
    await showRefusal(error);
    say(await line("status-refused"), "bad");
    window.names.last = null;
    window.names.error = { code: error?.code ?? null, message: String(error?.message ?? error) };
  } finally { $("go").disabled = false; }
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

$("bind").addEventListener("submit", (event) => { event.preventDefault(); const text = $("name").value.trim(); if (text && opened) bind(text); });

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

// A link that names something after # is bound as if pasted (home.mjs sends gethologram.ai/#<name> here).
const linked = () => { let name = location.hash.slice(1); try { name = decodeURIComponent(name); } catch { /* as written */ } return name; };
addEventListener("hashchange", () => { const name = linked(); if (name && opened) { $("name").value = name; bind(name); } });

try {
  opened = await open();
  Object.assign(window.names, opened, { ready: true });
  $("go").disabled = false;
  say("Ready", "good");
  const name = linked();
  if (name) { $("name").value = name; await bind(name); }
} catch (error) {
  window.names.error = { code: error?.code ?? null, message: String(error?.message ?? error) };
  say(`The kernels could not be opened: ${error?.message ?? error}`, "bad");
}
