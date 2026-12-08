// A machine on the desktop app's native engine as a display attachDisplay draws (machine-display.mjs): the same
// interface the tab's emulator gives, `frame({ full })` and `send(events)`, over the app's machine commands
// (window.hologramMachine, desktop-tauri/src-tauri/src/machine.rs, over hologram-hv).
//
// nativeDisplay(machine, id) with `machine` the app's bridge and `id` the machine's name. The app hands over the 64-pixel
// tiles that changed since its last look (hologram-hv keeps one record of tiles shown per screen, so this display must
// be the machine's only viewer: a new one asks for the whole screen first). `frame` hands those tiles on as they came
// (`tiles`, each with its place in `data`, the look's own bytes, in the guest's layout B, G, R, unused), so drawing
// writes only what changed and copies nothing more. The tiles are also kept in one copy of the screen here, from which
// `pixels` gives the band of whole rows they span, as the emulator's display does, made only if it is read.
// Where the bridge has `watch`, the app pushes each look as the guest finishes a frame, and `frame` hands over what has
// come since it was last asked (for a place pushed twice, the later tile); without it, or if it is refused, each
// `frame` asks for a look as before. Events are evdev tuples [device, type, code, value]; they are sent to the
// machine as one call per batch: keys and buttons as they are, the tablet's two axes as one move when the batch ends,
// the wheel in 120ths of a notch.

const EV_KEY = 1, EV_REL = 2, EV_ABS = 3;
const KEYBOARD = 0;
const REL_WHEEL = 8;
const HEADER = 52;

/** The app's answer to `look`: a little-endian header, each tile's place, then their pixels in tile order. */
export function readLook(buffer) {
  if (buffer.byteLength < HEADER) throw new Error(`the look is short: ${buffer.byteLength} bytes for its header`);
  const view = new DataView(buffer);
  const u32 = (i) => view.getUint32(i * 4, true);
  const [width, height, format, count] = [u32(0), u32(1), u32(2), u32(3)];
  const pointer = { visible: u32(4) === 1, x: u32(5), y: u32(6), hotX: u32(7), hotY: u32(8), image: Number(view.getBigUint64(44, true)) };
  const frames = Number(view.getBigUint64(36, true));
  const rects = [];
  let offset = HEADER + count * 16;
  if (offset > buffer.byteLength) throw new Error(`the look is short: ${buffer.byteLength} bytes for ${count} tiles`);
  for (let i = 0; i < count; i++) {
    const at = HEADER + i * 16;
    const [x, y, w, h] = [0, 4, 8, 12].map((d) => view.getUint32(at + d, true));
    rects.push({ x, y, w, h, offset });
    offset += w * h * 4;
  }
  if (offset > buffer.byteLength) throw new Error(`the look is short: ${buffer.byteLength} bytes for ${offset}`);
  return { width, height, format, frames, pointer, rects, pixels: new Uint8Array(buffer) };
}

/** The tiles of a look put into `screen` (width × height × 4 bytes); returns the band of rows they span, or null.
 * A tile past the screen's right or bottom edge is cut to it. */
export function patch(screen, width, look) {
  const height = screen.length / (width * 4);
  let top = Infinity, bottom = -1;
  for (const { x, y, w, h, offset } of look.rects) {
    const [cw, ch] = [Math.min(w, width - x), Math.min(h, height - y)];
    if (cw <= 0 || ch <= 0) continue;
    for (let row = 0; row < ch; row++) {
      const from = offset + row * w * 4;
      screen.set(look.pixels.subarray(from, from + cw * 4), ((y + row) * width + x) * 4);
    }
    top = Math.min(top, y);
    bottom = Math.max(bottom, y + ch);
  }
  return bottom < 0 ? null : { y0: top, rows: bottom - top };
}

/** evdev tuples as the app's input events, in order; the tablet's axes become one move. */
export function eventsOf(tuples, at = { x: 0, y: 0 }) {
  const out = [];
  let moved = false;
  const flush = () => { if (moved) { out.push({ kind: "move", x: at.x, y: at.y }); moved = false; } };
  for (const [device, type, code, value] of tuples) {
    if (type === EV_ABS) { if (code === 0) at.x = value; else if (code === 1) at.y = value; moved = true; continue; }
    flush();
    if (type === EV_KEY) out.push({ kind: device === KEYBOARD ? "key" : "button", code, down: value !== 0 });
    else if (type === EV_REL && code === REL_WHEEL) out.push({ kind: "wheel", dx: 0, dy: value * 120 });
  }
  flush();
  return out;
}

export function nativeDisplay(machine, id) {
  let screen = new Uint8Array(0), width = 0, height = 0;
  const at = { x: 0, y: 0 };
  // What has come and not been handed over: the changed pieces in the order they came, the rows they span, the last look's pointer.
  let tiles = new Map(), top = Infinity, bottom = -1, last = null;
  let waiting = 0;
  // `blank`: the last look had no size (the guest's screen was off, or not up yet), so this viewer has nothing, while
  // the app's record may still hold the screen from before: the next look must be the whole screen. A pushed look that
  // comes with a size first is only what changed, so it is left and the watch begun anew (`renew`).
  let blank = false, renew = false, pushed = false;
  const take = (buffer) => {
    const look = readLook(buffer);
    if (!look.width) { blank = true; return; }
    if (blank && pushed) { renew = true; return; }
    blank = false;
    if (look.width !== width || look.height !== height) {
      [width, height] = [look.width, look.height];
      screen = new Uint8Array(width * height * 4);
      tiles = new Map();
      [top, bottom, waiting] = [Infinity, -1, 0];
    }
    const band = patch(screen, width, look);
    if (!band) return;
    // Kept in the order they came. A look's pieces are runs of tiles of any width, so one may lie over part of
    // another: only a piece of the very same place and size takes an earlier one's place (and moves to the end), and
    // drawn in this order the later always lands on top. A page that is not drawing (a hidden tab) still takes looks:
    // past two screens of pixels waiting, they become the kept screen, whole, which later pieces then lie over.
    for (const tile of look.rects) {
      const place = (tile.y * width + tile.x) * 65536 + tile.w;
      if (tiles.delete(place)) waiting -= tile.w * tile.h * 4;
      tiles.set(place, { ...tile, data: look.pixels });
      waiting += tile.w * tile.h * 4;
    }
    if (waiting > screen.length * 2) {
      tiles = new Map([[-1, { x: 0, y: 0, w: width, h: height, offset: 0, data: screen }]]);
      waiting = screen.length;
    }
    [top, bottom, last] = [Math.min(top, band.y0), Math.max(bottom, band.y0 + band.rows), look];
  };
  const give = () => {
    if (!last) return null;
    const [y0, count, given, kept, look] = [top, bottom - top, [...tiles.values()], screen, last];
    [tiles, top, bottom, last, waiting] = [new Map(), Infinity, -1, null, 0];
    const start = y0 * width * 4;
    let rows = null;
    return {
      width, height, y0, rows: count, tiles: given,
      bytes: given.reduce((n, { w, h }) => n + w * h * 4, 0),
      get pixels() { return (rows ??= kept.slice(start, start + count * width * 4).buffer); },
      pointer: look.pointer, frames: look.frames,
    };
  };
  // The app's pushed looks. A watch's first look is the whole screen; `given` says a frame of this watch was handed
  // over. Pushed and asked-for looks are never mixed: the app keeps one record of what a screen's viewer has, and two
  // answers in flight could arrive out of order and leave an older tile over a newer one.
  let unwatch = null, given = false, stopped = false;
  const watch = () => typeof machine.watch === "function"
    ? machine.watch({ id }, (buffer) => { pushed = true; take(buffer); }).then((off) => { if (stopped) off(); else unwatch = off; return !stopped; }, () => false)
    : Promise.resolve(false);
  let watching = watch();
  return {
    backend: "native",
    async frame({ full = false } = {}) {
      if (!(await watching)) { pushed = false; take(await machine.look({ id, whole: full || blank })); }
      else if ((full && given) || renew) {
        // The whole screen again: the watch is begun anew, and its first look is that.
        unwatch();
        [unwatch, given, tiles, top, bottom, last, blank, renew, waiting] = [null, false, new Map(), Infinity, -1, null, false, false, 0];
        watching = watch();
        if (!(await watching)) { pushed = false; take(await machine.look({ id, whole: true })); }
      }
      const frame = give();
      if (frame) given = true;
      return frame;
    },
    stop() { stopped = true; unwatch?.(); unwatch = null; },
    async send(tuples) {
      const events = eventsOf(tuples, at);
      if (events.length) await machine.input({ id, events });
    },
  };
}

/** The screen asked of the machine, at device pixels: within what hologram-hv accepts (320..7680 by 200..4320), and at
 * most 3840 by 2160 for now (7680 by 4320 does not work yet). */
export function screenFor(width, height) {
  const clamp = (n, low, high) => Math.max(low, Math.min(high, Math.round(Number(n) || low)));
  return [clamp(width, 320, 3840), clamp(height, 200, 2160)];
}

/**
 * A machine on the app's native engine, with the interface startMachine (machine-app.mjs) gives for the tab's: for a
 * page that, finding `window.hologramMachine`, starts the machine here instead of fetching the emulator. `machine` is
 * the app's bridge; `id` names the machine, `base` its base κ in the app's store (needed the first time only), `allow`
 * the names its guest may reach, `width` and `height` its screen at device pixels. It wakes from the machine's last
 * sleep when there is one, else boots; `stop()` puts it to sleep, kept by κ, so the next start wakes it.
 * Refusals keep their names (machine.grant, machine.busy, machine.call, machine.failed).
 */
export async function startNativeMachine(machine, { id, base, allow = [], width = 1280, height = 800, memory, vcpus, manifest = null, onProgress = null } = {}) {
  // The release's machine/native-base.json, when given: the core fetches and imports the published image once
  // (machine_prepare, held to its κ), telling `onProgress` { stage, done, total } as it goes; after that it answers at
  // once. The machine then wakes by the published base's κ.
  if (manifest && typeof machine.prepare === "function") {
    const off = onProgress ? machine.onProgress?.(onProgress) : null;
    try { await machine.prepare({ manifest }); } finally { off?.(); }
    base ??= manifest.base;
  }
  const listeners = new Set();
  let printed = "";
  const unhear = machine.onConsole?.(id, (text) => {
    printed += text;
    if (printed.length > 1 << 20) printed = printed.slice(-(1 << 19));
    for (const listener of listeners) listener(text);
  });
  const [w, h] = screenFor(width, height);
  let woke;
  try {
    // `memory` (MiB) and `vcpus`, when given, are the machine's size at its first boot; left out, the engine's own.
    const sized = { ...(Number.isSafeInteger(memory) ? { memory } : {}), ...(Number.isSafeInteger(vcpus) ? { vcpus } : {}) };
    woke = await machine.wake({ id, base, allow, width: w, height: h, ...sized });
  } catch (error) {
    unhear?.();
    throw error;
  }
  const display = nativeDisplay(machine, id);
  const missing = (error) => (error?.code === "machine.call" ? undefined : Promise.reject(error));
  return {
    native: true,
    restored: woke.restored,
    loadMs: woke.ms,
    resumeMs: woke.ms,
    hotBytes: null,
    lazyStatus: async () => ({ native: true, restored: woke.restored }),
    ready: Promise.resolve({ answered: true }),
    shared: Object.freeze({
      list: (path) => machine.files({ id, path }),
      read: (path) => machine.read({ id, path }).then((bytes) => new Uint8Array(bytes), missing),
      write: (path, bytes) => machine.write({ id, path, data: Array.from(new Uint8Array(bytes)) }),
      remove: (path) => machine.remove({ id, path }),
    }),
    run: (command) => machine.run({ id, command }).then((out) => out.stdout + out.stderr),
    output: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    terminal: (listener) => {
      listeners.add(listener);
      listener(printed.slice(-65536));
      return {
        write: (text) => machine.type({ id, text: String(text) }),
        resize: () => Promise.resolve(false),
        close: () => listeners.delete(listener),
      };
    },
    display,
    stop: () => { unhear?.(); display.stop(); return machine.sleep({ id }).catch(() => null); },
  };
}
