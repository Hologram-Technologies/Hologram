// The app origin's service worker: the only thing that answers /run/<manifest hex>/<path>. It reads the manifest and
// the file from this origin's piece store, hashes each again (BLAKE3) and answers only on a match, with the policy
// header made from the hosts the app's model names. A path the manifest does not list, or bytes that do not match,
// get a refusal and never reach the network. Hand-written, read and tested; not projected and not proved.
import { kappa } from "./lib/blake3.mjs";

const STORE = "hologram.kappa", dec = new TextDecoder();
const TYPES = { html: "text/html; charset=utf-8", htm: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", ico: "image/x-icon", woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", eot: "application/vnd.ms-fontobject", wasm: "application/wasm", txt: "text/plain; charset=utf-8", md: "text/plain; charset=utf-8", map: "application/json", mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", mp4: "video/mp4", webm: "video/webm" };
const stats = { served: 0, servedBytes: 0, refused: 0 }, manifests = new Map();

async function held(hex) {
  const store = await caches.open(STORE), had = await store.match(`/kappa/${hex}`);
  if (!had) return null;
  const bytes = new Uint8Array(await had.arrayBuffer());
  if (kappa(bytes) !== `blake3:${hex}`) { stats.refused++; return false; }
  return bytes;
}
const no = (status, why) => new Response(why, { status, headers: { "content-type": "text/plain; charset=utf-8", "x-hologram": "refused" } });

// Outside libraries kept on a first start (libs.mjs). The first page's outside scripts and style sheets are pointed at
// /lib/<manifest hex>/<piece hex> in this origin, which is answered from the same checked pieces, and only for a
// piece this app's policy lists. A script that builds an outside address by itself is not covered here.
const norm = (ref, base) => { try { const text = String(ref).trim(); if (!base && !/^(https?:)?\/\//i.test(text)) return null; const u = new URL(text.startsWith("//") ? "https:" + text : text, base); if (!/^https?:$/.test(u.protocol)) return null; u.protocol = "https:"; u.hash = ""; return u.href; } catch { return null; } };
const ATTR = (name) => new RegExp("(\\b" + name + "\\s*=\\s*)(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i");
function inPage(text, hex, libs) {
  if (!libs.size) return text;
  return text.replace(/<(script|link)\b[^>]*>/gi, (tag, kind) => {
    const name = kind.toLowerCase() === "script" ? "src" : "href", hit = ATTR(name).exec(tag); if (!hit) return tag;
    const lib = libs.get(norm(hit[2] ?? hit[3] ?? hit[4] ?? "")); if (!lib) return tag;
    return tag.replace(ATTR(name), (all, lead) => lead + '"/lib/' + hex + "/" + lib.k + '"').replace(/\s(integrity|crossorigin)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "").replace(/\scrossorigin(?=[\s>])/gi, "");
  });
}
async function library(hex, k) {
  if (!manifests.has(hex)) await answer(hex, "");   // loads the manifest and its policy
  const manifest = manifests.get(hex), found = manifest && [...manifest.libs].find(([, v]) => v.k === k); if (!found) return no(404, "this app keeps no such library");
  const [url, lib] = found; let body = await held(k); if (!body) return no(409, "a piece is missing, or its bytes do not match its address");
  stats.served++; stats.servedBytes += body.length;
  if (/css/i.test(lib.type)) body = dec.decode(body).replace(/url\(\s*(["']?)([^"')]+)\1\s*\)|@import\s+(["'])([^"']+)\3/g, (all, q, a, q2, b) => { const ref = a ?? b, to = /^(data|blob):/i.test(ref.trim()) ? null : manifest.libs.get(norm(ref, url)); return to ? (a != null ? 'url("/lib/' + hex + "/" + to.k + '")' : '@import "/lib/' + hex + "/" + to.k + '"') : all; });
  return new Response(body, { headers: { "content-type": lib.type, "x-hologram-kappa": "blake3:" + k, "cache-control": "no-store" } });
}

async function answer(hex, path) {
  let manifest = manifests.get(hex);
  if (!manifest) {
    const bytes = await held(hex); if (!bytes) return no(bytes === false ? 409 : 404, "the manifest is not held, or its bytes do not match its address");
    const record = JSON.parse(dec.decode(bytes)), policy = await (await caches.open(STORE)).match(`/policy/${hex}`);
    const kept = policy ? await policy.json() : {};
    manifest = { files: new Map(record.files.map(([p, k, size]) => [p, { k, size }])), hosts: kept.hosts ?? [], base: typeof record.built?.base === "string" && record.built.base ? record.built.base : null, libs: new Map((kept.libraries ?? []).map(([u, k, t]) => [u, { k: k.slice(7), type: t }])) };
    manifests.set(hex, manifest);
  }
  let file = manifest.files.get(path) ?? manifest.files.get(`${path}${path === "" || path.endsWith("/") ? "" : "/"}index.html`);
  if (!file) return no(404, "the manifest lists no such file");
  const bytes = await held(file.k.slice(7));
  if (!bytes) return no(409, "a piece is missing, or its bytes do not match its address");
  stats.served++; stats.servedBytes += bytes.length;
  // What the app may reach: itself, and the hosts its model names (https only). Nothing else, for any kind of request.
  const reach = ["'self'", ...manifest.hosts.map((h) => `https://${h}`)].join(" ");
  const type = TYPES[(path.split(".").pop() ?? "").toLowerCase()] ?? "application/octet-stream";
  const own = (text) => (manifest.base ? text.split(manifest.base).join(`/run/${hex}/`) : text);
  const body = type.startsWith("text/html") ? inPage(own(dec.decode(bytes)), hex, manifest.libs) : manifest.base && /^text\/(javascript|css)/.test(type) ? own(dec.decode(bytes)) : bytes;
  return new Response(body, { headers: { "content-type": type, "x-content-type-options": "nosniff", "x-hologram-kappa": file.k, "cache-control": "no-store",
    "content-security-policy": `default-src ${reach} 'unsafe-inline' 'unsafe-eval' data: blob:; connect-src ${reach}; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'self'` } });
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("message", (e) => { if (e.data === "stats") e.source.postMessage({ stats }); if (e.data?.forget) manifests.delete(e.data.forget); });
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url), m = /^\/run\/([0-9a-f]{64})\/(.*)$/.exec(url.pathname);
  if (url.origin !== self.location.origin) { e.respondWith(fetch(e.request)); return; }   // the page's own policy header decides this
  const l = /^\/lib\/([0-9a-f]{64})\/([0-9a-f]{64})$/.exec(url.pathname);
  if (l) { e.respondWith(library(l[1], l[2]).catch((error) => no(500, String(error?.message ?? error)))); return; }
  if (!m && e.request.mode !== "navigate" && !/^\/(boot\.|app-sw\.js|stage\.mjs|lib\/|kappa\/|policy\/)/.test(url.pathname)) {
    e.respondWith((async () => {
      const client = e.clientId ? await self.clients.get(e.clientId) : null, at = /\/run\/([0-9a-f]{64})\//.exec(client?.url ?? "") ?? /\/run\/([0-9a-f]{64})\//.exec(e.request.referrer ?? "");
      return at ? answer(at[1], decodeURIComponent(url.pathname.slice(1))).catch((error) => no(500, String(error?.message ?? error))) : fetch(e.request);
    })()); return;
  }
  if (m) e.respondWith(answer(m[1], decodeURIComponent(m[2])).catch((error) => no(500, String(error?.message ?? error))));
});
