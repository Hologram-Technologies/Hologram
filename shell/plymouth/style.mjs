// Boot style: the screen where a person chooses the animation Hologram starts with. Hologram's own mark comes first
// and is the default; the rest are the library's themes (themes.json), each read from the library's one commit only
// when it is looked at, and kept on this device from then on (plymouth.mjs, keeping). A tile shows a theme's first
// frame; pointing at it or moving to it with the keyboard plays it; pressing it chooses it and brings the whole theme
// to this device, so the next start plays it at once and with no network. Opened from the View menu (home.mjs).
import { keeping, loadTheme, play, themeUrl } from "../plymouth.mjs";

export const KEY = "hologram.theme";
const HERE = new URL("../", import.meta.url);
const UPPER = new Set(["hud", "dna", "ibm", "rog"]);

/** A theme's name as a person reads it: "circle_hud" is "Circle HUD", "tech_a" is "Tech A". */
export function title(name) {
  return String(name).split("_").map((word, i) => (UPPER.has(word) || word.length === 1 ? word.toUpperCase() : i === 0 ? word[0].toUpperCase() + word.slice(1) : word)).join(" ");
}

/** The names the screen offers, in order: Hologram's own, then the library's, without those that are others' marks. */
export function offered(library) {
  const held = new Set(library?.marks ?? []);
  return ["hologram", ...Object.values(library?.packs ?? {}).flat().filter((name) => !held.has(name))];
}

/** The theme this device starts with. */
export function chosen(storage = globalThis.localStorage) {
  try { const kept = storage.getItem(KEY); return /^[a-z0-9_-]{1,64}$/.test(kept ?? "") ? kept : "hologram"; } catch { return "hologram"; }
}

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

// One frame, drawn once, sized to sit inside its tile.
function still(image, canvas) {
  const r = globalThis.devicePixelRatio || 1;
  const w = Math.round(canvas.clientWidth * r), h = Math.round(canvas.clientHeight * r);
  if (!w || !h) return;
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext("2d", { alpha: false });
  g.fillStyle = "#000";
  g.fillRect(0, 0, w, h);
  const s = 0.86 * Math.min(w / image.width, h / image.height);
  g.imageSmoothingQuality = "high";
  g.drawImage(image, Math.round((w - image.width * s) / 2), Math.round((h - image.height * s) / 2), Math.round(image.width * s), Math.round(image.height * s));
}

// Whether a frame shows next to nothing: its brightest point, looked at 24 pixels across, is under a tenth of white.
function dark(image) {
  const small = document.createElement("canvas");
  small.width = 24; small.height = 24;
  const g = small.getContext("2d", { willReadFrequently: true });
  g.drawImage(image, 0, 0, 24, 24);
  const data = g.getImageData(0, 0, 24, 24).data;
  let most = 0;
  for (let i = 0; i < data.length; i += 4) most = Math.max(most, Math.max(data[i], data[i + 1], data[i + 2]) * data[i + 3] / 255);
  return most < 26;
}

let shown = null;

/** Open the screen. Answers when it is on screen; a second call while it is open does nothing. */
export async function open({ storage = globalThis.localStorage } = {}) {
  if (shown) return shown;
  const back = document.activeElement;
  const library = await (await fetch(new URL("./plymouth/themes.json", HERE))).json().catch(() => null);
  const get = keeping(library?.base);
  const names = offered(library);

  const root = el("section", "boot-style");
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-labelledby", "boot-style-title");
  const head = el("header", "boot-style-head");
  const words = el("div");
  const h2 = el("h2", "", "Boot style");
  h2.id = "boot-style-title";
  words.append(h2, el("p", "", "The animation Hologram starts with. Point at one to see it move. Choose one and it is kept on this device, so it plays at once, even offline."));
  const close = el("button", "boot-style-close", "Done");
  close.type = "button";
  head.append(words, close);
  const status = el("p", "boot-style-status");
  status.setAttribute("role", "status");
  const grid = el("div", "boot-style-grid");
  const foot = el("p", "boot-style-credit");
  if (library) {
    const source = el("a", "", "plymouth-themes");
    source.href = library.source; source.target = "_blank"; source.rel = "noopener";
    const licence = el("a", "", library.licence);
    licence.href = library.licenceText; licence.target = "_blank"; licence.rel = "noopener";
    foot.append("Hologram is Hologram's own. The others are from ", source, ` by ${library.author}, under `, licence, ", read from GitHub when you look at them.");
  } else {
    foot.textContent = "The other styles need a connection the first time. Only Hologram's own is shown.";
  }
  root.append(head, status, grid, foot);

  const tiles = new Map();
  const say = (text) => { status.textContent = text; };
  const mark = (name) => {
    for (const [each, tile] of tiles) {
      const on = each === name;
      tile.button.setAttribute("aria-pressed", String(on));
      tile.tag.textContent = on ? "Chosen" : each === "hologram" ? "Default" : "";
    }
  };

  // A tile's theme is loaded the first time it is played or chosen, and the load is shared.
  const theme = (tile) => (tile.theme ??= loadTheme(themeUrl(tile.name, library, HERE), { fetch: get }).catch((error) => { tile.theme = null; throw error; }));
  const rest = (tile) => {
    tile.player?.stop();
    tile.player = null;
    if (tile.first) still(tile.first, tile.canvas);
  };
  const move = async (tile) => {
    if (tile.player || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    tile.wanted = true;
    try {
      const loaded = await theme(tile);
      if (!tile.wanted || tile.player || !shown) return;
      // A progress theme (Hologram's own) is played from nothing to whole, again and again; the others cycle by themselves.
      const from = performance.now();
      tile.player = play(loaded, tile.canvas, { fit: 0.86, progress: () => ((performance.now() - from) % 3200) / 2400 });
    } catch { /* The still stays. */ }
  };
  const settle = (tile) => { tile.wanted = false; rest(tile); };

  const choose = async (tile) => {
    try { storage.setItem(KEY, tile.name); } catch { say("This browser would not keep the choice."); return; }
    mark(tile.name);
    if (tile.name === "hologram") { say("Hologram plays when Hologram starts."); return; }
    say(`${title(tile.name)} is chosen. Bringing it to this device…`);
    try {
      const loaded = await theme(tile);
      await loaded.loop.ready;
      if (chosen(storage) === tile.name) say(`${title(tile.name)} plays when Hologram starts. It is on this device.`);
    } catch {
      if (chosen(storage) === tile.name) say(`${title(tile.name)} is chosen, but it could not be read just now. Hologram's own plays until it can.`);
    }
  };

  for (const name of names) {
    const button = el("button", "boot-style-tile");
    button.type = "button";
    const canvas = el("canvas");
    canvas.setAttribute("aria-hidden", "true");
    const label = el("span", "boot-style-name", name === "hologram" ? "Hologram" : title(name));
    const tag = el("span", "boot-style-tag");
    button.append(canvas, label, tag);
    const tile = { name, button, canvas, tag, first: null, theme: null, player: null, wanted: false };
    tiles.set(name, tile);
    button.addEventListener("pointerenter", () => move(tile));
    button.addEventListener("pointerleave", () => settle(tile));
    button.addEventListener("focus", () => move(tile));
    button.addEventListener("blur", () => settle(tile));
    button.addEventListener("click", () => choose(tile));
    grid.append(button);
  }
  mark(chosen(storage));

  // A tile's first frame is read when the tile comes into view: Hologram's own shows the whole mark, its last frame.
  const firstOf = async (tile) => {
    const dir = new URL("./", themeUrl(tile.name, library, HERE));
    const answer = await get(new URL(tile.name === "hologram" ? "progress-0059.png" : "progress-0.png", dir));
    if (!answer.ok) throw new Error(String(answer.status));
    const image = await createImageBitmap(await answer.blob());
    if (tile.name === "hologram" || !dark(image)) return image;
    // Some animations start from nothing. Their tile shows the middle frame instead, found from the script's count.
    const script = await (await get(new URL(`${tile.name}.script`, dir))).text().catch(() => "");
    const said = /for\s*\(\s*i\s*=\s*0\s*;\s*i\s*<\s*(\d+)\s*;/.exec(script);
    if (!said) return image;
    const middle = await get(new URL(`progress-${Math.floor(Number(said[1]) / 2)}.png`, dir));
    return middle.ok ? createImageBitmap(await middle.blob()) : image;
  };
  const seen = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      seen.unobserve(entry.target);
      const tile = [...tiles.values()].find((each) => each.button === entry.target);
      firstOf(tile).then((image) => { tile.first = image; if (!tile.player) still(image, tile.canvas); }, () => { tile.button.classList.add("unread"); });
    }
  }, { root: grid, rootMargin: "200px" });

  const shut = () => {
    if (!shown) return;
    shown = null;
    seen.disconnect();
    for (const tile of tiles.values()) tile.player?.stop();
    root.remove();
    back?.focus?.();
  };
  close.addEventListener("click", shut);
  root.addEventListener("keydown", (event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); shut(); } });

  document.body.append(root);
  shown = { root, close: shut };
  for (const tile of tiles.values()) seen.observe(tile.button);
  (tiles.get(chosen(storage)) ?? tiles.get("hologram")).button.focus({ preventScroll: false });
  return shown;
}
