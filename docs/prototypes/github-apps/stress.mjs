// stress.html: for the stress test only. Takes the apps stress-read.mjs kept (stress/apps.json, pieces under
// stress/kappa/), hands each app's pieces to the app origin's door (origin/boot.mjs, which hashes each again), then
// runs every app in a sandboxed frame of the app origin exactly as the card does, and writes what happened to
// window.stress. The engine's GitHub read is not used here: its hourly limit would stop the test after 30 apps.
import { outside, keep } from "./libs.mjs";
const APP = `${location.protocol}//${location.hostname}:${Number(location.port) + 1}`, out = (window.stress = { done: false, step: "start", hidden: document.hidden, apps: [] });
const tick = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
const { apps } = await (await fetch("/stress/apps.json")).json(); out.count = apps.length;
let seq = 0, onStage = null; const waiting = new Map();
const door = await new Promise((resolve) => {
  const f = document.createElement("iframe"); f.hidden = true; f.src = `${APP}/boot.html?from=${location.port}`;
  addEventListener("message", (e) => { if (e.origin !== APP) return; const d = e.data ?? {}; if (e.source === f.contentWindow) { if (d.door) { out.worker = !!d.worker; resolve(f.contentWindow); } const w = waiting.get(d.id); if (w) { waiting.delete(d.id); w(d); } } else if (d.stage && onStage) onStage(d); });
  document.body.append(f);
});
const ask = (body) => new Promise((resolve) => { const id = ++seq; waiting.set(id, resolve); door.postMessage({ id, ...body }, APP); });
const frame = document.getElementById("app");
const run = (app, health) => new Promise((resolve) => {
  const t = performance.now(), got = {}, end = () => { clearTimeout(timer); onStage = null; frame.removeEventListener("load", loaded); resolve(got); };
  const timer = setTimeout(() => { got.timedOut = true; end(); }, 15000);
  const loaded = () => { if (out.worker && frame.src !== "about:blank") { got.shownMs = Math.round(performance.now() - t); end(); } };   // with a service worker there is no stage page to report
  frame.addEventListener("load", loaded);
  onStage = (d) => { if (d.stage === "shown") { got.shownMs = Math.round(performance.now() - t); got.buildMs = d.ms; if (!health) end(); } else if (d.stage === "failed") { got.failed = d.why; end(); } else if (d.stage === "health") { got.health = d; end(); } };
  frame.src = `${APP}/run/${app.manifest.slice(7)}/${app.entry}`;
});
window.stressShow = (i) => run(apps[i], true);
try {
  for (const app of apps) {
    out.step = `first ${app.address}`; const row = { address: app.address, files: app.files, bytes: app.bytes, readMs: app.readMs };
    let t = performance.now();
    const give = await Promise.all([...app.pieces, app.manifest].map(async (k) => ({ address: k, bytes: new Uint8Array(await (await fetch(`/stress/kappa/${k.slice(7)}`)).arrayBuffer()) })));
    const tl = performance.now(), entryKappa = new Map(JSON.parse(new TextDecoder().decode(give.at(-1).bytes)).files.map(([p, k]) => [p, k])).get(app.entry), page = give.find((g) => g.address === entryKappa);
    const libs = page ? await keep(outside(new TextDecoder().decode(page.bytes))) : { libraries: [], pieces: [], missed: [] }; give.push(...libs.pieces); Object.assign(row, { libraries: libs.libraries.length, libraryBytes: libs.bytes ?? 0, missed: libs.missed, librariesMs: Math.round(performance.now() - tl) });
    const kept = await ask({ give, policy: { manifest: app.manifest, hosts: app.hosts, libraries: libs.libraries } }); row.giveMs = Math.round(performance.now() - t); row.refused = kept.refused ?? kept.failed ?? 0;
    Object.assign(row, { first: await run(app, true) }); out.apps.push(row); frame.src = "about:blank"; await tick();
  }
  for (const [i, app] of apps.entries()) {
    out.step = `repeat ${app.address}`; const times = [];
    for (let n = 0; n < 5; n++) { const r = await run(app, false); if (r.shownMs != null && !r.failed) times.push(r.shownMs); frame.src = "about:blank"; await tick(); }
    times.sort((a, b) => a - b); out.apps[i].repeat = { n: times.length, min: times[0] ?? null, median: times[times.length >> 1] ?? null, max: times.at(-1) ?? null };
  }
} catch (error) { out.error = String(error?.message ?? error); }
out.done = true; out.step = "done";
