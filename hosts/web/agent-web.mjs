// Cursor's @Web and @Docs (docs/CURSOR-PARITY.md 1.4; HK-23 egress, HK-26 context, HK-31 taint): a page of a host the
// person granted, fetched by this tab and put in the pack as fetched content. The egress word decides the request
// (HTTPS, a granted host, a browser-readable answer, nothing of the person's sent); the context word admits the page
// only as untrusted, and the session that reads it is tainted (agent-session.mjs): what a page says is never an
// instruction, and after it no network tool runs without the person's yes.
//
// @Docs names a page the person added under a name in the AI settings (`web.docs`); @Web takes a URL. A web search
// would need a search provider and its key: not built.
import { ask } from "./agent-kernel.mjs";
import { searchItem } from "./agent-search.mjs";

const MOST = 65536;
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** A page's readable text: no scripts, styles or tags; entities decoded; whitespace collapsed; at most 64 KB. */
export function textOfPage(html) {
  return String(html)
    .replace(/<(script|style|noscript|template)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|li|h[1-6]|pre|tr|br|section|article)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e.toLowerCase()] ?? m))
    .replace(/[ \t\f\v\r]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim().slice(0, MOST);
}

/**
 * The pack items for a request's @web and @docs mentions: [{ name, text, origin: "remote", fetch }], fetch "allowed"
 * when the egress word answered direct and the page came, else "refused" (the context word then refuses the item).
 * `web` is the settings' { hosts: [granted host], docs: [{ name, url }] }.
 */
export async function webItems(mentions, { kernels, web = {}, fetch = globalThis.fetch, privacy = "open", vault = null }) {
  const out = [];
  // A question rather than an address: a web search through the provider the person granted (agent-search.mjs).
  for (const m of mentions ?? []) if (typeof m?.search === "string") out.push(await searchItem(m.search, { vault, web, privacy }));
  const granted = new Set([...(web.hosts ?? []), ...(web.docs ?? []).map((d) => { try { return new URL(d.url).host; } catch { return null; } }).filter(Boolean)]);
  for (const m of mentions ?? []) {
    const url = typeof m?.web === "string" ? m.web : typeof m?.docs === "string" ? (web.docs ?? []).find((d) => d.name === m.docs)?.url ?? null : null;
    if (m?.web === undefined && m?.docs === undefined) continue;
    const name = m.web !== undefined ? `@web ${m.web}` : `@docs ${m.docs}`;
    let u = null; try { u = url ? new URL(url) : null; } catch { u = null; }
    if (!u) { out.push({ name, text: "", origin: "remote", fetch: "refused" }); continue; }
    const said = await ask(kernels, "egress", { host: granted.has(u.host) ? "granted" : u.hostname === "127.0.0.1" || u.hostname === "localhost" ? "loopback" : "ungranted", scheme: u.protocol === "https:" ? "https" : "http", cors: "yes", relay: "none", pack: privacy === "local" ? "local" : "none" });
    if (said !== "direct") { out.push({ name, text: "", origin: "remote", fetch: "refused", why: `egress ${said}` }); continue; }
    try {
      // credentials: never; a page is read as anyone would read it.
      const response = await fetch(u.href, { credentials: "omit", redirect: "error", headers: { accept: "text/html, text/plain, text/markdown" } });
      if (!response.ok) { out.push({ name, text: "", origin: "remote", fetch: "refused", why: `status ${response.status}` }); continue; }
      const type = response.headers.get("content-type") ?? "";
      const body = await response.text();
      out.push({ name, text: /html/i.test(type) ? textOfPage(body) : body.slice(0, MOST), origin: "remote", fetch: "allowed" });
    } catch { out.push({ name, text: "", origin: "remote", fetch: "refused", why: "the host does not answer a browser (CORS)" }); }
  }
  return out;
}
