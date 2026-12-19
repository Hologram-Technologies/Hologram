// A web page as LexLean surface data (the Browser tab, agents-aside.mjs; Q's web tools, agent-tools.mjs).
//
// A page Hologram did not make is not run here: its HTML is read as text, its scripts, styles and frames dropped, and
// what it says is turned into a surface (surface.mjs): headings, text, lists, links and the forms that ask by GET (a
// search). The one renderer draws it like any interface, so the person reads it in Hologram's own type, and Q reads
// and rewrites it with the same patches it uses on any surface: a personal rendering of the web, never the site's code.
// Every page is named by the κ-label of the bytes it came from.
//
// Fetching is the browser's own: a site that lets a page read it (CORS) is read directly; any other through the
// holospaces router extension (router-extension.mjs), which fetches inside the browser with nothing of the person's
// sent. No server is in between. With neither, the refusal says so.

const BLOCK = new Set(["p", "div", "section", "article", "main", "header", "footer", "nav", "aside", "blockquote", "pre", "figure", "figcaption", "dl", "dt", "dd", "table", "tr", "td", "th", "caption", "address", "details", "summary", "center", "body"]);
const SKIP = new Set(["script", "style", "noscript", "template", "svg", "math", "iframe", "object", "embed", "canvas", "video", "audio", "select", "textarea", "head"]);
const VOID = new Set(["br", "hr", "img", "input", "meta", "link", "source", "wbr", "area", "col", "base", "track", "param", "embed"]);
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", middot: "·", bull: "•", copy: "©", reg: "®", trade: "™", times: "×", rarr: "→", larr: "←", laquo: "«", raquo: "»" };
const MOST_ELEMENTS = 900;
const TEXT_MOST = 1900;

const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e) => {
  if (e[0] === "#") { const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ""; }
  return ENTITIES[e.toLowerCase()] ?? m;
});
// A surface's text holds no control character but a line break.
const clean = (s) => decode(s).replace(/[\u0000-\u0008\u000b-\u001f\u007f​­]/g, "").replace(/[ \t\n\f\r]+/g, " ").trim();
const attrsOf = (text) => {
  const out = {};
  for (const m of text.matchAll(/([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) out[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? "");
  return out;
};

// Linear in the page's length whatever it holds: one forward scan by indexOf, never a pattern that can look back or
// rescan (a page is another publisher's bytes, and an unclosed tag or comment must cost no more than its length).
/** The page's tokens: { tag, closing, attrs }, { text } or { title }; scripts, styles and comments left out. */
function* tokens(html) {
  const lower = html.toLowerCase();
  const n = html.length;
  const NAME = /\/?([a-zA-Z][\w:-]*)/y;
  let i = 0;
  while (i < n) {
    const j = html.indexOf("<", i);
    if (j < 0) { yield { text: html.slice(i) }; return; }
    if (j > i) yield { text: html.slice(i, j) };
    if (html.startsWith("<!--", j)) { const k = html.indexOf("-->", j + 4); i = k < 0 ? n : k + 3; continue; }
    if (html[j + 1] === "!" || html[j + 1] === "?") { const k = html.indexOf(">", j); i = k < 0 ? n : k + 1; continue; }
    NAME.lastIndex = j + 1;
    const m = NAME.exec(html);
    if (!m) { yield { text: "<" }; i = j + 1; continue; }
    const k = html.indexOf(">", NAME.lastIndex);
    if (k < 0) return; // a tag that never closes ends the page
    const name = m[1].toLowerCase(), closing = html[j + 1] === "/", rest = html.slice(NAME.lastIndex, k);
    i = k + 1;
    if (closing) { if (name !== "head" && name !== "title") yield { tag: name, closing: true, attrs: {} }; continue; }
    if (name === "title") { const e = lower.indexOf("</title", i); yield { title: html.slice(i, e < 0 ? n : e) }; const c = e < 0 ? -1 : html.indexOf(">", e); i = c < 0 ? n : c + 1; continue; }
    if (name === "head") continue;
    if (SKIP.has(name) && !/\/\s*$/.test(rest)) { const e = lower.indexOf(`</${name}`, i); const c = e < 0 ? -1 : html.indexOf(">", e); i = c < 0 ? n : c + 1; continue; }
    yield { tag: name, closing: false, attrs: attrsOf(rest) };
  }
}

// A search engine's link that only redirects to a result is taken to the result itself: one fetch less, and the link
// names where it goes.
function unwrapped(u) {
  const to = /(^|\.)duckduckgo\.com$/.test(u.hostname) && u.pathname === "/l/" ? u.searchParams.get("uddg")
    : /(^|\.)google\.[a-z.]+$/.test(u.hostname) && u.pathname === "/url" ? u.searchParams.get("q") ?? u.searchParams.get("url") : null;
  if (to) { try { const t = new URL(to); if (/^https?:$/.test(t.protocol)) return t; } catch { /* the link as it is */ } }
  return u;
}

/**
 * The page as a surface: { elements, title, forms }. `base` is the page's URL, to which every link and form is taken
 * absolute; `forms` maps a form's element id to { action, hidden: [[name, value]], inputs: { elementId: name } }, for
 * the host to ask a form by GET when it is sent. Links are buttons whose action is `web open <url>`.
 */
export function pageToSurface(html, base) {
  const els = [];
  const forms = {};
  let n = 0;
  const id = () => `w${(n += 1)}`;
  const absolute = (href) => { try { const u = unwrapped(new URL(href, base)); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };
  const add = (parent, slot, text = "", variant = "", action = "") => {
    if (els.length >= MOST_ELEMENTS) return null;
    const e = { id: id(), parent, slot, text, variant, action };
    els.push(e);
    return e;
  };
  let title = "";
  const root = add("", "page");
  // What is open: blocks whose words are gathered, lists, a link, a form.
  const stack = [{ tag: "body", parent: root.id }];
  let words = [];      // [{ text, href? }] of the block being read
  let link = null;     // { href, text: [] } while inside <a>
  let heading = null;  // "h1".."h6" while inside one
  let form = null;     // { el, info } while inside a GET form
  const container = () => { for (let i = stack.length - 1; i >= 0; i -= 1) if (stack[i].parent) return stack[i].parent; return root.id; };
  const inList = () => { for (let i = stack.length - 1; i >= 0; i -= 1) { if (stack[i].tag === "li") return stack[i]; if (stack[i].tag === "ul" || stack[i].tag === "ol") return null; } return null; };

  // The words of the block so far become elements: a heading, a line of text, or links on their own.
  function flush() {
    const words0 = words;
    const text = clean(words.map((w) => w.text).join(""));
    const links = words.filter((w) => w.href && clean(w.text));
    words = [];
    if (!text) return;
    const parent = container();
    const onlyLink = links.length === 1 && clean(links[0].text) === text;
    // A block that is nothing but links (a nav bar, a footer) is its links, not their words run together as well.
    const rest = clean(words0.filter((w) => !w.href).map((w) => w.text).join(""));
    if (links.length > 1 && rest.replace(/[\s|·•,;:/-]+/g, "").length === 0) {
      const li = inList(); const holder = li ? (li.el ??= add(li.parentOf, "list-item"))?.id ?? parent : parent;
      for (const l of links.slice(0, 40)) if (l.href.length <= 390) add(holder, "button", clean(l.text).slice(0, TEXT_MOST), "link", `web open ${l.href}`);
      return;
    }
    const at = (t) => (t.length > TEXT_MOST ? `${t.slice(0, TEXT_MOST - 1)}…` : t);
    const li = inList();
    const holder = li ? (li.el ??= add(li.parentOf, "list-item"))?.id ?? parent : parent;
    if (onlyLink) { const url = links[0].href; if (url.length <= 390) { add(holder, "button", at(text), "link", `web open ${url}`); return; } }
    if (heading) add(holder, heading === "h1" || heading === "h2" ? "heading" : "subheading", at(text));
    else if (li?.el && !li.el.text && els.at(-1) === li.el && text.length <= TEXT_MOST) li.el.text = at(text);
    else add(holder, "text", at(text));
    // A few links of a paragraph, under it, so each can be followed (and named to Q) on its own.
    if (!onlyLink) for (const l of links.slice(0, 4)) if (l.href.length <= 390) add(holder, "button", at(clean(l.text)), "link", `web open ${l.href}`);
  }

  let hide = null; // { tag, depth } while inside what the page hides: nothing of it is read
  for (const t of tokens(String(html))) {
    if (t.title !== undefined) { title ||= clean(t.title); continue; }
    if (hide) {
      if (t.tag === hide.tag && !VOID.has(t.tag)) hide.depth += t.closing ? -1 : 1;
      if (hide.depth === 0) hide = null;
      continue;
    }
    if (t.text !== undefined) {
      const text = t.text;
      if (link) link.text.push(text);
      words.push(link ? { text, href: link.href, part: true } : { text });
      continue;
    }
    const { tag, closing, attrs } = t;
    if (!closing && (attrs.hidden !== undefined || /display:\s*none|visibility:\s*hidden/i.test(attrs.style ?? "") || attrs["aria-hidden"] === "true")) {
      // What the page hides is not shown here either, nor read: a page's hidden text is a common place to hide words
      // meant for an agent and not the person.
      if (!VOID.has(tag)) hide = { tag, depth: 1 };
      continue;
    }
    if (tag === "a") {
      if (!closing) { const href = attrs.href ? absolute(attrs.href) : null; link = href ? { href, text: [] } : null; }
      else if (link) {
        // The link's words were pushed as parts; they are joined into one word that carries the address.
        const parts = []; while (words.length && words.at(-1).part) parts.unshift(words.pop());
        words.push({ text: parts.map((p) => p.text).join(""), href: link.href });
        link = null;
      }
      continue;
    }
    if (/^h[1-6]$/.test(tag)) { flush(); heading = closing ? null : tag; continue; }
    if (tag === "br") { words.push({ text: "\n" }); continue; }
    if (tag === "img") { if (attrs.alt && clean(attrs.alt) && link) { link.text.push(attrs.alt); words.push({ text: attrs.alt, href: link.href, part: true }); } continue; }
    if (tag === "form") {
      flush();
      if (!closing) {
        const method = (attrs.method ?? "get").toLowerCase();
        const action = absolute(attrs.action || base);
        if (method === "get" && action) { const el = add(container(), "form"); if (el) { form = { el, info: { action, hidden: [], inputs: {} } }; forms[el.id] = form.info; stack.push({ tag, parent: el.id }); } }
        else stack.push({ tag, parent: null });
      } else {
        for (let i = stack.length - 1; i >= 0; i -= 1) if (stack[i].tag === "form") { const was = stack[i]; stack.splice(i); if (was.parent && form) form = null; break; }
      }
      continue;
    }
    if (tag === "input" && form) {
      const type = (attrs.type ?? "text").toLowerCase();
      if (type === "hidden") { if (attrs.name) form.info.hidden.push([attrs.name, attrs.value ?? ""]); continue; }
      if (["text", "search", "url", "email", "number", "tel"].includes(type) && attrs.name) {
        const el = add(form.el.id, "input", clean(attrs.placeholder || attrs["aria-label"] || attrs.title || attrs.name).slice(0, 200), type === "search" || type === "url" || type === "number" ? type : "text");
        if (el) form.info.inputs[el.id] = attrs.name;
      } else if (type === "submit" || type === "image") add(form.el.id, "button", clean(attrs.value || attrs.alt || "Search").slice(0, 80));
      continue;
    }
    if (tag === "button" && form) { if (!closing) { flush(); stack.push({ tag: "button-in-form" }); } else { const text = clean(words.map((w) => w.text).join("")) || "Go"; words = []; for (let i = stack.length - 1; i >= 0; i -= 1) if (stack[i].tag === "button-in-form") { stack.splice(i, 1); break; } add(form.el.id, "button", text.slice(0, 80)); } continue; }
    if (tag === "ul" || tag === "ol") {
      flush();
      if (!closing) { const el = add(container(), "list"); stack.push({ tag, parent: el?.id ?? null, listId: el?.id }); }
      else for (let i = stack.length - 1; i >= 0; i -= 1) if (stack[i].tag === tag) { stack.splice(i); break; }
      continue;
    }
    if (tag === "li") {
      flush();
      if (!closing) { let list = null; for (let i = stack.length - 1; i >= 0; i -= 1) if (stack[i].listId) { list = stack[i].listId; break; } stack.push({ tag: "li", parentOf: list ?? container(), el: null, parent: null }); }
      else for (let i = stack.length - 1; i >= 0; i -= 1) if (stack[i].tag === "li") { stack.splice(i); break; }
      continue;
    }
    if (tag === "hr") { flush(); add(container(), "separator"); continue; }
    if (BLOCK.has(tag)) {
      flush();
      if (closing) {
        for (let i = stack.length - 1; i >= 1; i -= 1) if (stack[i].tag === tag) { stack.splice(i); break; }
      }
      continue;
    }
  }
  flush();
  // A list or a form that ended with nothing in it is not drawn.
  const used = new Set(els.map((e) => e.parent));
  const kept = els.filter((e) => !((e.slot === "list" || e.slot === "form" || e.slot === "list-item") && !used.has(e.id) && !e.text));
  if (title && !kept.some((e) => e.slot === "heading")) kept.splice(1, 0, { id: "w0", parent: root.id, slot: "heading", text: title.slice(0, 300), variant: "", action: "" });
  return { elements: kept, title, forms };
}

/** A plain-text page as a surface: each paragraph a line of text. */
export function textToSurface(text, base) {
  const els = [{ id: "w1", parent: "", slot: "page", text: "", variant: "", action: "" }];
  let n = 1;
  for (const para of String(text).split(/\n\s*\n/).map((p) => p.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim()).filter(Boolean).slice(0, MOST_ELEMENTS - 1)) els.push({ id: `w${(n += 1)}`, parent: "w1", slot: "text", text: para.slice(0, TEXT_MOST), variant: "", action: "" });
  return { elements: els, title: base, forms: {} };
}

/** The address a GET form asks, from what the person typed: `values` maps each input's element id to its text. */
export function formAddress(info, values) {
  const u = new URL(info.action);
  u.search = "";
  for (const [name, value] of info.hidden) u.searchParams.append(name, value);
  for (const [elementId, name] of Object.entries(info.inputs)) u.searchParams.append(name, values[elementId] ?? "");
  return u.href;
}

/** What the person typed in the address bar, as an address: a URL, a host, or words to search. */
export const SEARCH = "https://lite.duckduckgo.com/lite/?q=";
/** Where typed text goes: an http(s) address, a host (as https), else words to `search`; with `search` null, words give
 * null, for a caller that shows words its own way (the Browser tab: Hologram's names page). */
export function addressOf(typed, search = SEARCH) {
  const t = String(typed).trim();
  if (!t) return null;
  if (/^https?:\/\//i.test(t)) { try { return new URL(t).href; } catch { return null; } }
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(t)) { try { return new URL(`https://${t}`).href; } catch { return null; } }
  return search === null ? null : `${search}${encodeURIComponent(t)}`;
}

const MOST_BYTES = 6 * 1024 * 1024;
const HOPS = 5;
const redirectRefused = (message) => Object.assign(new Error(message), { code: "web.redirect" });
/**
 * The page at `url`, read in this browser: directly when the site lets a page read it, else through the router
 * extension when one is installed (`extension`: its id, and `routerFetch`). Gives { bytes, type, url, via }; refuses
 * with code web.unreadable, saying what would read it, when neither can.
 *
 * `hop(host)`, when given, is asked before each redirect is followed: a fetch Q makes passes the person's grant here,
 * so a granted site that moves elsewhere is refused before any request reaches the other host. A browser hides where
 * a redirect goes (an opaque answer), and then the move is refused as one Q cannot see. Without `hop` (the person's
 * own browsing), redirects are followed as a browser follows them.
 */
export async function webFetch(url, { fetch = globalThis.fetch, extension = null, routerFetch = null, hop = null } = {}) {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol)) throw Object.assign(new Error("only http and https pages are read"), { code: "web.scheme" });
  if (typeof hop === "function") return hopByHop(u, { fetch, hop });
  try {
    const r = await fetch(u.href, { credentials: "omit", redirect: "follow", cache: "no-store", headers: { accept: "text/html, text/plain;q=0.9, */*;q=0.1" } });
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.length > MOST_BYTES) throw Object.assign(new Error("the page is over 6 MB"), { code: "web.size" });
    return { bytes, type: r.headers.get("content-type") ?? "", url: r.url || u.href, via: "direct", status: r.status };
  } catch (error) {
    if (error?.code) throw error;
    if (extension && routerFetch) {
      const r = await routerFetch(extension, u.href, { method: "GET", headers: { accept: "text/html, text/plain;q=0.9, */*;q=0.1" } });
      if (r) {
        if (r.body.length > MOST_BYTES) throw Object.assign(new Error("the page is over 6 MB"), { code: "web.size" });
        const type = (r.headers ?? []).find(([k]) => k.toLowerCase() === "content-type")?.[1] ?? "";
        return { bytes: r.body, type, url: r.url || u.href, via: "extension", status: r.status };
      }
    }
    throw Object.assign(new Error(`${u.host} does not let a page read it. The Hologram browser extension reads any site inside your browser, with nothing of yours sent.`), { code: "web.unreadable" });
  }
}

/** webFetch for Q: each redirect judged by `hop` before it is followed; https never steps down to http. */
async function hopByHop(start, { fetch, hop }) {
  let at = start;
  for (let hops = 0; ; hops += 1) {
    let r;
    try { r = await fetch(at.href, { credentials: "omit", redirect: "manual", cache: "no-store", headers: { accept: "text/html, text/plain;q=0.9, */*;q=0.1" } }); }
    catch { throw Object.assign(new Error(`${at.host} does not let a page read it, and Q reads it only directly, so that every move it makes is judged first.`), { code: "web.unreadable" }); }
    if (r.type === "opaqueredirect") throw redirectRefused(`${at.host} moves this page to another address, and this browser does not show Q where before going: not followed. Open it yourself in the Browser tab.`);
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
      if (hops + 1 > HOPS) throw redirectRefused(`${start.host} moved the page more than ${HOPS} times: not followed`);
      let next;
      try { next = new URL(r.headers.get("location"), at); } catch { throw redirectRefused(`${at.host} moves the page to an address that is not one`); }
      if (!/^https?:$/.test(next.protocol)) throw redirectRefused(`${at.host} moves the page off the web: not followed`);
      if (at.protocol === "https:" && next.protocol === "http:") throw redirectRefused(`${at.host} moves the page to plain http: not followed`);
      if (!hop(next.host.toLowerCase())) throw redirectRefused(`${at.host} moves the page to ${next.host}, which is not a host the person granted: not followed. They can open it in the Browser tab, or add it under Web pages in Customize.`);
      at = next;
      continue;
    }
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.length > MOST_BYTES) throw Object.assign(new Error("the page is over 6 MB"), { code: "web.size" });
    return { bytes, type: r.headers.get("content-type") ?? "", url: at.href, via: "direct", status: r.status, hops };
  }
}

/** A fetched page as a surface, whatever it is: HTML, plain text, or something that is neither (said so). */
export function surfaceOfPage({ bytes, type, url }) {
  const charset = /charset=([\w-]+)/i.exec(type)?.[1] ?? "utf-8";
  let text; try { text = new TextDecoder(charset).decode(bytes); } catch { text = new TextDecoder().decode(bytes); }
  if (/html|xml/i.test(type) || (!type && /<html|<body|<div|<p[\s>]/i.test(text.slice(0, 4096)))) return pageToSurface(text, url);
  if (/^text\//i.test(type) || /json|javascript/i.test(type)) return textToSurface(text, url);
  return { elements: [{ id: "w1", parent: "", slot: "page", text: "", variant: "", action: "" }, { id: "w2", parent: "w1", slot: "text", text: `${url} is ${type || "not a page"}: not drawn here.`, variant: "", action: "" }], title: url, forms: {} };
}
