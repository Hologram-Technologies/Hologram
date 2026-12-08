// The app's first screen: the front page's Earth drawn as marks on a grid. Each cell takes the picture's light and
// colour there; a style says what mark that light becomes (a dot, a character, grain, a stroke, a diamond).
// The rules below (mark, size, lit, held) are hand-written stand-ins with the shapes of the glyph model in the HTML
// projection notes (GLYPHS.md): once a tagged LexLean can project that model here, its answers replace these tables.
// Nothing here decides anything about the app: it draws, and the one button on the page enters.

export const STYLES = ["dots", "characters", "grain", "lines", "diamonds"];
/** The style an address asks for (`?style=`), or dots. */
export const styleOf = (search = "") => { const s = new URLSearchParams(search).get("style"); return STYLES.includes(s) ? s : "dots"; };

/** Cell edge in CSS pixels: about 150 cells across (grain finer, characters coarser), within 5 to 14. */
export function cellFor(width, style = "dots") {
  const across = style === "grain" ? 260 : style === "characters" ? 120 : 150;
  return Math.max(style === "grain" ? 4 : 7, Math.min(style === "characters" ? 14 : 12, Math.round(width / across)));
}

/** A colour's light, 0 to 255, by the usual weights, in whole numbers. */
export const light = (r, g, b) => Math.round((2126 * r + 7152 * g + 722 * b) / 10000);

export const RAMP = " .:-=+*#%@";
/** Which of the ten marks a light gets: 0 (nothing) to 9. A brighter cell never gets a fainter mark. */
export const mark = (l) => Math.min(9, Math.floor(Math.sqrt(Math.max(0, l) / 255) * 10));
/** A dot's size, 0 to 4, never wider than its cell; brighter is never smaller. */
export const size = (l) => Math.min(4, Math.floor(Math.sqrt(Math.max(0, l) / 255) * 5));
const PATTERN = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]; // ordered, 4 by 4
/** Grain: whether a cell is lit. Black never is, white always is, and a cell lit at one light stays lit at a brighter one. */
export const lit = (l, x, y) => l > 0 && l * 16 > PATTERN[(y & 3) * 4 + (x & 3)] * 255;
/** A cell keeps the light it had until the true one has moved 12 or more, so a film does not shimmer. */
export const held = (before, l) => Math.abs(l - before) >= 12 ? l : before;

/** How far a cell has grown, 0 to 1, when the reveal is at `shown` (0 to 1): a sweep from the lower left. */
export function grown(x, y, cols, rows, shown) {
  const at = (x / cols + (1 - y / rows)) / 2;
  return Math.max(0, Math.min(1, (shown * 1.1 - at) / 0.1));
}

/** The light a pointer adds to a cell: 90 at the pointer, none 14 cells away. */
export function near(x, y, px, py) {
  if (px == null) return 0;
  const d = Math.hypot(x - px, y - py);
  return d >= 14 ? 0 : Math.round(90 * (1 - d / 14) ** 2);
}

const DRAW = {
  dots(pen, x, y, cell, l, g) {
    const r = (size(l) / 4) * g * cell * 0.46;
    if (r <= 0) return;
    pen.beginPath(); pen.arc(x * cell + (y % 2 ? cell / 2 : 0), y * cell, r, 0, 6.2832); pen.fill();
  },
  characters(pen, x, y, cell, l, g) {
    const m = mark(l * g);
    if (m) pen.fillText(RAMP[m], x * cell, y * cell);
  },
  grain(pen, x, y, cell, l, g) {
    if (lit(l * g, x, y)) pen.fillRect(x * cell, y * cell, cell - 1, cell - 1);
  },
  lines(pen, x, y, cell, l, g) {
    const w = (size(l) / 4) * g * cell * 0.7;
    if (w > 0) pen.fillRect(x * cell + (cell - w) / 2, y * cell, w, cell + 0.5);
  },
  diamonds(pen, x, y, cell, l, g) {
    const r = (size(l) / 4) * g * cell * 0.56;
    if (r <= 0) return;
    const cx = x * cell + (y % 2 ? cell / 2 : 0), cy = y * cell;
    pen.beginPath(); pen.moveTo(cx, cy - r); pen.lineTo(cx + r, cy); pen.lineTo(cx, cy + r); pen.lineTo(cx - r, cy); pen.fill();
  },
};

function start() {
  const canvas = document.getElementById("field");
  const video = document.getElementById("source");
  if (!canvas || !video) return;
  const style = styleOf(location.search);
  document.body.dataset.style = style;
  for (const a of document.querySelectorAll(".styles a")) if (a.dataset.style === style) a.setAttribute("aria-current", "true");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pen = canvas.getContext("2d");
  const small = document.createElement("canvas");
  const read = small.getContext("2d", { willReadFrequently: true });
  const poster = new Image();
  poster.src = video.poster;
  let cell = 9, cols = 0, rows = 0, ratio = 1, kept = new Uint8Array(0), px = null, py = null;
  const sized = () => {
    ratio = Math.min(2, devicePixelRatio || 1);
    cell = cellFor(innerWidth, style);
    cols = Math.ceil(innerWidth / cell) + 1; rows = Math.ceil(innerHeight / cell) + 1;
    canvas.width = Math.round(innerWidth * ratio); canvas.height = Math.round(innerHeight * ratio);
    small.width = cols; small.height = rows;
    kept = new Uint8Array(cols * rows);
  };
  addEventListener("pointermove", (e) => { px = e.clientX / cell; py = e.clientY / cell; });
  addEventListener("pointerleave", () => { px = py = null; });
  const mono = style === "grain";
  const began = performance.now();
  let last = 0;
  const draw = (now) => {
    const moving = !still && video.readyState >= 2 && !video.paused;
    const from = moving ? video : poster.complete && poster.naturalWidth ? poster : null;
    if (from && now - last >= 40) {
      last = now;
      // Cover the window with the picture, as the front page does.
      const fw = from.videoWidth || from.naturalWidth, fh = from.videoHeight || from.naturalHeight;
      const scale = Math.max(cols / fw, rows / fh);
      read.drawImage(from, (cols - fw * scale) / 2, (rows - fh * scale) / 2, fw * scale, fh * scale);
      const data = read.getImageData(0, 0, cols, rows).data;
      const shown = still ? 1 : Math.min(1, (now - began) / 1600);
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      pen.clearRect(0, 0, innerWidth, innerHeight);
      if (style === "characters") { pen.font = `700 ${Math.round(cell * 1.15)}px ui-monospace, "Cascadia Mono", Consolas, monospace`; pen.textBaseline = "top"; }
      if (mono) pen.fillStyle = "rgb(240,240,250)";
      const paint = DRAW[style];
      for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
          const i = (y * cols + x) * 4, k = y * cols + x;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          const l = kept[k] = held(kept[k], light(r, g, b));
          const lifted = Math.min(255, l + near(x, y, px, py));
          if (lifted < 9) continue;
          const gr = grown(x, y, cols, rows, shown);
          if (gr === 0) continue;
          if (!mono) { const up = lifted / Math.max(l, 24) * 1.3; pen.fillStyle = `rgb(${Math.min(255, r * up + (lifted - l) * 0.5)},${Math.min(255, g * up + (lifted - l) * 0.5)},${Math.min(255, b * up + (lifted - l) * 0.6)})`; }
          paint(pen, x, y, cell, lifted, gr);
        }
      }
      if (still) return;
    }
    requestAnimationFrame(draw);
  };
  sized();
  addEventListener("resize", sized);
  if (!still) video.play().catch(() => {});
  requestAnimationFrame(draw);
  document.getElementById("enter")?.focus({ preventScroll: true });
}
if (typeof document !== "undefined") start();
