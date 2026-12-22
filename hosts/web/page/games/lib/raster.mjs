// Draws a console's picture from tiles named by address. Kinds, in the record's order: 0 screen wide high [..],
// 1 tile x y size address, 2 veil paint words. A tile's bytes (RGBA, size x size) are taken only when their BLAKE3 is
// the address; a tile already at its place is not put again. The picture is kept at the console's own size and
// copied to the screen at a whole multiple, unsmoothed, so every console pixel is a square of device pixels.
import { kappa } from "../../vendor/prism-code-0.11.14/src/blake3.mjs";
export const KINDS = [["screen", "nat", "nat", "list"], ["tile", "nat", "nat", "nat", "string"], ["veil", "string", "string"]];
const PAINT = /^#[0-9a-f]{6}([0-9a-f]{2})?$/;

export function drawer(canvas, world) {
  const ctx = canvas.getContext("2d", { alpha: false }), small = document.createElement("canvas");
  let wide = world[0], high = world[1], sc = null;
  const resize = (w, h) => { wide = w; high = h; small.width = w; small.height = h; sc = small.getContext("2d", { alpha: false }); at.clear(); rescale(); };
  const rescale = () => { const fits = Math.min(canvas.width / wide, canvas.height / high); stat.scale = fits >= 1 ? Math.floor(fits) : fits; };
  const tiles = new Map(), at = new Map();
  const stat = { ms: 0, width: 0, height: 0, scale: 0, put: 0, checked: 0, held: 0 };
  let used = new Set(), whole = null;
  const give = (address, bytes) => {
    const n = Math.sqrt(bytes.length / 4);
    if (!Number.isInteger(n) || kappa(bytes) !== address) throw new Error("a tile does not match its address");
    tiles.set(address, new ImageData(new Uint8ClampedArray(bytes.buffer, bytes.byteOffset, bytes.length), n, n)); stat.checked++;
  };
  return {
    stat, give,
    /** A whole kept picture (RGBA at the console's size), already checked against its own address: tiles are cut from it as a tree names them. */
    whole(bytes, w, h) { if (bytes.length === w * h * 4) whole = { bytes, w, h }; },
    fit(width = Math.round(canvas.clientWidth * devicePixelRatio), height = Math.round(canvas.clientHeight * devicePixelRatio)) {
      if (canvas.width === width && canvas.height === height && stat.scale) return false;
      canvas.width = width; canvas.height = height;
      Object.assign(stat, { width, height }); rescale();
      return true;
    },
    draw(tree) {
      const t0 = performance.now(); let veil = null;
      if (tree.c !== 0 || !(tree.f[0] > 0 && tree.f[0] <= 1024 && tree.f[1] > 0 && tree.f[1] <= 1024)) throw new Error("not a console's picture");
      if (!sc || tree.f[0] !== wide || tree.f[1] !== high) resize(tree.f[0], tree.f[1]);
      used = new Set(); stat.put = 0;
      for (const n of tree.k) {
        if (n.c === 2) { veil = n; continue; }
        const [x, y, size, address] = n.f, key = y * 65536 + x; used.add(address);
        if (at.get(key) === address) continue;
        if (!tiles.has(address) && whole && whole.w === wide && whole.h === high) { const t = new Uint8Array(size * size * 4), w = Math.min(size, wide - x) * 4; for (let r = 0; r < size && y + r < high; r++) { const from = ((y + r) * wide + x) * 4; t.set(whole.bytes.subarray(from, from + w), r * size * 4); } give(address, t); }
        const t = tiles.get(address);
        if (!t || t.width !== size) throw new Error("a tile was named but not sent");
        sc.putImageData(t, x, y); at.set(key, address); stat.put++;
      }
      const w = Math.round(wide * stat.scale), h = Math.round(high * stat.scale), left = Math.floor((canvas.width - w) / 2), top = Math.floor((canvas.height - h) / 2);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = "#000"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = stat.scale < 1; ctx.drawImage(small, left, top, w, h); stat.rect = [left, top, w, h];
      if (veil) { if (!PAINT.test(veil.f[0])) throw new Error("a paint is not a colour"); ctx.fillStyle = veil.f[0]; ctx.fillRect(left, top, w, h); ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `600 ${Math.max(12, Math.round(h / 12))}px system-ui, sans-serif`; ctx.fillText(veil.f[1], left + w / 2, top + h / 2); }
      stat.held = tiles.size; stat.ms = performance.now() - t0;
      return [];
    },
    /** Forgets every tile the last picture did not use. */
    trim() { for (const a of tiles.keys()) if (!used.has(a)) tiles.delete(a); },
    all: () => tiles,
    /** Takes the tiles another drawer of this kind has already checked. */
    share(other) { for (const [a, t] of other.all()) tiles.set(a, t); },
    settle() { ctx.getImageData(0, 0, 1, 1); },
  };
}
