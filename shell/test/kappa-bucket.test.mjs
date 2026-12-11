import { test } from "node:test";
import assert from "node:assert/strict";
import { ready, sha256HexSync } from "../hash.mjs";
import { PAYLOAD } from "../kappa-blocks.mjs";
import { putObject, writeBucket, readBucket, edit, planSync, list, readObject } from "../kappa-bucket.mjs";
import { openGateway } from "../kappa-gateway.mjs";

await ready;
const bytesOf = (n, s = 1) => { const b = new Uint8Array(n); for (let i = 0; i < n; i += 1) b[i] = (Math.imul(i + s, 2654435761) >>> 24) & 255; return b; };
const text = (s) => new TextEncoder().encode(s);

function store() { const blocks = new Map(); return { blocks, add: (m) => { for (const [c, b] of m) blocks.set(c, b); }, get: async (c) => blocks.get(c) ?? null }; }

test("buckets: put, copy, move, delete in one batch, versions with parents, and a sync plan", async () => {
  const s = store(), a = putObject(bytesOf(PAYLOAD * 3 + 1)), b = putObject(text("hello"), { type: "text/plain" });
  s.add(a.blocks); s.add(b.blocks);
  const v1 = writeBucket(edit(new Map(), [{ put: "models/a.bin", entry: a.entry }, { put: "README.md", entry: b.entry }])); s.add(v1.blocks);
  const r1 = await readBucket(v1.version, s.get);
  assert.equal(r1.count, 2); assert.equal(r1.size, PAYLOAD * 3 + 6); assert.equal(r1.parent, null);
  assert.deepEqual(await readObject(r1.entries.get("models/a.bin"), s.get), bytesOf(PAYLOAD * 3 + 1));
  const before = s.blocks.size;
  const v2 = writeBucket(edit(r1.entries, [{ copy: "models/a.bin", to: "backup/a.bin" }, { move: "README.md", to: "docs/README.md" }, { delete: "models/a.bin" }]), v1.version); s.add(v2.blocks);
  const r2 = await readBucket(v2.version, s.get);
  assert.deepEqual([...r2.entries.keys()].sort(), ["backup/a.bin", "docs/README.md"]);
  assert.equal(r2.parent, v1.version);
  assert.ok(s.blocks.size - before <= 3, "copy and move store no object bytes again");
  assert.throws(() => edit(r1.entries, [{ delete: "nope" }]), { code: "bucket.missing" });
  assert.deepEqual(r1.entries, (await readBucket(v1.version, s.get)).entries, "a failed batch changes nothing");
  const local = new Map([["a.bin", { size: PAYLOAD * 3 + 1, sha256: a.entry.sha256 }], ["new.txt", { size: 3, sha256: sha256HexSync(text("new")) }]]);
  assert.deepEqual(planSync(local, r2.entries, { prefix: "backup/", deleting: true }), { upload: ["backup/new.txt"], delete: [], skip: ["backup/a.bin"] });
  assert.deepEqual(planSync(new Map(), r2.entries, { prefix: "docs/", deleting: true }).delete, ["docs/README.md"]);
});

test("buckets: listing by prefix and delimiter, in pages", () => {
  const e = { list: "x", size: 1, sha256: "0".repeat(64) }, entries = new Map(["a/1", "a/2", "a/b/3", "c", "d/4"].map((k) => [k, e]));
  assert.deepEqual(list(entries, { delimiter: "/" }).prefixes, ["a/", "d/"]);
  assert.deepEqual(list(entries, { prefix: "a/", delimiter: "/" }).contents.map((c) => c.key), ["a/1", "a/2"]);
  const p1 = list(entries, { max: 2 }); assert.equal(p1.truncated, true);
  const p2 = list(entries, { max: 10, after: p1.next }); assert.deepEqual(p2.contents.map((c) => c.key), ["a/b/3", "c", "d/4"]);
});

test("gateway: S3 list, get, range, head, conditional and errors; OCI manifests and blobs by tag and digest", async () => {
  const s = store(), big = bytesOf(PAYLOAD * 70 + 123), o = putObject(big, { type: "application/octet-stream" });
  const layer = text("layer bytes"), config = text('{"architecture":"amd64","os":"linux"}');
  const L = putObject(layer), C = putObject(config);
  const manifest = text(JSON.stringify({ schemaVersion: 2, mediaType: "application/vnd.oci.image.manifest.v1+json", config: { mediaType: "application/vnd.oci.image.config.v1+json", digest: `sha256:${C.entry.sha256}`, size: config.length }, layers: [{ mediaType: "application/vnd.oci.image.layer.v1.tar", digest: `sha256:${L.entry.sha256}`, size: layer.length }] }));
  const M = putObject(manifest);
  const index = putObject(text(JSON.stringify({ schemaVersion: 2, manifests: [{ mediaType: "application/vnd.oci.image.manifest.v1+json", digest: `sha256:${M.entry.sha256}`, size: manifest.length, annotations: { "org.opencontainers.image.ref.name": "v1" } }] })));
  for (const x of [o, L, C, M, index]) s.add(x.blocks);
  const v = writeBucket(new Map([["weights/model.bin", o.entry], ["index.json", index.entry], [`blobs/sha256/${L.entry.sha256}`, L.entry], [`blobs/sha256/${C.entry.sha256}`, C.entry], [`blobs/sha256/${M.entry.sha256}`, M.entry]])); s.add(v.blocks);
  const g = await openGateway({ bucketOf: async (n) => (n === "demo" ? v.version : null), get: s.get });
  const at = (p, h = {}) => fetch(`http://127.0.0.1:${g.port}${p}`, { headers: h });
  try {
    const listing = await (await at("/demo?list-type=2&delimiter=/")).text();
    assert.match(listing, /<CommonPrefixes><Prefix>weights\/<\/Prefix>/); assert.match(listing, /<Key>index.json<\/Key>/);
    const got = await at("/demo/weights/model.bin");
    assert.equal(got.status, 200); assert.equal(got.headers.get("etag"), `"${o.entry.sha256}"`);
    assert.equal(got.headers.get("x-amz-checksum-sha256"), Buffer.from(o.entry.sha256, "hex").toString("base64"));
    assert.deepEqual(new Uint8Array(await got.arrayBuffer()), big);
    const part = await at("/demo/weights/model.bin", { range: `bytes=${PAYLOAD - 5}-${PAYLOAD * 2 + 9}` });
    assert.equal(part.status, 206); assert.equal(part.headers.get("content-range"), `bytes ${PAYLOAD - 5}-${PAYLOAD * 2 + 9}/${big.length}`);
    assert.deepEqual(new Uint8Array(await part.arrayBuffer()), big.subarray(PAYLOAD - 5, PAYLOAD * 2 + 10));
    assert.deepEqual(new Uint8Array(await (await at("/demo/weights/model.bin", { range: "bytes=-7" })).arrayBuffer()), big.subarray(big.length - 7));
    assert.equal((await at("/demo/weights/model.bin", { range: `bytes=${big.length}-` })).status, 416);
    assert.equal((await at("/demo/weights/model.bin", { "if-none-match": `"${o.entry.sha256}"` })).status, 304);
    const head = await fetch(`http://127.0.0.1:${g.port}/demo/weights/model.bin`, { method: "HEAD" });
    assert.equal(head.headers.get("content-length"), String(big.length));
    assert.match(await (await at("/demo/nope")).text(), /NoSuchKey/); assert.match(await (await at("/other/x")).text(), /NoSuchBucket/);
    assert.equal((await fetch(`http://127.0.0.1:${g.port}/demo/x`, { method: "PUT", body: "x" })).status, 501);
    assert.equal((await at("/v2/")).headers.get("docker-distribution-api-version"), "registry/2.0");
    const man = await at("/v2/demo/manifests/v1");
    assert.equal(man.headers.get("docker-content-digest"), `sha256:${M.entry.sha256}`);
    assert.equal(man.headers.get("content-type"), "application/vnd.oci.image.manifest.v1+json");
    assert.deepEqual(new Uint8Array(await man.arrayBuffer()), manifest);
    assert.deepEqual(new Uint8Array(await (await at(`/v2/demo/blobs/sha256:${L.entry.sha256}`)).arrayBuffer()), layer);
    assert.deepEqual(await (await at("/v2/demo/tags/list")).json(), { name: "demo", tags: ["v1"] });
    assert.equal((await at(`/v2/demo/blobs/sha256:${"0".repeat(64)}`)).status, 404);
    // A tampered block is never served as the object's bytes.
    const victim = [...o.blocks.keys()][10], t = Uint8Array.from(s.blocks.get(victim)); t[20] ^= 1; s.blocks.set(victim, t);
    const bad = await at("/demo/weights/model.bin").then(async (r) => { try { const b = new Uint8Array(await r.arrayBuffer()); return b.length === big.length ? "served" : "cut"; } catch { return "cut"; } }).catch(() => "cut");
    assert.equal(bad, "cut");
  } finally { await g.close(); }
});

// ---- The key-range tree: canonical shape, path-local edits, lazy reads, checks.
const { editBucket, openBucket, compareKeys, buildBucket } = await import("../kappa-bucket.mjs");
const fake = (i) => ({ list: "bafyr4iaxm3f6uychblfqwbapii4r5trrjm6upv26k7a3fcdylb2hlyhyhy", size: i, sha256: (i.toString(16).padStart(8, "0")).repeat(8) });
let seed = 7; const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed % n; };
const keyOf = (i) => `d${i % 37}/s${(i * 7919) % 211}/f${i}.bin`;

test("tree: any order of edits gives the same version as writing the final entries at once", async () => {
  const s = store(), m = new Map(); for (let i = 0; i < 30000; i += 1) m.set(keyOf(i), fake(i));
  const v0 = writeBucket(m); s.add(v0.blocks);
  const root = await openBucket(v0.version, s.get);
  assert.ok((await s.get(root.root)) && root.count === 30000);
  let v = v0.version; const want = new Map(m);
  for (let round = 0; round < 25; round += 1) {
    const ops = [];
    for (let j = 0; j < 1 + rnd(40); j += 1) {
      const r = rnd(10), keys = [...want.keys()];
      if (r < 4) { const k = `n/${rnd(100000)}/${round}`; ops.push({ put: k, entry: fake(rnd(1000)) }); want.set(k, ops.at(-1).entry); }
      else if (r < 7 && keys.length) { const k = keys[rnd(keys.length)]; if (want.has(k)) { ops.push({ delete: k }); want.delete(k); } }
      else if (keys.length) { const k = keys[rnd(keys.length)], to = `${k}.copy${round}`; if (want.has(k)) { ops.push({ copy: k, to }); want.set(to, want.get(k)); } }
    }
    const e = await editBucket(v, ops, s.get); s.add(e.blocks); v = e.version;
    assert.equal(v === writeBucket(want, null).version, false, "a version names its parent");
    const fresh = writeBucket(want, null), mine = await openBucket(v, s.get);
    const freshRoot = (await openBucket(fresh.version, async (c) => fresh.blocks.get(c))).root;
    assert.equal(mine.root, freshRoot, `round ${round}: the tree after edits is the tree built from scratch`);
    assert.equal(mine.count, want.size);
  }
  // Deleting everything gives the empty bucket's tree.
  const all = [...want.keys()].map((k) => ({ delete: k }));
  const empty = await editBucket(v, all, s.get); s.add(empty.blocks);
  assert.equal((await openBucket(empty.version, s.get)).root, (await openBucket(writeBucket(new Map()).version, async (c) => writeBucket(new Map()).blocks.get(c))).root);
});

test("tree: lookups and S3 listings read only what they need and match a plain sorted listing", async () => {
  const s = store(), m = new Map(); for (let i = 0; i < 50000; i += 1) m.set(keyOf(i), fake(i));
  const v = writeBucket(m); s.add(v.blocks);
  let reads = 0; const counted = async (c) => { reads += 1; return s.blocks.get(c) ?? null; };
  const b = await openBucket(v.version, counted);
  reads = 0; assert.deepEqual(await b.lookup(keyOf(4321)), fake(4321)); assert.equal(await b.lookup("nope"), null);
  assert.ok(reads <= 2 * 3 + 16 * 3, `a lookup reads one path (plus prefetch): ${reads}`);
  for (const opts of [{ prefix: "d3/", delimiter: "/" }, { prefix: "d3/s5", max: 7 }, { delimiter: "/" }, { prefix: "d1", delimiter: "/", max: 3 }, { prefix: "zz" }, { max: 5, after: keyOf(10) }]) {
    // Page through and compare with the Map listing, page by page.
    let after = opts.after ?? "", pages = 0; const got = [], want = [];
    for (;;) { const p = await b.list({ ...opts, after }); got.push(...p.contents.map((c) => c.key), ...p.prefixes); pages += 1; if (!p.truncated || pages > 400) break; after = p.next; }
    after = opts.after ?? ""; pages = 0;
    for (;;) { const p = list(m, { ...opts, after }); want.push(...p.contents.map((c) => c.key), ...p.prefixes); pages += 1; if (!p.truncated || pages > 400) break; after = p.next; }
    assert.deepEqual(got.sort(), [...new Set(want)].sort(), JSON.stringify(opts));
  }
  reads = 0; const top = await b.list({ delimiter: "/" });
  assert.equal(top.prefixes.length, 37); assert.ok(reads < 200, `a top-level listing jumps over each prefix: ${reads} node reads for 50,000 keys`);
});

test("tree: an edit writes only the nodes on its path; keys order by UTF-8 bytes; big keys; a lie is refused", async () => {
  const s = store(), m = new Map(); for (let i = 0; i < 50000; i += 1) m.set(keyOf(i), fake(i));
  const v = writeBucket(m); s.add(v.blocks);
  const e = await editBucket(v.version, [{ put: "d5/new.bin", entry: fake(1) }], s.get);
  assert.ok(e.blocks.size <= 8, `one put writes ${e.blocks.size} blocks of ${v.blocks.size}`);
  const keys = ["a", "￿", "\u{1f600}", "b", "", "é"], u = writeBucket(new Map(keys.map((k, i) => [k, fake(i)]))), us = new Map(u.blocks);
  const listed = (await (await openBucket(u.version, async (c) => us.get(c))).list({})).contents.map((c) => c.key);
  assert.deepEqual(listed, [...keys].sort((x, y) => Buffer.compare(Buffer.from(x), Buffer.from(y))));
  assert.ok(keys.every((x) => keys.every((y) => Math.sign(compareKeys(x, y)) === Math.sign(Buffer.compare(Buffer.from(x), Buffer.from(y))))));
  const long = new Map(); for (let i = 0; i < 2000; i += 1) long.set(`${"k".repeat(1000)}${String(i).padStart(5, "0")}`.slice(-1024), fake(i));
  const L = writeBucket(long); assert.ok([...L.blocks.values()].every((b) => b.length <= 262144), "no node passes a block's size");
  const lb = await openBucket(L.version, async (c) => L.blocks.get(c)); let n = 0; for await (const _ of lb.entries()) n += 1; assert.equal(n, 2000);
  // A node changed in storage, or a parent that lies about its child, is refused.
  const b = await openBucket(v.version, s.get), leaf = [...v.blocks.keys()][3];
  const bad = new Map(s.blocks); const t = Uint8Array.from(bad.get(leaf)); t[t.length - 2] ^= 1; bad.set(leaf, t);
  await assert.rejects((async () => { const x = await openBucket(v.version, async (c) => bad.get(c)); for await (const _ of x.entries()); })(), (er) => er.code === "bucket.kappa");
  assert.ok(b.count === 50000);
  // Streaming build: the same version from an async iterable, in order.
  const sorted = [...m].sort((x, y) => compareKeys(x[0], y[0])); const sb = new Map();
  const built = await buildBucket((async function* () { yield* sorted; })(), (c, x) => sb.set(c, x));
  assert.equal(built.version, v.version);
});

// The property readers rely on: the same entries give the same version root, whatever order they were inserted in.
// Run with KAPPA_BIG=1 to do it with a million keys inserted in random order (about a minute and 1.5 GB).
async function insertedInOrder(keys, batch, pick) {
  let blocks = new Map(), v = writeBucket(new Map());
  for (const [c, b] of v.blocks) blocks.set(c, b);
  let version = v.version;
  for (let at = 0; at < keys.length;) {
    const n = Math.min(keys.length - at, pick(batch)), ops = keys.slice(at, at + n).map((k) => ({ put: k, entry: fake(k.length) })); at += n;
    const e = await editBucket(version, ops, async (c) => blocks.get(c) ?? null);
    version = e.version; for (const [c, b] of e.blocks) blocks.set(c, b);
    // Keep only what the newest version reaches, so memory stays one tree.
    if (blocks.size > 4 * (e.blocks.size + 64)) {
      const kept = new Map(), walk = (c) => { const x = blocks.get(c); if (!x || kept.has(c)) return; kept.set(c, x); const d = decode(x); if (d.root) walk(d.root.cid); else if (d.level) for (const [, ch] of d.items) walk(ch.node.cid); };
      walk(version); blocks = kept;
    }
  }
  return (await openBucket(version, async (c) => blocks.get(c) ?? null)).root;
}
const { decode } = await import("../kappa-blocks.mjs");
const shuffled = (keys, s) => { const a = [...keys]; let x = s; for (let i = a.length - 1; i > 0; i -= 1) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; const j = x % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rootOf = async (keys) => { const w = writeBucket(new Map(keys.map((k) => [k, fake(k.length)]))); return (await openBucket(w.version, async (c) => w.blocks.get(c))).root; };

test("tree: the same entries inserted in two different orders give the same root", async () => {
  const keys = Array.from({ length: 20000 }, (_, i) => keyOf(i)), want = await rootOf(keys);
  const forward = await insertedInOrder([...keys].sort(compareKeys), 3000, (b) => b);
  const random = await insertedInOrder(shuffled(keys, 99), 400, (b) => 1 + rnd(b));
  const backward = await insertedInOrder([...keys].sort(compareKeys).reverse(), 1, () => 997);
  assert.equal(forward, want); assert.equal(random, want); assert.equal(backward, want);
});

test("tree: a million keys inserted in random order give the root of the same keys built at once", { skip: process.env.KAPPA_BIG ? false : "set KAPPA_BIG=1 (about a minute, 1.5 GB)" }, async () => {
  const keys = Array.from({ length: 1000000 }, (_, i) => `models/m${String(i % 997).padStart(3, "0")}/shard-${String(i).padStart(7, "0")}.safetensors`);
  const want = await rootOf(keys);
  assert.equal(await insertedInOrder(shuffled(keys, 12345), 100000, (b) => b), want);
});
