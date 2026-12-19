const params = new URLSearchParams(location.search), K = "hologram.probe";
const write = params.get("write");
if (write !== null) { localStorage.setItem(K, write); await (await caches.open(K)).put("/probe", new Response(write)); }
const cached = await caches.open(K).then((c) => c.match("/probe")).then((r) => (r ? r.text() : null));
const seen = { origin: location.origin, framed: parent !== window, local: localStorage.getItem(K), cache: cached, sw: Boolean(navigator.serviceWorker?.controller), databases: (await indexedDB.databases?.())?.map((d) => d.name).slice(0, 8) ?? null };
document.body.textContent = JSON.stringify(seen);
if (parent !== window && !params.get("frame")) parent.postMessage({ probe: seen }, "*");
// ?frame=<url>: frame that page and pass its answer up, for an A-B-A chain (the shell, a page of its own, the shell again).
const inner = params.get("frame");
if (inner) { addEventListener("message", (e) => { if (e.data?.probe) parent.postMessage({ probe: { ...e.data.probe, via: location.origin } }, "*"); }); const f = document.createElement("iframe"); f.src = inner; document.body.append(f); }
