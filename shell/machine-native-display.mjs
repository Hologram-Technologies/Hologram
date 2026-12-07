// A machine on the desktop app's native engine as a display attachDisplay draws (machine-display.mjs): the same
// interface the tab's emulator gives, `frame({ full })` and `send(events)`, over the app's machine commands
// (window.hologramMachine, desktop-tauri/src-tauri/src/machine.rs, over hologram-hv).
//
// nativeDisplay(machine, id) with `machine` the app's bridge and `id` the machine's name. The app hands over the 64-pixel
// tiles that changed since its last look (hologram-hv keeps one record of tiles shown per screen, so this display must
// be the machine's only viewer: a new one asks for the whole screen first). The tiles are put into one copy of the
// screen here, and `frame` gives attachDisplay the band of whole rows they span, in the guest's own layout (B, G, R,
// unused), as the emulator's display does. Events are evdev tuples [device, type, code, value]; they are sent to the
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
  return {
    backend: "native",
    async frame({ full = false } = {}) {
      const look = readLook(await machine.look({ id, whole: full }));
      if (!look.width) return null;
      if (look.width !== width || look.height !== height) {
        [width, height] = [look.width, look.height];
        screen = new Uint8Array(width * height * 4);
      }
      const band = patch(screen, width, look);
      if (!band) return null;
      const start = band.y0 * width * 4;
      return { width, height, y0: band.y0, rows: band.rows, pixels: screen.slice(start, start + band.rows * width * 4).buffer, pointer: look.pointer, frames: look.frames };
    },
    async send(tuples) {
      const events = eventsOf(tuples, at);
      if (events.length) await machine.input({ id, events });
    },
  };
}
