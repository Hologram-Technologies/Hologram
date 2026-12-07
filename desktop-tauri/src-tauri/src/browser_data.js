// A Browser tab's own structured data, read from its DOM for browser_data (src/browser.rs): every JSON-LD block as
// text, its feed links, and its preview tags. Read-only: it reads elements and attributes and calls nothing of the
// page's. On Windows the core runs it in an isolated world (CDP), where the page's own script cannot reach it; elsewhere
// it runs in the page's world through the engine's eval, so a page could change what the DOM's methods return. Either
// way the result is text from an untrusted page, and the core says so. Bounded: what does not fit is left out and
// `truncated` says so. It returns a JSON string.
(function () {
  "use strict";
  const LIMIT = { block: 262144, total: 1048576, blocks: 64, feeds: 32, tags: 128, value: 2048 };
  let total = 0;
  let truncated = false;
  const cut = (s, n) => {
    s = String(s ?? "");
    if (s.length > n) { truncated = true; return s.slice(0, n); }
    return s;
  };
  const absolute = (href) => { try { return new URL(href, document.baseURI).href; } catch { return null; } };

  const jsonld = [];
  for (const el of document.querySelectorAll('script[type="application/ld+json" i]')) {
    if (jsonld.length >= LIMIT.blocks) { truncated = true; break; }
    const text = cut(el.textContent, LIMIT.block);
    if (total + text.length > LIMIT.total) { truncated = true; break; }
    total += text.length;
    jsonld.push(text);
  }

  const FEED = new Set(["application/rss+xml", "application/atom+xml", "application/feed+json", "application/json"]);
  const feeds = [];
  for (const el of document.querySelectorAll("link[rel][href]")) {
    const rel = el.getAttribute("rel").toLowerCase().split(/\s+/);
    const type = (el.getAttribute("type") ?? "").toLowerCase().split(";")[0].trim();
    if (!rel.includes("alternate") || !FEED.has(type)) continue;
    if (feeds.length >= LIMIT.feeds) { truncated = true; break; }
    const href = absolute(el.getAttribute("href"));
    if (href) feeds.push({ href: cut(href, LIMIT.value), type, title: cut(el.getAttribute("title") ?? "", LIMIT.value) });
  }

  // og:* and twitter:* by property or name, each key with every value in page order (og:image may repeat).
  const og = {};
  const twitter = {};
  let tags = 0;
  for (const el of document.querySelectorAll("meta[content]")) {
    const key = (el.getAttribute("property") ?? el.getAttribute("name") ?? "").toLowerCase();
    const into = key.startsWith("og:") ? og : key.startsWith("twitter:") ? twitter : null;
    if (!into) continue;
    if (tags >= LIMIT.tags) { truncated = true; break; }
    tags += 1;
    (into[key] ??= []).push(cut(el.getAttribute("content"), LIMIT.value));
  }
  const description = document.querySelector('meta[name="description" i][content]')?.getAttribute("content");
  const canonical = document.querySelector('link[rel~="canonical" i][href]')?.getAttribute("href");

  return JSON.stringify({
    title: cut(document.title, LIMIT.value),
    description: description == null ? null : cut(description, LIMIT.value),
    canonical: canonical == null ? null : absolute(canonical),
    og,
    twitter,
    jsonld,
    feeds,
    truncated,
  });
})()
