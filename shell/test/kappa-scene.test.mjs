// The scene of names (kappa-scene.mjs): naming, the record and its refusals, the store, keeping a scene, and the
// scene word's answers (QScene.lex.tex) against this module's own grid.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { TILE, TILE_BYTES, changedTiles, differ, gridOf, keepScene, openScene as openKept, sceneNames, sceneReceiver, sceneSender, tileStore } from "../kappa-scene.mjs";
import { memoryBacking } from "../backing.mjs";
import { openScene } from "../desk-kernel.mjs";

const bytes = (path) => readFile(new URL(`../${path}`, import.meta.url)).then((b) => new Uint8Array(b));
const frameOf = (width, height, paint) => { const p = new Uint8Array(width * height * 4); for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) p.set(paint(x, y), (y * width + x) * 4); return p; };
const W = 200, H = 130, grid = gridOf(W, H);
const blank = () => frameOf(W, H, () => [10, 20, 30, 7]); // the fourth byte is whatever was left there
const withBox = (x0, y0) => frameOf(W, H, (x, y) => (x >= x0 && x < x0 + 20 && y >= y0 && y < y0 + 20 ? [200, 100, 50, 255] : [10, 20, 30, 255]));

test("the scene word's grid is this module's, and its numbers are the model's", async () => {
  const ask = openScene({ bytes });
  assert.equal(await ask("3840 2160 1 0 120 50 100 256"), "60 34 3 100 16384");
  for (const [w, h] of [[200, 130], [1366, 768], [1920, 1080], [64, 64], [65, 1]]) {
    const [cols, rows] = (await ask(`${w} ${h} 0 0 60 100 100 64`)).split(" ").map(Number);
    assert.deepEqual({ cols, rows }, gridOf(w, h), `${w}x${h}`);
  }
  assert.equal((await ask("1920 1080 0 0 60 220 100 64")).split(" ")[3], "75", "a late frame lowers sharpness");
  assert.equal(await ask("800"), "refused: ask scene with its numbers");
});

test("only tiles that changed are found, an edge tile is padded, and equal pictures have equal roots", () => {
  assert.deepEqual(grid, { cols: 4, rows: 3 });
  const first = changedTiles(blank(), null, W, H, grid);
  assert.equal(first.length, 12);
  assert.ok(first.every((t) => t.pixels.length === TILE_BYTES));
  assert.deepEqual([...first[3].pixels.subarray((W - 3 * TILE) * 4, (W - 3 * TILE) * 4 + 4)], [0, 0, 0, 0], "past the screen's edge a tile is zeros");
  assert.deepEqual([...first[0].pixels.subarray(0, 4)], [10, 20, 30, 255], "a pixel of the screen is named and drawn opaque");
  const other = changedTiles(frameOf(W, H, () => [10, 20, 30, 99]), null, W, H, grid);
  assert.deepEqual([...other[0].pixels], [...first[0].pixels], "what was left in the fourth byte does not split a name");
  const moved = changedTiles(withBox(70, 70), blank(), W, H, grid);
  assert.deepEqual(moved.map((t) => t.index), [5], "a box inside one tile changes that tile");
  const a = sceneSender(grid.cols, grid.rows), b = sceneSender(grid.cols, grid.rows);
  assert.equal(a.frame(changedTiles(blank(), null, W, H, grid)).root, b.frame(changedTiles(blank(), null, W, H, grid)).root);
  assert.notEqual(a.frame(moved).root, b.names.label());
});

test("a frame is names: what the receiver holds is not sent again, and the roots agree", () => {
  const sender = sceneSender(grid.cols, grid.rows), store = tileStore(64), receiver = sceneReceiver(grid.cols, grid.rows, store);
  const holds = (name) => store.has(name);
  const f0 = sender.frame(changedTiles(blank(), null, W, H, grid));
  const r0 = sender.record(f0, holds);
  const t0 = receiver.take(r0);
  assert.equal(t0.root, f0.root);
  assert.equal(t0.drawn.length, 12);
  // Twelve tiles, and the blank picture has few distinct ones: inner tiles are equal, and so are the edges of one side.
  assert.ok(store.size < 12, `the store keeps each distinct tile once (${store.size})`);
  const f1 = sender.frame(changedTiles(withBox(70, 70), blank(), W, H, grid));
  const t1 = receiver.take(sender.record(f1, holds));
  assert.deepEqual([t1.drawn.length, t1.sent, t1.held], [1, 1, 0]);
  const f2 = sender.frame(changedTiles(blank(), withBox(70, 70), W, H, grid));
  const r2 = sender.record(f2, holds);
  assert.equal(r2.length, 52 + 37, "going back to a picture seen before sends a name and no pixels");
  const t2 = receiver.take(r2);
  assert.deepEqual([t2.sent, t2.held], [0, 1]);
  assert.equal(t2.root, f0.root, "the same picture has the same root");
  assert.equal(receiver.names.label(), sender.names.label());
});

test("a record that breaks a rule is refused by its code and changes nothing", () => {
  const make = () => { const sender = sceneSender(grid.cols, grid.rows), store = tileStore(64), receiver = sceneReceiver(grid.cols, grid.rows, store); return { sender, store, receiver }; };
  const refused = (fn, code) => assert.throws(fn, (e) => e.code === code, code);
  { const { sender, receiver } = make(); const r = sender.record(sender.frame(changedTiles(blank(), null, W, H, grid))); r[52 + 37 + 5] ^= 1; refused(() => receiver.take(r), "scene.mismatch"); assert.equal(receiver.names.label(), sceneNames(grid.cols, grid.rows).label()); }
  { const { sender, receiver } = make(); const r = sender.record(sender.frame(changedTiles(blank(), null, W, H, grid))); r[16] ^= 1; refused(() => receiver.take(r), "scene.root"); }
  { const { sender, receiver } = make(); const r = sender.record(sender.frame(changedTiles(blank(), null, W, H, grid))); r[12] = 2; refused(() => receiver.take(r), "scene.format"); }
  { const { sender, receiver } = make(); const r = sender.record(sender.frame(changedTiles(blank(), null, W, H, grid))); new DataView(r.buffer).setUint32(52, 99, true); refused(() => receiver.take(r), "scene.place"); }
  { const { sender, receiver } = make(); const r = sender.record(sender.frame(changedTiles(blank(), null, W, H, grid))); new DataView(r.buffer).setUint32(52 + 37 + TILE_BYTES, 0, true); refused(() => receiver.take(r), "scene.order"); }
  { const { sender, receiver } = make(); const r = sender.record(sender.frame(changedTiles(blank(), null, W, H, grid)), () => true); assert.throws(() => receiver.take(r), (e) => e.code === "scene.missing" && e.names.length > 0); }
  { const { sender, receiver } = make(); const r = sender.record(sender.frame(changedTiles(blank(), null, W, H, grid))); r[0] = 0; refused(() => receiver.take(r), "scene.record"); }
  { const { sender, receiver } = make(); const r = sender.record(sender.frame(changedTiles(blank(), null, W, H, grid))); refused(() => receiver.take(r.subarray(0, r.length - 1)), "scene.record"); }
  { const { sender, receiver } = make(); sender.frame(changedTiles(blank(), null, W, H, grid)); const r = sender.record(sender.frame(changedTiles(withBox(70, 70), blank(), W, H, grid))); refused(() => receiver.take(r), "scene.record"); }
});

test("two scenes are compared from the root down", () => {
  const a = sceneSender(grid.cols, grid.rows), b = sceneSender(grid.cols, grid.rows);
  a.frame(changedTiles(blank(), null, W, H, grid)); b.frame(changedTiles(blank(), null, W, H, grid));
  assert.deepEqual(differ(a.names.copy(), b.names.copy()), []);
  b.frame(changedTiles(withBox(130, 70), blank(), W, H, grid));
  assert.deepEqual(differ(a.names.copy(), b.names.copy()), [6]);
});

test("the store keeps the most it may, drops the one used longest ago, and never one on screen", () => {
  const onScreen = new Set(["a"]);
  const dropped = [];
  const store = tileStore(2, { shown: (n) => onScreen.has(n), onDrop: (t) => dropped.push(t.name) });
  store.put("a", new Uint8Array(1)); store.put("b", new Uint8Array(1)); store.put("c", new Uint8Array(1));
  assert.deepEqual(dropped, ["b"]);
  assert.ok(store.get("a") && store.get("c") && !store.get("b"));
  assert.deepEqual([store.hits, store.misses], [2, 1]);
});

test("a scene is kept at the registry's paths and read back hashed again", async () => {
  const map = new Map(), backing = memoryBacking(map);
  const sender = sceneSender(grid.cols, grid.rows), store = tileStore(64);
  const frame = sender.frame(changedTiles(withBox(70, 70), null, W, H, grid));
  for (const e of frame.entries) store.put(e.name, e.pixels);
  const label = await keepScene(backing, sender.names.copy(), (name) => store.peek(name)?.pixels, { width: W, height: H });
  assert.ok([...map.keys()].every((k) => /^blobs\/blake3\/[0-9a-f]{2}\/[0-9a-f]{2}\/[0-9a-f]{64}$/.test(k)));
  const back = await openKept(backing, label);
  assert.equal(back.root, frame.root);
  assert.deepEqual(differ(back.scene, sender.names.copy()), []);
  assert.deepEqual([back.width, back.height], [W, H]);
  const [path] = [...map.keys()].filter((k) => map.get(k).length === TILE_BYTES);
  map.get(path)[0] ^= 1;
  await assert.rejects(() => openKept(backing, label), (e) => e.code === "scene.mismatch");
});
