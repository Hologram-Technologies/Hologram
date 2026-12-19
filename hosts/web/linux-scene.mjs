// A Linux screen pushed as a scene of names ("hologram/scene/1", kappa-scene.mjs), read for the display.
//
// The engine names every changed tile where it is made (hologram-hv name_tiles: BLAKE3 over the tile's 16384 bytes);
// the app pushes, for a watch asked with `scene: 1`, the look's own 52-byte header (size, byte order, pointer, frame
// count, no rectangles) and then one scene record. Here each tile is hashed again and held to its name, and the
// screen's root after the frame to the record's, by kappa-scene's receiver: a tile that is not its name, or a frame
// that does not make the screen the record names, is refused whole and nothing of it is drawn. What is given on is
// the same shape a plain look gives (machine-native-display.mjs readLook), so one display draws either.
//
// Tiles are kept by name (4096 of them until the scene word of the model is on main and says the number).
import { FORMAT, TILE, TILE_BYTES, gridOf, sceneReceiver, tileStore } from "./kappa-scene.mjs";
import { bytesOf, readLook } from "./machine-native-display.mjs";

const HEADER = 52;
const MAGIC = [0x48, 0x53, 0x43, 0x31]; // "HSC1"
export const KEEP = 4096;

/** Whether a pushed buffer is a scene push: a look's header and then a scene record. */
export function isScene(given) {
  let buffer;
  try { buffer = bytesOf(given); } catch { return false; }
  if (buffer.byteLength < HEADER + 4) return false;
  const at = new Uint8Array(buffer, HEADER, 4);
  return MAGIC.every((byte, i) => at[i] === byte);
}

/**
 * A reader for one watch after another. `take(buffer)` gives the look (width, height, format, frames, pointer, rects,
 * pixels) with `root` (the screen's name after this frame) and `checked` (tiles hashed and found to be their names),
 * or throws: scene.* from the receiver (kappa-scene.mjs), scene.push for bytes that are not a scene push. After a
 * throw the reader has no screen: the next frame it takes must be a watch's first (frame 0), the whole screen.
 * `counts` is { frames, checked, refused, root, error, ms, worstMs, worstTiles } for a page with no console: `ms` is
 * all the time spent in take (reading, hashing every tile, the root), `worstMs` the longest single frame and
 * `worstTiles` the tiles it carried. The hashing is script (hash.mjs) on the page's own thread: these say what it costs.
 */
export function sceneReader({ keep = KEEP } = {}) {
  const store = tileStore(keep);
  const counts = { frames: 0, checked: 0, refused: 0, root: "", error: "", ms: 0, worstMs: 0, worstTiles: 0 };
  const clock = () => globalThis.performance?.now?.() ?? Date.now();
  let receiver = null, size = "";
  const refuse = (code, words) => { throw Object.assign(new Error(words), { code }); };
  return {
    counts,
    store,
    take(given) {
      const began = clock();
      let carried = 0;
      const spent = () => {
        const ms = clock() - began;
        counts.ms += ms;
        if (ms > counts.worstMs) [counts.worstMs, counts.worstTiles] = [ms, carried];
      };
      try {
        const buffer = bytesOf(given);
        if (!isScene(buffer)) refuse("scene.push", "not a scene push");
        const head = readLook(buffer.slice(0, HEADER));
        if (head.rects.length) refuse("scene.push", "a scene push carries no rectangles of its own");
        if (!head.width || !head.height) return { ...head, rects: [], pixels: new Uint8Array(0), root: counts.root, checked: 0 };
        if (head.format !== FORMAT.rgbx && head.format !== FORMAT.bgrx) refuse("scene.format", `a byte order this page does not know: ${head.format}`);
        const record = new Uint8Array(buffer, HEADER);
        const { cols, rows } = gridOf(head.width, head.height);
        const first = new DataView(buffer, HEADER).getUint32(8, true) === 0;
        const now = `${head.width}x${head.height}:${head.format}`;
        // A watch's first frame, or another size or byte order, is a new scene: frames are numbered from 0 with no gap.
        if (first || now !== size || !receiver) { receiver = sceneReceiver(cols, rows, store, head.format); size = now; }
        const frame = receiver.take(record);
        // The tiles as the display takes rectangles: each cut to the screen's edge, its rows one after another.
        const rects = [];
        let bytes = 0;
        for (const { index } of frame.drawn) {
          const [x, y] = [(index % cols) * TILE, Math.floor(index / cols) * TILE];
          const [w, h] = [Math.min(TILE, head.width - x), Math.min(TILE, head.height - y)];
          rects.push({ x, y, w, h, offset: bytes });
          bytes += w * h * 4;
        }
        const pixels = new Uint8Array(bytes);
        frame.drawn.forEach(({ tile }, i) => {
          const { w, h, offset } = rects[i];
          if (tile.pixels.length !== TILE_BYTES) refuse("scene.tile", "a kept tile of the wrong size");
          if (w === TILE) pixels.set(tile.pixels.subarray(0, h * TILE * 4), offset);
          else for (let row = 0; row < h; row += 1) pixels.set(tile.pixels.subarray(row * TILE * 4, row * TILE * 4 + w * 4), offset + row * w * 4);
        });
        carried = frame.sent;
        spent();
        counts.frames += 1;
        counts.checked += frame.sent;
        counts.root = String(frame.root).replace(/^blake3:/, "").slice(0, 16);
        return { ...head, rects, pixels, root: frame.root, checked: frame.sent };
      } catch (error) {
        spent();
        receiver = null;
        counts.refused += 1;
        counts.error = `${error?.code ?? "scene"}: ${String(error?.message ?? error)}`.slice(0, 200);
        throw error;
      }
    },
  };
}
