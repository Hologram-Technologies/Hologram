// build-stress.html: for the build stress test only, in a browser tab. Takes the apps build-read.mjs kept
// (stress/tobuild.json: source pieces by address and the plan the rules give), has each one installed and built in
// the builder origin (origin/builder.mjs: the Hologram shell's own container), hashes every built file, hands the
// built pieces to the app origin's door, shows the app as the card does, and writes what happened to window.stress.
// ?only=a,b picks apps by a part of their address; ?limit=seconds is the time one step may take (default 150).
import { outside, keep } from "./libs.mjs";
import { kappa } from "./lib/blake3.mjs";
const q = new URLSearchParams(location.search), only = (q.get("only") ?? "").split(",").filter(Boolean), limit = Number(q.get("limit") ?? 150) * 1000, dec = new TextDecoder();
const at = (n) => `${location.protocol}//${location.hostname}:${Number(location.port) + n}`, APP = at(1), BUILDER = at(3);
const out = (window.stress = { done: false, step: "start", apps: [] });
const { apps: all, rules } = await (await fetch("/stress/tobuild.json")).json(), apps = only.length ? all.filter((a) => only.some((o) => a.address.toLowerCase().includes(o.toLowerCase()))) : all; out.count = apps.length;
let seq = 0, onStage = null; const waiting = new Map(), frames = {};
const opened = (name, src, word) => new Promise((resolve) => { const f = document.createElement("iframe"); f.hidden = true; f.allow = "cross-origin-isolated"; f.src = src; frames[name] = f;
  addEventListener("message", (e) => { if (e.source !== f.contentWindow) return; const d = e.data ?? {}; if (d[word]) { if (word === "door") out.worker = !!d.worker; resolve(f.contentWindow); } if (typeof d.progress === "string") { out.step = `${out.app}: ${d.progress}`; return; } const w = waiting.get(d.id); if (w) { waiting.delete(d.id); w(d); } });
  document.body.append(f); });
addEventListener("message", (e) => { if (e.origin === APP && e.data?.stage && onStage) onStage(e.data); });
const door = await opened("door", `${APP}/boot.html?from=${location.port}`, "door"), builder = await opened("builder", `${BUILDER}/builder.html?from=${location.port}`, "builder");
const ask = (win, origin, body) => new Promise((resolve) => { const id = `s${++seq}`; waiting.set(id, resolve); win.postMessage({ id, ...body }, origin); });
const frame = document.getElementById("app"), tick = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
const run = (manifest, health) => new Promise((resolve) => {
  const t = performance.now(), got = {}, end = () => { clearTimeout(timer); onStage = null; resolve(got); }, timer = setTimeout(() => { got.timedOut = true; end(); }, 15000);
  onStage = (d) => { if (d.stage === "shown") { got.shownMs = Math.round(performance.now() - t); if (!health) end(); } else if (d.stage === "failed") { got.failed = d.why; end(); } else if (d.stage === "health") { got.health = { title: d.title, nodes: d.nodes, text: d.text, errors: d.errors, failedLoads: d.failedLoads, failed: d.failed, refused: d.refused }; end(); } };
  frame.src = `${APP}/run/${manifest.slice(7)}/index.html`;
});
for (const app of apps) {
  const row = { address: app.address, tool: app.tool, lock: app.lock, sourceFiles: app.files.length }; out.app = app.address; out.step = `${app.address}: reading pieces`; out.apps.push(row);
  try {
    let t = performance.now();
    const files = await Promise.all(app.files.map(async ([path, k]) => ({ path, bytes: new Uint8Array(await (await fetch(`/stress/kappa/${k.slice(7)}`)).arrayBuffer()) })));
    const answer = await ask(builder, BUILDER, { build: { got: { manifestKappa: app.source, files }, read: q.get("build") ? { ...app.read, plan: app.read.plan.map((st) => (st.step === "run" && st.fields[1] === "npm run build" ? { ...st, fields: [st.fields[0], q.get("build")] } : st)) } : q.get("sets") ? { ...app.read, sets: q.get("sets").split(",") } : app.read, rules, limit } }); row.buildMs = Math.round(performance.now() - t);
    row.isolated = answer.isolated ?? null; if (!answer.built) { Object.assign(row, { failed: answer.failed, steps: answer.steps, reason: String(answer.reason ?? "").slice(-3000) }); continue; }
    const b = answer.built, tree = JSON.parse(dec.decode(b.manifestBytes)), named = new Map(tree.files.map(([p, k]) => [p, k])), built = b.files.map((x) => ({ path: x.path, bytes: x.bytes, kappa: kappa(x.bytes) }));
    if (tree.built?.from !== app.source || built.length !== named.size || built.some((x) => named.get(x.path) !== x.kappa)) { row.failed = "the built files do not match what the builder said they were"; continue; }
    const manifest = kappa(b.manifestBytes), page = built.find((x) => x.path === "index.html"), base = tree.built.base; row.sets = app.read.sets ?? []; row.links = page ? [...dec.decode(page.bytes).matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]).slice(0, 4) : [];
    const libs = await keep(outside(dec.decode(page.bytes)).filter((u) => !base || !u.startsWith(base.replace(/^(https?:)?\/\//, "https://"))));
    Object.assign(row, { built: true, steps: b.steps, outside: b.outside, refusedHosts: b.refused, files: built.length, bytes: built.reduce((n, x) => n + x.bytes.length, 0), base: base ?? null, libraries: libs.libraries.length });
    const give = [...new Map(built.map((x) => [x.kappa, x.bytes])).entries()].map(([address, bytes]) => ({ address, bytes })); give.push({ address: manifest, bytes: b.manifestBytes }, ...libs.pieces);
    const kept = await ask(door, APP, { give, policy: { manifest, hosts: [], libraries: libs.libraries } }); row.refusedPieces = kept.refused ?? kept.failed ?? 0;
    row.first = await run(manifest, true); frame.src = "about:blank"; await tick();
    const times = []; for (let n = 0; n < 3; n++) { const r = await run(manifest, false); if (r.shownMs != null && !r.failed) times.push(r.shownMs); frame.src = "about:blank"; await tick(); }
    times.sort((x, y) => x - y); row.repeat = { n: times.length, median: times[times.length >> 1] ?? null };
  } catch (error) { row.failed = `test page: ${String(error?.message ?? error).slice(0, 160)}`; }
}
out.done = true; out.step = "done";
