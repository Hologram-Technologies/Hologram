// The app's first screen: the front page's Earth drawn as dots, the way Hologram's mark is drawn. Each cell of a
// grid takes the picture's colour there and a dot whose size is its brightness; rows are staggered as in the mark.
// Nothing here decides anything: it draws, and the one link on the page enters the app.

/** Cell edge in CSS pixels for a window this wide: about 150 dots across, never smaller than 7 px or larger than 12. */
export const cellFor = (width) => Math.max(7, Math.min(12, Math.round(width / 150)));

/**
 * The dots for a picture of `cols` by `rows` pixels (`data`: RGBA bytes), revealed up to `shown` (0 to 1, a sweep
 * from the lower left). Gives one `[column, row, radius 0 to 1, r, g, b]` per cell bright enough to draw.
 */
export function dots(data, cols, rows, shown = 1) {
  const out = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const i = (y * cols + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const light = (2126 * r + 7152 * g + 722 * b) / 2550000;
      if (light < 0.035) continue;
      // The sweep: a cell appears when the front, moving up and right, has passed it, and grows over a tenth of the way.
      const at = (x / cols + (1 - y / rows)) / 2;
      const grown = Math.max(0, Math.min(1, (shown * 1.1 - at) / 0.1));
      if (grown === 0) continue;
      out.push([x, y, Math.min(1, Math.pow(light, 0.5)) * grown, r, g, b]);
    }
  }
  return out;
}

function start() {
  const canvas = document.getElementById("field");
  const video = document.getElementById("source");
  if (!canvas || !video) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pen = canvas.getContext("2d");
  const small = document.createElement("canvas");
  const read = small.getContext("2d", { willReadFrequently: true });
  const poster = new Image();
  poster.src = video.poster;
  let cell = 9, cols = 0, rows = 0, ratio = 1;
  const size = () => {
    ratio = Math.min(2, devicePixelRatio || 1);
    cell = cellFor(innerWidth);
    cols = Math.ceil(innerWidth / cell) + 1; rows = Math.ceil(innerHeight / cell) + 1;
    canvas.width = Math.round(innerWidth * ratio); canvas.height = Math.round(innerHeight * ratio);
    small.width = cols; small.height = rows;
  };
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
      const shown = still ? 1 : Math.min(1, (now - began) / 1600);
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      pen.clearRect(0, 0, innerWidth, innerHeight);
      for (const [x, y, radius, r, g, b] of dots(read.getImageData(0, 0, cols, rows).data, cols, rows, shown)) {
        pen.fillStyle = `rgb(${Math.min(255, r * 1.3)},${Math.min(255, g * 1.3)},${Math.min(255, b * 1.3)})`;
        pen.beginPath();
        pen.arc(x * cell + (y % 2 ? cell / 2 : 0), y * cell, radius * cell * 0.46, 0, 6.2832);
        pen.fill();
      }
      if (still) return;
    }
    requestAnimationFrame(draw);
  };
  size();
  addEventListener("resize", size);
  if (!still) video.play().catch(() => {});
  requestAnimationFrame(draw);
  document.getElementById("enter")?.focus({ preventScroll: true });
}
if (typeof document !== "undefined") start();
