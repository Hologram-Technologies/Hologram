// The app origin's stage, for a browser that refuses the service worker (the Claude desktop app's pane does).
// The server answers /run/<manifest hex>/<path> with this page only when no service worker took the request. It holds
// no app file. This page reads the manifest and every file from this origin's piece store, hashes each again
// (BLAKE3) and uses only a match, turns each file into a blob address, rewrites the references between files to those
// addresses (HTML attributes, CSS url() and @import, relative imports in scripts), and shows the first file in a
// frame inside this one. The app's document inherits this page's policy, which reaches no outside host.
// Not covered, unlike the service worker: links from one page of the app to another, and addresses a script builds
// in ways the small shim below does not see. Hand-written, read and tested; not projected and not proved.
import { kappa } from "./lib/blake3.mjs";

const t0 = performance.now(), dec = new TextDecoder(), where = /^\/run\/([0-9a-f]{64})\/(.*)$/.exec(location.pathname);
const TYPES = { html: "text/html; charset=utf-8", htm: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", ico: "image/x-icon", woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", eot: "application/vnd.ms-fontobject", wasm: "application/wasm", txt: "text/plain; charset=utf-8", md: "text/plain; charset=utf-8", map: "application/json", mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", mp4: "video/mp4", webm: "video/webm" };
const OUTSIDE = /^([a-z][a-z0-9+.-]*:|\/\/|#)/i, extOf = (path) => (path.split(".").pop() ?? "").toLowerCase();

// Runs inside the app's document, before its own scripts: addresses given as text by a script are turned into the
// same blob addresses. T is path -> blob address, D the folder of the first file.
function shim(T, D, L, B, R) {
  // a built app is written into a frame that has a real address on this origin, so its router can be given the address it was built for
  if (R) try { history.replaceState(null, "", R); } catch {}
  const OUT = /^([a-z][a-z0-9+.-]*:|\/\/|#)/i;
  const lib = (u) => { try { if (!/^(https?:)?\/\//i.test(u)) return u; const x = new URL(u.startsWith("//") ? "https:" + u : u); x.protocol = "https:"; x.hash = ""; return L[x.href] ?? u; } catch { return u; } };
  const map = (u) => { try { if (typeof u !== "string" || !u) return u; if (B && u.startsWith(B)) u = "/" + u.slice(B.length); if (OUT.test(u)) return lib(u); const x = new URL(u, "http://app.invalid/" + D), p = decodeURIComponent(x.pathname.slice(1)); return x.host === "app.invalid" && T[p] ? T[p] + x.hash : u; } catch { return u; } };
  // what went wrong inside the app, counted for whoever tests it (stage.mjs reads this once, a second after load)
  const seen = (window.__stage = { errors: [], failedLoads: 0, refused: 0, failed: [], outside: [] });
  addEventListener("error", (e) => { if (e.target && e.target !== window) { seen.failedLoads++; if (seen.failed.length < 6) seen.failed.push(String(e.target.getAttribute?.("src") ?? e.target.getAttribute?.("href") ?? e.target.localName).slice(0, 100)); } else if (seen.errors.length < 3) seen.errors.push(String(e.message).slice(0, 160)); }, true);
  addEventListener("unhandledrejection", (e) => { if (seen.errors.length < 3) seen.errors.push(String(e.reason?.message ?? e.reason).slice(0, 160)); });
  document.addEventListener("securitypolicyviolation", (e) => { seen.refused++; if (seen.outside.length < 6) seen.outside.push(String(e.blockedURI).slice(0, 80)); });
  // A document shown from a blob address cannot rewrite its own address or register a worker: both are answered
  // quietly, so an app that only decorates its address or offers offline use still runs.
  for (const name of ["pushState", "replaceState"]) { const was = history[name]; history[name] = function (...a) { try { return was.apply(this, a); } catch { try { return was.call(this, a[0], a[1] ?? ""); } catch {} } }; }
  try { if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {}); } catch {}
  // addresses inside styles a script sets, and sounds made with new Audio(address)
  const inCss = (v) => (typeof v === "string" && v.includes("url(") ? v.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (all, q, u) => `url("${map(u)}")`) : v);
  for (const p of ["background", "backgroundImage", "cssText", "borderImage", "listStyleImage", "cursor", "content", "maskImage"]) { const d = Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype, p); if (d?.set) Object.defineProperty(CSSStyleDeclaration.prototype, p, { ...d, set(v) { d.set.call(this, inCss(v)); } }); }
  const setProperty = CSSStyleDeclaration.prototype.setProperty; CSSStyleDeclaration.prototype.setProperty = function (n, v, ...rest) { return setProperty.call(this, n, inCss(v), ...rest); };
  const Sound = window.Audio; window.Audio = function (u) { return u === undefined ? new Sound() : new Sound(map(String(u))); }; window.Audio.prototype = Sound.prototype;
  const f = window.fetch; window.fetch = (u, o) => f(typeof u === "string" ? map(u) : u, o);
  const open = XMLHttpRequest.prototype.open; XMLHttpRequest.prototype.open = function (m, u, ...rest) { return open.call(this, m, map(String(u)), ...rest); };
  for (const C of [HTMLImageElement, HTMLScriptElement, HTMLMediaElement, HTMLSourceElement]) { const d = Object.getOwnPropertyDescriptor(C.prototype, "src"); if (d?.set) Object.defineProperty(C.prototype, "src", { ...d, set(v) { d.set.call(this, map(String(v))); } }); }
  { const d = Object.getOwnPropertyDescriptor(HTMLLinkElement.prototype, "href"); if (d?.set) Object.defineProperty(HTMLLinkElement.prototype, "href", { ...d, set(v) { d.set.call(this, map(String(v))); } }); }
  const fix = (e) => { for (const a of ["src", "href", "poster"]) { if (a === "href" && (e.localName === "a" || e.localName === "area")) continue; const v = e.getAttribute?.(a); if (v) { const n = map(v); if (n !== v) e.setAttribute(a, n); } } };
  new MutationObserver((list) => { for (const r of list) { if (r.type === "attributes") fix(r.target); else for (const n of r.addedNodes) if (n.nodeType === 1) { fix(n); n.querySelectorAll?.("[src],[href],[poster]").forEach(fix); } } }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["src", "href", "poster"] });
}

async function show() {
  if (!where) throw new Error("no app is named here");
  const [, hex, asked] = where, store = await caches.open("hologram.kappa"); let hashed = 0;
  const held = async (h) => { const r = await store.match(`/kappa/${h}`); if (!r) throw new Error("a piece is missing"); const b = new Uint8Array(await r.arrayBuffer()); if (kappa(b) !== `blake3:${h}`) throw new Error("a piece does not match its address"); hashed += b.length; return b; };
  const tree = JSON.parse(dec.decode(await held(hex))), files = new Map(tree.files.map(([p, k]) => [p, k.slice(7)])), base = typeof tree.built?.base === "string" && tree.built.base ? tree.built.base : null;   // base: the site a build wrote into its own files' addresses
  const first = files.has(asked) ? asked : `${asked}${asked === "" || asked.endsWith("/") ? "" : "/"}index.html`; if (!files.has(first)) throw new Error("the manifest lists no such file");
  const pieces = new Map(await Promise.all([...new Set(files.values())].map(async (h) => [h, await (await store.match(`/kappa/${h}`))?.arrayBuffer()])));
  const piece = (h) => { const got = pieces.get(h); if (!got) throw new Error("a piece is missing"); const b = new Uint8Array(got); if (kappa(b) !== `blake3:${h}`) throw new Error("a piece does not match its address"); hashed += b.length; return b; };
  // outside libraries kept on a first start (libs.mjs): the policy kept beside the manifest lists address-on-the-web, kappa, type
  const policy = await store.match(`/policy/${hex}`).then((r) => (r ? r.json() : {})).catch(() => ({})), libs = new Map((policy.libraries ?? []).map(([u, k, t]) => [u, [k.slice(7), t]])), libMade = new Map();
  const norm = (ref, base) => { try { const text = String(ref).trim(); if (!base && !/^(https?:)?\/\//i.test(text)) return null; const u = new URL(text.startsWith("//") ? `https:${text}` : text, base); if (!/^https?:$/.test(u.protocol)) return null; u.protocol = "https:"; u.hash = ""; return u.href; } catch { return null; } };
  const lib = (url) => { if (!url || !libs.has(url)) return null; if (!libMade.has(url)) libMade.set(url, (async () => {
    const [h, type] = libs.get(url); let body = await held(h);
    if (/css/i.test(type)) { const text = dec.decode(body); let out = "", last = 0;
      for (const hit of text.matchAll(/url\(\s*(["']?)([^"')]+)\1\s*\)|@import\s+(["'])([^"']+)\3/g)) { const ref = hit[2] ?? hit[4], u = /^(data|blob):/i.test(ref.trim()) ? null : norm(ref, url), b = u && u !== url ? await lib(u) : null; if (!b) continue; out += text.slice(last, hit.index) + (hit[2] != null ? `url("${b}")` : `@import "${b}"`); last = hit.index + hit[0].length; }
      body = out + text.slice(last); }
    return URL.createObjectURL(new Blob([body], { type }));
  })().catch(() => null)); return libMade.get(url); };
  const at = (ref, from) => { if (typeof ref === "string" && base && ref.trim().startsWith(base)) ref = `/${ref.trim().slice(base.length)}`; if (typeof ref !== "string" || !ref || OUTSIDE.test(ref.trim())) return null; try { const u = new URL(ref.trim(), `http://app.invalid/${from}`), p = decodeURIComponent(u.pathname.slice(1)); return u.host === "app.invalid" && files.has(p) ? { path: p, tail: u.hash } : null; } catch { return null; } };
  // One blob per file, made depth first and one at a time, so a file still being made is always on `trail`.
  const made = new Map(), blob = (path, trail) => { if (!made.has(path)) made.set(path, make(path, trail)); return made.get(path); };
  const looped = new Set(), named = (p) => `app-file:/${encodeURI(p)}`;
  async function swap(text, pattern, path, trail, pick, write, loop) {
    let out = "", last = 0;
    for (const hit of text.matchAll(pattern)) { const to = at(pick(hit), path); if (!to) continue; if (to.path === path || trail.includes(to.path)) { if (!loop) continue; looped.add(to.path); out += text.slice(last, hit.index) + write(hit, named(to.path)); last = hit.index + hit[0].length; continue; } out += text.slice(last, hit.index) + write(hit, (await blob(to.path, [...trail, path])) + to.tail); last = hit.index + hit[0].length; }
    return out + text.slice(last);
  }
  const css = (text, path, trail) => swap(text, /url\(\s*(["']?)([^"')]+)\1\s*\)|@import\s+(["'])([^"']+)\3/g, path, trail, (h) => h[2] ?? h[4], (h, url) => (h[2] != null ? `url("${url}")` : `@import "${url}"`));
  const js = (text, path, trail) => swap(text, /(\bfrom\s*|\bimport\s*\(?\s*)(["'])(\.{1,2}\/[^"'\n]+)\2/g, path, trail, (h) => h[3], (h, url) => `${h[1]}${h[2]}${url}${h[2]}`, true);
  async function make(path, trail) {
    const bytes = piece(files.get(path)), ext = extOf(path); let body = bytes;
    if (ext === "css") body = await css(dec.decode(bytes), path, trail);
    else if (ext === "js" || ext === "mjs") body = await js(dec.decode(bytes), path, trail);
    return URL.createObjectURL(new Blob([body], { type: TYPES[ext] ?? "application/octet-stream" }));
  }
  const doc = new DOMParser().parseFromString(dec.decode(piece(files.get(first))), "text/html"), table = {};
  for (const path of files.keys()) if (path !== first) table[path] = await blob(path, [first]);
  for (const [select, name] of [["[src]", "src"], ["link[href]", "href"], ["[poster]", "poster"], ["object[data]", "data"], ["image[href]", "href"], ["use[href]", "href"]])
    for (const e of doc.querySelectorAll(select)) { const to = at(e.getAttribute(name), first); if (to && table[to.path]) { e.setAttribute(name, table[to.path] + to.tail); e.removeAttribute("integrity"); } }
  const kept = {}; for (const [select, name] of [["script[src]", "src"], ["link[href]", "href"]]) for (const e of doc.querySelectorAll(select)) { const u = norm(e.getAttribute(name)), b = await lib(u); if (b) { e.setAttribute(name, b); e.removeAttribute("integrity"); e.removeAttribute("crossorigin"); } }
  for (const u of libs.keys()) { const b = await lib(u); if (b) kept[u] = b; }
  for (const s of doc.querySelectorAll("style")) s.textContent = await css(s.textContent, first, [first]);
  for (const s of doc.querySelectorAll('script[type="module"]:not([src])')) s.textContent = await js(s.textContent, first, [first]);
  for (const e of doc.querySelectorAll("[style*='url(']")) e.setAttribute("style", await css(e.getAttribute("style"), first, [first]));
  if (looped.size) { const im = doc.createElement("script"), imports = {}; for (const p of looped) if (table[p]) imports[named(p)] = table[p]; im.type = "importmap"; im.textContent = JSON.stringify({ imports }); doc.head.prepend(im); }
  let root = null; if (tree.built) { try { root = base ? new URL(base).pathname : "/"; } catch { root = "/"; } }
  const boot = doc.createElement("script"); boot.textContent = `(${shim})(${JSON.stringify(table)}, ${JSON.stringify(first.includes("/") ? first.slice(0, first.lastIndexOf("/") + 1) : "")}, ${JSON.stringify(kept)}, ${JSON.stringify(base)}, ${JSON.stringify(root)});`; doc.head.prepend(boot);
  const inner = document.createElement("iframe"); inner.title = "App"; inner.setAttribute("allow", "fullscreen");
  const watch = () => inner.addEventListener("load", () => { try { document.title = inner.contentDocument.title || document.title; } catch {} inner.focus(); inner.contentWindow.addEventListener("keydown", (e) => { if (e.key === "Escape") parent.postMessage({ stage: "escape" }, "*"); }); parent.postMessage({ stage: "shown", ms: Math.round(performance.now() - t0), files: files.size, hashed, libraries: Object.keys(kept).length }, "*");
    setTimeout(() => { try { const d = inner.contentDocument, s = inner.contentWindow.__stage ?? {}; parent.postMessage({ stage: "health", title: d.title.slice(0, 60), nodes: d.querySelectorAll("*").length, canvases: d.querySelectorAll("canvas").length, text: (d.body?.innerText ?? "").trim().length, errors: s.errors ?? [], failedLoads: s.failedLoads ?? 0, refused: s.refused ?? 0, failed: s.failed ?? [], outside: s.outside ?? [] }, "*"); } catch {} }, 1000); }, { once: true });
  // The hosts the app's model lists (kept beside the manifest) are the only outside hosts the app's requests may reach.
  // This origin's header allows https for requests; this tag, first in the page, narrows it to the list.
  const reach = (policy.hosts ?? []).filter((h) => /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(h)).map((h) => `https://${h}`), fence = doc.createElement("meta");
  fence.setAttribute("http-equiv", "Content-Security-Policy"); fence.setAttribute("content", `connect-src 'self' blob: data:${reach.length ? " " + reach.join(" ") : ""}`); doc.head.prepend(fence);
  const html = `<!doctype html>${doc.documentElement.outerHTML}`;
  // A built app is written into an empty frame: the frame then has this page's address, which the app may rewrite (a blob address may not be).
  if (root) { document.body.replaceChildren(inner); watch(); const d = inner.contentDocument; d.open(); d.write(html); d.close(); }
  else { watch(); inner.src = URL.createObjectURL(new Blob([html], { type: "text/html; charset=utf-8" })); document.body.replaceChildren(inner); }
  addEventListener("focus", () => inner.focus());
}
show().catch((error) => { const p = document.createElement("p"); p.textContent = `This app could not be shown: ${String(error?.message ?? error)}.`; document.body.replaceChildren(p); parent.postMessage({ stage: "failed", why: String(error?.message ?? error) }, "*"); });
