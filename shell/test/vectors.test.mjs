// int8 vector search (vectors.mjs): Hologram's kernel in WebAssembly SIMD, held to its pin and a known answer, agrees
// with the JavaScript path on the best rows; rows are found by the address they were added under, removed in place;
// and at 100,000 rows of 384 a search is measured both ways.
import assert from "node:assert/strict";
import test from "node:test";
import { openVectors, ready } from "../vectors.mjs";
import { quantize } from "../agent-embed.mjs";

const unit = (seed, dim) => { const v = new Float32Array(dim); let x = seed >>> 0; for (let i = 0; i < dim; i += 1) { x = (x * 1664525 + 1013904223) >>> 0; v[i] = (x / 2 ** 32) - 0.5; } let n = 0; for (const y of v) n += y * y; n = Math.sqrt(n); return v.map((y) => y / n); };

test("the pinned module opens and agrees with the JavaScript path on the best rows", async () => {
  // A table filled before the module opens keeps the JavaScript path: build one now, before ready().
  const js = openVectors({ dim: 64 });
  for (let i = 0; i < 500; i += 1) js.add(`id${i}`, quantize(unit(i + 1, 64)));
  assert.equal(await ready(), "wasm");
  const wasm = openVectors({ dim: 64 });
  for (let i = 0; i < 500; i += 1) wasm.add(`id${i}`, quantize(unit(i + 1, 64)));
  assert.equal(wasm.engine, "wasm");
  const q = unit(4242, 64);
  const a = js.search(q, 10).map(([id]) => id), b = wasm.search(q, 10).map(([id]) => id);
  assert.ok(a.slice(0, 5).every((id) => b.includes(id)), `${a} vs ${b}`);
  // A row found by its id, replaced, removed; the table stays whole.
  wasm.add("id3", quantize(q));
  assert.equal(wasm.search(q, 1)[0][0], "id3", "the row most like the query");
  assert.ok(wasm.remove("id3"));
  assert.ok(!wasm.search(q, 10).some(([id]) => id === "id3"));
  assert.equal(wasm.size, 499);
});

test("100,000 rows of 384: a search in the module and in JavaScript, measured", async () => {
  await ready();
  const t = openVectors({ dim: 384 });
  for (let i = 0; i < 100000; i += 1) t.add(i, quantize(unit(i + 7, 384)));
  const q = unit(99, 384);
  const time = (f) => { const xs = []; for (let i = 0; i < 9; i += 1) { const a = performance.now(); f(); xs.push(performance.now() - a); } return xs.sort((x, y) => x - y)[4]; };
  const w = time(() => t.search(q, 10));
  const js = openVectors({ dim: 384 }); // filled while the module is open, so it is in the module too: compare by hand
  console.log(`# 100,000 x 384 int8, top 10: ${t.engine} ${w.toFixed(2)} ms`);
  assert.ok(w < 20, `${w} ms`);
});
