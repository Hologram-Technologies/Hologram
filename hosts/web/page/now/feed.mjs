// feed.mjs: one reading of a publisher's feed (RSS or Atom text) into the Now card's records. Used by the page when the
// desktop app reads the feed for it, and by the stand-in fetcher (lab/now-fetch.mjs). Title, link, picture and time of
// an entry are kept; nothing else. No markup is made from the feed: tags are dropped and the rest is plain text.
const text = (s) => (s ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&#8217;|&#x27;/g, "'").replace(/&#8216;/g, "'").replace(/&#822[01];/g, '"').replace(/&#8211;|&#8212;/g, "-").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/\s+/g, " ").trim();
const tag = (x, name) => x.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`))?.[1];
const https = (u) => { try { const v = new URL(text(u)); return v.protocol === "https:" ? v.href : ""; } catch { return ""; } };
export function entries(xml, brand) {
  const out = [];
  for (const x of xml.split(/<item[\s>]|<entry[\s>]/).slice(1, 13)) {
    const title = text(tag(x, "title")), url = https(tag(x, "link") || x.match(/<link[^>]*href="([^"]+)"/)?.[1] || "");
    const at = Date.parse(text(tag(x, "pubDate") || tag(x, "published") || tag(x, "updated") || tag(x, "dc:date") || ""));
    const picture = https(x.match(/<media:thumbnail[^>]*url="([^"]+)"/)?.[1] || x.match(/<media:content[^>]*url="([^"]+)"[^>]*(?:medium="image"|type="image)/)?.[1] || x.match(/<enclosure[^>]*url="([^"]+)"[^>]*type="image/)?.[1] || "");
    if (!title || !url || !Number.isFinite(at) || at > Date.now() + 6e5) continue;
    out.push({ profile: "hologram/now-item/1", brand: brand.name, category: brand.category, title: title.slice(0, 200), url, picture, at });
  }
  return out;
}
