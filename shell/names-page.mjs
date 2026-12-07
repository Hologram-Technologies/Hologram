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

const GRADES = { recomputed: "recomputed on this device" };
// The ready word's answer and the three facts it was given, in the page's words. The word decides; this only says it.
const READY = { ready: "Ready to use", stale: "Stale: fetch it again before use", unauthentic: "Not authentic: the bytes are not what the binding names", unauthorized: "Not authorized: no grant, or the binding was revoked" };
const FACTS = {
  authentic: { recomputed: "authentic (hashed again here)", differs: "not authentic (the bytes differ)", unchecked: "not checked" },
  current: { fixed: "current (the name carries a digest)", fresh: "current (fetched lately)", stale: "not current (fetched over a day ago)", unknown: "not current (no time stated)" },
  authorized: { granted: "authorized (you asked)", ungranted: "not authorized", revoked: "revoked" },
};
let exported = null;

function showBinding(list, { binding, bindingKappa }) {
  item(list, "Name", binding.object.name);
  item(list, "Bound as", binding.evidence.answer);
  for (const check of binding.evidence.checks) item(list, check.from === "name" ? `The name's ${check.algorithm}` : `Integrity from ${check.from} (${check.algorithm})`, check.digest);
  item(list, "SHA-256, kept beside the label", binding.subject.sha256);
  if (binding.subject.structure) item(list, "Structural address (the data, whatever its bytes)", `sha256:${binding.subject.structure.sha256}`);
  item(list, "Size", `${binding.subject.size} bytes`);
  if (binding.evidence.at) item(list, "Bound at", binding.evidence.at);
  item(list, "Binding", bindingKappa);
}

function show(result) {
  $("refusal").hidden = true;
  $("result").hidden = false;
  $("kappa").textContent = result.kappa;
  $("facts").replaceChildren();
  $("bindings").replaceChildren();
  Object.assign($("result").dataset, { kappa: result.kappa, answer: result.answer, from: result.from, requests: String(result.requests), binding: result.bindingKappa ?? "" });
  if (result.binding) {
    showBinding($("facts"), result);
    $("reason").textContent = `${GRADES[result.binding.evidence.grade] ?? result.binding.evidence.grade}: the bytes were hashed here, and the names kernel's bind word answered ${result.binding.evidence.answer}.`;
    const ready = result.ready;
    $("ready").hidden = !ready;
    if (ready) {
      $("ready").dataset.answer = ready.answer;
      $("ready").dataset.state = ready.answer === "ready" ? "good" : "bad";
      $("ready").textContent = `${READY[ready.answer] ?? ready.answer}: ${["authentic", "current", "authorized"].map((fact) => FACTS[fact][ready[fact]] ?? ready[fact]).join(", ")}.`;
    }
    $("same-title").hidden = !(result.same?.length > 0);
    $("same").replaceChildren();
    for (const other of result.same ?? []) { const li = item($("same"), other.binding.object.name, other.binding.subject.kappa); li.dataset.kappa = other.binding.subject.kappa; }
    $("warning").hidden = result.answer !== "movable";
    $("warning").textContent = result.answer === "movable" ? "This name can change: it carries no digest, so it is bound as movable, to the bytes it led to at that time." : "";
  } else {
    item($("facts"), "Label", result.kappa);
    item($("facts"), "Size", `${result.size} bytes`);
    $("ready").hidden = true;
    $("same-title").hidden = true;
    $("same").replaceChildren();
    $("reason").textContent = "Already a label: the store holds these bytes and hashed them again on the way out.";
    $("warning").hidden = true;
    for (const bound of result.bindings) { const li = document.createElement("li"); const inner = document.createElement("ul"); showBinding(inner, bound); li.append(inner); $("bindings").append(li); }
  }
  $("bindings-title").hidden = !(result.bindings?.length > 0);
  item($("facts"), "From", result.from === "store" ? "this device's store" : "the network");
  item($("facts"), "Network requests for this name", String(result.requests));
  $("export-row").hidden = !result.binding;
  $("linked").hidden = !result.binding;
  $("linked-text").textContent = "";
  if (result.binding) linkedOf(result.binding).then((linked) => { window.names.linked = linked; if (window.names.last === result) $("linked-text").textContent = JSON.stringify(linked, null, 1); });
  $("export-link").hidden = true;
}

function showRefusal(error) {
  $("result").hidden = true;
  $("refusal").hidden = false;
  $("refusal").dataset.code = error?.code ?? "";
  $("refusal").textContent = `Refused ${error?.code ?? "name.error"}: ${error?.message ?? error}. Nothing was kept and no binding was made.`;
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
    window.names.last = result;
    window.names.error = null;
    exported = result.binding ?? null;
    show(result);
    say(result.from === "store" ? "Bound before: answered from this device" : "Bound", "good");
  } catch (error) {
    window.names.last = null;
    window.names.error = { code: error?.code ?? null, message: String(error?.message ?? error) };
    exported = null;
    showRefusal(error);
    say("Refused", "bad");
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
