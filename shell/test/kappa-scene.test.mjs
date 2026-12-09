// The scene of names (kappa-scene.mjs): naming, the record and its refusals, the store, keeping a scene, and the
// scene word's answers (scene/app/src/Scene.lex.tex) against this module's own grid.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { FORMAT, TILE, TILE_BYTES, changedTiles, coarseOf, deviceOf, differ, gridOf, keepScene, keyedNames, openScene as openKept, sceneNames, sceneReceiver, sceneSender, tileStore } from "../kappa-scene.mjs";
import { lookReader, tilesOf } from "../kappa-machine.mjs";
import { layersReceiver, layersSender } from "../kappa-layers.mjs";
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

const refusedBy = (run, code) => assert.throws(run, (error) => error.code === code, code);
test("a record for leaving the device carries keyed names: the same key reads it, no key or another key does not", () => {
  const key = new Uint8Array(32).fill(7), other = new Uint8Array(32).fill(8);
  const sender = sceneSender(grid.cols, grid.rows), seal = keyedNames(key);
  const store = tileStore(64), receiver = sceneReceiver(grid.cols, grid.rows, store, FORMAT.rgbx, keyedNames(key));
  const f1 = sender.frame(changedTiles(blank(), null, W, H, grid));
  const plain = sender.record(f1), keyed = sender.record(f1, () => false, seal);
  assert.equal(keyed.length, plain.length);
  const hex = (b) => Buffer.from(b).toString("hex");
  assert.notEqual(hex(keyed.subarray(16, 48)), hex(plain.subarray(16, 48)), "the root on the wire is not the screen's name");
  assert.ok(!hex(keyed).includes(f1.entries[0].name), "no tile's own name is in the record");
  const took = receiver.take(keyed);
  assert.equal(took.root, f1.root, "inside, the screen has its own name again");
  // A picture seen before goes as a keyed name only, and the receiver finds its tile.
  const f2 = sender.frame(changedTiles(withBox(10, 10), blank(), W, H, grid)), f3 = sender.frame(changedTiles(blank(), withBox(10, 10), W, H, grid));
  receiver.take(sender.record(f2, (n) => store.has(n), seal));
  const back = sender.record(f3, (n) => store.has(n), seal);
  assert.equal(back.length, 52 + 37, "a name and no pixels");
  assert.deepEqual([receiver.take(back).held, receiver.names.label()], [1, f3.root]);
  refusedBy(() => sceneReceiver(grid.cols, grid.rows, tileStore(64)).take(keyed), "scene.key");
  refusedBy(() => sceneReceiver(grid.cols, grid.rows, tileStore(64), FORMAT.rgbx, keyedNames(key)).take(plain), "scene.key");
  refusedBy(() => sceneReceiver(grid.cols, grid.rows, tileStore(64), FORMAT.rgbx, keyedNames(other)).take(keyed), "scene.mismatch");
  assert.throws(() => keyedNames(new Uint8Array(5)), (e) => e.code === "scene.key");
  // Layers carry the key through to every surface and to their own root.
  const ls = layersSender(FORMAT.rgbx, keyedNames(key)), ltiles = tileStore(64), lr = layersReceiver(ltiles, FORMAT.rgbx, keyedNames(key));
  const made = ls.frame({ order: [1], layers: { 1: { x: 0, y: 0, w: W, h: H, solid: true, pixels: blank() } } });
  assert.equal(lr.take(made.record).root, made.root);
  refusedBy(() => layersReceiver(tileStore(64)).take(made.record), "scene.key");
});

test("a kept screen has a small picture that comes first, checked by its own name", async () => {
  const backing = memoryBacking(), store = tileStore(64), sender = sceneSender(grid.cols, grid.rows);
  const f = sender.frame(changedTiles(withBox(64, 64), null, W, H, grid));
  for (const e of f.entries) store.put(e.name, e.pixels);
  const scene = sender.names.copy(), pixelsOf = (name) => store.peek(name)?.pixels;
  const coarse = coarseOf(scene, pixelsOf);
  assert.deepEqual([coarse.width, coarse.height, coarse.pixels.length], [grid.cols * 8, grid.rows * 8, grid.cols * 8 * grid.rows * 8 * 4]);
  assert.deepEqual([...coarse.pixels.subarray(0, 4)], [10, 20, 30, 255], "a block of one colour is that colour");
  assert.deepEqual([...coarse.pixels.subarray((8 * coarse.width + 8) * 4, (8 * coarse.width + 8) * 4 + 4)], [200, 100, 50, 255], "the box is in its place");
  const label = await keepScene(backing, scene, pixelsOf, { width: W, height: H, coarse });
  const order = [];
  const back = await openKept(backing, label, { onCoarse: (c) => { order.push(`coarse ${c.width}x${c.height} ${c.pixels.length}`); } });
  order.push(`tiles ${back.tiles.size}`);
  assert.deepEqual(order, [`coarse ${coarse.width}x${coarse.height} ${coarse.pixels.length}`, `tiles ${back.tiles.size}`]);
  assert.ok(coarse.pixels.length * 30 < W * H * 4, "the small picture is under a thirtieth of this small screen (a sixty-fourth of its tiles)");
});

test("a machine's look is read into the tiles it touched, its pointer apart, with nothing compared", () => {
  const look = ({ w, h, format = 2, rects, pointer = [1, 5, 6, 1, 2], frames = 9n, image = 3n }) => {
    const pixels = rects.reduce((n, r) => n + r.w * r.h * 4, 0), out = new Uint8Array(52 + rects.length * 16 + pixels), v = new DataView(out.buffer);
    [w, h, format, rects.length, ...pointer].forEach((n, i) => v.setUint32(i * 4, n, true));
    v.setBigUint64(36, frames, true); v.setBigUint64(44, image, true);
    let at = 52 + rects.length * 16;
    rects.forEach((r, i) => { [r.x, r.y, r.w, r.h].forEach((n, k) => v.setUint32(52 + i * 16 + k * 4, n, true)); for (let p = 0; p < r.w * r.h; p += 1) out.set(r.colour, at + p * 4); at += r.w * r.h * 4; });
    return out;
  };
  const reader = lookReader();
  const first = reader.take(look({ w: 200, h: 130, rects: [{ x: 0, y: 0, w: 200, h: 130, colour: [30, 20, 10, 0] }] }));
  assert.deepEqual([first.reset, first.format, first.changes.length, first.frames], [true, 2, 12, 9]);
  assert.deepEqual(first.pointer, { visible: true, x: 5, y: 6, hotX: 1, hotY: 2, image: 3 });
  assert.deepEqual([...first.changes[0].pixels.subarray(0, 4)], [30, 20, 10, 255], "the fourth byte is set before a tile is named");
  const next = reader.take(look({ w: 200, h: 130, rects: [{ x: 60, y: 60, w: 10, h: 10, colour: [1, 2, 3, 0] }], pointer: [1, 90, 90, 1, 2] }));
  assert.deepEqual([next.reset, next.changes.map((c) => c.index)], [false, [0, 1, 4, 5]], "a small change across a corner touches four tiles");
  const moved = reader.take(look({ w: 200, h: 130, rects: [], pointer: [1, 120, 40, 1, 2] }));
  assert.deepEqual([moved.changes.length, moved.pointer.x], [0, 120], "a pointer that moves changes no tile");
  // The engine's byte order goes with the scene: its names are kept apart from a canvas's.
  const sender = sceneSender(first.grid.cols, first.grid.rows, first.format), receiver = sceneReceiver(first.grid.cols, first.grid.rows, tileStore(64), first.format);
  receiver.take(sender.record(sender.frame(first.changes)));
  refusedBy(() => sceneReceiver(first.grid.cols, first.grid.rows, tileStore(64)).take(sender.record(sender.frame(next.changes))), "scene.record");
  assert.equal(reader.take(look({ w: 320, h: 200, rects: [] })).reset, true, "another size starts again");
  assert.throws(() => reader.take(new Uint8Array(10)), (e) => e.code === "machine.look");
  assert.throws(() => reader.take(look({ w: 200, h: 130, rects: [{ x: 190, y: 0, w: 20, h: 5, colour: [0, 0, 0, 0] }] })), (e) => e.code === "machine.look");
});

test("the engine's own tiles give the same names as the same screen read as rectangles", () => {
  const w = 200, h = 130, colour = [30, 20, 10, 0];
  const look = new Uint8Array(52 + 16 + w * h * 4), v = new DataView(look.buffer);
  [w, h, 2, 1, 0, 0, 0, 0, 0].forEach((n, i) => v.setUint32(i * 4, n, true));
  [0, 0, w, h].forEach((n, k) => v.setUint32(52 + k * 4, n, true));
  for (let p = 0; p < w * h; p += 1) look.set(colour, 68 + p * 4);
  const byRects = lookReader().take(look).changes;
  // The same screen as the engine's look_tiles writes it: place and size, then 64 rows of 64, an edge's rest zero.
  const cols = Math.ceil(w / TILE), rows = Math.ceil(h / TILE), ENTRY = 16 + TILE_BYTES, tiles = new Uint8Array(cols * rows * ENTRY), tv = new DataView(tiles.buffer);
  for (let i = 0; i < cols * rows; i += 1) {
    const x = (i % cols) * TILE, y = Math.floor(i / cols) * TILE, tw = Math.min(TILE, w - x), th = Math.min(TILE, h - y);
    [x, y, tw, th].forEach((n, k) => tv.setUint32(i * ENTRY + k * 4, n, true));
    for (let row = 0; row < th; row += 1) for (let col = 0; col < tw; col += 1) tiles.set(colour, i * ENTRY + 16 + (row * TILE + col) * 4);
  }
  const byTiles = tilesOf(w, tiles);
  const a = sceneSender(cols, rows, 2).frame(byRects), b = sceneSender(cols, rows, 2).frame(byTiles);
  assert.equal(b.root, a.root);
  assert.equal(byTiles.length, 12);
  assert.throws(() => tilesOf(w, tiles.subarray(0, 100)), (e) => e.code === "machine.tiles");
  tv.setUint32(0, 3, true);
  assert.throws(() => tilesOf(w, tiles), (e) => e.code === "machine.tiles");
});

test("the device's facts are read for the model: no GPU here, and a display's refresh from its frames", async () => {
  let now = 0;
  const at120 = await deviceOf({ frames: (f) => setImmediate(() => f((now += 1000 / 120))), canvas: () => ({ getContext: () => ({}) }) });
  assert.deepEqual([at120.gpu, at120.gl, at120.refresh], [0, 1, 120]);
  const none = await deviceOf({ frames: null, canvas: () => { throw new Error("no canvas"); } });
  assert.deepEqual([none.gpu, none.gl, none.refresh], [0, 0, 60]);
});
