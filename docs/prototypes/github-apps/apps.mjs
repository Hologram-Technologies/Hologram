// From a repository address to a running app, in this page, with no server building or running anything.
//   first start:  GitHub (2 API calls) -> files checked against git's ids -> κ pieces -> the app's LexLean model written
//                 and projected in the tab -> the plan read from the projection -> pieces handed to the app origin ->
//                 the app in a frame, every file answered from checked pieces.
//   repeat start: the kept record by address -> its projected code by address -> the plan -> the frame. No GitHub,
//                 no LexLean, nothing fetched.
// Fixed, hand-written code. What decides (the kind, the lane, the plan, the hosts, the limits) is the model's.
import { readRepository, facts, parseAddress } from "./import.mjs";
import { modelText, openLexLean, readProjection, appRecord, KINDS, LANES, MODEL } from "./model.mjs";
import { kappa } from "./lib/blake3.mjs";

const STORE = "hologram.kappa", MEMO = "hologram.apps", APP_ORIGIN = `${location.protocol}//${location.hostname}:${Number(location.port) + 1}`;
const dec = new TextDecoder(), $ = (id) => document.getElementById(id);
const key = (address) => `/kappa/${address.slice(7)}`;
const hold = async (bytes) => { const address = kappa(bytes); await (await caches.open(STORE)).put(key(address), new Response(bytes, { headers: { "content-type": "application/octet-stream" } })); return address; };
const held = async (address) => { const had = await (await caches.open(STORE)).match(key(address)); if (!had) return null; const bytes = new Uint8Array(await had.arrayBuffer()); if (kappa(bytes) !== address) throw new Error(`a kept piece does not match its address: ${address}`); return bytes; };
const load = async (code) => { const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" })); try { return await import(url); } finally { URL.revokeObjectURL(url); } };
const memo = () => { try { return JSON.parse(localStorage.getItem(MEMO) ?? "{}"); } catch { return {}; } };

// LexLean in the tab, opened once, only when a first start needs it.
let lexlean = null;
const openModel = () => (lexlean ??= (async () => {
  const names = ["lexlean.toml", "lakefile.toml", "lean-toolchain", "lexlean.lock", "lake-manifest.json"];
  const [module, rules, ...files] = await Promise.all([WebAssembly.compileStreaming(fetch("/lexlean.wasm")), fetch("/rules.lex.txt").then((r) => r.text()), ...names.map((n) => fetch(`/model/${n}`).then(async (r) => new Uint8Array(await r.arrayBuffer())))]);
  return { project: await openLexLean(module, new Map(names.map((n, i) => [`/${n}`, files[i]]))), rules };
})());

// The door to the app origin: a hidden frame that takes pieces by message.
let door = null, seq = 0; const waiting = new Map();
addEventListener("message", (event) => { if (event.origin !== APP_ORIGIN) return; const w = waiting.get(event.data?.id); if (w) { waiting.delete(event.data.id); w(event.data); } });
const openDoor = () => (door ??= new Promise((resolve) => {
  const frame = document.createElement("iframe"); frame.hidden = true; frame.src = `${APP_ORIGIN}/boot.html?from=${location.port}`;
  const on = (event) => { if (event.origin === APP_ORIGIN && event.data?.door === "open") { removeEventListener("message", on); resolve(frame.contentWindow); } };
  addEventListener("message", on); document.body.append(frame);
}));
const ask = async (body, transfer = []) => { const win = await openDoor(), id = ++seq; return new Promise((resolve) => { waiting.set(id, resolve); win.postMessage({ id, ...body }, APP_ORIGIN, transfer); }); };

function say(lines) { const out = $("said"); out.replaceChildren(...lines.map((line) => { const p = document.createElement("p"); p.textContent = line; return p; })); }
function show(read, record, times) {
  $("what").textContent = `${record.record.repository} at ${record.record.commit.slice(0, 10)}: ${KINDS[read.app.kind]}. Lane: ${LANES[read.app.lane]}.`;
  $("plan").replaceChildren(...read.plan.map((s) => { const li = document.createElement("li"); li.textContent = `${s.step} ${s.fields.join(" ")}`; return li; }));
  $("reach").textContent = read.hosts.length ? `May reach: ${read.hosts.join(", ")}` : "May reach: no host.";
  $("names").textContent = `App ${record.kappa}\nModel ${record.record.model}\nTree ${record.record.manifest}\nProjected code ${record.record.code} (no certificate; projected, not proved)`;
  $("times").textContent = Object.entries(times).map(([k, v]) => `${k} ${typeof v === "number" ? v.toFixed(0) : v}`).join(" | ");
}

/** Shows the app's entry from the app origin. Resolves when the frame has loaded, with the time. */
async function runPlan(read, pieces, times) {
  if (!read.sound) throw new Error("the model's own check of this plan did not hold; nothing was started");
  const step = read.plan.find((s) => s.step === "page");
  if (read.app.lane !== 1 || !step) { $("frame").hidden = true; say([`This app's plan needs ${LANES[read.app.lane]}. This page runs the page lane only; the plan above is where it stops.`]); return false; }
  let t = performance.now();
  const manifestBytes = await held(read.app.manifest); if (!manifestBytes) throw new Error("the manifest is not held");
  const manifest = JSON.parse(dec.decode(manifestBytes)), all = [read.app.manifest, ...manifest.files.map((f) => f[1])];
  const { missing } = await ask({ have: all });
  if (missing.length) {
    const give = []; for (const address of new Set(missing)) { const bytes = pieces?.get(address) ?? (await held(address)); if (!bytes) throw new Error(`a piece is not held: ${address}`); give.push({ address, bytes }); }
    const got = await ask({ give, policy: { manifest: read.app.manifest, hosts: read.hosts } });
    if (got.refused || got.failed) throw new Error(`the app origin refused ${got.refused ?? got.failed}`);
    times.handed = give.length;
  } else times.handed = 0;
  times.door = performance.now() - t; t = performance.now();
  const frame = $("frame"); frame.hidden = false; frame.width = step.fields[1]; frame.height = step.fields[2];
  await new Promise((resolve) => { frame.onload = resolve; frame.src = `${APP_ORIGIN}/run/${read.app.manifest.slice(7)}/${step.fields[0]}`; });
  times.frame = performance.now() - t;
  return true;
}

export async function open(address, { fresh = false } = {}) {
  const t0 = performance.now(), times = {}, where = parseAddress(address), name = `${where.owner}/${where.repo}${where.ref ? `@${where.ref}` : ""}`;
  say([`Opening ${name}.`]);
  const kept = fresh ? null : memo()[name];
  if (kept) {
    // Repeat start: everything by address from this device.
    const bytes = await held(kept), record = bytes && JSON.parse(dec.decode(bytes)), code = record && (await held(record.code));
    if (code) {
      const read = await readProjection(code, load); times.start = "repeat"; times.read = performance.now() - t0;
      if (read.app.manifest !== record.manifest || read.app.commit !== record.commit) throw new Error("the kept record and its projected code disagree");
      const ran = await runPlan(read, null, times); times.total = performance.now() - t0;
      show(read, { record, kappa: kept }, times); if (ran) say(["Started from pieces on this device. Nothing was fetched and GitHub was not asked."]);
      return { times, read, record: kept, fetched: 0 };
    }
  }
  // First start.
  const model = openModel();   // LexLean is fetched while GitHub is read
  let t = performance.now();
  const got = await readRepository(address); times.start = "first"; times.github = performance.now() - t; Object.assign(times, Object.fromEntries(Object.entries(got.ms).map(([k, v]) => [`github.${k}`, v])));
  t = performance.now();
  const pieces = new Map(got.files.map((f) => [f.kappa, f.bytes])); pieces.set(got.manifestKappa, got.manifestBytes);
  await Promise.all([...pieces.values()].map(hold)); times.kept = performance.now() - t; t = performance.now();
  const { project, rules } = await model; times.lexleanReady = performance.now() - t0; t = performance.now();
  const text = modelText(rules, { ...got, facts: facts(got.files, got.repo) });
  const projection = project(text); times.projected = performance.now() - t; t = performance.now();
  const read = await readProjection(projection.code, load);
  if (read.app.manifest !== got.manifestKappa) throw new Error("the projection names another tree");
  const record = appRecord({ title: got.repo, projection, imported: got, sources: { [MODEL]: projection.modelKappa } });
  await Promise.all([hold(projection.code), hold(projection.modelBytes), hold(record.bytes)]);
  localStorage.setItem(MEMO, JSON.stringify({ ...memo(), [name]: record.kappa })); times.recorded = performance.now() - t;
  const ran = await runPlan(read, pieces, times); times.total = performance.now() - t0;
  show(read, record, times);
  if (ran) say([`Read ${got.files.length} files (${got.fetchedBytes.toLocaleString("en")} bytes) from GitHub with ${got.calls} API calls. Every file matched the git id its tree names, up to the root tree ${got.tree.slice(0, 10)}.`, "The app's model was written and projected in this tab. The app runs from checked pieces on its own origin."]);
  return { times, read, record: record.kappa, fetched: got.fetchedBytes, files: got.files.length, calls: got.calls };
}

/** Forgets everything kept by this page and the app origin's pieces are left (they are refused or reused by address). */
export async function forget() { localStorage.removeItem(MEMO); await caches.delete(STORE); }
export const spoil = (address) => ask({ spoil: address });
export const shelf = () => memo();

$("form").addEventListener("submit", (event) => { event.preventDefault(); open($("address").value).catch((error) => say([`Refused: ${error.message}`, ...(error.problems ?? [])])); });
globalThis.holoApps = { open, forget, spoil, shelf, held, APP_ORIGIN };
