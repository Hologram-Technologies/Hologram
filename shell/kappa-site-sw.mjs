// kappa-site-sw.mjs: the service worker that turns any mirror's address into the checked site (kappa-site.mjs).
// A mirror serves it as .kappa/loader/kappa-site-sw.mjs beside the modules it imports, and a one-line kappa-site-sw.mjs
// at its root that imports it, so its scope is the whole mirror. It is registered by the mirror's loader page with ?channel=<first promotion CID>&mirrors=<JSON list of base URLs>.
// Every page and file of the site is answered from the site object, each block checked against its κ, the version
// the one the channel names. The mirror it was loaded from is one block source among the others, nothing more.
// Its checkpoint is kept in this origin's Cache Storage, so a later visit cannot be moved to an older version.
import { ready } from "./hash.mjs";
import { openSite, keysFor } from "./kappa-site.mjs";

const params = new URL(self.location.href).searchParams;
const CHANNEL = params.get("channel");
const MIRRORS = (() => { try { return JSON.parse(params.get("mirrors") ?? "[]").filter((m) => /^https?:\/\/.+\/$/.test(m)); } catch { return []; } })();
const GATEWAYS = (() => { try { return JSON.parse(params.get("gateways") ?? "[]").filter((g) => /^https:\/\/[^/]+$/.test(g)); } catch { return []; } })();
const HOME = new URL("./", self.location.href).href;
// How often a newer promotion is looked for: once a minute, unless the loader page names another interval.
const LOOK = (() => { const n = Number(params.get("look") ?? 60000); return Number.isFinite(n) && n >= 0 ? n : 60000; })();

// The rules app the channel decision is asked of (kappa-decide.mjs) is a file beside the loader. It is kept when first
// read, so the worker can decide with no network. The app checks its own digests when it loads, as before.
const RULES = new URL("./kappa-rules/kappa-storage.holo", import.meta.url).href;
const network = self.fetch.bind(self);
self.fetch = async (input, init) => {
  if ((typeof input === "string" ? input : input?.url ?? String(input)) !== RULES) return network(input, init);
  const cache = await caches.open("kappa-site");
  try { const r = await network(input, init); if (r.ok) { await cache.put(RULES, r.clone()); return r; } } catch { /* no network: the copy kept */ }
  return (await cache.match(RULES)) ?? new Response(null, { status: 504 });
};

// The checkpoint, between visits: Cache Storage keyed by name, bytes or text.
const keep = {
  async get(k) { const c = await caches.open("kappa-site"); const r = await c.match("https://kappa.local/" + encodeURIComponent(k)); if (!r) return undefined; return k.startsWith("blob:") ? new Uint8Array(await r.arrayBuffer()) : await r.text(); },
  async set(k, v) { const c = await caches.open("kappa-site"); await c.put("https://kappa.local/" + encodeURIComponent(k), new Response(v)); },
};

// The blocks this device holds, in the same Cache Storage: a release once whole opens with no mirror at all.
const held = {
  async get(cid) { const r = await (await caches.open("kappa-site")).match("https://kappa.local/block/" + cid); return r ? new Uint8Array(await r.arrayBuffer()) : undefined; },
  async set(cid, bytes) { await (await caches.open("kappa-site")).put("https://kappa.local/block/" + cid, new Response(bytes)); },
};

let opening = null, openedAt = 0;
function site() {
  // Look for a newer promotion at most once every LOOK ms; each look is checked like the first.
  if (!opening || Date.now() - openedAt > LOOK) {
    openedAt = Date.now();
    const was = opening;
    opening = ready.then(() => openSite({ channel: CHANNEL, mirrors: [...new Set([HOME, ...MIRRORS])], gateways: GATEWAYS, keep, held }))
      .catch((e) => (was ? was : Promise.reject(e)));
  }
  return opening;
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || !url.href.startsWith(HOME)) return;
  const rel = url.pathname.slice(new URL(HOME).pathname.length);
  if (rel === "kappa-site-sw.mjs" || rel.startsWith(".kappa/")) return; // the loader itself, the hint and the blocks
  event.respondWith((async () => {
    try {
      const s = await site();
      for (const key of keysFor("/" + rel)) {
        const f = await s.file(key);
        if (f) return new Response(f.bytes, { status: 200, headers: { "content-type": f.type, "x-kappa-version": s.version, "x-kappa-seq": String(s.seq), "x-kappa-taken": s.taken ?? "", "x-kappa-refused": s.refused.map((r) => r.why).join(",") } });
      }
      const missing = await s.file("404.html");
      return new Response(missing?.bytes ?? "Not in this site", { status: 404, headers: { "content-type": missing?.type ?? "text/plain; charset=utf-8" } });
    } catch (e) {
      return new Response(`This site could not be opened and checked from any mirror (${e.code ?? e.message}).`, { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
    }
  })());
});
