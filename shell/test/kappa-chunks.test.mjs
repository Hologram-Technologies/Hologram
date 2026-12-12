// Objects stored as content-defined chunks and served as the containers spec's blocks, rebuilt and checked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { ready } from "../hash.mjs";
import { PAYLOAD } from "../kappa-blocks.mjs";
import { toTree, fromTree } from "../kappa-tree.mjs";
import { storeChunked, chunkedSource, chunksOf, chunker, readIndex, MIN, MAX } from "../kappa-chunks.mjs";
import { putObject, writeBucket } from "../kappa-bucket.mjs";
import { openGateway } from "../kappa-gateway.mjs";
await ready;
const sha = (x) => createHash("sha256").update(x).digest("hex");
const bytesOf = (n, s = 1) => { const b = new Uint8Array(n); let x = s; for (let i = 0; i < n; i += 1) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; b[i] = x & 255; } return b; };
const store = () => { const m = new Map(); return { m, put: async (c, b) => { m.set(c, b); }, has: async (c) => m.has(c), get: async (c) => m.get(c) ?? null }; };
const reader = (b) => async (s, e) => b.subarray(s, e);

test("chunks: cuts depend only on content, whatever the pieces the bytes arrive in, and keep to 8 to 128 KiB", () => {
  const b = bytesOf(3_000_000, 5), whole = chunksOf(b).map((c) => sha(c));
  const c = chunker(), parts = []; let at = 0;
  for (const n of [1, 7, 70000, 3, 500000, 131071, 131073, 2_000_000]) { parts.push(...c.push(b.subarray(at, Math.min(b.length, at + n)))); at = Math.min(b.length, at + n); }
  parts.push(...c.push(b.subarray(at)), ...c.finish());
  assert.deepEqual(parts.map((x) => sha(x)), whole);
  const sizes = chunksOf(b).map((x) => x.length); assert.ok(sizes.slice(0, -1).every((n) => n >= MIN && n <= MAX));
  const avg = b.length / sizes.length; assert.ok(avg > 40000 && avg < 100000, `average ${avg}`);
});

test("chunks: every spec block is rebuilt exactly, at sizes around block edges, and no spec block is stored", async () => {
  for (const n of [0, 1, MIN - 1, MAX + 1, PAYLOAD - 1, PAYLOAD, PAYLOAD + 1, PAYLOAD * 3, PAYLOAD * 3 + 77777]) {
    const b = bytesOf(n, n + 1), t = toTree(b), s = store(), r = await storeChunked(n, reader(b), s);
    assert.equal(r.list, t.root); assert.equal(r.chain, t.chain);
    for (const [cid] of t.blocks) if (!t.nodes.has(cid)) assert.ok(!s.m.has(cid), "a spec block was stored");
    const src = chunkedSource(s.get); await src.learn(r.index);
    for (const [cid, bytes] of t.blocks) assert.deepEqual(await src.get(cid), bytes, `size ${n}`);
    assert.deepEqual(await fromTree(r.list, src.get), b);
  }
});

test("chunks: an edited version stores only the chunks the edit touched", async () => {
  const a = bytesOf(PAYLOAD * 40 + 999, 7), mid = a.length >> 1, s = store();
  const first = await storeChunked(a.length, reader(a), s);
  const cases = {
    append: Buffer.concat([a, bytesOf(70001, 8)]),
    insert: Buffer.concat([a.subarray(0, mid), bytesOf(70001, 9), a.subarray(mid)]),
    rewrite: (() => { const x = Buffer.from(a); bytesOf(200000, 10).forEach((v, i) => { x[mid + i] = v; }); return x; })(),
  };
  assert.equal(first.fresh, a.length);
  for (const [name, b] of Object.entries(cases)) {
    const r = await storeChunked(b.length, reader(b), s), share = 1 - r.fresh / b.length;
    assert.ok(share > 0.97, `${name}: only ${(100 * share).toFixed(1)}% shared`);
    const src = chunkedSource(s.get); await src.learn(r.index); assert.equal(sha(await fromTree(r.list, src.get)), sha(b));
  }
});

test("chunks: a changed chunk, a wrong index and a lying base are refused, never served", async () => {
  const b = bytesOf(PAYLOAD * 2 + 5, 11), t = toTree(b), s = store(), r = await storeChunked(b.length, reader(b), s);
  const { chunks } = await readIndex(r.index, s.get), victim = chunks[3].cid, real = s.m.get(victim);
  const bad = Uint8Array.from(real); bad[10] ^= 1; s.m.set(victim, bad);
  const src = chunkedSource(s.get); await src.learn(r.index);
  const block = [...t.blocks.keys()].find((c) => !t.nodes.has(c));
  await assert.rejects(async () => { for (const [cid] of t.blocks) if (!t.nodes.has(cid)) await src.get(cid); }, /not this κ/);
  s.m.set(victim, real);
  const tampered = Uint8Array.from(s.m.get(r.index)); tampered[tampered.length - 2] ^= 1; s.m.set(r.index, tampered);
  await assert.rejects(chunkedSource(s.get).learn(r.index), /not this κ|chunks\./);
  assert.ok(block);
});

test("chunks: the gateway serves a bucket whose objects are held only as chunks, with Range, bytes exact", async () => {
  const s = store(), entries = new Map(), objects = { "model.bin": bytesOf(PAYLOAD * 5 + 3, 12), "v2/model.bin": Buffer.concat([bytesOf(PAYLOAD * 5 + 3, 12), bytesOf(5000, 13)]) };
  const src = chunkedSource(s.get);
  for (const [k, b] of Object.entries(objects)) { const r = await storeChunked(b.length, reader(b), s); await src.learn(r.index); entries.set(k, { ...putObject(b).entry }); }
  const v = writeBucket(entries); for (const [c, b] of v.blocks) s.m.set(c, b);
  const g = await openGateway({ get: src.get, bucketOf: async (n) => (n === "demo" ? v.version : null) });
  try {
    for (const [k, b] of Object.entries(objects)) assert.equal(sha(Buffer.from(await (await fetch(`http://127.0.0.1:${g.port}/demo/${k}`)).arrayBuffer())), sha(b));
    const r = await fetch(`http://127.0.0.1:${g.port}/demo/model.bin`, { headers: { range: `bytes=${PAYLOAD - 3}-${PAYLOAD + 2}` } });
    assert.equal(r.status, 206); assert.deepEqual(new Uint8Array(await r.arrayBuffer()), objects["model.bin"].subarray(PAYLOAD - 3, PAYLOAD + 3));
  } finally { await g.close(); }
});

test("chunks: names are κ labels, and an index's encoding is canonical by DAG-CBOR's key order and RFC 8949's alike", async () => {
  const { kappaOf, kappaOfChunk } = await import("../kappa-chunks.mjs");
  const { unwrap } = await import("../kappa-blocks.mjs");
  const { blake3, toHex } = await import("../hash.mjs");
  const b = bytesOf(PAYLOAD * 2 + 3, 14), s = store(), r = await storeChunked(b.length, reader(b), s);
  assert.match(r.kappa, /^blake3:[0-9a-f]{64}$/); assert.equal(r.kappa, `blake3:${toHex(blake3(s.m.get(r.index)))}`);
  const { chunks } = await readIndex(r.index, s.get);
  for (const c of chunks) assert.equal(kappaOf(c.cid), kappaOfChunk(s.m.get(c.cid)));
  // The map's keys, as encoded: each a 4-byte text, so length-first and bytewise orders are the same order.
  const node = unwrap(s.m.get(r.index)), keys = Object.keys(node);
  assert.ok(keys.every((k) => Buffer.byteLength(k) === 4));
  const bytewise = [...keys].sort((x, y) => Buffer.compare(Buffer.from(x), Buffer.from(y)));
  const raw = Buffer.from(s.m.get(r.index)), order = bytewise.map((k) => raw.indexOf(Buffer.concat([Buffer.from([0x64]), Buffer.from(k)])));
  assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), "keys are encoded in bytewise order");
});
