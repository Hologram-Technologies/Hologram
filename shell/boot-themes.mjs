// Choosing the boot splash: the index (plymouth/themes.json), a preview of any theme the page can play, and the
// person's choice, kept on this device. Every picture shown here came through plymouth-themes.mjs, so it is the file
// the index recorded, checked, and kept under its κ; a theme chosen once starts with no network after that.
//
// The choice is the theme's whole manifest, kept beside the files: the next start needs neither the index nor the
// network to know what to play (home.mjs asks chosenTheme()).
import { play } from "./plymouth.mjs";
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
  try { return await openTheme(manifest, { kept: keptFiles(), ...options }); } catch { return null; }
}

/** The frame a theme is shown by in the list: two fifths of the way through, where most have drawn their figure. */
export function stillOf(manifest) {
  const frames = Object.keys(manifest.files).filter((n) => /^(progress|throbber)-?\d+\.png$/.test(n)).sort((a, b) => Number(/(\d+)\.png$/.exec(a)[1]) - Number(/(\d+)\.png$/.exec(b)[1]));
  return frames.length ? frames[Math.floor(frames.length * 0.4)] : null;
}

/**
 * The picker in `root`. `index` is themes.json; `manifestOf(id)` gives a theme's manifest. Gives { show(id), stop() }.
 * `onChoice(manifest | null)` is told the person's choice after it is kept.
 */
export function startThemePicker({ root, index, manifestOf, kept = keptFiles(), fetch = globalThis.fetch, storage = globalThis.localStorage, onChoice = () => {} }) {
  const playable = index.themes.filter((t) => t.plays === "page");
  const linuxOnly = index.themes.length - playable.length;
  const stage = el("canvas", { id: "boot-stage" });
  const title = el("h2", { id: "boot-title", textContent: "Choose a boot animation" });
  const facts = el("p", { id: "boot-facts", textContent: `${playable.length} animations, each a real Plymouth theme, fetched from its own repository and checked before it is shown.` });
  const use = el("button", { id: "boot-use", type: "button", textContent: "Use at start-up", disabled: true });
  const reset = el("button", { id: "boot-default", type: "button", textContent: "Back to Hologram's own" });
  const find = el("input", { id: "boot-find", type: "search", placeholder: "Find an animation", ariaLabel: "Find an animation" });
  const grid = el("div", { id: "boot-grid" });
  const note = el("p", { id: "boot-note", textContent: linuxOnly ? `${linuxOnly} more are drawn only by Linux's own Plymouth and cannot be previewed here.` : "" });
  root.replaceChildren(el("div", { id: "boot-top" }, stage, el("div", { id: "boot-side" }, title, facts, el("p", { className: "boot-row" }, use, reset))), find, grid, note);

  let player = null, shown = null, asked = 0;
  const mark = () => { const now = chosen({ storage })?.id ?? null; for (const card of grid.children) card.classList.toggle("chosen", card.dataset.id === now); use.textContent = shown && shown.id === now ? "In use at start-up" : "Use at start-up"; use.disabled = !shown || shown.id === now; };
  async function show(id) {
    const mine = ++asked;
    const row = playable.find((t) => t.id === id);
    if (!row) return;
    title.textContent = row.name;
    facts.textContent = "Getting it…";
    use.disabled = true;
    try {
      const manifest = await manifestOf(id);
      const began = performance.now();
      const theme = await openTheme(manifest, { fetch, kept });
      if (mine !== asked) return;
      player?.stop();
      player = play(theme, stage);
      shown = manifest;
      const frames = theme.progress.length || theme.loop.length || theme.throbber.length;
      facts.textContent = `${frames} frames${row.size ? `, ${row.size[0]} × ${row.size[1]}` : ""}, ${row.kb} KB. ${row.licence}, from ${row.repo}. ${theme.network ? `Fetched and checked in ${((performance.now() - began) / 1000).toFixed(1)} s` : "Already on this device"}.`;
    } catch (error) {
      if (mine !== asked) return;
      shown = null;
      facts.textContent = error?.code === "theme.changed" ? "Not shown: a file is not the one the index recorded." : `Not shown: ${error?.message ?? error}`;
    }
    mark();
  }
  use.addEventListener("click", () => { if (shown) { choose(shown, { storage }); mark(); onChoice(shown); } });
  reset.addEventListener("click", () => { choose(null, { storage }); mark(); onChoice(null); });

  // A card's still is fetched when the card comes into view, and drawn on its own canvas.
  const seen = typeof IntersectionObserver === "function" ? new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) { seen.unobserve(e.target); still(e.target); } }, { rootMargin: "200px" }) : null;
  async function still(card) {
    try {
      const manifest = await manifestOf(card.dataset.id);
      const name = stillOf(manifest);
      if (!name) return;
      const { bytes } = await themeFile(manifest, name, { fetch, kept });
      const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const canvas = card.querySelector("canvas");
      const r = globalThis.devicePixelRatio || 1;
      canvas.width = Math.round(canvas.clientWidth * r); canvas.height = Math.round(canvas.clientHeight * r);
      const g = canvas.getContext("2d");
      const k = Math.min(canvas.width / image.width, canvas.height / image.height) * 0.9;
      g.imageSmoothingQuality = "high";
      g.drawImage(image, (canvas.width - image.width * k) / 2, (canvas.height - image.height * k) / 2, image.width * k, image.height * k);
    } catch { card.classList.add("unseen"); }
  }
  for (const t of playable) {
    const card = el("button", { type: "button", className: "boot-card" }, el("canvas"), el("span", { textContent: t.name.replace(/[_-]+/g, " ") }));
    card.dataset.id = t.id;
    card.dataset.find = `${t.name} ${t.repo}`.toLowerCase();
    card.addEventListener("click", () => show(t.id));
    grid.append(card);
    if (seen) seen.observe(card); else still(card);
  }
  find.addEventListener("input", () => { const q = find.value.trim().toLowerCase(); for (const card of grid.children) card.hidden = q !== "" && !card.dataset.find.includes(q); });
  mark();
  return Object.freeze({ show, stop() { asked += 1; player?.stop(); seen?.disconnect(); } });
}
