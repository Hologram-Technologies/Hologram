// kappa-site-sw.mjs: the service worker that turns any mirror's address into the checked site (kappa-site.mjs).
// A mirror serves it at its root as kappa-site-sw.js, this module and all it imports joined into one classic script
// (kappa-site-build workerScript), so its scope is the whole mirror and a browser without module workers runs it. It is registered by the mirror's loader page with ?channel=<first promotion CID>&mirrors=<JSON list of base URLs>.
// Every page and file of the site is answered from the site object, each block checked against its κ, the version
// the one the channel names. The mirror it was loaded from is one block source among the others, nothing more.
// Its checkpoint is kept in this origin's Cache Storage, so a later visit cannot be moved to an older version.
import { ready } from "./hash.mjs";
import { openSite, openBlocks, readRules, keysFor } from "./kappa-site.mjs";
import { source, looks, loader, serves, after } from "./kappa-decide.mjs";

const params = new URL(self.location.href).searchParams;
const CHANNEL = params.get("channel");
const MIRRORS = (() => { try { return JSON.parse(params.get("mirrors")).filter((m) => /^https?:\/\/.+\/$/.test(m)); } catch { return []; } })();
const GATEWAYS = (() => { try { return JSON.parse(params.get("gateways")).filter((g) => /^https:\/\/[^/]+$/.test(g)); } catch { return []; } })();
const HOME = new URL("./", self.location.href).href;
// How often a newer promotion is looked for, in whole milliseconds: the loader page names it.
const LOOK = Math.max(0, Number.parseInt(params.get("look"), 10) | 0);

// The checkpoint, between visits: Cache Storage keyed by name, bytes or text.
const keep = {
  async get(k) { const c = await caches.open("kappa-site"); const r = await c.match("https://kappa.local/" + encodeURIComponent(k)); if (!r) return undefined; return k.startsWith("blob:") ? new Uint8Array(await r.arrayBuffer()) : await r.text(); },
  async set(k, v) { const c = await caches.open("kappa-site"); await c.put("https://kappa.local/" + encodeURIComponent(k), new Response(v)); },
};

// The blocks this device holds, in the same Cache Storage: a release once whole opens with no mirror at all.
const held = {
  async get(cid) { const r = await (await caches.open("kappa-site")).match("https://kappa.local/block/" + cid); if (!r) return undefined; return new Uint8Array(await r.arrayBuffer()); },
  async set(cid, bytes) { await (await caches.open("kappa-site")).put("https://kappa.local/block/" + cid, new Response(bytes)); },
};

// The rules app the decisions are asked of (kappa-decide.mjs) is a κ object like any file of the site: the loader page
// names its κ, its blocks come from this device or any mirror, each checked, and they are held with the others.
source.get = async () => { await ready; return new Response(await readRules(params.get("rules"), openBlocks({ mirrors: [...new Set([HOME, ...MIRRORS])], gateways: GATEWAYS, held }).keeping)); };

// Whether a newer promotion is looked for now is the rule's answer (ChannelStep.looksAgain); each look is checked like
// the first, and a look that fails leaves the site opened before. One question at a time, shared by every request.
let opening = null, openedAt = 0, asking = null;
const again = {
  look: () => {
    openedAt = Date.now();
    const was = opening;
    // Which site this look leaves open is the rule's answer (ChannelStep.afterLook): the new one, the one before, or none.
    opening = ready.then(() => Promise.allSettled([openSite({ channel: CHANNEL, mirrors: [...new Set([HOME, ...MIRRORS])], gateways: GATEWAYS, keep, held, oneStore: true }), was]))
      .then(async ([now, before]) => ({ now: () => now.value, before: () => before.value, none: () => Promise.reject(now.reason) })[await after({ now: opened(now), before: opened(before) })]());
    return opening;
  },
  wait: () => opening,
};
const site = () => (asking ??= looks({ opened: opening !== null, elapsed: Math.max(0, Date.now() - openedAt), look: LOOK }).then((answer) => again[answer]()).finally(() => { asking = null; }));

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
// A loader page asks what it does next; the answer is the rule's (ChannelStep.loaderReloads).
self.addEventListener("message", (e) => e.waitUntil(loader(Math.max(0, Math.trunc(e.data.since))).then((answer) => e.ports[0].postMessage(answer))));
// A settled promise as the rules read a fact: 1 when it gave something, 2 when it gave nothing, 0 when it failed.
const found = (r) => ({ fulfilled: 2 - Number(Boolean(r.value)), rejected: 0 })[r.status];
// An opening as a fact: 1 when it opened a site, 2 when it did not.
const opened = (r) => ({ fulfilled: 2 - Number(Boolean(r.value)), rejected: 2 })[r.status];
const plain = (text, status) => new Response(text, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

// Whether the worker takes a request is the rule's answer (ChannelStep.oursAnswer), which the browser needs at once:
// the build asked the rules app all sixteen cases and the loader page put them in this worker's address (kappa-site-build
// oursTable). The worker looks its case up and takes the request only on "o" (ours); on anything else it does not
// touch it, and the browser goes on as if there were no worker. What it then serves is the rules' too (serves).
const OURS = String(params.get("ours"));
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url), rel = url.pathname.slice(new URL(HOME).pathname.length);
  const facts = [event.request.method === "GET", url.href.startsWith(HOME), rel === "kappa-site-sw.js", rel.startsWith(".kappa/")];
  ({ o: () => event.respondWith(fromSite(rel)) })[OURS[facts.reduce((i, f) => i * 2 + Number(f), 0)]]?.();
});

async function fromSite(rel) {
  const [s] = await Promise.allSettled([site()]), keys = keysFor("/" + rel);
  const tried = await Promise.allSettled([0, 1, 2].map((i) => Promise.resolve(keys[i]).then((key) => ({ string: () => s.value.file(key), undefined: () => null })[typeof key]())));
  const [page] = await Promise.allSettled([Promise.resolve(s.value).then((v) => v.file("404.html"))]);
  const answer = await serves({ opened: opened(s), found: tried.map(found), page: found(page) });
  const file = (r) => () => new Response(r.value.bytes, { status: 200, headers: { "content-type": r.value.type, "x-kappa-version": s.value.version, "x-kappa-seq": String(s.value.seq), "x-kappa-taken": s.value.taken, "x-kappa-refused": s.value.refused.map((x) => x.why).join(",") } });
  return ({
    serve0: file(tried[0]), serve1: file(tried[1]), serve2: file(tried[2]),
    missing: () => new Response(page.value.bytes, { status: 404, headers: { "content-type": page.value.type } }),
    absent: () => plain("Not in this site", 404),
    unopened: () => plain(`This site could not be opened and checked from any mirror (${String(s.reason?.code)}).`, 503),
  })[answer]();
}
