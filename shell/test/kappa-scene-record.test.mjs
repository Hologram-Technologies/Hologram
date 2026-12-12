// The scene record alone (kappa-scene.mjs): what a sender writes a receiver takes, and a record that breaks a rule is
// refused by its code with nothing of it shown. The module's other parts are tested where their pages land.
import test from "node:test";
import assert from "node:assert/strict";
import { FORMAT, TILE, TILE_BYTES, gridOf, sceneReceiver, sceneSender, tileAt, tileStore } from "../kappa-scene.mjs";

const W = 200, H = 130, grid = gridOf(W, H);
const screen = (seed) => { const p = new Uint8Array(W * H * 4); for (let i = 0; i < p.length; i += 1) p[i] = (i * 31 + seed * 7 + (i >> 9)) & 255; return p; };
const all = (pixels) => Array.from({ length: grid.cols * grid.rows }, (_, index) => ({ index, pixels: tileAt(pixels, W, H, grid.cols, index) }));
const codeOf = (run) => { try { run(); return ""; } catch (e) { return e.code; } };

test("a screen's grid is its size in tiles of 64, rounded up", () => {
  assert.deepEqual([TILE, TILE_BYTES, grid], [64, 16384, { cols: 4, rows: 3 }]);
});

test("a whole frame is taken, every tile checked against its name, and the two ends hold one root", () => {
  const sender = sceneSender(grid.cols, grid.rows, FORMAT.bgrx), store = tileStore(64), receiver = sceneReceiver(grid.cols, grid.rows, store, FORMAT.bgrx);
  const frame = sender.frame(all(screen(1)));
  const got = receiver.take(sender.record(frame, () => false));
  assert.deepEqual([got.seq, got.sent, got.held, got.drawn.length], [0, 12, 0, 12]);
  assert.deepEqual(got.root, frame.root);
  assert.equal(got.drawn.every((d) => d.tile.name === d.name && d.tile.pixels.length === TILE_BYTES && store.has(d.name)), true);
});

test("a tile the receiver holds crosses as its name alone", () => {
  const sender = sceneSender(grid.cols, grid.rows, FORMAT.bgrx), store = tileStore(64), receiver = sceneReceiver(grid.cols, grid.rows, store, FORMAT.bgrx);
  const a = screen(1), b = screen(2);
  receiver.take(sender.record(sender.frame(all(a)), () => false));
  receiver.take(sender.record(sender.frame(all(b)), (name) => store.has(name)));
  const back = sender.record(sender.frame(all(a)), (name) => store.has(name));
  const got = receiver.take(back);
  assert.deepEqual([got.sent, got.held], [0, 12], "the first screen again: every tile is held");
  assert.equal(back.length < 12 * 64, true, "and the record carries no pixels");
});

test("a record that breaks a rule is refused by its code, and the scene stays as it was", () => {
  const make = () => { const sender = sceneSender(grid.cols, grid.rows, FORMAT.bgrx), store = tileStore(64), receiver = sceneReceiver(grid.cols, grid.rows, store, FORMAT.bgrx); return { sender, store, receiver, record: sender.record(sender.frame(all(screen(3))), () => false) }; };
  { const { receiver, record } = make(); const bad = record.slice(); bad[52 + 37 + 100] ^= 1; assert.equal(codeOf(() => receiver.take(bad)), "scene.mismatch", "one changed pixel"); assert.equal(codeOf(() => receiver.take(record)), "", "and the true record is still the next"); }
  { const { receiver, record } = make(); const bad = record.slice(); bad[20] ^= 1; assert.equal(codeOf(() => receiver.take(bad)), "scene.root", "another root"); }
  { const { receiver, record } = make(); const bad = record.slice(); bad[12] = FORMAT.rgbx; assert.equal(codeOf(() => receiver.take(bad)), "scene.format", "another byte order"); }
  { const { receiver, record } = make(); assert.equal(codeOf(() => receiver.take(record.subarray(0, record.length - 5))), "scene.record", "cut short"); }
  { const { receiver, record } = make(); const bad = record.slice(); bad[8] = 4; assert.equal(codeOf(() => receiver.take(bad)), "scene.record", "not the next frame"); }
  { const { sender, receiver } = make(); const held = sender.record(sender.frame(all(screen(9))), () => true); assert.equal(codeOf(() => sceneReceiver(grid.cols, grid.rows, tileStore(64), FORMAT.bgrx).take(held)), "scene.record", "frame 1 to a receiver at 0"); void receiver; }
  { const sender = sceneSender(grid.cols, grid.rows, FORMAT.bgrx); const named = sender.record(sender.frame(all(screen(5))), () => true); assert.equal(codeOf(() => sceneReceiver(grid.cols, grid.rows, tileStore(64), FORMAT.bgrx).take(named)), "scene.missing", "names the receiver does not hold"); }
});
