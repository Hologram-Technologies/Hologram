// logos.mjs: the publisher's own mark beside its name on the page's stories.
// The renderer writes each story's source as text ("The Verge · 3 min ago", a <p class="t kicker">). This file adds no
// element to what the renderer made: it sets one attribute and one style value on that line, and the style sheet
// draws the mark before the text. The mark is the one the Now card's source list names for that publisher; for any
// other outlet it is the icon the story's own site serves (apple-touch-icon, else favicon), shown only once it loaded.
import { sources } from "./now/sources.mjs";
const plain = (name) => name.toLowerCase().replace(/^the /, "").replace(/ (news|english|in english|sports?)$/, "").trim();
export async function mount(page) {
  const lab = (window.lab ??= {}), stat = (lab.logos = { marked: 0, known: 0, fromSite: 0, none: 0 });
  const known = new Map(); try { for (const b of await sources()) if (b.logo && !known.has(plain(b.name))) known.set(plain(b.name), b.logo); } catch (e) { stat.failed = String(e.message); }
  for (const [alias, name] of [["ap", "associated press"], ["associated press", "associated press"], ["bbc", "bbc"], ["nyt", "new york times"], ["wsj", "wall street journal"], ["bloomberg", "bloomberg"], ["guardian", "guardian"], ["ft", "financial times"]]) if (!known.has(alias) && known.has(name)) known.set(alias, known.get(name));
  const bySite = new Map();   // host -> a promise of the icon's address, or ""
  const probe = (address) => new Promise((done) => { const i = new Image(); i.referrerPolicy = "no-referrer"; i.onload = () => done(i.naturalWidth >= 16 ? address : ""); i.onerror = () => done(""); i.src = address; });
  const siteMark = (host) => { let p = bySite.get(host); if (!p) { p = probe(`https://${host}/apple-touch-icon.png`).then((a) => a || probe(`https://${host}/favicon.ico`)); bySite.set(host, p); } return p; };
  const css = (mark) => { try { return `url("${new URL(mark).href.replace(/"/g, "%22")}")`; } catch { return "none"; } };
  const put = (line, mark) => { if (!mark || !line.isConnected) return; line.style.setProperty("--mark", css(mark)); line.dataset.mark = "1"; cover(line, mark); };
  // The story's cover. Where the page holds no picture for a story (its own stand-in says "No picture ..."), the
  // publisher's mark is the cover; while a real picture is still on its way the mark holds its place.
  const cover = (line, mark) => {
    const story = line.closest("article") ?? line.parentElement?.parentElement, m = story?.querySelector(".media.image"); if (!m) return;
    const none = /^No picture/.test(m.getAttribute("aria-label") ?? "");
    if (m.dataset.coverUrl !== mark) { m.style.setProperty("--cover-mark", css(mark)); m.dataset.coverUrl = mark; stat.covers = (stat.covers ?? 0) + 1; }
    if ((m.dataset.cover === "none") !== none) { if (none) m.dataset.cover = "none"; else delete m.dataset.cover; }
  };
  function look() {
    waiting = false;
    for (const line of page.querySelectorAll("p.kicker")) {
      const parts = line.textContent.split(" · "), name = parts.length > 1 ? parts[0].trim() : "";   // a line with no "publisher · when" is a label, not a source
      if (!name) { if (line.dataset.mark) { delete line.dataset.mark; delete line.dataset.markFor; } continue; }
      if (line.dataset.markFor === name) { if (line.dataset.markUrl) { if (line.dataset.mark !== "1") put(line, line.dataset.markUrl); else cover(line, line.dataset.markUrl); } continue; }
      line.dataset.markFor = name; delete line.dataset.mark; delete line.dataset.markUrl; stat.marked++;
      const mark = known.get(plain(name)) ?? known.get(plain(name).split(" ")[0]);
      if (mark) { stat.known++; line.dataset.markUrl = mark; put(line, mark); continue; }
      let host = ""; try { const u = new URL(line.closest("article, .over, .lead, section")?.querySelector("a.link[href]")?.href ?? ""); if (u.protocol === "https:") host = u.hostname; } catch {}
      if (!host) { stat.none++; continue; }
      siteMark(host).then((a) => { if (a && line.dataset.markFor === name) { stat.fromSite++; line.dataset.markUrl = a; put(line, a); } else if (!a) stat.none++; });
    }
  }
  let waiting = false; const soon = () => { if (!waiting) { waiting = true; requestAnimationFrame(look); } };
  new MutationObserver(soon).observe(page, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["aria-label"] }); soon();
}
