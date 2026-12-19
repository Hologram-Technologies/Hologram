// A private bucket end to end on one machine: files sealed on the device, uploaded as an ordinary bucket with a head
// signed by a real Prism ID (software key, no passkey), read back by name and by range, and attacked by its holder.
// Stores are in memory.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ready } from "../hash.mjs";
import { openStorage } from "../kappa-storage.mjs";
import { upload, bucketOf } from "../kappa-upload.mjs";
import { padTo } from "../kappa-decide.mjs";
import { readFileSync } from "node:fs";
import { privateKey, sealBucket, openPrivate, sealKey, openKey, sealedSize, SEGMENT, INDEX, KEY } from "../kappa-private.mjs";
await ready;
const Prism = await import("../frame/source/identity/prism-id.mjs");
const enc = new TextEncoder(), AUD = "https://hub.test";
const memory = (name) => { const m = new Map(); return { name, kind: "s3", held: m, put: async (c, b) => { m.set(c, b); }, get: async (c) => m.get(c) ?? null }; };
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const bytesOf = (n, seed) => new Uint8Array(n).map((_, i) => (i * 29 + (i >> 8) * 7 + seed) & 255);
const whole = async (it) => { const parts = []; for await (const p of it) parts.push(p); return new Uint8Array(Buffer.concat(parts)); };
const SECRET = "the quarterly receipt for a very private purchase";
const files = () => new Map([["receipts/2026-12.json", enc.encode(SECRET)], ["big.bin", { bytes: bytesOf(3 * SEGMENT + 1234, 3), type: "application/x-private" }], ["empty", new Uint8Array(0)], ["exact", bytesOf(SEGMENT, 9)]]);

async function published(me, a, key, extra = new Map()) {
  const sealed = await sealBucket(key, files()), bucket = bucketOf(me.prism, "private");
  sealed.set(KEY, await sealKey(key, (v) => Prism.sealPrivate(me, v)));
  for (const [k, v] of extra) sealed.set(k, v);
  const heads = new Map();
  await upload({ bucket, prism: me.prism, files: sealed, targets: [a], sign: (action, payload) => Prism.signAction(me, action, payload, { now: Date.now(), audience: AUD }), submit: async ({ head }) => { heads.set(bucket, head); return { seq: head.seq }; } });
  const s = openStorage({ sources: [{ name: "hub", resolve: async (b) => heads.get(b)?.version ?? null }, a] });
  const read = async (id, { start, end } = {}) => whole(await s.get(bucket, id, start === undefined ? {} : { start, end }));
  return { s, bucket, read, sealed };
}

test("files sealed on the device come back by name and by range; the key opens on the person's own session only", async () => {
  const me = await Prism.createPrism({ deviceClass: "browser" }), other = await Prism.createPrism({ deviceClass: "browser" }), a = memory("a"), key = privateKey();
  const { read, s, bucket } = await published(me, a, key);
  const again = await openKey(await read(KEY), (sealed) => Prism.openPrivate(me, sealed));
  assert.ok(same(again, key), "the bucket key comes back from its key file");
  await assert.rejects(async () => openKey(await read(KEY), (sealed) => Prism.openPrivate(other, sealed)), "another person's Prism ID cannot open the key");
  const p = await openPrivate(again, read);
  assert.deepEqual(p.names(), ["big.bin", "empty", "exact", "receipts/2026-12.json"]);
  assert.equal(new TextDecoder().decode(await p.get("receipts/2026-12.json")), SECRET);
  const big = bytesOf(3 * SEGMENT + 1234, 3);
  assert.ok(same(await p.get("big.bin"), big));
  assert.deepEqual(p.stat("big.bin"), { size: big.length, type: "application/x-private" });
  assert.equal((await p.get("empty")).length, 0);
  assert.ok(same(await p.get("exact"), bytesOf(SEGMENT, 9)));
  for (const [start, end] of [[0, 1], [SEGMENT - 1, SEGMENT + 1], [2 * SEGMENT + 5, 3 * SEGMENT + 1234], [big.length - 1, big.length], [70000, 70000]]) assert.ok(same(await p.get("big.bin", { start, end }), big.subarray(start, end)), `bytes ${start} to ${end}`);
  await assert.rejects(p.get("big.bin", { start: 0, end: big.length + 1 }), (e) => e.code === "private.range");
  assert.throws(() => p.stat("nope"), (e) => e.code === "private.name");
  assert.equal((await s.info(bucket)).count, 6, "four files, the index and the key");
});

test("a holder sees no name, no type and no content: only sizes and a count", async () => {
  const me = await Prism.createPrism({ deviceClass: "browser" }), a = memory("a"), key = privateKey();
  const { s, bucket } = await published(me, a, key);
  const all = Buffer.concat([...a.held.values()].map((b) => Buffer.from(b)));
  for (const plain of [SECRET, "receipts", "2026-12", "big.bin", "application/x-private"]) assert.equal(all.includes(Buffer.from(plain)), false, `"${plain}" is nowhere in what the store holds`);
  assert.equal(all.includes(Buffer.from(bytesOf(4096, 3).subarray(256, 512))), false, "nor a run of the big file's bytes");
  const l = await s.list(bucket, { max: 100 });
  for (const e of l.contents) assert.match(e.key, /^(index|key|[0-9a-f]{32})$/);
  const bigSize = sealedSize(await padTo(3 * SEGMENT + 1234));
  assert.ok(l.contents.some((e) => e.size === bigSize), "only a size's class is visible");
});

test("what a holder can do to sealed files is caught: altered, cut short, swapped between names, or opened with another key", async () => {
  const me = await Prism.createPrism({ deviceClass: "browser" }), a = memory("a"), key = privateKey();
  const { read, sealed } = await published(me, a, key);
  const ids = [...sealed.keys()].filter((k) => /^[0-9a-f]{32}$/.test(k));
  const p = await openPrivate(key, read);
  // the stored key of big.bin is the one whose stored size matches
  const bigSize = sealedSize(await padTo(3 * SEGMENT + 1234)), exactSize = sealedSize(await padTo(SEGMENT));
  const bigId = ids.find((id) => sealed.get(id).length === bigSize), exactId = ids.find((id) => sealed.get(id).length === exactSize);
  const tampered = (change) => async (id, r = {}) => { const b = Uint8Array.from(change(id) ?? sealed.get(id)); return r.start === undefined ? b : b.subarray(r.start, r.end); };
  const flip = (id) => { if (id !== bigId) return null; const b = Uint8Array.from(sealed.get(id)); b[20 + 65552 + 100] ^= 1; return b; };
  const altered = await openPrivate(key, tampered(flip));
  assert.ok(same(await altered.get("big.bin", { start: 0, end: 10 }), bytesOf(10, 3)), "an untouched segment still opens");
  await assert.rejects(altered.get("big.bin"), (e) => e.code === "private.sealed");
  const short = await openPrivate(key, tampered((id) => (id === bigId ? sealed.get(id).subarray(0, 20 + 2 * 65552) : null)));
  await assert.rejects(short.get("big.bin"), (e) => e.code === "private.sealed");
  const swapped = await openPrivate(key, tampered((id) => (id === exactId ? sealed.get(bigId).subarray(0, exactSize) : null)));
  await assert.rejects(swapped.get("exact"), (e) => e.code === "private.sealed");
  await assert.rejects(openPrivate(privateKey(), read), (e) => e.code === "private.sealed");
  await assert.rejects(openPrivate(key, tampered((id) => (id === INDEX ? sealed.get(bigId) : null))), (e) => e.code === "private.sealed");
  assert.ok(same(await p.get("exact"), bytesOf(SEGMENT, 9)), "the true bucket still reads");
});

test("the same file under the same name seals to the same bytes, so an update stores only what changed", async () => {
  const key = privateKey(), one = await sealBucket(key, files()), f2 = files(); f2.set("receipts/2026-12.json", enc.encode("changed"));
  const two = await sealBucket(key, f2);
  let equal = 0, differ = 0; for (const [id, b] of one) (two.has(id) && same(two.get(id), b) ? (equal += 1) : (differ += 1));
  assert.deepEqual({ equal, differ }, { equal: 3, differ: 2 }, "the changed file and the index differ; nothing else");
  const otherKey = await sealBucket(privateKey(), files());
  assert.equal([...otherKey.keys()].filter((k) => one.has(k) && k !== INDEX).length, 0, "another key gives other stored names");
  await assert.rejects(sealBucket(new Uint8Array(5), files()), (e) => e.code === "private.key");
});

test("a holder sees only each size's class: files of different sizes in one class store the same number of bytes", async () => {
  const key = privateKey();
  const sealed = await sealBucket(key, new Map([["a", bytesOf(1, 1)], ["b", bytesOf(4000, 2)], ["c", bytesOf(0, 3)], ["d", bytesOf(4097, 4)], ["e", bytesOf(4300, 5)]]));
  const sizes = [...sealed].filter(([k]) => k !== INDEX).map(([, b]) => b.length).sort((x, y) => x - y);
  assert.deepEqual(sizes, [sealedSize(4096), sealedSize(4096), sealedSize(4096), sealedSize(4352), sealedSize(4352)]);
  assert.equal(sealed.get(INDEX).length, sealedSize(4096), "the index is padded too");
  const p = await openPrivate(key, async (id, r = {}) => { const b = sealed.get(id); return b && (r.start === undefined ? b : b.subarray(r.start, r.end)); });
  for (const [name, n, seed] of [["a", 1, 1], ["b", 4000, 2], ["c", 0, 3], ["d", 4097, 4], ["e", 4300, 5]]) assert.ok(same(await p.get(name), bytesOf(n, seed)), `${name} reads back exactly, padding left out`);
  assert.ok(same(await p.get("e", { start: 4290, end: 4300 }), bytesOf(4300, 5).subarray(4290)), "a range at the end stops at the true size");
  await assert.rejects(p.get("e", { start: 0, end: 4301 }), (e) => e.code === "private.range", "padding is never readable");
});

test("a bucket sealed before padding (HPF1) still opens", async () => {
  const f = JSON.parse(readFileSync(new URL("./fixtures/kappa-private-hpf1.json", import.meta.url), "utf8"));
  const stored = new Map(Object.entries(f.files).map(([k, v]) => [k, new Uint8Array(Buffer.from(v, "base64"))]));
  const p = await openPrivate(new Uint8Array(Buffer.from(f.key, "hex")), async (id, r = {}) => { const b = stored.get(id); return b && (r.start === undefined ? b : b.subarray(r.start, r.end)); });
  assert.deepEqual(p.names(), ["big", "note.txt"]);
  assert.equal(new TextDecoder().decode(await p.get("note.txt")), "written before padding");
  assert.ok(same(await p.get("big", { start: 65530, end: 65545 }), new Uint8Array(70000).map((_, i) => i % 251).subarray(65530, 65545)));
});
