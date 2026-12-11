// A Linux screen pushed as a scene of names (linux-scene.mjs): read, checked against its names, given as a look.
import assert from "node:assert/strict";
import test from "node:test";
import { FORMAT, TILE, TILE_BYTES, gridOf, sceneSender } from "../kappa-scene.mjs";
import { patch } from "../machine-native-display.mjs";
import { isScene, sceneReader } from "../linux-scene.mjs";

const HEADER = 52;
/** A look's header with no rectangles: width, height, format, 0, pointer (visible, x, y, hot x, hot y), frames, pointer image. */
function head({ width, height, format = FORMAT.bgrx, frames = 1, pointer = [1, 5, 6, 0, 0] }) {
  const bytes = new Uint8Array(HEADER), view = new DataView(bytes.buffer);
  [width, height, format, 0, ...pointer].forEach((n, i) => view.setUint32(i * 4, n, true));
  view.setBigUint64(36, BigInt(frames), true);
  return bytes;
}
const push = (header, record) => { const out = new Uint8Array(header.length + record.length); out.set(header, 0); out.set(record, header.length); return out.buffer; };
/** A tile as the engine leaves it: `fill` inside w by h with the fourth byte 255, the padding all zero. */
function tile(fill, w = TILE, h = TILE) {
  const pixels = new Uint8Array(TILE_BYTES);
  for (let row = 0; row < h; row += 1) for (let col = 0; col < w; col += 1) pixels.set([fill, fill, fill, 255], (row * TILE + col) * 4);
  return pixels;
}
/** The whole of a `width` by `height` screen as changes, every tile `fill` + its place. */
function whole(width, height, fill = 10) {
  const { cols, rows } = gridOf(width, height);
  return Array.from({ length: cols * rows }, (_, index) => {
    const [x, y] = [(index % cols) * TILE, Math.floor(index / cols) * TILE];
    return { index, pixels: tile(fill + index, Math.min(TILE, width - x), Math.min(TILE, height - y)) };
  });
}

test("a scene push is known by its record after the look's header, and a plain look is not one", () => {
  const [width, height] = [128, 64];
  const sender = sceneSender(2, 1, FORMAT.bgrx);
  assert.equal(isScene(push(head({ width, height }), sender.record(sender.frame(whole(width, height))))), true);
  assert.equal(isScene(head({ width, height }).buffer), false);
  assert.equal(isScene(new Uint8Array(200).buffer), false);
  assert.equal(isScene("no"), false);
});

test("a first frame is the whole screen, cut to its edges; a later frame is only what changed; each tile was checked", () => {
  const [width, height] = [100, 70]; // 2 by 2 tiles, the right and bottom ones cut
  const { cols, rows } = gridOf(width, height);
  const sender = sceneSender(cols, rows, FORMAT.bgrx);
  const reader = sceneReader();
  const first = reader.take(push(head({ width, height, frames: 7 }), sender.record(sender.frame(whole(width, height)))));
  assert.deepEqual([first.width, first.height, first.frames, first.pointer.x, first.checked], [100, 70, 7, 5, 4]);
  assert.deepEqual(first.rects.map(({ x, y, w, h }) => [x, y, w, h]), [[0, 0, 64, 64], [64, 0, 36, 64], [0, 64, 64, 6], [64, 64, 36, 6]]);
  const screen = new Uint8Array(width * height * 4);
  assert.deepEqual(patch(screen, width, first), { y0: 0, rows: 70 });
  const at = (x, y) => screen[(y * width + x) * 4];
  assert.deepEqual([at(0, 0), at(63, 63), at(64, 0), at(99, 63), at(0, 64), at(63, 69), at(64, 64), at(99, 69)], [10, 10, 11, 11, 12, 12, 13, 13]);
  assert.equal(screen[3], 255);
  const second = reader.take(push(head({ width, height, frames: 8 }), sender.record(sender.frame([{ index: 1, pixels: tile(200, 36, 64) }]))));
  assert.deepEqual(second.rects.map(({ x, y, w, h }) => [x, y, w, h]), [[64, 0, 36, 64]]);
  patch(screen, width, second);
  assert.deepEqual([at(63, 0), at(64, 0), at(99, 63)], [10, 200, 200]);
  assert.deepEqual([reader.counts.frames, reader.counts.checked, reader.counts.refused], [2, 5, 0]);
  assert.match(reader.counts.root, /^[0-9a-f]{16}$/);
  assert.equal(second.root, sender.frame([]).root, "the page's root is the sender's");
});

test("pixels that are not their name, a wrong root, and a frame out of turn are refused whole, in words; the next watch starts again", () => {
  const [width, height] = [128, 64];
  const sender = sceneSender(2, 1, FORMAT.bgrx);
  const reader = sceneReader();
  const good = new Uint8Array(push(head({ width, height }), sender.record(sender.frame(whole(width, height)))));
  const bad = good.slice(); bad[bad.length - 5] ^= 1; // one byte of the last tile
  assert.throws(() => reader.take(bad.buffer), (error) => error.code === "scene.mismatch");
  assert.deepEqual([reader.counts.frames, reader.counts.refused], [0, 1]);
  assert.match(reader.counts.error, /^scene\.mismatch: /);
  const wrongRoot = good.slice(); wrongRoot[HEADER + 16] ^= 1;
  assert.throws(() => reader.take(wrongRoot.buffer), (error) => error.code === "scene.root");
  // Only what changed, with no first frame behind it: not the next frame of anything this reader holds.
  const later = push(head({ width, height }), sender.record(sender.frame([{ index: 0, pixels: tile(99) }])));
  assert.throws(() => reader.take(later), (error) => error.code === "scene.record");
  // A new watch: a new sender's frame 0, the whole screen, is taken.
  const again = sceneSender(2, 1, FORMAT.bgrx);
  assert.equal(reader.take(push(head({ width, height }), again.record(again.frame(whole(width, height, 50))))).rects.length, 2);
  assert.throws(() => reader.take(new Uint8Array(80).buffer), (error) => error.code === "scene.push");
  assert.throws(() => reader.take(push(head({ width, height, format: 9 }), again.record(again.frame([])))), (error) => error.code === "scene.format");
});

test("another size is another scene, and a screen that is off gives nothing to draw", () => {
  const reader = sceneReader();
  const a = sceneSender(2, 1, FORMAT.bgrx);
  reader.take(push(head({ width: 128, height: 64 }), a.record(a.frame(whole(128, 64)))));
  const b = sceneSender(1, 1, FORMAT.bgrx);
  const look = reader.take(push(head({ width: 64, height: 64 }), b.record(b.frame(whole(64, 64)))));
  assert.deepEqual([look.width, look.rects.length], [64, 1]);
  const off = reader.take(push(head({ width: 0, height: 0 }), b.record(b.frame([]))));
  assert.deepEqual([off.width, off.rects.length], [0, 0]);
});
