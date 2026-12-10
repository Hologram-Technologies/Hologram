// mirror-tiles.mjs: the parts of a mirrored page that are pictures, not markup (a canvas, a video, a frame from another
// site), sent as tiles named by BLAKE3 in the scene record format (kappa-scene.mjs, hologram/scene/1). The engine says
// where each such region is on its screen; the region is read from the engine at the device's full pixel density, cut
// into 64-pixel tiles, and only tiles whose name changed are sent; a tile the viewer already holds is sent by name only.
// The view checks every tile's name and the region's root before drawing it (sceneReceiver), so a frame is drawn only
// as the record names it.
//
// Detail follows motion, as a hologram's does: every part of it holds the whole at a lower detail, and more of it makes
// it sharper. A region that changed in each of its last MOVING reads is read at one pixel per CSS pixel, so it streams
// as often as the engine can give it; once it holds still it is read once more at the viewer's full density, and the
// sharp picture replaces the coarse one. (The same order as Verdant Engine's LOD0 -> LOD4 progressive streams.)
import { inflateSync } from "node:zlib";
import { FORMAT, changedTiles, gridOf, sceneSender } from "./kappa-scene.mjs";

/** RGBA pixels of a PNG (8 bits a channel, colour type 2 or 6, not interlaced): what a browser engine's screenshot is. */
export function pngPixels(png) {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let at = 8, width = 0, height = 0, type = 0;
  const idat = [];
  while (at < png.length) {
    const len = view.getUint32(at), kind = String.fromCharCode(...png.subarray(at + 4, at + 8));
    const body = png.subarray(at + 8, at + 8 + len);
    if (kind === "IHDR") {
      width = view.getUint32(at + 8); height = view.getUint32(at + 12); type = body[9];
      if (body[8] !== 8 || (type !== 2 && type !== 6) || body[12] !== 0) throw Object.assign(new Error("a PNG this reader does not read"), { code: "png.kind" });
    } else if (kind === "IDAT") idat.push(body);
    else if (kind === "IEND") break;
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const bpp = type === 6 ? 4 : 3, stride = width * bpp;
  const line = new Uint8Array(stride), prev = new Uint8Array(stride), out = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i += 1) {
      const a = i >= bpp ? line[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let p = src[i];
      if (f === 1) p += a; else if (f === 2) p += b; else if (f === 3) p += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      line[i] = p & 255;
    }
    for (let x = 0; x < width; x += 1) { const o = (y * width + x) * 4; out[o] = line[x * bpp]; out[o + 1] = line[x * bpp + 1]; out[o + 2] = line[x * bpp + 2]; out[o + 3] = 255; }
    prev.set(line);
  }
  return { width, height, pixels: out };
}

/**
 * The tile side of a mirror. `regionsOf()` gives the engine's picture regions ([{ id, x, y, w, h }] in CSS pixels of its
 * screen); `shoot(clip)` gives a PNG of that part at the device's density. `tell(viewer, json)` writes to one viewer.
 * Gives { step(viewers), reset(id?), stat }.
 */
const MOVING = 2;
export function mirrorTiles({ regionsOf, shoot, tell, density = () => 1 }) {
  const regions = new Map(); // id -> { w, h, sender, before, at }
  const stat = { regions: 0, frames: 0, tiles: 0, named: 0, sentBytes: 0, shootMs: 0, nameMs: 0 };
  let shown = "";

  async function step(viewers) {
    if (!viewers.size) return;
    const now = await regionsOf().catch(() => []);
    const ids = now.map((r) => r.id).join(",");
    if (ids !== shown) { shown = ids; for (const v of viewers) tell(v, { regions: now.map((r) => r.id) }); }
    for (const id of [...regions.keys()]) if (!now.some((r) => r.id === id)) regions.delete(id);
    stat.regions = now.length;
    for (const r of now) {
      const t0 = performance.now();
      const was = regions.get(r.id);
      const sharp = density();
      const scale = was && was.moves >= MOVING ? 1 : (was?.still ? sharp : (was ? was.scale : 1));
      let shot;
      try { shot = pngPixels(await shoot({ x: r.x, y: r.y, width: r.w, height: r.h }, scale)); } catch { continue; }
      const t1 = performance.now();
      let state = regions.get(r.id);
      if (!state || state.w !== shot.width || state.h !== shot.height) {
        const grid = gridOf(shot.width, shot.height);
        state = { w: shot.width, h: shot.height, grid, scale, moves: was?.moves ?? 0, still: false, sender: sceneSender(grid.cols, grid.rows, FORMAT.rgbx), before: null };
        regions.set(r.id, state);
      }
      const changes = changedTiles(shot.pixels, state.before, shot.width, shot.height, state.grid);
      const first = !state.before;
      state.before = shot.pixels;
      // Moving: it changed again. Still: nothing changed at this detail, so the next read is at full density.
      if (!first) { if (changes.length) { state.moves += 1; state.still = false; } else { state.moves = 0; state.still = state.scale !== sharp; } }
      const where = { id: r.id, x: r.x, y: r.y, w: r.w, h: r.h, pw: shot.width, ph: shot.height, scale };
      if (!changes.length) { for (const v of viewers) tell(v, { at: where }); continue; }
      const frame = state.sender.frame(changes);
      const t2 = performance.now();
      stat.shootMs = t1 - t0; stat.nameMs = t2 - t1; stat.frames += 1; stat.named += changes.length;
      if (!frame.entries.length) { for (const v of viewers) tell(v, { at: where }); continue; }
      for (const v of viewers) {
        v.tileNames ??= new Set();
        const record = state.sender.record(frame, (name) => v.tileNames.has(name));
        for (const e of frame.entries) v.tileNames.add(e.name);
        if (v.tileNames.size > 4000) v.tileNames.clear(); // the view keeps 4096; past that, tiles are sent again
        stat.tiles += frame.entries.length; stat.sentBytes += record.length;
        tell(v, { at: where, seq: frame.seq, record: Buffer.from(record).toString("base64") });
      }
    }
  }

  /** A viewer that could not take a record (it lacked a tile): every region starts again from a whole frame. */
  function reset() { regions.clear(); }

  return { step, reset, stat };
}
