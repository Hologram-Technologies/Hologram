// The desktop's wallpaper: a photo behind the greeter, picked from the top bar's Wallpaper menu. The featured photos
// are the frame's own backdrops (frame/source/frame/panels.mjs, BACKDROPS), served from this site, so they work offline;
// any other comes from Unsplash through the frame's proxy (frame/source/frame/unsplash/worker.mjs), which holds the key:
// GET /search?q=&page= gives nine photos, GET /image?src=&w= the photo sized for this screen, POST /use?id= tells Unsplash
// it was set, as its guidelines ask. The choice is kept in this browser; each photo names its photographer.

import { PHOTO_MAX, photoWidth } from "./device.mjs";
export const PROXY = "https://prism-unsplash.trinity-03d.workers.dev/";
const KEY = "holo.wallpaper";
const UTM = "utm_source=hologram&utm_medium=referral";

export const FEATURED = [
  {"id": "E0AHdsENmDg", "image": "https://images.unsplash.com/photo-1464802686167-b939a6910659?ixid=M3w4OTc5NTl8MHwxfHNlYXJjaHwxfHxzcGFjZXxlbnwxfDB8fHwxNzk0MDU1OTU2fDA&ixlib=rb-4.1.0", "color": "#0c2659", "alt": "The Milky Way in blue and violet", "name": "Jeremy Thomas", "user": "jeremythomasphoto", "page": "https://unsplash.com/photos/blue-and-purple-galaxy-digital-wallpaper-E0AHdsENmDg"},
  {"id": "qtRF_RxCAo0", "image": "https://images.unsplash.com/photo-1610296669228-602fa827fc1f?ixid=M3w4OTc5NTl8MHwxfHNlYXJjaHw0fHxzcGFjZXxlbnwxfDB8fHwxNzk0MDU1OTU2fDA&ixlib=rb-4.1.0", "color": "#262626", "alt": "A nebula in blue, gold and rust", "name": "Aldebaran S", "user": "aldebarans", "page": "https://unsplash.com/photos/blue-and-black-galaxy-digital-wallpaper-qtRF_RxCAo0"},
  {"id": "RF4p4rTM-2s", "image": "https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?ixid=M3w4OTc5NTl8MHwxfHNlYXJjaHw1fHxtaWxreSUyMHdheXxlbnwxfDB8fHwxNzk0MDU2MjUxfDA&ixlib=rb-4.1.0", "color": "#262626", "alt": "The Andromeda galaxy among stars", "name": "Bryan Goff", "user": "bryangoffphoto", "page": "https://unsplash.com/photos/galaxy-with-starry-night-RF4p4rTM-2s"},
  {"id": "Q1p7bh3SHj8", "image": "https://images.unsplash.com/photo-1451187580459-43490279c0fa?ixid=M3w4OTc5NTl8MHwxfHNlYXJjaHw1fHxzcGFjZXxlbnwxfDB8fHwxNzk0MDU1OTU2fDA&ixlib=rb-4.1.0", "color": "#0c2626", "alt": "City lights across Earth at night, from orbit", "name": "NASA", "user": "nasa", "page": "https://unsplash.com/photos/photo-of-outer-space-Q1p7bh3SHj8"},
  {"id": "t7EL2iG3jMc", "image": "https://images.unsplash.com/photo-1534996858221-380b92700493?ixid=M3w4OTc5NTl8MHwxfHNlYXJjaHw5fHxzcGFjZXxlbnwxfDB8fHwxNzk0MDU1OTU2fDA&ixlib=rb-4.1.0", "color": "#59598c", "alt": "Earth's blue horizon against space", "name": "ActionVance", "user": "actionvance", "page": "https://unsplash.com/photos/outer-space-photography-of-earth-t7EL2iG3jMc"},
  {"id": "9wH624ALFQA", "image": "https://images.unsplash.com/photo-1515705576963-95cad62945b6?ixid=M3w4OTc5NTl8MHwxfHNlYXJjaHwxfHxtaWxreSUyMHdheXxlbnwxfDB8fHwxNzk0MDU2MjUxfDA&ixlib=rb-4.1.0", "color": "#0c2640", "alt": "The Milky Way rising over mountains", "name": "Dns Dgn", "user": "dnsdgn", "page": "https://unsplash.com/photos/milky-way-on-mountains-9wH624ALFQA"},
  {"id": "oMcTmNHclZI", "image": "https://images.unsplash.com/photo-1628818144466-856f7d477125?ixid=M3w4OTc5NTl8MHwxfGFsbHx8fHx8fHx8fDE3OTQwNTIyMTV8&ixlib=rb-4.1.0", "color": "#0c2626", "alt": "Green and violet aurora over a starry sky", "name": "Condor Wei", "user": "cwcanchn", "page": "https://unsplash.com/photos/aurora-borealis-in-starry-night-sky-oMcTmNHclZI"},
  {"id": "cZgVpseeazg", "image": "https://images.unsplash.com/photo-1545431766-45ff67845191?ixid=M3w4OTc5NTl8MHwxfGFsbHx8fHx8fHx8fDE3OTQwNTIyMTB8&ixlib=rb-4.1.0", "color": "#26260c", "alt": "A soft blur of rainbow light", "name": "Sean Sinclair", "user": "seanwsinclair", "page": "https://unsplash.com/photos/abstract-rainbow-color-blur-cZgVpseeazg"},
  {"id": "0wFwSZn6I-I", "image": "https://images.unsplash.com/photo-1709625862266-014ef072fd93?ixid=M3w4OTc5NTl8MHwxfGFsbHx8fHx8fHx8fDE3OTQwNTIyMTJ8&ixlib=rb-4.1.0", "color": "#262626", "alt": "Dark curved forms in soft light", "name": "Pawel Czerwinski", "user": "pawel_czerwinski", "page": "https://unsplash.com/photos/a-black-and-white-photo-of-a-curved-object-0wFwSZn6I-I"},
];

/** The wallpaper a first session starts with, until the person chooses: Earth at night from orbit (NASA). */
export const DEFAULT = Object.freeze({ id: "Q1p7bh3SHj8", image: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?ixid=M3w4OTc5NTl8MHwxfHNlYXJjaHw1fHxzcGFjZXxlbnwxfDB8fHwxNzk0MDU1OTU2fDA&ixlib=rb-4.1.0", color: "#0c2626", alt: "City lights across Earth at night, from orbit", name: "NASA", user: "nasa", page: "https://unsplash.com/photos/photo-of-outer-space-Q1p7bh3SHj8" });

/** The local file of a featured photo, or null. */
export const localOf = (photo, thumb = false) => (FEATURED.some((f) => f.id === photo?.id) ? `./frame/published/backdrops/${photo.id}${thumb ? "-thumb" : ""}.jpg` : null);

/** The proxy's address for a photo at `width` pixels (and `height`, to crop), never past 8K (PHOTO_MAX); a photo is never made larger than its original. */
export function sized(photo, width, height = null, format = "webp") {
  const w = Math.max(64, Math.min(PHOTO_MAX, Math.round(width)));
  const url = new URL("image", PROXY);
  url.searchParams.set("src", photo.image);
  url.searchParams.set("w", String(w));
  if (height) url.searchParams.set("h", String(Math.max(64, Math.min(PHOTO_MAX, Math.round(height)))));
  // A wallpaper at near the best quality Unsplash renders (95 is its most); a thumbnail lighter.
  url.searchParams.set("q", height ? "70" : "92");
  url.searchParams.set("fm", format);
  return url.href;
}

/** A photo as the proxy and the frame shape it, or null for anything else. */
export function photoOf(value) {
  if (!value || typeof value !== "object") return null;
  const { id, image, color, alt, name, user, page } = value;
  if (typeof id !== "string" || !/^[\w-]{1,64}$/.test(id)) return null;
  let src;
  try { src = new URL(image); } catch { return null; }
  if (src.protocol !== "https:" || src.host !== "images.unsplash.com") return null;
  return { id, image: src.href, color: /^#[0-9a-f]{6}$/i.test(color ?? "") ? color : "#262626", alt: String(alt ?? "").slice(0, 200), name: String(name ?? "").slice(0, 100), user: String(user ?? "").slice(0, 100), page: typeof page === "string" && page.startsWith("https://unsplash.com/") ? page : "https://unsplash.com/" };
}

/** Nine photos for `query` (Unsplash's wallpapers when empty), and whether there are more. */
export async function search(query, page = 1, { fetch = globalThis.fetch } = {}) {
  const url = new URL("search", PROXY);
  url.searchParams.set("q", query.trim().slice(0, 80));
  url.searchParams.set("page", String(page));
  const answer = await fetch(url);
  if (answer.status === 429) throw new Error("Photo search is resting for a few minutes. The featured photos still work.");
  if (!answer.ok) throw new Error(`Photo search answered ${answer.status}.`);
  const body = await answer.json();
  return { photos: (body.photos ?? []).map(photoOf).filter(Boolean), more: Boolean(body.more) };
}

/** The theme: "immersive" (a photo), "dark" or "light". Kept on this device; immersive until chosen. */
export const THEMES = Object.freeze(["immersive", "dark", "light"]);
const THEME = "holo.theme";
export const themeOf = (value) => (THEMES.includes(value) ? value : "immersive");
export const savedTheme = () => { try { return themeOf(localStorage.getItem(THEME)); } catch { return "immersive"; } };

export const saved = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; } };
/** Whether the person ever chose (a photo, or None). */
export const chosen = () => { try { return localStorage.getItem(KEY) !== null; } catch { return false; } };
const save = (value) => { try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* not kept: still shown */ } };

export function startWallpaper({ fetch = globalThis.fetch } = {}) {
  const $ = (id) => document.getElementById(id);
  const wall = $("wall");
  const credit = $("credit");
  const grid = $("wall-grid");
  const input = $("wall-search");
  const note = $("wall-note");
  const more = $("wall-more");
  let query = "", page = 1, asked = 0, current = null;

  // The theme: Immersive shows the photo; Dark and Light a plain desktop, and Light the system's light surfaces.
  const modes = [...document.querySelectorAll(".theme-modes [data-theme]")];
  const applyTheme = (theme) => {
    theme = themeOf(theme);
    document.documentElement.dataset.theme = theme;
    for (const b of modes) b.setAttribute("aria-checked", String(b.dataset.theme === theme));
    credit.hidden = theme !== "immersive" || !current;
    $("theme-credit").hidden = theme !== "immersive" || !current;
  };
  const setTheme = (theme) => { try { localStorage.setItem(THEME, themeOf(theme)); } catch { /* this visit only */ } applyTheme(theme); };
  for (const b of modes) b.addEventListener("click", () => setTheme(b.dataset.theme));

  // Show a photo: the local copy first when there is one, then the photo at this screen's own pixels.
  const show = (photo) => {
    current = photo;
    if (!photo) {
      wall.style.backgroundImage = "";
      wall.dataset.on = "";
      credit.hidden = true;
      $("theme-credit").hidden = true;
      return;
    }
    wall.style.backgroundColor = photo.color;
    const local = localOf(photo);
    // Every physical pixel of this screen, either way round (device.mjs), up to the photo's own size.
    const full = sized(photo, photoWidth({ width: screen.width, height: screen.height, dpr: devicePixelRatio }), null);
    if (local) wall.style.backgroundImage = `url("${local}")`;
    const img = new Image();
    img.decoding = "async";
    img.onload = () => { wall.style.backgroundImage = `url("${full}")`; };
    if (navigator.onLine) img.src = full;
    wall.dataset.on = "1";
    const who = $("credit-name");
    who.textContent = photo.name;
    who.href = `https://unsplash.com/@${encodeURIComponent(photo.user)}?${UTM}`;
    $("credit-site").href = `https://unsplash.com/?${UTM}`;
    const name = $("theme-credit-name");
    name.textContent = photo.name;
    name.href = who.href;
    $("theme-credit-site").href = `https://unsplash.com/?${UTM}`;
    credit.hidden = savedTheme() !== "immersive";
    $("theme-credit").hidden = credit.hidden;
  };
  const choose = (photo) => {
    // Picking a photo is choosing Immersive.
    if (photo) setTheme("immersive");
    save(photo ?? "none");
    show(photo);
    for (const tile of grid.querySelectorAll("button")) tile.setAttribute("aria-pressed", String(tile.dataset.id === (photo?.id ?? "")));
    if (photo && !localOf(photo)) fetch(new URL(`use?id=${encodeURIComponent(photo.id)}`, PROXY), { method: "POST" }).catch(() => {});
  };

  const tile = (photo) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.id = photo?.id ?? "";
    button.setAttribute("aria-pressed", String((saved()?.id ?? "") === (photo?.id ?? "")));
    if (photo) {
      button.title = `${photo.alt || "Photo"} by ${photo.name}`;
      button.style.backgroundColor = photo.color;
      const img = Object.assign(document.createElement("img"), { alt: photo.alt, loading: "lazy", decoding: "async", src: localOf(photo, true) ?? sized(photo, 360, 225) });
      button.append(img);
    } else {
      button.title = "No wallpaper";
      button.append(Object.assign(document.createElement("span"), { textContent: "None" }));
    }
    button.addEventListener("click", () => choose(photo));
    return button;
  };
  const featured = () => {
    query = ""; page = 1; asked += 1;
    grid.replaceChildren(...FEATURED.map(tile));
    note.textContent = "Featured";
    more.hidden = false;
  };
  const run = async (append = false) => {
    const mine = ++asked;
    const words = query;
    note.textContent = "Searching…";
    try {
      const found = await search(words, page, { fetch });
      if (mine !== asked) return;
      if (!append) grid.replaceChildren();
      grid.append(...found.photos.map(tile));
      note.textContent = found.photos.length || append ? (words ? `Photos of “${words}”` : "Wallpapers from Unsplash") : `Nothing found for “${words}”`;
      more.hidden = !found.more;
    } catch (error) {
      if (mine === asked) { note.textContent = error.message; more.hidden = true; }
    }
  };
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    query = input.value.trim(); page = 1;
    if (!query) featured(); else run();
  });
  input.addEventListener("input", () => { if (!input.value.trim() && query) featured(); });
  more.addEventListener("click", () => {
    if (!query && page === 1 && note.textContent === "Featured") { page = 1; run(); return; }
    page += 1; run(true);
  });
  $("wallpaper").addEventListener("toggle", (event) => { if (event.newState === "open" && !grid.children.length) featured(); if (event.newState === "open") input.focus(); });

  show(photoOf(saved()));
  applyTheme(savedTheme());
  return {
    /** Dark, Light or Immersive, as Q is asked to. */
    setTheme,
    theme: () => savedTheme(),
    /**
     * A desktop is never bare: a session with no choice made yet starts on DEFAULT, or, with no network, on the first
     * featured photo, which this site serves.
     */
    session(on) {
      if (chosen()) return;
      show(on ? (navigator.onLine ? DEFAULT : FEATURED[0]) : null);
    },
    /** Shown somewhere new (its own window): the featured photos, and the search ready to type in. */
    prepare() { if (!grid.children.length) featured(); input.focus(); },
    /** Q's "change the wallpaper to the ocean": the best photo for `topic`, chosen as if picked. Gives it, or null. */
    async find(topic) {
      const { photos } = await search(topic, 1, { fetch });
      const photo = photos[0] ?? null;
      if (photo) choose(photo);
      return photo;
    },
  };
}
