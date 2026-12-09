// Choosing the boot splash: the index (plymouth/themes.json), a preview of any theme the page can play, and the
// person's choice, kept on this device. Every picture shown here came through plymouth-themes.mjs, so it is the file
// the index recorded, checked, and kept under its κ; a theme chosen once starts with no network after that.
//
// The choice is the theme's whole manifest, kept beside the files: the next start needs neither the index nor the
// network to know what to play (home.mjs asks chosenTheme()).
import { loadTheme, play } from "./plymouth.mjs";
import { openTheme, themeFile } from "./plymouth-themes.mjs";

const CHOICE = "holo.boot.theme";
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };

/** The checked files this device keeps, by git blob id, each with its κ. Where there is no cache, nothing is kept. */
export function keptFiles(name = "holo-boot-themes", { caches = globalThis.caches } = {}) {
  const at = (id) => `https://kept.invalid/${id}`;
  const open = () => (caches ? caches.open(name) : Promise.reject(new Error("no cache")));
  return {
    async get(id) { try { const hit = await (await open()).match(at(id)); return hit ? { bytes: new Uint8Array(await hit.arrayBuffer()), kappa: hit.headers.get("x-kappa") ?? undefined } : null; } catch { return null; } },
    async put(id, bytes, kappa) { try { await (await open()).put(at(id), new Response(bytes, { headers: { "x-kappa": kappa } })); } catch { /* not kept; it plays all the same */ } },
  };
}

/**
 * Hologram's own animations, which ship with the site (./plymouth/<site>/): the dotted H assembling, and the
 * whole H pulsing. Each is offered first in
 * every group. Chosen, it is kept as a manifest with `site` and no files: nothing is fetched from anywhere else.
 */
const own = (id, name, still) => Object.freeze({ id, name, plays: "page", site: id, still, licence: "Hologram's own", repo: "", files: Object.freeze({}) });
export const OWN = Object.freeze([own("hologram", "Hologram", "progress-0045.png"), own("hologram_pulse", "Hologram pulse", "throbber-0008.png")]);
const siteUrl = (site, file = `${site}.plymouth`) => new URL(`./plymouth/${site}/${file}`, import.meta.url);
const isSite = (m) => typeof m.site === "string" && /^[a-z0-9_-]{1,64}$/.test(m.site);

/** The manifest the person chose, or null. A choice that is not a manifest is no choice. */
export function chosen({ storage = globalThis.localStorage } = {}) {
  try { const m = JSON.parse(storage.getItem(CHOICE) ?? "null"); return m && typeof m.id === "string" && m.plays === "page" && m.files && typeof m.files === "object" ? m : null; } catch { return null; }
}
export function choose(manifest, { storage = globalThis.localStorage } = {}) {
  if (manifest === null) { storage.removeItem(CHOICE); return; }
  storage.setItem(CHOICE, JSON.stringify(manifest));
}

/** The chosen theme, opened for plymouth.mjs play(), or null when none is chosen or it cannot be had now. */
export async function chosenTheme(options = {}) {
  const manifest = chosen(options);
  if (!manifest) return null;
  if (manifest.site !== undefined) { try { return isSite(manifest) ? await loadTheme(siteUrl(manifest.site), options) : null; } catch { return null; } }
  try { return await openTheme(manifest, { kept: keptFiles(), ...options }); } catch { return null; }
}

/**
 * The groups the list is shown in, in this order, and the words in a theme's name that put it in one. The first
 * group whose word is found takes the theme; a theme smaller than 100 pixels is a small spinner whatever its name.
 * It is a reading of names, nothing more: a theme in the wrong group is still found under All and by the search.
 */
export const GROUPS = Object.freeze([
  ["Logos and characters", /alienware|rog|ibm|arch|linux|penguin|asus|legion|darth|dragon|owl|pop\b|rosa|ironman|optimus|deus|zerotwo|yuz|moonrise|abigail|bernie|charlie|dst|kitcoon|lunar|horror|wagstaff|webber|wurt|bizcom|polaroid|seal/],
  ["HUD and tech", /hud|tech|cyber|circuit|connect|blockchain|target|dna|bitpunk|glitch|motion|unrap/],
  ["Rings and circles", /ring|circle|sphere|spin|pie|loader|double|lone|metal|planet|liquid/],
  ["Shapes", /hexa|angular|cube|square|cuts|sliced|pixels|blocks|splash/],
  ["Colour", /color|glow|flame|cyanide|catppuccin|verde|green|red/],
]);
export function groupOf(theme) {
  if (theme.size && Math.max(theme.size[0], theme.size[1]) < 100) return "Small spinners";
  const name = String(theme.name).toLowerCase();
  for (const [group, words] of GROUPS) if (words.test(name)) return group;
  return "More";
}
/** A theme's name as a person reads it: "hexagon_dots_alt" is "Hexagon dots alt". */
export const titleOf = (theme) => { const t = String(theme.name).replace(/[_-]+/g, " ").trim(); return t.charAt(0).toUpperCase() + t.slice(1); };

/** The frame a theme is shown by in the list: two fifths of the way through, where most have drawn their figure. */
export function stillOf(manifest) {
  const frames = Object.keys(manifest.files).filter((n) => /^(progress|throbber)-?\d+\.png$/.test(n)).sort((a, b) => Number(/(\d+)\.png$/.exec(a)[1]) - Number(/(\d+)\.png$/.exec(b)[1]));
  return frames.length ? frames[Math.floor(frames.length * 0.4)] : null;
}

/**
 * The picker in `root`, which it fills: one screen, nothing to scroll. The preview above, the groups, and every
 * animation of the group as a tile sized so that all of them fit. `index` is themes.json; `manifestOf(id)` gives a
 * theme's manifest. Gives { show(id), stop() }. `onChoice(manifest | null)` is told the choice after it is kept.
 */
export function startThemePicker({ root, index, manifestOf, own = OWN, kept = keptFiles(), fetch = globalThis.fetch, storage = globalThis.localStorage, onChoice = () => {} }) {
  const playable = [...own.map((t) => ({ ...t, group: null, title: t.name })), ...index.themes.filter((t) => t.plays === "page").map((t) => ({ ...t, group: groupOf(t), title: titleOf(t) }))];
  const order = [...GROUPS.map(([g]) => g), "Small spinners", "More"].filter((g) => playable.some((t) => t.group === g));

  const stage = el("canvas", { id: "boot-stage", ariaLabel: "Preview" });
  const title = el("h1", { id: "boot-title" });
  const facts = el("p", { id: "boot-facts" });
  const use = el("button", { id: "boot-use", type: "button", textContent: "Use at start-up", disabled: true });
  const reset = el("button", { id: "boot-default", type: "button", textContent: "Reset", title: "Start with Hologram's own animation", hidden: true });
  const find = el("input", { id: "boot-find", type: "search", placeholder: "Search", ariaLabel: "Search animations" });
  const tabs = el("div", { id: "boot-tabs", role: "tablist", ariaLabel: "Groups" });
  const grid = el("div", { id: "boot-grid" });
  root.replaceChildren(
    el("section", { id: "boot-top" }, stage, el("div", { id: "boot-caption" }, el("div", {}, title, facts), el("div", { className: "boot-row" }, reset, use))),
    el("div", { id: "boot-bar" }, tabs, find), grid);

  let player = null, shown = null, asked = 0, group = chosen({ storage }) && !chosen({ storage }).site ? groupOf(chosen({ storage })) : order.includes("HUD and tech") ? "HUD and tech" : order[0];
  const cards = new Map();
  const mark = () => {
    const now = chosen({ storage })?.id ?? null;
    for (const [id, card] of cards) { card.classList.toggle("chosen", id === now); card.classList.toggle("showing", id === shown?.id); card.setAttribute("aria-pressed", String(id === shown?.id)); }
    const inUse = Boolean(shown) && shown.id === now;
    use.textContent = inUse ? "In use" : "Use at start-up";
    use.disabled = !shown || inUse;
    reset.hidden = now === null;
  };
  async function show(id) {
    const mine = ++asked;
    const row = playable.find((t) => t.id === id);
    if (!row) return;
    title.textContent = row.title;
    facts.textContent = row.site ? row.licence : `${row.licence} · ${row.repo}`;
    use.disabled = true;
    root.classList.add("loading");
    for (const [cid, card] of cards) card.classList.toggle("showing", cid === id);
    try {
      const manifest = row.site ? own.find((t) => t.id === id) : await manifestOf(id);
      const theme = row.site ? await loadTheme(siteUrl(row.site), { fetch }) : await openTheme(manifest, { fetch, kept });
      if (mine !== asked) return;
      player?.stop();
      // A theme drawn by the boot's progress (two-step, as the H is) is shown assembling over three seconds, held, and again.
      const began = performance.now();
      player = play(theme, stage, { contain: true, progress: () => Math.min(1, (((performance.now() - began) / 3000) % 1.6)) });
      shown = manifest;
    } catch (error) {
      if (mine !== asked) return;
      shown = null;
      facts.textContent = error?.code === "theme.changed" ? "Not shown: a file is not the one the index recorded." : error?.code === "theme.unreachable" ? "Not shown: its repository cannot be reached now." : `Not shown: ${error?.message ?? error}`;
    }
    if (mine === asked) root.classList.remove("loading");
    mark();
  }
  use.addEventListener("click", () => { if (shown) { choose(shown, { storage }); mark(); onChoice(shown); } });
  reset.addEventListener("click", () => { choose(null, { storage }); mark(); onChoice(null); });

  // A tile's still is fetched the first time the tile is on show, and drawn on its own canvas.
  const drawn = new Map();
  async function still(card) {
    try {
      let image = drawn.get(card);
      if (image === undefined) {
        drawn.set(card, null);
        const mine = own.find((t) => t.id === card.dataset.id);
        const manifest = mine ?? await manifestOf(card.dataset.id);
        const name = mine ? mine.still : stillOf(manifest);
        if (!name) return;
        const bytes = mine ? new Uint8Array(await (await fetch(siteUrl(mine.site, name))).arrayBuffer()) : (await themeFile(manifest, name, { fetch, kept })).bytes;
        image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
        drawn.set(card, image);
      }
      if (!image) return;
      const canvas = card.firstChild;
      const r = globalThis.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * r)); canvas.height = Math.max(1, Math.round(canvas.clientHeight * r));
      const g = canvas.getContext("2d");
      // Never enlarged past its own pixels: a small spinner stays small and sharp.
      const k = Math.min(canvas.width / image.width, canvas.height / image.height, r / 0.8) * 0.8;
      g.imageSmoothingQuality = "high";
      g.drawImage(image, (canvas.width - image.width * k) / 2, (canvas.height - image.height * k) / 2, image.width * k, image.height * k);
      card.classList.add("seen");
    } catch { card.classList.add("unseen"); }
  }
  for (const t of playable) {
    const card = el("button", { type: "button", className: "boot-card", title: t.title, ariaLabel: t.title }, el("canvas"));
    card.dataset.id = t.id;
    card.dataset.group = t.group ?? "";
    card.dataset.find = `${t.name} ${t.title} ${t.repo} ${t.group} ${t.licence}`.toLowerCase();
    card.addEventListener("click", () => show(t.id));
    cards.set(t.id, card);
    grid.append(card);
  }
  // Every tile on show fits the space there is: the column count that gives the largest tile, 4 wide to 3 high.
  const fit = () => {
    const on = [...cards.values()].filter((c) => !c.hidden);
    const w = grid.clientWidth, h = grid.clientHeight, gap = 8;
    if (!on.length || !w || !h) return;
    let best = { cols: 1, size: 0 };
    for (let cols = 1; cols <= on.length; cols += 1) {
      const rows = Math.ceil(on.length / cols);
      const size = Math.min((w - gap * (cols - 1)) / cols, ((h - gap * (rows - 1)) / rows) * 4 / 3);
      if (size > best.size) best = { cols, size };
    }
    const width = Math.max(16, Math.min(220, Math.floor(best.size)));
    grid.style.gridTemplateColumns = `repeat(${best.cols}, ${width}px)`;
    grid.style.gridAutoRows = `${Math.floor(width * 3 / 4)}px`;
    for (const card of on) still(card);
  };
  const sift = () => {
    const q = find.value.trim().toLowerCase();
    for (const card of cards.values()) card.hidden = q === "" ? card.dataset.group !== "" && card.dataset.group !== group : !card.dataset.find.includes(q);
    for (const tab of tabs.children) tab.setAttribute("aria-selected", String(q === "" && tab.dataset.group === group));
    fit();
  };
  for (const g of order) {
    const tab = el("button", { type: "button", role: "tab", className: "boot-tab", textContent: g });
    tab.dataset.group = g;
    tab.addEventListener("click", () => { group = g; find.value = ""; sift(); });
    tabs.append(tab);
  }
  find.addEventListener("input", sift);
  const resized = typeof ResizeObserver === "function" ? new ResizeObserver(fit) : null;
  resized?.observe(grid);
  // Left and right move through the tiles on show, as in any gallery; Enter shows the one in focus (a button's own).
  grid.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const on = [...cards.values()].filter((c) => !c.hidden);
    const next = on[on.indexOf(document.activeElement) + (event.key === "ArrowRight" ? 1 : -1)];
    if (next) { event.preventDefault(); next.focus(); }
  });
  sift();
  mark();
  // The page opens on something moving: what starts Hologram now, else the first of the group on show.
  const first = chosen({ storage })?.id ?? [...cards.values()].find((c) => !c.hidden)?.dataset.id;
  if (first && cards.has(first)) show(first);
  return Object.freeze({ show, stop() { asked += 1; player?.stop(); resized?.disconnect(); } });
}
