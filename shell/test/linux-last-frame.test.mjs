// A machine's last screen, kept by its κ for the sleep that made it, and shown only for that sleep.
import assert from "node:assert/strict";
import test from "node:test";
import { forgetFrame, forgetFrames, keepFrame, keptFrame, snapshotOf, wholeFrame } from "../linux-last-frame.mjs";
import { blake3Hex } from "../hash.mjs";

const HEADER = 52;
// A look as the app sends it: a header, `rects` of 16 bytes each, then each rect's pixels (B, G, R, unused).
function look(width, height, rects) {
  const size = HEADER + rects.length * 16 + rects.reduce((n, r) => n + r.w * r.h * 4, 0);
  const bytes = new Uint8Array(size), view = new DataView(bytes.buffer);
  [width, height, 0, rects.length].forEach((v, i) => view.setUint32(i * 4, v, true));
  let at = HEADER + rects.length * 16;
  rects.forEach((r, i) => {
    [r.x, r.y, r.w, r.h].forEach((v, j) => view.setUint32(HEADER + i * 16 + j * 4, v, true));
    for (let p = 0; p < r.w * r.h; p++) bytes.set(r.bgrx, at + p * 4);
    at += r.w * r.h * 4;
  });
  return bytes.buffer;
}
const shelf = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), map: m }; };
const cupboard = () => { const m = new Map(); return { get: async (l) => m.get(l) ?? null, put: async (l, b) => { m.set(l, b); }, delete: async (l) => { m.delete(l); }, clear: async () => m.clear(), map: m }; };
const encode = async ({ width, height, rgba }) => new Uint8Array([width, height, ...rgba.subarray(0, 8)]);
const whole = look(4, 2, [{ x: 0, y: 0, w: 4, h: 2, bgrx: [10, 20, 30, 0] }]);

test("a whole look becomes the screen in R, G, B with nothing see-through; a look of only what changed is not a frame", () => {
  const frame = wholeFrame(whole);
  assert.deepEqual([frame.width, frame.height, frame.rgba.length], [4, 2, 32]);
  assert.deepEqual([...frame.rgba.subarray(0, 4)], [30, 20, 10, 255]);
  // Two pieces that together cover the screen are whole; one piece, a screen with no size, or junk is not.
  assert.ok(wholeFrame(look(4, 2, [{ x: 0, y: 0, w: 4, h: 1, bgrx: [1, 2, 3, 0] }, { x: 0, y: 1, w: 4, h: 1, bgrx: [4, 5, 6, 0] }])));
  assert.equal(wholeFrame(look(4, 2, [{ x: 0, y: 0, w: 2, h: 2, bgrx: [1, 2, 3, 0] }])), null);
  assert.equal(wholeFrame(look(0, 0, [])), null);
  assert.equal(wholeFrame(new ArrayBuffer(8)), null);
  assert.equal(wholeFrame(null), null);
});

test("the sleep's κ is read from the app's own list", () => {
  const listed = { backend: "whp", machines: { ubuntu: { snapshot: "blake3:aa" }, desktop: { snapshot: null }, bad: { snapshot: 7 } } };
  assert.equal(snapshotOf(listed, "ubuntu"), "blake3:aa");
  for (const id of ["desktop", "bad", "none"]) assert.equal(snapshotOf(listed, id), null);
  for (const unread of [null, undefined, [], { machines: [] }]) assert.equal(snapshotOf(unread, "ubuntu"), null);
});

test("a frame is kept under the κ of its bytes with the sleep it belongs to, and shown only for that sleep", async () => {
  const store = shelf(), cache = cupboard();
  const record = await keepFrame({ id: "ubuntu", look: whole, snapshot: "blake3:s1", store, cache, encode });
  const bytes = await encode(wholeFrame(whole));
  assert.deepEqual(record, { label: `blake3:${blake3Hex(bytes)}`, width: 4, height: 2, snapshot: "blake3:s1" });
  assert.deepEqual([...cache.map.keys()], [record.label]);
  // The same sleep: shown.
  assert.deepEqual(await keptFrame({ id: "ubuntu", snapshot: "blake3:s1", store, cache }), { bytes, width: 4, height: 2 });
  // Another machine has none.
  assert.equal(await keptFrame({ id: "desktop", snapshot: "blake3:s1", store, cache }), null);
  // The record now names another sleep (woken and slept elsewhere): not shown, and dropped.
  assert.equal(await keptFrame({ id: "ubuntu", snapshot: "blake3:s2", store, cache }), null);
  assert.equal(store.map.size, 0);
  assert.equal(cache.map.size, 0);
});

test("no sleep named, a deleted machine, bytes that no longer hash, or no whole look: nothing is shown and nothing stale stays", async () => {
  for (const snapshot of [null, undefined, ""]) {
    const store = shelf(), cache = cupboard();
    await keepFrame({ id: "ubuntu", look: whole, snapshot: "blake3:s1", store, cache, encode });
    assert.equal(await keptFrame({ id: "ubuntu", snapshot, store, cache }), null);
    assert.equal(store.map.size + cache.map.size, 0);
  }
  // Bytes changed in the cache: refused by their own label.
  let store = shelf(), cache = cupboard();
  const record = await keepFrame({ id: "ubuntu", look: whole, snapshot: "blake3:s1", store, cache, encode });
  cache.map.set(record.label, new Uint8Array([1, 2, 3]));
  assert.equal(await keptFrame({ id: "ubuntu", snapshot: "blake3:s1", store, cache }), null);
  assert.equal(store.map.size + cache.map.size, 0);
  // A sleep that failed (no snapshot) or a look that is not whole keeps nothing and drops what was kept before.
  for (const [lookNow, snapshot] of [[whole, null], [look(4, 2, []), "blake3:s2"], [null, "blake3:s2"]]) {
    store = shelf(); cache = cupboard();
    await keepFrame({ id: "ubuntu", look: whole, snapshot: "blake3:s1", store, cache, encode });
    assert.equal(await keepFrame({ id: "ubuntu", look: lookNow, snapshot, store, cache, encode }), null);
    assert.equal(store.map.size + cache.map.size, 0);
  }
  // A picture that cannot be made, or no cache at all: nothing kept.
  store = shelf(); cache = cupboard();
  assert.equal(await keepFrame({ id: "ubuntu", look: whole, snapshot: "blake3:s1", store, cache, encode: async () => { throw new Error("no canvas"); } }), null);
  assert.equal(await keepFrame({ id: "ubuntu", look: whole, snapshot: "blake3:s1", store, cache: null, encode }), null);
  assert.equal(await keptFrame({ id: "ubuntu", snapshot: "blake3:s1", store, cache: null }), null);
  assert.equal(store.map.size, 0);
});

test("a newer frame takes the older one's place, and signing out drops them all", async () => {
  const store = shelf(), cache = cupboard();
  const first = await keepFrame({ id: "ubuntu", look: whole, snapshot: "blake3:s1", store, cache, encode });
  const second = await keepFrame({ id: "ubuntu", look: look(4, 2, [{ x: 0, y: 0, w: 4, h: 2, bgrx: [9, 9, 9, 0] }]), snapshot: "blake3:s2", store, cache, encode });
  assert.notEqual(first.label, second.label);
  assert.deepEqual([...cache.map.keys()], [second.label]);
  await keepFrame({ id: "desktop", look: whole, snapshot: "blake3:s3", store, cache, encode });
  await forgetFrame("nobody", store, cache);
  assert.equal(cache.map.size, 2);
  await forgetFrames(["desktop", "ubuntu"], store, cache);
  assert.equal(store.map.size + cache.map.size, 0);
});
