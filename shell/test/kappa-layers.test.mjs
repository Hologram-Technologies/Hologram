// A screen as layers with places (kappa-layers.mjs): the model's answers against this file's rule, a move that
// costs a few bytes, a hidden layer that is not sent, a picture that comes back by name, and the refusals.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { TILE_BYTES, tileStore } from "../kappa-scene.mjs";
import { layersAsk, layersPlan, layersRead, layersReceiver, layersSender } from "../kappa-layers.mjs";
import { openScene } from "../desk-kernel.mjs";

const bytes = (path) => readFile(new URL(`../${path}`, import.meta.url)).then((b) => new Uint8Array(b));
const fill = (w, h, at) => { const p = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i += 1) p.set(at(i % w, Math.floor(i / w)), i * 4); return p; };
const W = 1920, H = 1080;
const wall = { x: 0, y: 0, w: 320, h: 200, solid: true }, win = { x: 20, y: 30, w: 130, h: 70, solid: true };
const refused = (run, code) => assert.throws(run, (error) => error.code === code, code);
const ends = () => { const store = tileStore(4096); return { store, sender: layersSender(), receiver: layersReceiver(store) }; };
const first = () => ({ order: [2, 1], layers: { 1: { ...wall, pixels: fill(320, 200, (x, y) => [x & 255, y & 255, 9, 0]) }, 2: { ...win, pixels: fill(130, 70, (x) => [200, x & 255, 50, 0]) } } });

test("the model's layers are this file's: clipped to the screen, hidden behind one solid layer, shown behind two", async () => {
  const ask = openScene({ bytes });
  const cases = [
    [{ x: 100, y: 50, w: 200, h: 300, solid: true }, { x: -50, y: 900, w: 400, h: 400, solid: true }, { x: 0, y: 950, w: 100, h: 100, solid: true }, { x: 0, y: 0, w: W, h: H, solid: true }],
    [{ x: 0, y: 0, w: W, h: H, solid: false }, { x: 10, y: 10, w: 50, h: 50, solid: true }],
    [{ x: 5000, y: 0, w: 100, h: 100, solid: true }, { x: 0, y: 0, w: W, h: H, solid: true }],
    [{ x: 0, y: 0, w: 960, h: H, solid: true }, { x: 960, y: 0, w: 960, h: H, solid: true }, { x: 0, y: 0, w: W, h: H, solid: true }],
    [{ x: -300, y: -300, w: 100, h: 100, solid: true }, { x: 1900, y: 1070, w: 500, h: 500, solid: true }, { x: 1910, y: 1075, w: 5, h: 5, solid: false }],
  ];
  for (const list of cases) assert.deepEqual(layersRead(await ask(layersAsk(W, H, list))), layersPlan(W, H, list), JSON.stringify(list));
  assert.deepEqual(layersPlan(W, H, cases[0]).map((l) => l.hidden), [false, false, true, false]);
  assert.equal(await ask("1920 1080 1 2 3"), "refused: ask scene with its numbers");
});

test("a layer that moves costs a few bytes and no tile, and both ends name the same screen", () => {
  const { store, sender, receiver } = ends();
  const a = sender.frame(first(), new Set(), (n) => store.has(n));
  const took = receiver.take(a.record);
  assert.equal(took.root, a.root);
  assert.deepEqual(took.order, [2, 1]);
  assert.ok(a.record.length > TILE_BYTES, "the first frame carries pixels");
  const moved = { order: [2, 1], layers: { 1: wall, 2: { ...win, x: 77, y: -12 } } };
  const b = sender.frame(moved, new Set(), (n) => store.has(n));
  assert.equal(b.record.length, 48 + 9 + 13, "a move is its head and one place");
  assert.deepEqual([b.placed, b.surfaces], [1, 0]);
  const after = receiver.take(b.record);
  assert.deepEqual([after.layers.get(2).x, after.layers.get(2).y, after.sent, after.held], [77, -12, 0, 0]);
  assert.equal(after.root, b.root);
  assert.notEqual(after.root, took.root, "a move changes the screen's name");
  const raised = sender.frame({ order: [1, 2], layers: moved.layers }, new Set(), (n) => store.has(n));
  assert.equal(raised.record.length, 48 + 9 + 8, "a raise is its head and the order");
  assert.deepEqual(receiver.take(raised.record).order, [1, 2]);
});

test("a hidden layer's picture is not sent until the model says it shows", () => {
  const { store, sender, receiver } = ends();
  receiver.take(sender.frame(first(), new Set(), (n) => store.has(n)).record);
  const changed = { order: [2, 1], layers: { 1: wall, 2: { ...win, pixels: fill(130, 70, () => [1, 2, 3, 0]) } } };
  const waits = sender.frame(changed, new Set([2]), (n) => store.has(n));
  assert.deepEqual([waits.surfaces, waits.owed, waits.record.length], [0, 1, 48]);
  receiver.take(waits.record);
  const shown = sender.frame({ order: [2, 1], layers: { 1: wall, 2: win } }, new Set(), (n) => store.has(n));
  assert.deepEqual([shown.surfaces, shown.owed], [1, 0]);
  const took = receiver.take(shown.record);
  assert.equal(took.drawn[0].id, 2);
  assert.ok(took.sent > 0);
  assert.equal(took.root, shown.root);
});

test("a layer that goes and comes back is sent as names only", () => {
  const { store, sender, receiver } = ends();
  receiver.take(sender.frame(first(), new Set(), (n) => store.has(n)).record);
  const gone = sender.frame({ order: [1], layers: { 1: wall } }, new Set(), (n) => store.has(n));
  assert.deepEqual([...receiver.take(gone.record).layers.keys()], [1]);
  const back = sender.frame({ order: [2, 1], layers: { 1: wall, 2: first().layers[2] } }, new Set(), (n) => store.has(n));
  assert.ok(back.record.length < 1000, `names only: ${back.record.length} bytes`);
  const took = receiver.take(back.record);
  assert.deepEqual([took.sent, took.held > 0], [0, true]);
  assert.equal(took.root, back.root);
});

test("a record that breaks a rule is refused by its code", () => {
  const make = () => { const e = ends(); const r = e.sender.frame(first()).record; return { ...e, r }; };
  { const { receiver, r } = make(); r[0] = 0; refused(() => receiver.take(r), "layers.record"); }
  { const { receiver, r } = make(); r[8] = 2; refused(() => receiver.take(r), "layers.format"); }
  { const { receiver, r } = make(); r[12] ^= 1; refused(() => receiver.take(r), "layers.root"); }
  { const { receiver, r } = make(); r[48] = 9; refused(() => receiver.take(r), "layers.record"); }
  { const { receiver, r } = make(); new DataView(r.buffer).setUint32(49, 77, true); refused(() => receiver.take(r), "layers.unknown"); }
  { const { receiver, r } = make(); refused(() => receiver.take(r.subarray(0, r.length - 1)), "layers.record"); }
  { const { receiver, r } = make(); r[r.length - 8] = 1; // the order now names layer 1 twice
    refused(() => receiver.take(r), "layers.order"); }
  { const { receiver, r } = make(); r[r.length - 20000] ^= 1; refused(() => receiver.take(r), "scene.mismatch"); }
  { const { sender, receiver, r } = make(); receiver.take(r); const again = sender.frame({ order: [2, 1], layers: { 1: wall, 2: { ...win, x: 5 } } }).record; receiver.take(again); refused(() => receiver.take(again), "layers.record"); }
});

test("the frame's layers: one wholly behind a solid layer is marked hidden, and anything unsure shows", async () => {
  const { frameLayers, solidOf } = await import("../window-frame-layers.mjs");
  const ask = openScene({ bytes });
  const node = (x, y, w, h, style = {}) => ({ dataset: {}, style, getBoundingClientRect: () => ({ left: x, top: y, width: w, height: h }) });
  const styleOf = (n) => ({ backgroundColor: "rgba(0, 0, 0, 0)", opacity: "1", visibility: "visible", backdropFilter: "none", ...n.style });
  const page = node(100, 50, 800, 600, { backgroundColor: "rgb(20, 20, 24)" }), tile = node(200, 100, 300, 200), wall = node(0, 0, 1280, 720, { backgroundColor: "rgb(0, 0, 0)" });
  assert.equal(solidOf(page, styleOf), true);
  assert.equal(solidOf(node(0, 0, 1, 1, { backgroundColor: "rgba(6, 6, 8, 0.5)" }), styleOf), false, "glass is not solid");
  assert.equal(solidOf(node(0, 0, 1, 1, { backgroundColor: "rgb(1, 1, 1)", borderTopLeftRadius: "20px" }), styleOf), false, "round corners are not solid");
  const root = { dataset: {} };
  let list = [{ key: "page", node: page }, { key: "tile", node: tile }, { key: "backdrop", node: wall }];
  const layers = frameLayers({ root, ask, collect: () => list, width: () => 1280, height: () => 720, styleOf });
  await layers.settle();
  assert.deepEqual([page.dataset.layer, tile.dataset.layer, wall.dataset.layer], [undefined, "hidden", undefined]);
  assert.equal(root.dataset.layers, "3 1");
  const name = root.dataset.scene;
  assert.match(name, /^blake3:[0-9a-f]{64}$/);
  page.style.backgroundColor = "rgba(6, 6, 8, 0.5)"; // the page turns to glass: nothing is behind a solid layer now
  await layers.settle();
  assert.equal(tile.dataset.layer, undefined);
  assert.notEqual(root.dataset.scene, name, "other layers, another name");
  // A model that refuses, or does not answer, hides nothing.
  const tile2 = node(200, 100, 300, 200), page2 = node(100, 50, 800, 600, { backgroundColor: "rgb(20, 20, 24)" }), root2 = { dataset: {} };
  const closed = frameLayers({ root: root2, ask: async () => "refused: ask scene with its numbers", collect: () => [{ key: "page", node: page2 }, { key: "tile", node: tile2 }], width: () => 1280, height: () => 720, styleOf });
  await closed.settle();
  assert.deepEqual([tile2.dataset.layer, root2.dataset.scene], [undefined, undefined]);
});
