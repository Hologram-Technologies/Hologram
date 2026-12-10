// Draws a scene tree on a canvas at the screen's own pixels. The tree holds shapes in world units (the record's
// `world`, 16000 by 9000 here), never pixels, so the same frame is sharp at any size: the scale is chosen here.
// A group that is the same object as in the frame before (same address, so same content) is drawn once into a
// picture of its own and copied from then on, placed on whole device pixels.
// Kinds, in the record's order: 0 group x y [..], 1 rect x y w h radius top bottom, 2 disc x y r paint,
// 3 glow x y r paint, 4 count x y size paint number, 5 words x y size paint text, 6 poly paint [points], 7 point x y,
// 8 tone id hertz milliseconds (not drawn; returned).
export const KINDS = [["group", "nat", "nat", "list"], ["rect", "nat", "nat", "nat", "nat", "nat", "string", "string"], ["disc", "nat", "nat", "nat", "string"], ["glow", "nat", "nat", "nat", "string"], ["count", "nat", "nat", "nat", "string", "nat"], ["words", "nat", "nat", "nat", "string", "string"], ["poly", "string", "list"], ["point", "nat", "nat"], ["tone", "nat", "nat", "nat"]];
const PAINT = /^#[0-9a-f]{6}([0-9a-f]{2})?$/;
const paint = (p) => { if (!PAINT.test(p)) throw new Error("a paint is not a colour"); return p; };
const FACE = 'ui-rounded, "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif';

/** The box a subtree covers in its own units, or null when it holds text or a tone (those are not kept as pictures). */
function box(node, memo) {
  if (memo.has(node)) return memo.get(node);
  let b = null;
  const f = node.f;
  if (node.c === 1) b = [f[0], f[1], f[0] + f[2], f[1] + f[3]];
  else if (node.c === 2 || node.c === 3) b = [f[0] - f[2], f[1] - f[2], f[0] + f[2], f[1] + f[2]];
  else if (node.c === 6 && node.k.length) { const xs = node.k.map((p) => p.f[0]), ys = node.k.map((p) => p.f[1]); b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }
  else if (node.c === 0 && node.k.length) {
    b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const child of node.k) { const c = box(child, memo); if (!c) { b = null; break; } b = [Math.min(b[0], f[0] + c[0]), Math.min(b[1], f[1] + c[1]), Math.max(b[2], f[0] + c[2]), Math.max(b[3], f[1] + c[3])]; }
  }
  memo.set(node, b);
  return b;
}

export function drawer(canvas, world, { keep = true } = {}) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const boxes = new WeakMap();
  let pictures = new WeakMap(), last = new WeakSet(), scale = 0, left = 0, top = 0;
  const stat = { shapes: 0, copied: 0, made: 0, ms: 0, width: 0, height: 0, scale: 0 };

  function shape(c, node, ox, oy, tones) {
    const f = node.f; stat.shapes++;
    if (node.c === 0) { for (const child of node.k) place(c, child, ox + f[0] * scale, oy + f[1] * scale, tones); return; }
    if (node.c === 1) {
      const x = ox + f[0] * scale, y = oy + f[1] * scale, w = f[2] * scale, h = f[3] * scale;
      if (f[5] === f[6]) c.fillStyle = paint(f[5]); else { const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, paint(f[5])); g.addColorStop(1, paint(f[6])); c.fillStyle = g; }
      if (f[4] === 0) c.fillRect(x, y, w, h); else { c.beginPath(); c.roundRect(x, y, w, h, f[4] * scale); c.fill(); }
    } else if (node.c === 2) { c.fillStyle = paint(f[3]); c.beginPath(); c.arc(ox + f[0] * scale, oy + f[1] * scale, f[2] * scale, 0, 6.283185307179586); c.fill(); }
    else if (node.c === 3) {
      const x = ox + f[0] * scale, y = oy + f[1] * scale, r = f[2] * scale, g = c.createRadialGradient(x, y, 0, x, y, r), p = paint(f[3]);
      g.addColorStop(0, p); g.addColorStop(1, `${p.slice(0, 7)}00`); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
    } else if (node.c === 4 || node.c === 5) {
      c.fillStyle = paint(f[3]); c.font = `${node.c === 4 ? 700 : 600} ${f[2] * scale}px ${FACE}`; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(node.c === 4 ? String(f[4]) : f[4], ox + f[0] * scale, oy + f[1] * scale);
    } else if (node.c === 6) { c.fillStyle = paint(f[0]); c.beginPath(); node.k.forEach((p, i) => { const x = ox + p.f[0] * scale, y = oy + p.f[1] * scale; if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.closePath(); c.fill(); }
    else if (node.c === 8) { if (f[0] > 0) tones.push({ id: f[0], hertz: f[1], ms: f[2] }); }
  }

  // A group seen in the frame before is copied from its own picture; any other node is drawn.
  function place(c, node, ox, oy, tones) {
    if (keep && node.c === 0 && c === ctx) {
      const had = pictures.get(node);
      if (had) { c.drawImage(had.picture, Math.round(ox + had.x), Math.round(oy + had.y)); stat.copied++; seenNow.add(node); return; }
      if (last.has(node)) {
        const b = box(node, boxes);
        if (b && node.k.length > 1) {
          const x = Math.floor(b[0] * scale) - 1, y = Math.floor(b[1] * scale) - 1, w = Math.ceil(b[2] * scale) + 1 - x, h = Math.ceil(b[3] * scale) + 1 - y;
          if (w > 0 && h > 0 && w <= canvas.width + 4 && h <= canvas.height + 4) {
            const picture = new OffscreenCanvas(w, h), pc = picture.getContext("2d");
            // The picture covers the group's box, in the units of the group's parent, and is copied onto whole pixels.
            for (const child of node.k) place(pc, child, node.f[0] * scale - x, node.f[1] * scale - y, tones);
            pictures.set(node, { picture, x, y }); stat.made++;
            c.drawImage(picture, Math.round(ox + x), Math.round(oy + y)); seenNow.add(node); return;
          }
        }
      }
      seenNow.add(node);
    }
    shape(c, node, ox, oy, tones);
  }
  let seenNow = new WeakSet();

  return {
    stat,
    /** Sets the canvas to its box in device pixels. Returns true when the size changed. */
    fit(width = Math.round(canvas.clientWidth * devicePixelRatio), height = Math.round(canvas.clientHeight * devicePixelRatio)) {
      if (canvas.width === width && canvas.height === height && scale) return false;
      canvas.width = width; canvas.height = height;
      scale = Math.min(width / world[0], height / world[1]); left = Math.round((width - world[0] * scale) / 2); top = Math.round((height - world[1] * scale) / 2);
      pictures = new WeakMap(); Object.assign(stat, { width, height, scale });
      return true;
    },
    /** Draws one tree. Returns the tones it names. */
    draw(tree) {
      const t0 = performance.now(), tones = [];
      stat.shapes = 0; stat.copied = 0; seenNow = new WeakSet();
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = "#000"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.save(); ctx.beginPath(); ctx.rect(left, top, world[0] * scale, world[1] * scale); ctx.clip();
      place(ctx, tree, left, top, tones);
      ctx.restore(); last = seenNow; stat.ms = performance.now() - t0;
      return tones;
    },
  };
}
