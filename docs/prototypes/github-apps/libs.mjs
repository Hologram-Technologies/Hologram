// Outside libraries. An app's first page may name scripts and style sheets on another host (a CDN). The app is shown
// under a policy that reaches no outside host, so those would be missing. Here each one is fetched ONCE, on a first
// start, and kept by address like every other piece; the stage then gives the app the kept copy. Later starts ask no
// outside host. Counters, adverts and social buttons are never fetched. A style sheet's own files (fonts, pictures)
// are fetched one level deep. A host that does not allow reading from another origin gives nothing, and the app then
// runs without that library, as before. Hand-written, read and tested; not projected and not proved.
import { kappa } from "./lib/blake3.mjs";

export const NEVER = /(^|\.)(google-analytics\.com|googletagmanager\.com|googlesyndication\.com|doubleclick\.net|platform\.twitter\.com|connect\.facebook\.net|gc\.zgo\.at|hotjar\.com|camo\.githubusercontent\.com|buttons\.github\.io|ghbtns\.com|disqus\.com|addthis\.com|sharethis\.com)$/i;
export const LIMITS = Object.freeze({ each: 4 * 1024 * 1024, total: 16 * 1024 * 1024, count: 40, ms: 8000 });
const dec = new TextDecoder(), enc = new TextEncoder();

// One spelling for an outside address: https, no fragment. Returns null for anything that is not an outside address.
export function norm(ref, base) {
  try {
    const text = String(ref).trim(); if (!base && !/^(https?:)?\/\//i.test(text)) return null;
    const u = new URL(text.startsWith("//") ? `https:${text}` : text, base); if (!/^https?:$/.test(u.protocol)) return null;
    u.protocol = "https:"; u.hash = ""; return u.href;
  } catch { return null; }
}

// The outside scripts and style sheets a page names, as normalised addresses, in page order.
export function outside(html) {
  const out = new Set(), attr = (tag, name) => new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag)?.slice(1).find((x) => x !== undefined);
  const page = String(html).replace(/<!--[\s\S]*?-->/g, "");
  for (const [tag] of page.matchAll(/<script\b[^>]*>/gi)) { const u = norm(attr(tag, "src") ?? ""); if (u) out.add(u); }
  for (const [tag] of page.matchAll(/<link\b[^>]*>/gi)) { if (!/stylesheet/i.test(attr(tag, "rel") ?? "")) continue; const u = norm(attr(tag, "href") ?? ""); if (u) out.add(u); }
  return [...out].filter((u) => !NEVER.test(new URL(u).hostname));
}

const inCss = (text, base) => { const out = new Set(); for (const hit of text.matchAll(/url\(\s*(["']?)([^"')]+)\1\s*\)|@import\s+(["'])([^"']+)\3/g)) { const ref = hit[2] ?? hit[4]; if (/^(data|blob):/i.test(ref.trim())) continue; const u = norm(ref, base); if (u && !NEVER.test(new URL(u).hostname)) out.add(u); } return [...out]; };

// Fetches each address once. Returns { libraries: [[address-on-the-web, kappa, type]], pieces: [{ address, bytes }], missed: [[url, why]] }.
export async function keep(urls, { fetch: f = globalThis.fetch.bind(globalThis), cors = false } = {}) {
  const libraries = [], pieces = new Map(), missed = [], seen = new Set(); let total = 0;
  async function one(url, deep) {
    if (seen.has(url)) return; seen.add(url);
    if (seen.size > LIMITS.count) { missed.push([url, "too many"]); return; }
    try {
      const stop = new AbortController(), timer = setTimeout(() => stop.abort(), LIMITS.ms);
      const r = await f(url, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer", redirect: "follow", signal: stop.signal }).finally(() => clearTimeout(timer));
      if (!r.ok) { missed.push([url, `answered ${r.status}`]); return; }
      if (cors && !r.headers.get("access-control-allow-origin")) { missed.push([url, "does not allow reading from another origin"]); return; }   // Node only: a browser refuses these by itself
      const bytes = new Uint8Array(await r.arrayBuffer()); if (bytes.length > LIMITS.each || total + bytes.length > LIMITS.total) { missed.push([url, "too large"]); return; }
      total += bytes.length; const type = (r.headers.get("content-type") ?? "application/octet-stream").slice(0, 80), address = kappa(bytes);
      pieces.set(address, bytes); libraries.push([url, address, type]);
      if (deep && /css/i.test(type)) await Promise.all(inCss(dec.decode(bytes), url).map((u) => one(u, false)));
    } catch (error) { missed.push([url, String(error?.name === "AbortError" ? "no answer in time" : error?.message ?? error).slice(0, 80)]); }
  }
  await Promise.all(urls.map((u) => one(u, true)));
  return { libraries, pieces: [...pieces].map(([address, bytes]) => ({ address, bytes })), missed, bytes: total };
}
export const text = (bytes) => dec.decode(bytes), bytesOf = (s) => enc.encode(s);
