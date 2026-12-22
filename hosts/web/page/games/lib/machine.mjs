// A console game's engine: a libretro core (compiled C, as WebAssembly) given the game's bytes. The caller has already
// hashed the core, its loader and the game against the addresses the game's record names; nothing is fetched here.
// The core computes the picture and the sound. This file cuts the picture into square tiles and names each by the
// BLAKE3 of its RGBA bytes, so a picture crosses to the page as addresses, and a tile's bytes cross once.
// The driver (lib/libretro-real.mjs) is hologram-apps/apps/holo-games/engine/holo-libretro-real.js at 7215814c07, unchanged (MIT).
import { kappa } from "../../vendor/prism-code-0.11.14/src/blake3.mjs";
import { loadRealCore } from "./libretro-real.mjs";

export async function machine(factory, wasm, game, name, cut) {
  const core = await loadRealCore(() => factory({ wasmBinary: wasm, locateFile: (path) => path, print: () => {}, printErr: () => {} }));
  core.loadGame(game, name);
  const boot = core.serialize(), row = cut * 4, size = cut * row, stat = { hashed: 0, same: 0 };
  const wide0 = core.geometry.width, high0 = core.geometry.height;
  let wide = wide0, high = high0, video = new Uint8Array(wide * high * 4), tiles = [], names = [], sent = new Set(), given = null, held = null, drop = false;
  const show = (bytes, w, h) => { if (bytes.length !== w * h * 4) return false; if (w !== wide || h !== high) { tiles = []; names = []; } wide = w; high = h; video = bytes; return true; };
  return {
    rate: core.sampleRate, stat,
    /** Back to the moment after the game was loaded, or to a saved state with the picture it showed. */
    reset(saved = boot, picture = null, w = 0, h = 0) { core.unserialize(saved); drop = true; if (!picture || !show(picture, w, h)) show(new Uint8Array(wide0 * high0 * 4), wide0, high0); },
    save: () => core.serialize(),
    /** One frame of the console with these buttons held. Returns the sound of that frame (interleaved stereo). */
    run(bits) {
      // A core may give no new picture for a frame; the driver then hands back its last one, which after a reset is from before the reset. Only a new picture is taken.
      // And the first picture after a reset is not taken: measured on two cores, it holds pixels from before the reset, which a saved state does not carry.
      // But a core showing a still picture gives it once and then says "no change": if the frame after the untaken one brings nothing new, the untaken picture is the core's picture and is taken then (seen on the PlayStation core, whose screen stayed black).
      const got = core.run(bits), g = core.geometry;
      if (drop) { drop = false; held = got.video !== given ? got.video : null; given = got.video; }
      else if (got.video !== given) { held = null; given = got.video; show(got.video, g.width, g.height); }
      else if (held) { show(held, g.width, g.height); held = null; }
      return got.audio; },
    forget() { sent = new Set(); },
    size: () => [wide, high],
    /** The current picture as a model list of tile addresses, row by row; a tile over the edge is filled out with zeros. Tiles not yet sent are pushed on `fresh`. With `trim`, only this picture's tiles count as sent afterwards. */
    cells(fresh, trim = false) {
      let list = null;
      const live = trim ? new Set() : null, across = Math.ceil(wide / cut), count = across * Math.ceil(high / cut);
      for (let i = count - 1; i >= 0; i--) {
        const px = (i % across) * cut, y = Math.floor(i / across) * cut, x = px * 4, old = tiles[i], w = Math.min(cut, wide - px) * 4, rows = Math.min(cut, high - y);
        let same = !!old;
        for (let r = 0; same && r < rows; r++) { const from = (y + r) * wide * 4 + x, at = r * row; for (let b = 0; b < w; b++) if (video[from + b] !== old[at + b]) { same = false; break; } }
        if (!same) { const t = new Uint8Array(size); for (let r = 0; r < rows; r++) { const from = (y + r) * wide * 4 + x; t.set(video.subarray(from, from + w), r * row); } tiles[i] = t; names[i] = kappa(t); stat.hashed++; } else stat.same++;
        if (!sent.has(names[i])) { sent.add(names[i]); fresh.push([names[i], tiles[i]]); }
        live?.add(names[i]);
        list = Object.freeze({ h: names[i], t: list });
      }
      if (live) sent = live;
      return list;
    },
    picture: () => video,
  };
}
