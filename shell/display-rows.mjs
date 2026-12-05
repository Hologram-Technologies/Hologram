// What changed on a machine's screen since the page last drew it: the band of rows from the first row that
// differs to the last, compared as 32-bit pixels in the guest's own layout (B, G, R, unused), never converted.
//
// changedRows(raw, line, previous, width, height): the rows [y0, y1) whose first `width` pixels differ between
// `raw` (the framebuffer, `line` pixels from one row to the next) and `previous` (the last copy, `width` a row);
// null when none do. It changes nothing.
// takeBand(raw, line, previous, width, y0, y1): those rows of `raw`, packed `width` a row, in a buffer of their
// own; `previous` is updated to them, and only them.

/** The band of rows that differ, as { y0, y1 } (y1 past the last), or null. */
export function changedRows(raw, line, previous, width, height) {
  const differs = (y) => {
    for (let x = 0, s = y * line, d = y * width; x < width; x++) if (raw[s + x] !== previous[d + x]) return true;
    return false;
  };
  let y0 = 0;
  while (y0 < height && !differs(y0)) y0++;
  if (y0 === height) return null;
  let y1 = height;
  while (y1 > y0 + 1 && !differs(y1 - 1)) y1--;
  return { y0, y1 };
}

/** Rows [y0, y1) of `raw`, packed, in a new buffer; `previous` takes them too. */
export function takeBand(raw, line, previous, width, y0, y1) {
  const pixels = new Uint32Array((y1 - y0) * width);
  // Rows with no gap between them are one copy.
  if (line === width) pixels.set(raw.subarray(y0 * width, y1 * width));
  else for (let y = y0; y < y1; y++) pixels.set(raw.subarray(y * line, y * line + width), (y - y0) * width);
  previous.set(pixels, y0 * width);
  return pixels;
}

/**
 * One request for a frame: { width, height, y0, rows, pixels } with the rows that changed since `state.previous`
 * (all of them when the size changed or nothing was drawn yet), pixels an ArrayBuffer in the guest's layout; null
 * when nothing changed. `state` is { previous } and is kept between requests.
 */
export function nextBand(state, raw, line, width, height) {
  if (!state.previous || state.width !== width || state.height !== height) {
    Object.assign(state, { previous: new Uint32Array(width * height), width, height });
    const pixels = takeBand(raw, line, state.previous, width, 0, height);
    return { width, height, y0: 0, rows: height, pixels: pixels.buffer };
  }
  const band = changedRows(raw, line, state.previous, width, height);
  if (!band) return null;
  const pixels = takeBand(raw, line, state.previous, width, band.y0, band.y1);
  return { width, height, y0: band.y0, rows: band.y1 - band.y0, pixels: pixels.buffer };
}
