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
import { dataOf, pageOf, readPage, readerOf, tableOf, viewsFor } from "./views.mjs";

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

// ---- Views: the viewer's own rendering of what was bound, by its schema.org type (views.mjs) ----
// Computed here from the bytes the store holds under the κ. Every piece of text is placed as text: nothing of the
// publisher's markup, layout or script is run. The choice is the viewer's, kept on this device for each type.
const CHOICE = "hologram.names.view.";
const chosen = (type) => { try { return localStorage.getItem(CHOICE + type); } catch { return null; } };
const choose = (type, view) => { try { localStorage.setItem(CHOICE + type, view); } catch { /* shown, not kept */ } };
const el = (tag, text) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; return node; };

function render(view, data, into = $("view")) {
  into.replaceChildren();
  into.dataset.view = view;
  if (view === "reader") {
    const { title, author, date, text } = readerOf(data);
    if (title) into.append(el("h3", title));
    if (author || date) into.append(el("p", [author, date].filter(Boolean).join(" · ")));
    for (const paragraph of text.split(/\n\s*\n/)) if (paragraph.trim()) into.append(el("p", paragraph.trim()));
  } else {
    const { title, columns, rows, more } = tableOf(data);
    const table = el("table");
    if (title) table.append(el("caption", title));
    const head = el("tr");
    for (const column of columns) head.append(el("th", column));
    const body = el("tbody");
    for (const row of rows) { const tr = el("tr"); for (const cell of row) tr.append(el("td", cell)); body.append(tr); }
    const thead = el("thead"); thead.append(head);
    table.append(thead, body);
    into.append(table);
    if (more.rows || more.columns) into.append(el("p", `Not shown: ${more.rows} more rows, ${more.columns} more columns.`));
  }
  into.hidden = false;
}

// ---- A page of one's own: the objects added, each with its view, saved as one record with a κ (views.mjs) ----
const DRAFT = "hologram.names.page.draft";
const draft = () => { try { const parts = JSON.parse(localStorage.getItem(DRAFT) ?? "[]"); return Array.isArray(parts) ? parts : []; } catch { return []; } };
const keepDraft = (parts) => { try { localStorage.setItem(DRAFT, JSON.stringify(parts)); } catch { /* shown, not kept */ } showDraft(); };
function showDraft() {
  const parts = draft();
  $("page").hidden = parts.length === 0;
  $("page-parts").replaceChildren(...parts.map((part) => el("li", `${part.name} (${part.view === "reader" ? "Reader" : "Table"}, ${part.type})`)));
  $("page-saved").hidden = true;
}

/** A saved page, opened: each part read from the store by its κ and shown in its view. A part this device does not hold is said so. */
async function showPage(record) {
  const into = $("view");
  into.replaceChildren();
  into.dataset.view = "page";
  if (record.title) into.append(el("h3", record.title));
  const parts = [];
  for (const part of record.parts) {
    const section = el("section");
    section.dataset.kappa = part.kappa;
    section.append(el("h3", part.name), el("p", `κ of the bytes: ${part.kappa}`));
    // The store hashes what it holds again on the way out: what is shown is the bytes this κ names, or nothing.
    const bytes = await opened.store.getBlob(part.kappa);
    const data = bytes === null ? null : dataOf(bytes);
    const fits = data !== null && viewsFor(data).some((entry) => entry.view === part.view);
    if (fits) { const body = el("div"); render(part.view, data, body); section.append(body); }
    else section.append(el("p", bytes === null ? "Not kept on this device. Bind the name above to fetch it; it belongs here only if its κ is the one shown." : "These bytes no longer fit the view chosen for them."));
    parts.push({ kappa: part.kappa, held: bytes !== null, shown: fits });
    into.append(section);
  }
  into.hidden = false;
  window.names.view = { fit: [{ view: "page", type: "page" }], shown: { view: "page", type: "page" }, parts };
}

async function showViews(result) {
  for (const id of ["views-title", "views", "view-none", "view", "page-row"]) $(id).hidden = true;
  $("views").replaceChildren();
  window.names.view = { fit: [], shown: null };
  const bytes = await opened.store.getBlob(result.kappa);
  if (bytes === null || showing !== result) return;
  const record = readPage(bytes);
  if (record) { $("views-title").hidden = false; return showPage(record); }
  const data = dataOf(bytes);
  const fit = viewsFor(data);
  window.names.view.fit = fit;
  $("views-title").hidden = false;
  if (fit.length === 0) { $("view-none").hidden = false; return; }
  const pick = (entry, kept) => {
    if (kept) choose(entry.type, entry.view);
    render(entry.view, data);
    window.names.view.shown = entry;
    // A view that is showing can be added to one's own page, under the name it was bound by.
    $("page-row").hidden = !result.binding;
    $("page-add").onclick = () => keepDraft([...draft().filter((part) => part.kappa !== result.kappa), { kappa: result.kappa, name: result.binding.object.name, view: entry.view, type: entry.type }]);
  };
  for (const entry of fit) {
    const button = el("button", `${entry.view === "reader" ? "Reader" : "Table"} (${entry.type})`);
    button.type = "button";
    button.dataset.view = entry.view;
    button.addEventListener("click", () => pick(entry, true));
    $("views").append(button, " ");
  }
  const hide = el("button", "No view");
  hide.type = "button";
  hide.dataset.view = "none";
  hide.addEventListener("click", () => { for (const entry of fit) choose(entry.type, "none"); $("view").hidden = true; $("page-row").hidden = true; window.names.view.shown = null; });
  $("views").append(hide);
  $("views").hidden = false;
  // The view this person chose before for this type is shown again without asking.
  const before = fit.find((entry) => chosen(entry.type) === entry.view);
  if (before) pick(before, false);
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
    const result = await opened.names.bind(text);
    exported = result.binding ?? null;
    await show(result);
    await showViews(result);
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
  const record = pageOf(draft());
  if (!record || !opened) return;
  const bytes = new TextEncoder().encode(canonical(record));
  await opened.store.putBlob(bytes);
  $("page-kappa").textContent = labelOf(bytes);
  $("page-saved").hidden = false;
  window.names.page = { kappa: labelOf(bytes), record };
});
$("page-clear").addEventListener("click", () => keepDraft([]));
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
