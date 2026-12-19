// A kept scene: its manifest one DAG-CBOR block named by its CIDv1, its tiles CID links, and read back whole.
import { test } from "node:test";
import assert from "node:assert/strict";
import { keepScene, openScene, sceneNames, SCENE } from "../kappa-scene.mjs";
import { blake3, toHex } from "../hash.mjs";
import { labelOfCid } from "../kappa-cid.mjs";

const backing = () => { const m = new Map(); return { has: async (p) => m.has(p), put: async (p, b) => { m.set(p, b); }, get: async (p) => m.get(p) ?? null, m }; };
const tile = (v) => { const p = new Uint8Array(16384).fill(v); for (let i = 3; i < p.length; i += 4) p[i] = 255; return p; };

test("a scene is kept as one DAG-CBOR block named by its CID, and read back to the same root", async () => {
  const pixels = [tile(1), tile(2), tile(1), tile(3)];
  const names = sceneNames(2, 2);
  const byName = new Map();
  pixels.forEach((p, i) => { const h = blake3(p); byName.set(toHex(h), p); names.set(i, h); });
  const root = names.seal();
  const b = backing();
  const name = await keepScene(b, names.copy(), (n) => byName.get(n), { width: 128, height: 128 });
  assert.equal(labelOfCid(name).codec, "dag-cbor");
  const back = await openScene(b, name);
  assert.equal(back.kind, SCENE);
  assert.equal(back.root, root);
  assert.equal(back.tiles.size, 3, "each distinct tile read once");
  assert.ok(back.tiles.has(toHex(blake3(pixels[0]))), "a tile is linked by the same digest as its BLAKE3 name");
  for (const [path, bytes] of b.m) if (path.includes(labelOfCid(name).label.slice(7))) { bytes[bytes.length - 1] ^= 1; break; }
  await assert.rejects(openScene(b, name), { code: "scene.mismatch" }, "a manifest that changed is refused");
});

test("a manifest over 262144 bytes is kept as a { data, next } chain and read back whole", async () => {
  const cols = 100, rows = 80, p = tile(7), h = blake3(p);
  const names = sceneNames(cols, rows);
  for (let i = 0; i < cols * rows; i += 1) names.set(i, h);
  const root = names.seal();
  const b = backing();
  const name = await keepScene(b, names.copy(), () => p, {});
  assert.ok(b.m.size >= 3, "the tile and at least two manifest blocks");
  for (const bytes of b.m.values()) assert.ok(bytes.length <= 262144 + 64, "no block over the limit");
  const back = await openScene(b, name);
  assert.equal(back.root, root);
});
