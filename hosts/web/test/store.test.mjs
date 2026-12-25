// The durable store: its labels, layout and manifests are the kappa-registry's; nothing read from it is trusted.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { CHUNK, MANIFEST_TYPE, afresh, blobPath, labelOf, memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder();
const fresh = () => { const map = new Map(); return { map, store: openStore(memoryBacking(map), kernels) }; };

test("a κ-label is blake3 and 64 lowercase hex digits, and a blob lives where a kappa-registry would put it", () => {
  // BLAKE3's own test vector for the empty input.
  assert.equal(labelOf(new Uint8Array()), "blake3:af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262");
  const label = labelOf(enc.encode("hello from kappa"));
  assert.match(label, /^blake3:[0-9a-f]{64}$/);
  assert.ok(label.length >= 45 && label.length <= 135, "within the registry's label bounds");
  const hex = label.slice(7);
  // kappa-core's blob_path_for: {root}/{algo}/{hex[0..2]}/{hex[2..4]}/{hex}
  assert.equal(blobPath(label), `blobs/blake3/${hex.slice(0, 2)}/${hex.slice(2, 4)}/${hex}`);
  for (const bad of ["sha256:" + "a".repeat(64), "blake3:" + "A".repeat(64), "blake3:" + "a".repeat(63), "blake3:../../etc", ""]) assert.throws(() => blobPath(bad), { code: "store.label" });
});

test("a blob comes back only while its bytes still hash to its label", async () => {
  const { map, store } = fresh();
  const bytes = enc.encode("kept by content");
  const { label, stored } = await store.putBlob(bytes);
  assert.equal(stored, true);
  assert.equal((await store.putBlob(bytes)).stored, false, "the same content is stored once");
  assert.deepEqual(await store.getBlob(label), bytes);
  assert.equal(await store.getBlob(labelOf(enc.encode("never stored"))), null);
  // Someone edits the browser's storage.
  map.set(blobPath(label), enc.encode("kept by c0ntent"));
  await assert.rejects(store.getBlob(label), { code: "store.corrupt" });
  assert.deepEqual(map.get(blobPath(labelOf(enc.encode("kept by c0ntent")))), enc.encode("kept by c0ntent"), "the bad bytes are kept under their own κ, so damage loses nothing (KN-53)");
  await assert.rejects(store.getBlob(label), { code: "store.corrupt" }, "the damaged place is refused each time, never returned, and never deleted");
});

test("planted: a damaged blob heals when the right bytes are put again, and the damage stays under its own κ", async () => {
  const map = new Map();
  const keeps = memoryBacking(map);
  let full = false;
  // A backing that is full for one put.
  const store = openStore({ ...keeps, put: async (path, bytes) => { if (full) { full = false; throw Object.assign(new Error("full"), { code: "store.backing" }); } await keeps.put(path, bytes); } }, kernels);
  const bytes = enc.encode("a cached file");
  const { label } = await store.putBlob(bytes);
  map.set(blobPath(label), enc.encode("a cached fi1e"));
  await assert.rejects(store.getBlob(label), { code: "store.corrupt" });
  full = true;
  await assert.rejects(store.putBlob(bytes), { message: "full" }, "a put that fails");
  assert.equal((await store.putBlob(bytes)).stored, true, "leaves the damage remembered: fetched again, the right bytes are written");
  assert.deepEqual(await store.getBlob(label), bytes, "and the next read is good");
  assert.deepEqual(map.get(blobPath(labelOf(enc.encode("a cached fi1e")))), enc.encode("a cached fi1e"), "the damage is still kept");
});

test("planted: damage the store cannot copy is not let go of", async () => {
  const map = new Map();
  const keeps = memoryBacking(map);
  const bad = enc.encode("a cached fi1e");
  // A backing that accepts a copy and keeps nothing of it.
  const forgets = { ...keeps, put: async (path, bytes) => { if (path !== blobPath(labelOf(bad))) await keeps.put(path, bytes); } };
  const store = openStore(forgets, kernels);
  const { label } = await store.putBlob(enc.encode("a cached file"));
  map.set(blobPath(label), bad);
  await assert.rejects(store.getBlob(label), { code: "store.corrupt" });
  assert.deepEqual(map.get(blobPath(label)), bad, "a copy not read back leaves the damage where it was");
});

test("a large object is chunks and an OCI manifest; empty and repeated chunks are stored once", async () => {
  const { map, store } = fresh();
  const object = new Uint8Array(CHUNK * 40 + 1000); // 40 chunks and a short tail, almost all empty
  object.set(enc.encode("page three"), CHUNK * 3 + 17);
  object.set(enc.encode("page nine"), CHUNK * 9);
  object.set(enc.encode("page nine"), CHUNK * 20); // the same content as chunk 9
  object.set(enc.encode("tail"), CHUNK * 40 + 500);
  const put = await store.putObject(object, { artifactType: "application/vnd.holospace.test.v1", config: { note: "a test" } });
  assert.equal(put.chunks, 41);
  assert.equal(put.stored, 4, "one empty chunk, chunk three, chunk nine (once), and the tail");
  const manifest = JSON.parse(dec.decode(await store.getBlob(put.manifest)));
  assert.deepEqual([manifest.schemaVersion, manifest.mediaType, manifest.artifactType], [2, MANIFEST_TYPE, "application/vnd.holospace.test.v1"]);
  assert.equal(manifest.layers.length, 41);
  assert.ok(manifest.layers.every((layer) => /^blake3:[0-9a-f]{64}$/.test(layer.digest) && Number.isInteger(layer.size)));
  assert.equal(manifest.layers[9].digest, manifest.layers[20].digest);
  assert.equal(new Set(manifest.layers.map((layer) => layer.digest)).size, 4);

  const back = await store.getObject(put.manifest);
  assert.deepEqual(back.config, { note: "a test" });
  assert.equal(createHash("sha256").update(back.bytes).digest("hex"), createHash("sha256").update(object).digest("hex"));

  // A second version that differs in one chunk stores one chunk more, plus its manifest and nothing else.
  const blobsBefore = [...map.keys()].filter((key) => key.startsWith("blobs/")).length;
  object.set(enc.encode("changed"), CHUNK * 30);
  const again = await store.putObject(object, { artifactType: "application/vnd.holospace.test.v1", config: { note: "a test" } });
  assert.equal(again.stored, 1);
  assert.notEqual(again.manifest, put.manifest);
  assert.equal([...map.keys()].filter((key) => key.startsWith("blobs/")).length, blobsBefore + 2);
});

test("an object with a damaged or missing chunk is refused whole", async () => {
  const { map, store } = fresh();
  const object = new Uint8Array(CHUNK * 3);
  object.set(enc.encode("first"), 0);
  object.set(enc.encode("third"), CHUNK * 2);
  const put = await store.putObject(object, { artifactType: "application/vnd.holospace.test.v1" });
  const manifest = JSON.parse(dec.decode(await store.getBlob(put.manifest)));
  const third = blobPath(manifest.layers[2].digest);
  const good = map.get(third);
  const damaged = good.slice(); damaged[1] ^= 1; map.set(third, damaged);
  await assert.rejects(store.getObject(put.manifest), { code: "store.corrupt" });
  await assert.rejects(store.getObject(put.manifest), { code: "store.corrupt" }, "the damaged chunk is refused again, never deleted, so nothing wrong is returned");
  map.set(third, good);
  assert.ok(await store.getObject(put.manifest));
  // A manifest that is not one.
  const { label } = await store.putBlob(enc.encode("not json"));
  await assert.rejects(store.getObject(label), { code: "store.manifest" });
  await assert.rejects(store.getObject(labelOf(enc.encode("absent"))), { code: "store.missing" }, "an object asked for is named somewhere: one not held is refused, never taken for none");
});

test("a tag points at a manifest and can be set conditionally", async () => {
  const { store } = fresh();
  const a = (await store.putObject(enc.encode("a"), { artifactType: "application/vnd.holospace.test.v1" })).manifest;
  const b = (await store.putObject(enc.encode("b"), { artifactType: "application/vnd.holospace.test.v1" })).manifest;
  assert.equal(await store.getTag("holospace/abc", "state"), null);
  await store.setTag("holospace/abc", "state", a, { expect: null });
  await assert.rejects(store.setTag("holospace/abc", "state", b, { expect: null }), { code: "store.conflict" });
  await store.setTag("holospace/abc", "state", b, { expect: a });
  assert.equal(await store.getTag("holospace/abc", "state"), b);
  await assert.rejects(store.setTag("Holospace/ABC", "state", a), { code: "store.tag" });
  await assert.rejects(store.setTag("holospace/abc", "state", "sha256:" + "0".repeat(64)), { code: "store.label" });
  await store.deleteTag("holospace/abc", "state");
  assert.equal(await store.getTag("holospace/abc", "state"), null);
});

// KN-53: a saved thing that cannot be read is failed now, damaged, or not supported here, by the storage rules.
// A backing whose read of one path fails once, with `code`, then reads as before.
const failsOnce = (map, path, code) => {
  const backing = memoryBacking(map);
  let once = true;
  return { ...backing, get: async (at) => { if (once && at === path) { once = false; throw Object.assign(new Error("not now"), { code }); } return backing.get(at); } };
};

test("planted: a tag read that fails now writes nothing, and the good version stands and is read again", async () => {
  const map = new Map();
  const good = openStore(memoryBacking(map), kernels);
  const a = (await good.putObject(enc.encode("a"), { artifactType: "application/vnd.holospace.test.v1" })).manifest;
  await good.setTag("holospace/abc", "state", a);
  const store = openStore(failsOnce(map, "tags/holospace/abc/state", "store.busy"), kernels);
  const error = await store.getTag("holospace/abc", "state").catch((e) => e);
  assert.equal(error.code, "store.busy");
  await assert.rejects(afresh(store, "holospace/abc", "state", error, a), { code: "store.busy" }, "failed now is no new start");
  // A save that follows does not stand on the failed read.
  await assert.rejects(store.setTag("holospace/abc", "state", a, { expect: null }), { code: "store.conflict" });
  assert.deepEqual(await store.tagsOf("aside/holospace/abc"), [], "nothing was kept aside, since nothing was damaged");
  assert.equal(await store.getTag("holospace/abc", "state"), a, "the good version stands, and is read again");
});

test("planted: a tag whose bytes are not a label is refused, then kept aside, read back, and only then taken away; a second damage keeps its own", async () => {
  const { map, store } = fresh();
  map.set("tags/holospace/abc/state", enc.encode("not a label"));
  const error = await store.getTag("holospace/abc", "state").catch((e) => e);
  assert.equal(error.code, "store.unlabelled", "damage is refused, never answered as absent");
  assert.equal(await afresh(store, "holospace/abc", "state", error), "Your earlier work could not be read. It is kept aside, and you are starting fresh.");
  const first = labelOf(enc.encode("not a label"));
  assert.equal(await store.getTag("aside/holospace/abc", first.slice(7)), first);
  assert.deepEqual(await store.getBlob(first), enc.encode("not a label"), "the damaged bytes are kept as they were");
  assert.equal(map.has("tags/holospace/abc/state"), false, "the old name is taken away once its aside is read back");
  map.set("tags/holospace/abc/state", enc.encode("damaged again"));
  await afresh(store, "holospace/abc", "state", await store.getTag("holospace/abc", "state").catch((e) => e));
  assert.equal((await store.tagsOf("aside/holospace/abc")).length, 2, "the second damage did not take the first one's place");
  // An empty first start still works.
  const b = (await store.putObject(enc.encode("b"), { artifactType: "application/vnd.holospace.test.v1" })).manifest;
  await store.setTag("holospace/abc", "state", b, { expect: null });
  assert.equal(await store.getTag("holospace/abc", "state"), b);
});

test("planted: a tab that only reads keeps nothing aside, writes nothing and removes nothing", async () => {
  const map = new Map();
  map.set("tags/holospace/abc/state", enc.encode("half a ta"));
  const reader = openStore(memoryBacking(map), kernels, { discards: () => false });
  const before = new Map(map);
  const error = await reader.getTag("holospace/abc", "state").catch((e) => e);
  await assert.rejects(afresh(reader, "holospace/abc", "state", error), { code: "store.reading" });
  const put = await openStore(memoryBacking(map), kernels).putObject(enc.encode("x"), { artifactType: "application/vnd.holospace.test.v1" });
  for (const key of map.keys()) if (!before.has(key)) map.delete(key);
  map.set(blobPath(put.manifest), enc.encode("not that manifest"));
  await assert.rejects(reader.getObject(put.manifest), { code: "store.corrupt" });
  assert.deepEqual(new Map(map), new Map([...before, [blobPath(put.manifest), enc.encode("not that manifest")]]), "the reading tab changed nothing");
});

test("planted: a damaged object is kept aside with its damaged bytes' own κ; a missing one keeps its name; an unknown code is failed now", async () => {
  const { map, store } = fresh();
  const put = await store.putObject(enc.encode("the person's work"), { artifactType: "application/vnd.holospace.test.v1" });
  await store.setTag("holospace/abc", "state", put.manifest);
  map.set(blobPath(put.manifest), enc.encode("not that manifest"));
  const damaged = await store.getObject(put.manifest).catch((e) => e);
  assert.equal(await afresh(store, "holospace/abc", "state", damaged, put.manifest), "Your earlier work could not be read. It is kept aside, and you are starting fresh.");
  assert.equal(await store.getTag("aside/holospace/abc", put.manifest.slice(7)), put.manifest);
  const bad = labelOf(enc.encode("not that manifest"));
  assert.equal(await store.getTag("aside/holospace/abc", bad.slice(7)), bad, "the aside finds the damaged bytes too");
  assert.deepEqual(await store.getBlob(bad), enc.encode("not that manifest"));
  const gone = labelOf(enc.encode("held elsewhere"));
  await store.setTag("holospace/abc", "state", gone);
  const missing = await store.getObject(gone).catch((e) => e);
  assert.equal(missing.code, "store.missing", "a named object not in the store is refused, never taken for none");
  assert.equal(await afresh(store, "holospace/abc", "state", missing, gone), "Your earlier work could not be found here. Its name is kept.");
  assert.equal(await store.getTag("aside/holospace/abc", gone.slice(7)), gone, "the name is kept, so the work is found again if its bytes come back");
  assert.equal(await store.getTag("holospace/abc", "state"), null);
  const unknown = Object.assign(new Error("?"), { code: "store.something-new" });
  await assert.rejects(afresh(store, "holospace/abc", "state", unknown, put.manifest), { code: "store.something-new" });
  await assert.rejects(afresh(store, "holospace/abc", "state", new Error("no code"), put.manifest), { message: "no code" });
  assert.equal((await store.tagsOf("aside/holospace/abc")).length, 3, "an unknown code kept nothing aside");
});

test("planted: with nothing to keep, or a copy that does not read back whole, no new start is made", async () => {
  const { store } = fresh();
  const nameless = Object.assign(new Error("damaged, but nothing named"), { code: "store.corrupt" });
  await assert.rejects(afresh(store, "holospace/abc", "state", nameless), { message: "damaged, but nothing named" }, "nothing kept is failed now");
  const map = new Map();
  const keeps = memoryBacking(map);
  const bad = enc.encode("damaged bytes");
  // A backing that accepts the copy and keeps nothing of it.
  const forgets = { ...keeps, put: async (path, bytes) => { if (path !== blobPath(labelOf(bad))) await keeps.put(path, bytes); } };
  const leaky = openStore(forgets, kernels);
  const held = labelOf(enc.encode("a name"));
  const error = Object.assign(new Error("damaged"), { code: "store.corrupt", found: [labelOf(bad)], bytes: bad });
  await assert.rejects(afresh(leaky, "holospace/abc", "state", error, held), { message: "damaged" }, "a copy not read back whole is failed now");
});

test("planted: two reads of one damaged place at once, with the right bytes put between them, leave the right bytes", async () => {
  const map = new Map();
  const keeps = memoryBacking(map);
  const right = enc.encode("a cached file");
  const bad = enc.encode("a cached fi1e");
  let release;
  const later = new Promise((resolve) => { release = resolve; });
  let reads = 0;
  // The second read of the copy waits, so the second read of the damage is still keeping it while the first is done.
  const slow = { ...keeps, get: async (path) => { if (path === blobPath(labelOf(bad)) && reads++ === 1) await later; return keeps.get(path); } };
  const store = openStore(slow, kernels);
  const { label } = await store.putBlob(right);
  map.set(blobPath(label), bad);
  const first = store.getBlob(label).catch((error) => error.code);
  const second = store.getBlob(label).catch((error) => error.code);
  assert.equal(await first, "store.corrupt");
  assert.equal((await store.putBlob(right)).stored, true, "the right bytes are written over the damaged place");
  release();
  assert.equal(await second, "store.corrupt");
  assert.deepEqual(await store.getBlob(label), right, "and are still there once both reads are done");
  assert.deepEqual(map.get(blobPath(labelOf(bad))), bad, "and the damage is kept");
});
