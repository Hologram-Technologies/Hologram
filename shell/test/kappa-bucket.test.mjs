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
