// What changed on a machine's screen: the band of rows the worker hands the page (display-rows.mjs).
import assert from "node:assert/strict";
import test from "node:test";
import { changedRows, nextBand, takeBand } from "../display-rows.mjs";

// A framebuffer `width` pixels wide with `line` pixels from one row to the next, each pixel B, G, R, unused.
const screen = (width, height, line = width, fill = 0x00102030) => new Uint32Array(line * height).fill(fill);

test("an unchanged screen has no changed rows, and a changed pixel's row is the band", () => {
  const raw = screen(8, 6);
  const previous = raw.slice();
  assert.equal(changedRows(raw, 8, previous, 8, 6), null);
  raw[3 * 8 + 5] = 0x00ffffff;
  assert.deepEqual(changedRows(raw, 8, previous, 8, 6), { y0: 3, y1: 4 });
  // Rows far apart: the band runs from the first to the last, the rows between included.
  raw[1 * 8] = 1;
  raw[4 * 8 + 7] = 2;
  assert.deepEqual(changedRows(raw, 8, previous, 8, 6), { y0: 1, y1: 5 });
  // Nothing is changed by the comparison.
  assert.equal(previous[3 * 8 + 5], 0x00102030);
});

test("only the visible pixels of a row count, not the gap past its width", () => {
  const raw = screen(4, 3, 6);
  const previous = new Uint32Array(4 * 3).fill(0x00102030);
  raw[1 * 6 + 4] = 0xdead; // past the row's 4 pixels, before the next row
  assert.equal(changedRows(raw, 6, previous, 4, 3), null);
  raw[2 * 6 + 3] = 0xbeef;
  assert.deepEqual(changedRows(raw, 6, previous, 4, 3), { y0: 2, y1: 3 });
});

test("a band is copied packed, in the guest's own layout, and the previous copy takes only its rows", () => {
  const raw = screen(3, 4, 5);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) raw[y * 5 + x] = (y << 8) | x;
  const previous = new Uint32Array(3 * 4).fill(7);
  const pixels = takeBand(raw, 5, previous, 3, 1, 3);
  assert.deepEqual([...pixels], [0x100, 0x101, 0x102, 0x200, 0x201, 0x202]);
  assert.deepEqual([...previous], [7, 7, 7, 0x100, 0x101, 0x102, 0x200, 0x201, 0x202, 7, 7, 7]);
  // A copy of its own: changing the framebuffer later changes neither.
  raw[1 * 5] = 99;
  assert.equal(pixels[0], 0x100);
  assert.equal(previous[3], 0x100);
});

test("frame after frame: the whole screen first, then only what changed, null when nothing did, all again on a new size", () => {
  const state = {};
  const raw = screen(16, 10);
  const first = nextBand(state, raw, 16, 16, 10);
  assert.deepEqual({ ...first, pixels: first.pixels.byteLength }, { width: 16, height: 10, y0: 0, rows: 10, pixels: 16 * 10 * 4 });
  assert.ok(first.pixels instanceof ArrayBuffer, "the pixels are a buffer that can be handed over");
  assert.equal(nextBand(state, raw, 16, 16, 10), null);

  // A cursor two rows high blinks on: those two rows, the bytes as the guest wrote them (no swizzle).
  raw[6 * 16 + 2] = raw[7 * 16 + 2] = 0x00aabbcc;
  const cursor = nextBand(state, raw, 16, 16, 10);
  assert.equal(cursor.y0, 6);
  assert.equal(cursor.rows, 2);
  assert.equal(cursor.pixels.byteLength, 2 * 16 * 4);
  assert.deepEqual([...new Uint8Array(cursor.pixels, 2 * 4, 4)], [0xcc, 0xbb, 0xaa, 0x00]);
  assert.equal(nextBand(state, raw, 16, 16, 10), null, "once handed over, the same rows are not sent again");

  // And off again: the same rows, back as they were.
  raw[6 * 16 + 2] = raw[7 * 16 + 2] = 0x00102030;
  assert.deepEqual([nextBand(state, raw, 16, 16, 10)].map(({ y0, rows }) => ({ y0, rows })), [{ y0: 6, rows: 2 }]);

  // A new mode: the whole screen at its new size, even where nothing differs.
  const small = screen(8, 5);
  const mode = nextBand(state, small, 8, 8, 5);
  assert.deepEqual({ y0: mode.y0, rows: mode.rows, width: mode.width, height: mode.height, bytes: mode.pixels.byteLength }, { y0: 0, rows: 5, width: 8, height: 5, bytes: 8 * 5 * 4 });
  assert.equal(nextBand(state, small, 8, 8, 5), null);
});
