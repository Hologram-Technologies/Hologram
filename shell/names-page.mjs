// names.html's script (docs/prompts/INTERNET-OS-PROMPT.md, section 9, Phase 1): one box. A name pasted into it is
// read, fetched, hashed and bound by names.mjs, and this page shows what came back: the κ, the binding, and the reason
// it is believed, or the refusal by its name. It decides nothing and holds no rule: every line here is a field of the
// result. A file, not inline: the page's policy runs no inline script.
//
// The kernels are opened as api.mjs opens them when it has no worker (the pinned bytes, verified, by kernel.mjs), and
// the store is the page's own, on the same backing an install in a project writes its packages to (api.mjs's package
// cache), so a package installed there is found here.
import { onDemandOf, openKernels } from "./kernel.mjs";
import { bestBacking, openStore } from "./store.mjs";
import { ready as hashReady } from "./hash.mjs";
import { envelopeOf, linkedOf, openNames } from "./names.mjs";
import { scriptURL } from "./trusted-types.mjs";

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
