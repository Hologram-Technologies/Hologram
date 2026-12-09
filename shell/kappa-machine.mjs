// A Linux machine's screen, as the app's bridge answers it, read into changes for the scene of names.
//
// The bridge's answer to a look (desktop-tauri/src-tauri/src/machine.rs, `look`) is bytes: nine little-endian u32s
// (width, height, format, rectangles, pointer visible, pointer x, pointer y, hot x, hot y), then the frame count and
// the pointer image's count as u64s, then each rectangle as four u32s (x, y, w, h), then the rectangles' pixels in
// that order, rows top to bottom, four bytes a pixel. The engine has already found what changed, so nothing is
// compared here: the rectangles are copied into this end's copy of the screen and the 64-pixel tiles they touch
// are cut out again, each with its fourth bytes set to 255 (the rule agreed with the engine, kappa-scene.mjs).
// The pointer comes apart from the picture: its place and hot spot here, its image by the bridge's own call, so the
// host draws it and a moving pointer changes no tile.
import { TILE, gridOf, tileAt } from "./kappa-scene.mjs";

const HEAD = 52;
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };

/**
 * `take(answer)` gives { width, height, format, grid, reset, frames, pointer: { visible, x, y, hotX, hotY, image },
 * changes: [{ index, pixels }] } for one look, or throws machine.look for bytes that are not a look's. `reset` says
 * the screen's size or byte order changed: the scene, and every tile kept for it, starts again.
 */
export function lookReader() {
  let screen = null, width = 0, height = 0, format = 0;
  return {
    take(answer) {
      if (!(answer instanceof Uint8Array) || answer.length < HEAD) refuse("machine.look", "not a look's answer");
      const v = new DataView(answer.buffer, answer.byteOffset, answer.byteLength);
      const [w, h, f, count, visible, px, py, hotX, hotY] = Array.from({ length: 9 }, (_, i) => v.getUint32(i * 4, true));
      const frames = Number(v.getBigUint64(36, true)), image = Number(v.getBigUint64(44, true));
      if (w < 1 || h < 1 || w > 16384 || h > 16384 || HEAD + count * 16 > answer.length) refuse("machine.look", "a look whose numbers are not a screen's");
      const reset = w !== width || h !== height || f !== format;
      if (reset) { width = w; height = h; format = f; screen = new Uint8Array(w * h * 4); }
      const grid = gridOf(width, height), touched = new Set();
      let at = HEAD + count * 16;
      for (let i = 0; i < count; i += 1) {
        const o = HEAD + i * 16, x = v.getUint32(o, true), y = v.getUint32(o + 4, true), rw = v.getUint32(o + 8, true), rh = v.getUint32(o + 12, true);
        if (x + rw > width || y + rh > height || at + rw * rh * 4 > answer.length) refuse("machine.look", "a rectangle outside the screen or its pixels cut short");
        for (let row = 0; row < rh; row += 1) screen.set(answer.subarray(at + row * rw * 4, at + (row + 1) * rw * 4), ((y + row) * width + x) * 4);
        at += rw * rh * 4;
        if (!rw || !rh) continue;
        for (let ty = Math.floor(y / TILE); ty <= Math.floor((y + rh - 1) / TILE); ty += 1) for (let tx = Math.floor(x / TILE); tx <= Math.floor((x + rw - 1) / TILE); tx += 1) touched.add(ty * grid.cols + tx);
      }
      if (at !== answer.length) refuse("machine.look", "bytes after the last rectangle");
      const changes = [...touched].sort((a, b) => a - b).map((index) => ({ index, pixels: tileAt(screen, width, height, grid.cols, index) }));
      return { width, height, format, grid, reset, frames, pointer: { visible: visible === 1, x: px, y: py, hotX, hotY, image }, changes };
    },
  };
}
