// The frame's theme panel: the three looks as one control, and for Immersive a search of Unsplash, nine photos and the
// photographer's credit. The look itself is the model's (FrameShell's theme); this file is the trusted hand-written
// part that draws the panel and keeps the photo. The photos, their sizes, the search and the kept choice are the
// home page's own (wallpaper.mjs), so a photo chosen here is the one the home page shows, and the other way round.
// Text from a photo (its description, its photographer) is set as text, never as markup.
import { DEFAULT, FEATURED, PROXY, localOf, photoOf, saved, search, sized } from "./wallpaper.mjs";
import { photoWidth } from "./device.mjs";

const KEY = "holo.wallpaper";
const UTM = "utm_source=hologram&utm_medium=referral";
const css = (url) => `url(${JSON.stringify(url)})`;

/** The pixels a photo is asked at: every physical pixel of this screen, either way round (device.mjs). */
const fullOf = (photo) => sized(photo, photoWidth({ width: screen.width, height: screen.height, dpr: devicePixelRatio }), null);

// Sharp copies already decoded, by address: one pointed at and then chosen is fetched once.
const decoded = new Map();
function warm(src) {
  if (!decoded.has(src)) {
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    const done = img.decode().then(() => { done.ready = true; return src; }, (error) => { decoded.delete(src); throw error; });
    decoded.set(src, done);
  }
  return decoded.get(src);
}

/**
 * The panel and the wall behind the frame. `el` and `icon` are the frame's own makers, `words` its model's words,
 * `modes` the three looks as [name, word, icon], `onMode(name)` asks the model for a look.
 */
export function themePanel({ el, icon, words, modes, onMode, held = null, fetch = globalThis.fetch }) {
  const wall = el("div", { id: "wall", "aria-hidden": "true" });
  let current = photoOf(saved()) ?? DEFAULT, look = "dark", shown = [], asked = 0, typing = null, peeked = null;

  // The wall: the site's own copy at once where there is one, then the photo at this screen's pixels once decoded.
  const paint = (photo) => {
    wall.style.backgroundColor = photo.color;
    const full = fullOf(photo), quick = localOf(photo) ?? sized(photo, 480, 300);
    if (decoded.get(full)?.ready) { wall.style.backgroundImage = css(full); return; }
    wall.style.backgroundImage = css(quick);
    // The sharp copy this device already holds, by its label, before the network is asked for it again.
    const mine = held ? Promise.resolve(held.get(full)).catch(() => null) : Promise.resolve(null);
    mine.then((kept) => {
      if (kept) { if ((peeked ?? current) === photo) wall.style.backgroundImage = `${css(kept)}, ${css(quick)}`; return; }
      if (navigator.onLine !== false) warm(full).then(() => { if ((peeked ?? current) === photo) wall.style.backgroundImage = `${css(full)}, ${css(quick)}`; if (held && current === photo) Promise.resolve(held.keep(full)).catch(() => {}); }, () => {});
    });
  };

  const seg = el("div", { class: "seg", role: "radiogroup", "aria-label": words("Theme") }, ...modes.map(([name, word, iconName]) => {
    const b = el("button", { class: "mode", type: "button", role: "radio", "aria-checked": "false", "data-mode": name }, icon(iconName), el("span", { text: words(word) }));
    b.addEventListener("click", (e) => { e.stopPropagation(); onMode(name); });
    return b;
  }));
  const input = el("input", { id: "find", type: "search", placeholder: words("Search Unsplash"), "aria-label": words("Search Unsplash"), autocomplete: "off", spellcheck: "false", enterkeyhint: "search" });
  const photos = el("div", { class: "photos", role: "listbox", "aria-label": words("Immersive") });
  const who = el("a", { target: "_blank", rel: "noopener" });
  const site = el("a", { target: "_blank", rel: "noopener", href: `https://unsplash.com/?${UTM}`, text: words("on Unsplash") });
  const credit = el("p", { class: "credit" }, el("span", { text: `${words("Photo by")} ` }), who, el("span", { text: " " }), site);
  const part = el("div", { class: "photos-part" }, el("label", { class: "find" }, icon("search"), input), photos, credit);
  const node = el("div", { class: "menu", id: "themepop", role: "dialog", "aria-label": words("Theme"), hidden: "" }, el("div", { class: "theme-head", text: words("Theme") }), seg, part);

  const mark = () => {
    for (const [i, b] of [...photos.querySelectorAll(".photo")].entries()) b.setAttribute("aria-pressed", String(look === "immersive" && shown[i]?.id === current.id));
    who.textContent = current.name; who.href = `https://unsplash.com/@${encodeURIComponent(current.user)}?${UTM}`;
    credit.hidden = !current.name;
  };
  const choose = (photo) => {
    current = photo; peeked = null;
    try { localStorage.setItem(KEY, JSON.stringify(photo)); } catch { /* this visit only */ }
    // A found photo counts as used once set, as Unsplash asks; the featured ones are this site's files.
    if (!localOf(photo)) fetch(new URL(`use?id=${encodeURIComponent(photo.id)}`, PROXY), { method: "POST" }).catch(() => {});
    paint(photo); mark();
    if (look !== "immersive") onMode("immersive");
  };
  const grid = (list) => {
    shown = list.slice(0, 9);
    photos.replaceChildren(...shown.map((photo) => {
      const b = el("button", { class: "photo", type: "button", title: photo.alt || photo.name, "aria-label": photo.alt || photo.name });
      b.style.backgroundColor = photo.color;
      b.style.backgroundImage = css(localOf(photo, true) ?? sized(photo, 480, 300));
      b.addEventListener("click", (e) => { e.stopPropagation(); choose(photo); });
      // Pointing at a photo shows it behind the frame at once, and starts its sharp copy; leaving puts the chosen one back.
      const peek = () => { if (look !== "immersive") return; peeked = photo; paint(photo); };
      const back = () => { if (peeked !== photo) return; peeked = null; paint(current); };
      b.addEventListener("pointerenter", peek); b.addEventListener("focus", peek);
      b.addEventListener("pointerleave", back); b.addEventListener("blur", back);
      return b;
    }));
    mark();
  };
  const run = async (text) => {
    const mine = ++asked;
    if (!text.trim()) { grid(FEATURED); return; }
    try {
      const found = await search(text, 1, { fetch });
      if (mine !== asked) return;
      if (found.photos.length) grid(found.photos); else photos.replaceChildren(el("p", { class: "none", text: words("Nothing found") }));
    } catch {
      if (mine === asked) photos.replaceChildren(el("p", { class: "none", text: words("Search is unavailable right now") }));
    }
  };
  input.addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(() => run(input.value), 350); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { clearTimeout(typing); run(input.value); }
    // The first Escape clears the search; the next is the frame's, and closes the panel.
    if (e.key === "Escape" && input.value) { input.value = ""; run(""); e.stopPropagation(); }
  });
  node.addEventListener("click", (e) => e.stopPropagation());

  return {
    node, wall,
    /** The look the view shows, by name, and whether the panel is open. */
    show(name, open) {
      look = name;
      for (const b of seg.children) b.setAttribute("aria-checked", String(b.dataset.mode === name));
      part.hidden = name !== "immersive";
      wall.hidden = name !== "immersive";
      if (name === "immersive" && !wall.style.backgroundImage) paint(current);
      if (open && node.hidden && !photos.children.length) grid(FEATURED);
      if (!open && peeked) { peeked = null; paint(current); }
      node.hidden = !open;
      mark();
    },
  };
}
