// The host's machine driver for the agent's machine tools (agent-machines.mjs), over the app's own bridge
// (window.hologramMachine, desktop-tauri/src-tauri/src/machine.rs). It gives an agent what the page already has:
// the machines there are, a command run in one, and the screen as the page draws it. It makes, removes and joins
// nothing: the cluster's verbs are not the app's yet, and each says so by name.
//
// `bridge` is window.hologramMachine. `screen(id)` gives the canvas the page draws machine `id` on, or null when it
// is not on screen; the picture is that canvas as a PNG, so what an agent sees is what the person sees.
import { blake3 } from "./hash.mjs";
import { TILE, gridOf, changedTiles, sceneNames, differ } from "./kappa-scene.mjs";

/** How many of a machine's recent screen roots a look may name as `since` (core's tools keep as many). */
const KEPT = 64;
const surface = (w, h) => (typeof OffscreenCanvas === "function" ? new OffscreenCanvas(w, h) : globalThis.document?.createElement("canvas") ?? null);
/** A canvas's pixels, four bytes each, or null where the page cannot read them (then a look is the PNG alone). */
function readPixels(canvas) {
  try {
    const c = surface(canvas.width, canvas.height); if (!c) return null;
    c.width = canvas.width; c.height = canvas.height;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(canvas, 0, 0);
    return g.getImageData(0, 0, canvas.width, canvas.height).data;
  } catch { return null; }
}
/** One rectangle of a canvas as a PNG (base64), or null. */
function cropPng(canvas, { x, y, w, h }) {
  try {
    const c = globalThis.document?.createElement("canvas"); if (!c) return null;
    c.width = w; c.height = h; c.getContext("2d").drawImage(canvas, x, y, w, h, 0, 0, w, h);
    const url = c.toDataURL("image/png"); return url.slice(url.indexOf(",") + 1);
  } catch { return null; }
}
export function machineDriver(bridge, { screen = () => null, read = readPixels, crop = cropPng, every = 100 } = {}) {
  if (!bridge || typeof bridge.list !== "function" || typeof bridge.run !== "function") return null;
  const seen = new Map(), watches = new Map();
  // The screen's name in hologram/scene/1 (kappa-scene.mjs), only the tiles whose pixels changed since the last time
  // hashed again. The last KEPT roots are kept, so a look naming one of them is answered with what changed since.
  // Null with no screen on the page; { canvas, width, height } alone when the page cannot read its pixels.
  function nameNow(id) {
    const canvas = screen(id);
    if (!canvas || typeof canvas.toDataURL !== "function" || !canvas.width || !canvas.height) return null;
    const { width, height } = canvas;
    const pixels = read(canvas);
    if (!pixels) return { canvas, width, height };
    const was = seen.get(id);
    const grid = gridOf(width, height);
    const fresh = !was || was.width !== width || was.height !== height;
    const names = fresh ? sceneNames(grid.cols, grid.rows) : sceneNames(grid.cols, grid.rows, was.names);
    for (const t of changedTiles(pixels, fresh ? null : was.pixels, width, height, grid)) names.set(t.index, blake3(t.pixels));
    const root = names.seal();
    const kept = fresh ? new Map() : was.kept;
    const copy = names.copy();
    kept.delete(root); kept.set(root, copy);
    while (kept.size > KEPT) kept.delete(kept.keys().next().value);
    seen.set(id, { width, height, pixels: pixels.slice(), names: copy, kept });
    return { canvas, width, height, grid, root, names: copy, kept };
  }
  const not = (what) => async () => { throw Object.assign(new Error(`this app does not ${what} yet`), { code: "cluster.unsupported" }); };
  return Object.freeze({
    async list() {
      // The app's list is its record of each machine; whether one is awake now is asked of each (asleep, waking,
      // awake, sleeping), and one the engine does not hold now is absent.
      const said = await bridge.list();
      const records = Array.isArray(said?.machines) ? said.machines : Object.entries(said?.machines ?? {}).map(([id, r]) => ({ id, ...r }));
      const state = async (id) => { try { const now = typeof bridge.state === "function" ? await bridge.state({ id }) : null; return typeof now === "string" ? now : String(now?.state ?? "absent"); } catch { return "absent"; } };
      return Promise.all(records.map(async (m) => ({ id: String(m.id), state: await state(String(m.id)), kind: String(m.kind ?? "desktop") })));
    },
    async run(id, command, { cwd = "", timeoutMs = 60000 } = {}) {
      const done = await bridge.run({ id, command, cwd, timeout_ms: timeoutMs });
      return { status: done?.code ?? null, out: String(done?.stdout ?? ""), err: String(done?.stderr ?? "") };
    },
    async look(id, { since = null } = {}) {
      const now = nameNow(id);
      if (!now) return null;
      const { canvas, width, height, grid, root, names, kept } = now;
      const whole = () => { const url = canvas.toDataURL("image/png"); return url.slice(url.indexOf(",") + 1); };
      if (!root) return { png: whole(), width, height };
      const before = typeof since === "string" ? kept.get(since) : null;
      if (!before) return { png: whole(), width, height, tile: TILE, root };
      const places = differ(before, names);
      if (!places.length) return { width, height, tile: TILE, root, since, same: true };
      const xs = places.map((i) => (i % grid.cols) * TILE), ys = places.map((i) => Math.floor(i / grid.cols) * TILE);
      const x = Math.min(...xs), y = Math.min(...ys);
      const rect = { x, y, w: Math.min(width, Math.max(...xs) + TILE) - x, h: Math.min(height, Math.max(...ys) + TILE) - y };
      const part = crop(canvas, rect);
      return part ? { png: part, width, height, tile: TILE, root, since, rect, tiles: places.length } : { png: whole(), width, height, tile: TILE, root };
    },
    /**
     * The next root of machine `id`'s screen that is not `since`, or null when `timeoutMs` (at most 30 s) passes
     * first or the screen is not on the page. One watch per machine: a new one ends the one before with null.
     * Version 1 names the screen about every `every` ms; the app's push will tell it instead, in the same shape.
     */
    changed(id, since, timeoutMs = 30000) {
      watches.get(id)?.(null);
      const until = Date.now() + Math.max(0, Math.min(30000, Number(timeoutMs) || 0));
      return new Promise((resolve) => {
        let timer = null;
        const end = (root) => { clearTimeout(timer); if (watches.get(id) === end) watches.delete(id); resolve(root); };
        watches.set(id, end);
        const tick = () => {
          if (watches.get(id) !== end) return;
          const now = nameNow(id);
          if (!now || !now.root) return end(null);
          if (now.root !== since) return end(now.root);
          if (Date.now() >= until) return end(null);
          timer = setTimeout(tick, Math.min(every, Math.max(0, until - Date.now())));
        };
        tick();
      });
    },
    record: async () => null,
    keep: not("keep a cluster's record"),
    create: not("make a machine for an agent"),
    remove: not("remove a machine for an agent"),
    node: not("hold a node image"),
    token: not("hold a cluster's token"),
  });
}
