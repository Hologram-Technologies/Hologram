// The engine: everything that reads a repository and decides about it runs here, in an origin of its own. It is not
// the Hologram page's origin and not the app origin, so no app's script can reach this window, read what it keeps, or
// answer the card in its name. The page's card (github/github.mjs) sends { search } and { open } by message.
//   search  GitHub's repository search (its own limit: 10 a minute without a sign-in), rows as plain values.
//   open    first start: files read and checked up to the root tree (import.mjs), the kept rules applied to the
//           app's facts (decide.mjs; no LexLean runs here), the record kept here by address, and the pieces handed
//           to the app origin's door (origin/boot.mjs), which hashes each again before keeping it.
//           repeat start: the kept record by address; GitHub is not asked.
// Messages are taken only from the page that framed this one, and only if the server's frame-ancestors lets it.
// ?from= is that page's origin; ?apps= is the app origin, where apps run and their pieces are kept.
import { readRepository, facts, parseAddress } from "./import.mjs";
import { modelText, openLexLean, readProjection } from "./model.mjs";
import { outside, keep } from "./libs.mjs";
import { kappa } from "./lib/blake3.mjs";

const STORE = "hologram.kappa", MEMO = "hologram.apps/10", query = new URLSearchParams(location.search), from = query.get("from"), apps = query.get("apps"), enc = new TextEncoder(), dec = new TextDecoder();
const KINDS = ["not recognised", "static web app", "Node app with a build", "Node server", "Rust program", "Go program", "Python program", "Dockerfile", "compose file", "C or make program", "shell program", "web app with a build", "web app built with react-scripts"];
const LANES = ["refused", "this tab", "Node in the tab", "the Linux machine", "this tab, after a build here"];
const key = (address) => `/kappa/${address.slice(7)}`, memo = () => { try { return JSON.parse(localStorage.getItem(MEMO) ?? "{}"); } catch { return {}; } };
const load = async (code) => { const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" })); try { return await import(url); } finally { URL.revokeObjectURL(url); } };
// LexLean itself, in this origin, opened once and begun as soon as the engine loads. Every app has its own model: the
// rules (rules.lex.txt) and this app's facts, written as one LexLean text. A first start writes that text, has
// LexLean project it here, and keeps the text and the projected code by address. What the app is, where it runs,
// what it may reach and the steps to start it are then read by RUNNING that projected code, on a first start and on
// every later one. Nothing below decides any of it by hand. The app's own program files are the repository's: the
// model names them by one address (the manifest) and nothing else is shown.
const rulesText = fetch("/rules.lex.txt").then((r) => r.text()), rulesAddress = rulesText.then((t) => kappa(enc.encode(t)));
const lexlean = (async () => {
  const names = ["lexlean.toml", "lakefile.toml", "lean-toolchain", "lexlean.lock", "lake-manifest.json"], t = performance.now();
  const [module, ...files] = await Promise.all([WebAssembly.compileStreaming(fetch("/lexlean.wasm")), ...names.map((n) => fetch(`/model/${n}`).then(async (r) => new Uint8Array(await r.arrayBuffer())))]);
  const project = await openLexLean(module, new Map(names.map((n, i) => [`/${n}`, files[i]]))); return { project, openMs: Math.round(performance.now() - t) };
})(); lexlean.catch(() => {});

// The app origin's door, in a frame inside this one. It only takes pieces and says which it holds.
let seq = 0; const waiting = new Map();
// What the person reads says what to do; the technical reason travels beside it as `reason`.
const NO_WORKER = "The place where apps run did not answer. Try again.", because = (said, reason) => Object.assign(new Error(said), { reason });
const door = new Promise((resolve, reject) => {
  setTimeout(() => reject(because(NO_WORKER, "the app origin's door did not answer in 8 seconds")), 8000);
  const f = document.createElement("iframe"); f.hidden = true; f.title = "App origin door"; f.src = `${apps}/boot.html?from=${location.port}`;
  addEventListener("message", (event) => { if (event.origin !== apps || event.source !== f.contentWindow) return; const d = event.data ?? {}; if (d.door === "open") resolve(f.contentWindow); const w = waiting.get(d.id); if (w) { waiting.delete(d.id); w(d); } });
  document.documentElement.append(f);
});
door.catch(() => {});   // said when an app is opened, not before
// The builder: a fourth origin (origin/builder.mjs), opened only when an app needs a build. Another person's install
// and build scripts run there, away from this origin's memo, kept models and the door. It is given the app's files and
// the model's plan, and gives back the built files; every one is hashed here before it is used.
const builderAt = `${location.protocol}//${location.hostname}:${Number(location.port) + 1}`; let builder = null;
const steps = new Map();
const askBuilder = (body, onStep) => { builder ??= new Promise((resolve, reject) => {
    setTimeout(() => reject(because("The place where apps are built did not answer. Try again.", "the builder origin did not answer in 15 seconds")), 15000);
    const f = document.createElement("iframe"); f.hidden = true; f.title = "Builder"; f.allow = "cross-origin-isolated"; f.src = `${builderAt}/builder.html?from=${location.port}`;
    addEventListener("message", (event) => { if (event.origin !== builderAt || event.source !== f.contentWindow) return; const d = event.data ?? {}; if (d.builder === "open") resolve(f.contentWindow); if (typeof d.progress === "string") { steps.get(d.id)?.(d.progress); return; } const w = waiting.get(d.id); if (w) { waiting.delete(d.id); w(d); } });
    document.documentElement.append(f); });
  return builder.then((win) => { const id = `b${++seq}`; return new Promise((resolve) => { steps.set(id, onStep); waiting.set(id, (d) => { steps.delete(id); resolve(d); }); win.postMessage({ id, ...body }, builderAt); }); }); };
const askDoor = async (body) => { const win = await door, id = ++seq; return new Promise((resolve) => { waiting.set(id, resolve); win.postMessage({ id, ...body }, apps); }); };

// The app's own icon: a file of the repository, named by commit so the address always gives the same bytes.
const PICS = "hologram.apps.pictures/1", pics = () => { try { return JSON.parse(localStorage.getItem(PICS) ?? "{}"); } catch { return {}; } };
const ICONS = [/(^|\/)(apple-)?touch-icon[^\/]*\.png$/i, /(^|\/)apple-touch[^\/]*\.png$/i, /(^|\/)(icon|logo)[^\/]*\.(png|svg)$/i, /(^|\/)favicon\.(png|svg|ico)$/i];
const iconOf = (got) => { for (const rule of ICONS) { const found = got.files.filter((f) => rule.test(f.path) && f.bytes.length < 262144).sort((a, b) => a.path.split("/").length - b.path.split("/").length || b.bytes.length - a.bytes.length)[0]; if (found) return `https://raw.githubusercontent.com/${got.owner}/${got.repo}/${got.commit}/${found.path.split("/").map(encodeURIComponent).join("/")}`; } return ""; };

const sentence = (s, hosts) => ({
  hold: () => "Hold the checked files by address.",
  page: () => `Show ${s.fields[0]}, every file answered from held pieces.`,
  machine: () => `Wake a Linux machine: ${s.fields[1]} MiB of memory, ${s.fields[2]} MiB of disk.`,
  fetch: () => `Fetch ${s.fields[1]} from ${hosts[s.fields[0]] ?? "a host that is not listed"}.`,
  run: () => `Run "${s.fields[1]}", ${s.fields[0] ? `may reach ${hosts.slice(0, s.fields[0]).join(", ")}` : "with no network"}.`,
  keep: () => "Keep the result by address, so the steps above are not repeated.",
  port: () => "Show the port the app opens.",
  refuse: () => "No rule recognises this repository.",
}[s.step]());
const runs = (read) => (read.app.lane === 1 || read.app.lane === 4) && read.sound;   // lane 4: built here first, then shown as a page
// The card is made from what the running projection says (`read`), not from anything kept beside it.
// `run` is a path in the app origin; the card joins it to the app origin it was mounted with and checks the result.
const cardOf = (record, read) => ({ address: record.address, commit: read.app.commit, files: record.files, bytes: record.bytes, kind: KINDS[read.app.kind], runsIn: LANES[read.app.lane], hosts: read.hosts, reaches: read.reaches ?? [], sets: read.sets ?? [], steps: read.plan.map((s) => sentence(s, read.hosts)),
  model: record.model, projection: record.code, libraries: (record.libraries ?? []).length, missed: (record.missed ?? []).length,
  built: record.built ?? null, buildSteps: record.buildSteps ?? null,
  run: runs(read) ? `/run/${(record.built ?? read.app.manifest).slice(7)}/${record.built ? "index.html" : read.app.entry}` : null,
  why: !read.sound ? "The model's own check of its plan did not hold, so nothing was started." : read.app.lane === 1 || read.app.lane === 4 ? null : read.app.lane === 2 ? "This needs Node in the tab, which the home page does not carry yet." : read.app.lane === 3 ? "This needs the Linux machine, which runs in the Hologram desktop app." : "Hologram has no rule for this kind of repository yet." });

async function search(text) {
  const t0 = performance.now(), q = String(text).trim().slice(0, 120); if (!q) return { rows: [], ms: 0 };
  const answer = await fetch(`https://api.github.com/search/repositories?q=${encodeURIComponent(`${q} in:name,description`)}&sort=stars&order=desc&per_page=6`, { headers: { accept: "application/vnd.github+json" }, credentials: "omit", referrerPolicy: "no-referrer" });
  if (answer.status === 403 || answer.status === 429) throw new Error("GitHub's search limit for this network address is used up for a minute.");
  if (!answer.ok) throw new Error(`GitHub answered ${answer.status}.`);
  const kept = memo(), icons = pics();
  return { ms: Math.round(performance.now() - t0), rows: ((await answer.json()).items ?? []).map((r) => ({ address: r.full_name, title: r.name, owner: r.owner?.login ?? "", about: r.description ?? "", stars: r.stargazers_count ?? 0, language: r.language ?? "", licence: r.license?.spdx_id ?? "", avatar: r.owner?.avatar_url ? `${r.owner.avatar_url}&s=72` : "", picture: icons[r.full_name.toLowerCase()] ?? "", held: !!kept[r.full_name.toLowerCase()] })) };
}

async function open(address, say = () => {}) {
  const t0 = performance.now(), where = parseAddress(address), name = `${where.owner}/${where.repo}${where.ref ? `@${where.ref}` : ""}`.toLowerCase(), times = {};
  const had = memo()[name], store = await caches.open(STORE), put = (addr, bytes, type = "application/octet-stream") => store.put(key(addr), new Response(bytes, { headers: { "content-type": type } }));
  const held = async (addr) => { const r = await store.match(key(addr)); if (!r) return null; const b = new Uint8Array(await r.arrayBuffer()); return kappa(b) === addr ? b : null; };
  if (had) {   // repeat start: the kept projection of this app's model, held to its address and run again. LexLean and GitHub are not asked.
    const bytes = await held(had), record = bytes && JSON.parse(dec.decode(bytes)), code = record && record.rules === (await rulesAddress) && (await held(record.code));
    if (code) { const t = performance.now(), read = await readProjection(code, load); if (!runs(read) || !(await askDoor({ have: [record.built ?? read.app.manifest, ...(record.libraries ?? []).map((x) => x[1])] })).missing?.length) return { card: cardOf(record, read), start: "repeat", ms: Math.round(performance.now() - t0), times: { run: Math.round(performance.now() - t) }, fetched: 0, record: had }; }
  }
  let t = performance.now();
  say("read"); const got = await readRepository(address); times.github = performance.now() - t; t = performance.now();
  const f = facts(got.files, got.repo), [{ project, openMs }, rules] = await Promise.all([lexlean, rulesText]); times.lexleanWait = performance.now() - t; times.lexleanOpen = openMs; t = performance.now();
  say("model"); let projection; try { projection = project(modelText(rules, { ...got, facts: f, entry: f.shellEntry ?? f.entry ?? "index.html", memory: 2048, disk: 1536 })); }
  catch (error) { throw Object.assign(new Error("This repository's model could not be written, so nothing was started."), { reason: [error.message, ...(error.problems ?? [])].join("; ").slice(0, 400) }); }
  times.project = performance.now() - t; t = performance.now();
  const read = await readProjection(projection.code, load); times.run = performance.now() - t; t = performance.now();
  if (read.app.manifest !== got.manifestKappa || read.app.commit !== got.commit) throw new Error("The projection does not name the files that were read.");
  const record = { profile: "hologram/app/3", address: `${got.owner}/${got.repo}`, model: projection.modelKappa, code: projection.codeKappa, rules: await rulesAddress, lexlean: projection.sourceId ?? null, files: got.files.length, bytes: got.fetchedBytes, facts: f };
  await Promise.all([put(projection.modelKappa, projection.modelBytes, "text/plain"), put(projection.codeKappa, projection.code, "text/javascript")]);
  if (runs(read)) {   // only what will run is handed over; the door hashes each piece again and keeps only a match
    // A web app with a build (lane 4): the plan's install and build steps are carried out here, in the Hologram shell's
    // own container, and the folder the build wrote is what is shown. Only the install step may reach the model's host.
    // Built once: a build is named by the address of what went into it (the source manifest, the rules, the plan, the hosts).
    // If that name is known here and the app origin still holds every piece, the build and its downloads are not repeated,
    // whatever the repository is called now.
    const once = read.app.lane === 4 ? `/built/${kappa(enc.encode(JSON.stringify(["built", got.manifestKappa, await rulesAddress, read.plan, read.reaches ?? [], read.sets ?? []]))).slice(7)}` : null;
    const before = once ? await store.match(once).then((r) => (r ? r.json() : null)).catch(() => null) : null;
    if (before && /^blake3:[0-9a-f]{64}$/.test(before.built ?? "") && !(await askDoor({ have: [before.built, ...(before.libraries ?? []).map((x) => x[1])] })).missing?.length) { Object.assign(record, before); times.builtBefore = 1; }
    else {
    let shown = got, entry = read.app.entry;
    if (read.app.lane === 4) {
      const tb = performance.now(), answer = await askBuilder({ build: { got: { manifestKappa: got.manifestKappa, files: got.files.map((x) => ({ path: x.path, bytes: x.bytes })) }, read: { sound: read.sound, app: { lane: read.app.lane }, hosts: read.hosts, plan: read.plan }, rules: await rulesAddress } }, (command) => say(command.startsWith("npm install") ? "install" : "build"));
      if (!answer.built) throw Object.assign(new Error(`This app's build did not finish: ${String(answer.failed ?? "no answer").slice(0, 160)}.`), { reason: answer.reason ?? null });
      // Nothing the builder says is taken on its word: each file is hashed here, and the manifest must name the source it was built from.
      const b = answer.built, tree = JSON.parse(dec.decode(b.manifestBytes)), named = new Map(tree.files.map(([p, k]) => [p, k]));
      const files = b.files.map((x) => ({ path: x.path, bytes: x.bytes, kappa: kappa(x.bytes), size: x.bytes.length }));
      if (tree.built?.from !== got.manifestKappa || files.length !== named.size || files.some((x) => named.get(x.path) !== x.kappa) || !named.has("index.html")) throw new Error("The built files do not match what the builder said they were.");
      shown = { files, manifestBytes: b.manifestBytes, manifestKappa: kappa(b.manifestBytes), base: typeof tree.built.base === "string" ? tree.built.base : null, steps: b.steps, outside: b.outside };
      entry = "index.html"; record.built = shown.manifestKappa; record.builtFiles = shown.files.length; record.buildSteps = shown.steps; record.buildOutside = shown.outside; times.build = performance.now() - tb; for (const s of shown.steps) times[`build.${s.step}`] = s.ms;
    }
    const give = [...new Map(shown.files.map((x) => [x.kappa, x.bytes])).entries()].map(([addr, bytes]) => ({ address: addr, bytes })); give.push({ address: shown.manifestKappa, bytes: shown.manifestBytes });
    // outside libraries the first page names: fetched once here, kept by address, never asked for again (libs.mjs)
    const tl = performance.now(), page = shown.files.find((x) => x.path === entry), libs = page ? await keep(outside(dec.decode(page.bytes)).filter((u) => !shown.base || !u.startsWith(shown.base.replace(/^(https?:)?\/\//, "https://")))) : { libraries: [], pieces: [], missed: [] };
    give.push(...libs.pieces); record.libraries = libs.libraries; record.missed = libs.missed; times.libraries = performance.now() - tl; t += times.libraries;
    const kept = await askDoor({ give, policy: { manifest: shown.manifestKappa, hosts: read.app.lane === 4 ? read.reaches : read.hosts, libraries: libs.libraries } });
    if (kept.failed || kept.refused) throw new Error(kept.failed ?? `the app origin refused ${kept.refused} pieces`);
    if (once) await store.put(once, new Response(JSON.stringify({ built: record.built, builtFiles: record.builtFiles, buildSteps: record.buildSteps, buildOutside: record.buildOutside, libraries: record.libraries, missed: record.missed }), { headers: { "content-type": "application/json" } }));
    }
  }
  const bytes = enc.encode(JSON.stringify(record)), recordAddress = kappa(bytes); await put(recordAddress, bytes, "application/json");
  localStorage.setItem(MEMO, JSON.stringify({ ...memo(), [name]: recordAddress })); const icon = iconOf(got); if (icon) localStorage.setItem(PICS, JSON.stringify({ ...pics(), [`${got.owner}/${got.repo}`.toLowerCase()]: icon })); times.kept = performance.now() - t;
  return { card: cardOf(record, read), start: "first", ms: Math.round(performance.now() - t0), times: Object.fromEntries(Object.entries({ ...times, ...Object.fromEntries(Object.entries(got.ms).map(([k, v]) => [`github.${k}`, v])) }).map(([k, v]) => [k, Math.round(v)])), fetched: got.fetchedBytes, calls: got.calls, record: recordAddress };
}

addEventListener("message", async (event) => {
  if (event.origin !== from || event.source !== parent) return;
  const { id, search: q, open: address, shelf } = event.data ?? {}, reply = (body) => parent.postMessage({ id, ...body }, from);
  try {
    if (q !== undefined) reply(await search(q));
    else if (address) reply(await open(address, (word) => reply({ progress: word })));
    else if (shelf) reply({ held: Object.keys(memo()) });
  } catch (error) { reply({ failed: String(error?.message ?? error), code: error?.code ?? null, reason: error?.reason ?? null }); }
});
parent.postMessage({ engine: "ready" }, from);
