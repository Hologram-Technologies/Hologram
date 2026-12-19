// openStorage: a bucket read by name over several sources; only checked bytes come back; each failure has its code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ready, sha256HexSync } from "../hash.mjs";
import { putObject, writeBucket } from "../kappa-bucket.mjs";
import { PAYLOAD } from "../kappa-blocks.mjs";
import { heldSource } from "../kappa-sources.mjs";
import { openStorage, StorageError, FAILURES } from "../kappa-storage.mjs";
await ready;

const bytesOf = (n, seed) => new Uint8Array(n).map((_, i) => (i * 31 + seed + (i >> 9)) & 255);
const files = new Map([["a/one.bin", bytesOf(3 * PAYLOAD + 77, 1)], ["a/two.txt", bytesOf(500, 2)], ["b/three.bin", bytesOf(70000, 3)], ["empty", new Uint8Array(0)]]);
const blocks = new Map(), entries = new Map(), objectBlocks = new Map();
for (const [key, bytes] of files) { const o = putObject(bytes); entries.set(key, o.entry); objectBlocks.set(key, [...o.blocks.keys()]); for (const [c, b] of o.blocks) blocks.set(c, b); }
const made = writeBucket(entries), version = made.version;
for (const [c, b] of made.blocks) blocks.set(c, b);

const names = { name: "names", resolve: async (n) => (n === "ns/skills" ? version : null) };
const liar = { name: "liar", get: async (c) => new TextEncoder().encode("not " + c) };
const without = (name, hidden) => ({ name, get: async (c) => (hidden.has(c) ? null : blocks.get(c) ?? null) });
const whole = async (it) => { const parts = []; for await (const p of it) parts.push(p); return Buffer.concat(parts); };
const code = (c) => (e) => e instanceof StorageError && e.code === c && FAILURES.includes(c);

test("info, list and head read a bucket by name", async () => {
  const s = openStorage({ sources: [names, heldSource("held", blocks)] });
  assert.deepEqual(await s.info("ns/skills"), { id: "ns/skills", version, count: 4, size: [...files.values()].reduce((n, b) => n + b.length, 0), parent: null });
  const l = await s.list("ns/skills", { prefix: "a/" });
  assert.deepEqual(l.contents.map((c) => c.key), ["a/one.bin", "a/two.txt"]); assert.equal(l.version, version);
  assert.deepEqual((await s.list("ns/skills", { delimiter: "/" })).prefixes, ["a/", "b/"]);
  const h = await s.head("ns/skills", "a/two.txt");
  assert.equal(h.size, 500); assert.equal(h.sha256, sha256HexSync(files.get("a/two.txt"))); assert.equal(h.version, version);
});

test("get gives every object's exact bytes with a liar listed first, and the liar is struck", async () => {
  const s = openStorage({ sources: [names, liar, heldSource("held", blocks)], policy: { hedge: 5, order: ["liar"] } });
  for (const [key, bytes] of files) {
    const r = await s.get("ns/skills", key);
    assert.equal(r.end, bytes.length); assert.equal(r.entry.sha256, sha256HexSync(bytes));
    assert.deepEqual(new Uint8Array(await whole(r)), bytes);
  }
  assert.deepEqual(s.struck(), ["liar"]);
});

test("get reads a range, and in windows when the object is longer than one", async () => {
  const s = openStorage({ sources: [names, heldSource("held", blocks)], policy: { window: 1 } });
  const all = files.get("a/one.bin"), r = await s.get("ns/skills", "a/one.bin", { start: 100, end: 2 * PAYLOAD + 200 });
  const parts = []; for await (const p of r) parts.push(p);
  assert.equal(parts.length, 3);
  assert.deepEqual(new Uint8Array(Buffer.concat(parts)), all.subarray(100, 2 * PAYLOAD + 200));
  assert.equal((await whole(await s.get("ns/skills", "a/two.txt", { start: 490, end: 9999 }))).length, 10);
});

test("each failure has its code", async () => {
  const s = openStorage({ sources: [names, heldSource("held", blocks)] });
  await assert.rejects(s.info("ns/none"), code("BucketNotFound"));
  await assert.rejects(s.head("ns/skills", "a/none"), code("EntryNotFound"));
  await assert.rejects(s.get("ns/skills", "a/none"), code("EntryNotFound"));
  await assert.rejects(s.get("ns/skills", "a/two.txt", { start: 500 }), code("RangeNotSatisfiable"));
  await assert.rejects(s.get("ns/skills", "a/two.txt", { start: 9, end: 3 }), code("RangeNotSatisfiable"));
  await assert.rejects(s.put("ns/skills", "x", new Uint8Array(1)), code("WriteRefused"));
});

test("blocks no source gives are SourceUnavailable: before get returns, or from the iteration for a later window", async () => {
  const chain = objectBlocks.get("a/one.bin");
  const none = openStorage({ sources: [names, without("part", new Set(chain))], policy: { hedge: 5 } });
  await assert.rejects(none.get("ns/skills", "a/one.bin"), code("SourceUnavailable"));
  assert.equal((await whole(await none.get("ns/skills", "a/two.txt"))).length, 500);
  // Find a block that only the last window needs: hide each in turn until the first window still reads.
  let late = null;
  for (const c of chain) {
    const s = openStorage({ sources: [names, without("part", new Set([c]))], policy: { hedge: 5, window: 1 } });
    const r = await s.get("ns/skills", "a/one.bin").catch(() => null);
    if (r) { late = r; break; }
  }
  assert.ok(late, "some block is needed only after the first window");
  await assert.rejects(whole(late), code("SourceUnavailable"));
  await assert.rejects(openStorage({ sources: [names] }).info("ns/skills"), code("SourceUnavailable"));
});

test("resolvers are asked in order; one that fails leaves an unknown name unknown, not absent", async () => {
  const down = { name: "down", resolve: async () => { throw new Error("down"); } };
  const s = openStorage({ sources: [down, names, heldSource("held", blocks)] });
  assert.equal((await s.info("ns/skills")).version, version);
  await assert.rejects(s.info("ns/none"), code("SourceUnavailable"));
  const first = { name: "first", resolve: async () => "bafyr4i" + "a".repeat(52) };
  await assert.rejects(openStorage({ sources: [first, names, heldSource("held", blocks)], policy: { hedge: 5 } }).info("ns/skills"), code("SourceUnavailable"));
});
