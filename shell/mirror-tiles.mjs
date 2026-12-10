// mirror-tiles.mjs: the parts of a mirrored page that are pictures, not markup (a canvas, a video, a frame from another
// site), sent as tiles named by BLAKE3 in the scene record format (kappa-scene.mjs, hologram/scene/1). The engine says
// where each such region is on its screen; the region is read from the engine at the device's full pixel density, cut
// into 64-pixel tiles, and only tiles whose name changed are sent; a tile the viewer already holds is sent by name only.
// The view checks every tile's name and the region's root before drawing it (sceneReceiver), so a frame is drawn only
// as the record names it.
//
// Detail follows motion, as a hologram's does: every part of it holds the whole at a lower detail, and more of it makes
// it sharper. While a region moves it is cut from the engine's own stream of its screen (a lossless frame each time the
// screen changes, at one pixel per CSS pixel), so it goes as often as the engine draws; once it holds still it is read
// once at the viewer's full density, and the sharp picture replaces the coarse one. (The same order as Verdant Engine's
// LOD0 -> LOD4 progressive streams.)
import { inflateSync } from "node:zlib";
import { mayHold } from "./mirror-keep.mjs";
import { FORMAT, TILE, changedTiles, gridOf, sceneSender } from "./kappa-scene.mjs";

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
 * A shot of a region laid on a grid anchored at the element's own top-left corner, not at the edge of the screen: a
 * region partly scrolled out of view is padded on its left and top with the part not shown, so as it scrolls its
 * tiles keep their places within the element, keep their pixels and so keep their names. Gives the padded frame and
 * the region's box in CSS pixels, grown by the padding (the pad lies outside the screen).
 */
export function anchored(shot, r, k) {
  const mod = (a) => ((a % TILE) + TILE) % TILE;
  const px = mod(Math.round(r.x * k) - Math.round((r.ex ?? r.x) * k)), py = mod(Math.round(r.y * k) - Math.round((r.ey ?? r.y) * k));
  const box = { x: r.x - px / k, y: r.y - py / k, w: r.w + px / k, h: r.h + py / k };
  if (!px && !py) return { shot, box };
  const width = shot.width + px, height = shot.height + py, pixels = new Uint8Array(width * height * 4);
  for (let row = 0; row < shot.height; row += 1) pixels.set(shot.pixels.subarray(row * shot.width * 4, (row + 1) * shot.width * 4), ((row + py) * width + px) * 4);
  return { shot: { width, height, pixels }, box };
}

/** The part of a frame (four bytes a pixel) at x, y, w by h in its own pixels, as its own frame. */
export function cropOf(frame, x, y, w, h) {
  x = Math.max(0, Math.min(frame.width, x)); y = Math.max(0, Math.min(frame.height, y));
  w = Math.max(0, Math.min(frame.width - x, w)); h = Math.max(0, Math.min(frame.height - y, h));
  const out = new Uint8Array(w * h * 4);
  for (let row = 0; row < h; row += 1) out.set(frame.pixels.subarray(((y + row) * frame.width + x) * 4, ((y + row) * frame.width + x + w) * 4), row * w * 4);
  return { width: w, height: h, pixels: out };
}

/**
 * The tile side of a mirror. `regionsOf()` gives the engine's picture regions ([{ id, x, y, w, h }] in CSS pixels of its
 * screen). `cast()` gives the engine's newest whole screen ({ pixels, width, height, scale }, scale its pixels per CSS
 * pixel) once, or null when the screen has not changed since it was last given. `shoot(clip, scale)` gives a PNG of one
 * part at a chosen density. `tell(viewer, json)` writes to one viewer. Gives { step(viewers), reset(), stat }.
 */
const SURE_HELD = 3000;
const STILL_MS = 300; // unchanged this long, a region counts as still (a 30 fps video repeats every other 60 fps frame)
export function mirrorTiles({ regionsOf, cast, shoot, tell, density = () => 1 }) {
  const regions = new Map(); // id -> { w, h, grid, scale, sender, before, seen, sharp }
  const stat = { regions: 0, frames: 0, tiles: 0, named: 0, sentBytes: 0, shootMs: 0, nameMs: 0, castMs: 0, sharpShots: 0 };
  let shown = "";

  function send(viewers, r, raw, scale) {
    const t1 = performance.now();
    const { shot, box } = anchored(raw, r, scale);
    let state = regions.get(r.id);
    if (!state || state.w !== shot.width || state.h !== shot.height) {
      const grid = gridOf(shot.width, shot.height);
      state = { ...(state ?? {}), w: shot.width, h: shot.height, grid, scale, sender: sceneSender(grid.cols, grid.rows, FORMAT.rgbx), before: null };
      regions.set(r.id, state);
    }
    const changes = changedTiles(shot.pixels, state.before, shot.width, shot.height, state.grid);
    state.before = shot.pixels;
    const where = { id: r.id, ...box, pw: shot.width, ph: shot.height, scale };
    if (!changes.length) { for (const v of viewers) tell(v, { at: where }); return; }
    const frame = state.sender.frame(changes);
    stat.nameMs = performance.now() - t1; stat.frames += 1; stat.named += changes.length;
    if (!frame.entries.length) { for (const v of viewers) tell(v, { at: where }); return; }
    for (const v of viewers) {
      // The names this viewer holds, most recently used last, fewer than the 4096 its store keeps, so a name sent alone
      // is one the view still has.
      v.tileNames ??= new Map();
      // The device's summary of tiles kept from before is used for a picture's first frame only: after that the view's
      // store turns over and the summary no longer says what it holds, while the names sent since do.
      const record = state.sender.record(frame, (name) => v.tileNames.has(name) || (frame.seq === 0 && Date.now() - (v.since ?? 0) < 10000 && mayHold(v.have?.tiles, name)));
      for (const e of frame.entries) { v.tileNames.delete(e.name); v.tileNames.set(e.name, true); }
      while (v.tileNames.size > SURE_HELD) v.tileNames.delete(v.tileNames.keys().next().value);
      stat.tiles += frame.entries.length; stat.sentBytes += record.length;
      tell(v, { at: where, seq: frame.seq }, record);
    }
  }

  async function step(viewers) {
    if (!viewers.size) return;
    const now = await regionsOf().catch(() => []);
    const ids = now.map((r) => r.id).join(",");
    if (ids !== shown) { shown = ids; for (const v of viewers) tell(v, { regions: now.map((r) => r.id) }); }
    for (const id of [...regions.keys()]) if (!now.some((r) => r.id === id)) regions.delete(id);
    stat.regions = now.length;
    if (!now.length) return;
    const t0 = performance.now();
    const screen = await cast();
    if (screen) stat.castMs = performance.now() - t0;
    const sharp = density();
    for (const r of now) {
      const state = regions.get(r.id);
      const k = screen?.scale ?? 1;
      const seen = screen ? cropOf(screen, Math.round(r.x * k), Math.round(r.y * k), Math.round(r.w * k), Math.round(r.h * k)) : null;
      // What the screen shows of this region changed since it was last seen: it moves, so it goes at the screen's own
      // rate and detail. Unchanged, and not yet sent sharp: it holds still, so it is read once at full density.
      const moved = seen && (!state?.seen || state.seen.width !== seen.width || state.seen.height !== seen.height || !Buffer.from(state.seen.pixels.buffer).equals(Buffer.from(seen.pixels.buffer)));
      if (moved) {
        send(viewers, r, seen, k);
        const s = regions.get(r.id); s.seen = seen; s.sharp = k >= sharp; s.moved = performance.now();
      } else if (state && !state.sharp && performance.now() - (state.moved ?? 0) >= STILL_MS) {
        // The sharp read runs beside the loop (taken and decoded off this thread), so moving regions keep their pace;
        // if the region moves again before it is ready, it is dropped unsent: a picture already gone is not sent.
        if (state.shooting) continue;
        const t1 = performance.now(), movedAt = state.moved;
        state.shooting = Promise.resolve(shoot({ x: r.x, y: r.y, width: r.w, height: r.h }, sharp)).then((got) => {
          const shot = got.pixels ? got : pngPixels(got);
          stat.shootMs = performance.now() - t1; stat.sharpShots += 1;
          const now = regions.get(r.id);
          if (now !== state || now.moved !== movedAt) { stat.sharpDropped = (stat.sharpDropped ?? 0) + 1; return; }
          send(viewers, r, shot, sharp);
          state.sharp = true;
        }).catch(() => {}).finally(() => { state.shooting = null; });
      } else if (!state && !screen) {
        // A region first seen while the screen is still: read it once at full density.
        let shot;
        try { const got = await shoot({ x: r.x, y: r.y, width: r.w, height: r.h }, sharp); shot = got.pixels ? got : pngPixels(got); } catch { continue; }
        send(viewers, r, shot, sharp);
        regions.get(r.id).sharp = true;
      }
    }
  }

  /** A viewer that could not take a record (it lacked a tile): every region starts again from a whole frame. */
  function reset() { regions.clear(); }

  return { step, reset, stat };
}
