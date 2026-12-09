// Q's memory between two devices through a registry (window-frame-memory-sync.mjs): the shell's real store, the real
// registry client (kappa-remote.mjs) and a stand-in for the registry that keeps exactly what it is sent, so what it
// holds can be read here as the registry's keeper could read it. Not a kappa-registry: test/kappa-remote.test.mjs
// holds the client to a real one.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openKernels, onDemandOf } from "../kernel.mjs";
import { ready as hashReady } from "../hash.mjs";
import { kappaRemote } from "../kappa-remote.mjs";
import { labelOf, memoryBacking, openStore } from "../store.mjs";
import { MEMORY_REPOSITORY, memoryBytes, qMemory } from "../window-frame-memory.mjs";
import { REMOTE_TAG, SEALED_BLOCK, SYNCED_TAG, memoryKeys, memoryNamespace, openState, qMemorySync, sealState } from "../window-frame-memory-sync.mjs";

const shell = new URL("../", import.meta.url);
const bytes = async (path) => new Uint8Array(await readFile(new URL(path, shell)));
const pinned = JSON.parse(new TextDecoder().decode(await bytes("kernels/kernel.json")));
await hashReady;
const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
const dec = new TextDecoder();
const PRISM = `sha256:${"ab".repeat(32)}`, OTHER = `sha256:${"cd".repeat(32)}`;
const SECRET = Uint8Array.from({ length: 32 }, (_, i) => i + 1), WRONG = Uint8Array.from({ length: 32 }, (_, i) => 255 - i);

// The registry's routes the client uses, over a map; `sent` is every byte that left a device.
function registry() {
  const blobs = new Map(), manifests = new Map(), tags = new Map(), sent = [];
  const fetch = async (url, { method = "GET", body = null } = {}) => {
    const path = new URL(url).pathname, query = new URL(url).searchParams;
    const blob = /\/blobs\/(blake3:[0-9a-f]{64})$/.exec(path), manifest = /\/manifests\/(.+)$/.exec(path);
    if (body) sent.push(new Uint8Array(body));
    if (blob && method === "HEAD") return new Response(null, { status: blobs.has(blob[1]) ? 200 : 404 });
    if (blob && method === "GET") return blobs.has(blob[1]) ? new Response(blobs.get(blob[1])) : new Response(null, { status: 404 });
    if (blob && method === "PUT") { blobs.set(blob[1], new Uint8Array(body)); return new Response(null, { status: 201 }); }
    if (manifest && method === "PUT") { manifests.set(manifest[1], new Uint8Array(body)); if (query.get("tag")) tags.set(query.get("tag"), manifest[1]); return new Response(null, { status: 201 }); }
    if (manifest && method === "GET") { const at = tags.get(manifest[1]) ?? manifest[1]; return manifests.has(at) ? new Response(manifests.get(at)) : new Response(null, { status: 404 }); }
    if (/\/gc\/pin$/.test(path)) return new Response("{}");
    return new Response(null, { status: 404 });
  };
  return { fetch, blobs, manifests, tags, sent };
}
// One device: its own store and memory, the person's keys, the shared registry.
async function device(reg, { secret = SECRET, prism = PRISM, decide = async () => "push", merge = null } = {}) {
  const map = new Map(), store = openStore(memoryBacking(map), kernels);
  const memory = qMemory({ open: async () => store, delay: 0 });
  await memory.ready;
  const remote = kappaRemote("https://registry.test", memoryNamespace(prism), { fetch: reg.fetch });
  const sync = qMemorySync({ memory, store, remote, keys: await memoryKeys(secret), prism, decide, merge });
  const teach = async (part) => { memory.keep(part); await memory.settled(); };
  return { store, memory, sync, teach };
}

test("a state is sealed the same way each time, opens only with the person's secret and only as their id", async () => {
  const keys = await memoryKeys(SECRET), state = memoryBytes({ rules: [1, 7, 1901], means: [3, 4] });
  const a = await sealState(keys, PRISM, state), b = await sealState(keys, PRISM, state);
  assert.equal(labelOf(a), labelOf(b), "one state, one sealed address");
  assert.notEqual(labelOf(a), labelOf(await sealState(keys, PRISM, memoryBytes({ rules: [1, 7, 1902], means: [3, 4] }))));
  assert.deepEqual((await openState(keys, PRISM, a)).slice(0, state.length), state);
  assert.equal((await openState(keys, PRISM, a)).length, SEALED_BLOCK);
  const full = memoryBytes({ rules: Array.from({ length: 288 }, (_, i) => 4808584372417000 + i), means: Array.from({ length: 200 }, (_, i) => 4808584372417000 + i) });
  assert.ok(full.length < SEALED_BLOCK, `the fullest tables are ${full.length} bytes`);
  assert.equal((await sealState(keys, PRISM, full)).length, a.length, "sealed, the emptiest and the fullest memory are the same size");
  assert.ok(!dec.decode(a).includes("1901"), "the tables are not in what is sealed");
  await assert.rejects(openState(await memoryKeys(WRONG), PRISM, a), { code: "memory.sealed" });
  await assert.rejects(openState(keys, OTHER, a), { code: "memory.sealed" });
  const changed = JSON.parse(dec.decode(a));
  changed.prism = OTHER;
  await assert.rejects(openState(keys, OTHER, new TextEncoder().encode(JSON.stringify(changed))), { code: "memory.sealed" }, "moved to another id, it does not open");
  assert.equal(memoryNamespace(PRISM), `q-memory/${"ab".repeat(16)}`);
  assert.throws(() => memoryNamespace("someone@example.org"), { code: "memory.prism" });
});

test("with no gate, or a gate that does not say push, nothing is fetched and nothing is sent", async () => {
  const reg = registry();
  let asked = 0;
  const counting = { ...reg, fetch: (...a) => { asked += 1; return reg.fetch(...a); } };
  for (const decide of [null, async () => "ask", async () => "refuse"]) {
    const d = await device(counting, { decide });
    await d.teach({ rules: [1, 7, 1901] });
    assert.notEqual((await d.sync.sync()).answer, "pushed");
  }
  assert.equal(asked, 0);
  assert.equal(reg.sent.length, 0);
});

test("what one device was taught is on the other after a sync, under the same address, and the registry cannot read it", async () => {
  const reg = registry();
  const phone = await device(reg), desk = await device(reg);
  await phone.teach({ rules: [2, 679177, 26704030, 1901], means: [3, 4] });
  assert.equal((await phone.sync.sync()).answer, "pushed");
  const took = await desk.sync.sync();
  assert.equal(took.answer, "took");
  assert.deepEqual(took.state.rules, [2, 679177, 26704030, 1901]);
  assert.deepEqual(desk.memory.state(), phone.memory.state());
  assert.equal(desk.memory.label(), phone.memory.label(), "the same state is the same object on both");
  assert.equal(await desk.store.getTag(MEMORY_REPOSITORY, SYNCED_TAG), desk.memory.label());
  assert.equal((await desk.sync.sync()).answer, "same");
  assert.equal((await phone.sync.sync()).answer, "same");
  // Every byte that left a device: none holds a table's numbers, and the tag names a sealed object.
  assert.ok(reg.sent.length > 0);
  for (const sent of reg.sent) for (const number of ["679177", "26704030", "1901"]) assert.ok(!dec.decode(sent).includes(number), "a table's number was sent in the clear");
  assert.ok(reg.tags.has(REMOTE_TAG));
  // The desk teaches more; the phone, unchanged since, takes it. Then the other way round.
  await desk.teach({ rules: [2, 679177, 26704030, 1901, 1, 31674, 1402] });
  assert.equal((await desk.sync.sync()).answer, "pushed");
  assert.equal((await phone.sync.sync()).answer, "took");
  assert.equal(phone.memory.label(), desk.memory.label());
  await phone.teach({ means: [] });
  assert.equal((await phone.sync.sync()).answer, "pushed");
  assert.equal((await desk.sync.sync()).answer, "took");
  assert.deepEqual(desk.memory.state().means, []);
});

test("when both devices changed, the merge given makes one state of the two; with none, this device's stands and says which was set aside", async () => {
  const union = (here, there) => ({ rules: [...here.rules, ...there.rules], means: here.means });
  const reg = registry();
  const phone = await device(reg, { merge: union }), desk = await device(reg, { merge: union });
  await phone.teach({ rules: [1, 7, 1901] });
  await phone.sync.sync();
  await desk.sync.sync();
  await phone.teach({ rules: [1, 7, 1901, 1, 8, 1901] });
  await desk.teach({ rules: [1, 7, 1901, 1, 9, 1901] });
  assert.equal((await phone.sync.sync()).answer, "pushed");
  const merged = await desk.sync.sync();
  assert.equal(merged.answer, "merged");
  assert.deepEqual(merged.state.rules, [1, 7, 1901, 1, 9, 1901, 1, 7, 1901, 1, 8, 1901], "the merge given decided the tables");
  assert.equal(merged.other, phone.memory.label());
  assert.equal((await phone.sync.sync()).answer, "took");
  assert.equal(phone.memory.label(), desk.memory.label());
  // No merge given.
  const plain = registry();
  const a = await device(plain), b = await device(plain);
  await a.teach({ rules: [1, 7, 1901] });
  await a.sync.sync();
  await b.teach({ rules: [1, 9, 1901] });
  const stood = await b.sync.sync();
  assert.equal(stood.answer, "merged");
  assert.deepEqual(stood.state.rules, [1, 9, 1901]);
  assert.equal(stood.other, a.memory.label());
  assert.equal(b.sync.counts().setAside, 1);
});

test("another person's secret, a changed sealed state and a tag naming something else are each refused and change nothing here", async () => {
  const reg = registry();
  const phone = await device(reg);
  await phone.teach({ rules: [1, 7, 1901] });
  await phone.sync.sync();
  const stranger = await device(reg, { secret: WRONG });
  await assert.rejects(stranger.sync.sync(), { code: "memory.sealed" });
  assert.equal(stranger.memory.label(), null);
  // The registry's keeper swaps a blob: the client refuses bytes that are not their address.
  const [label] = [...reg.blobs.keys()].filter((k) => dec.decode(reg.blobs.get(k)).includes("sealed-q-memory") && dec.decode(reg.blobs.get(k)).includes("data"));
  const kept = reg.blobs.get(label);
  reg.blobs.set(label, Uint8Array.from(kept, (x, i) => (i === 20 ? x ^ 1 : x)));
  const fresh = await device(reg);
  await assert.rejects(fresh.sync.sync(), { code: "kappa.mismatch" });
  assert.equal(fresh.memory.label(), null);
  reg.blobs.set(label, kept);
  assert.equal((await (await device(reg)).sync.sync()).answer, "took");
});

// Found by the SI session: a registry's keeper who set the tag back to an older sealed state rolled back the very
// device that made the newer one, and a rule the person had undone came back.
test("an older state put back in the registry is not taken by a device that has agreed on a newer one", async () => {
  const reg = registry();
  const phone = await device(reg);
  await phone.teach({ rules: [1, 7, 1901] });
  await phone.sync.sync();
  const older = reg.tags.get(REMOTE_TAG);
  await phone.teach({ rules: [1, 7, 1901, 1, 8, 1901] });
  await phone.sync.sync();
  await phone.teach({ rules: [1, 8, 1901] }); // the first rule undone
  await phone.sync.sync();
  const stands = phone.memory.label();
  reg.tags.set(REMOTE_TAG, older);
  const said = await phone.sync.sync();
  assert.equal(said.answer, "pushed");
  assert.ok(said.older);
  assert.equal(phone.memory.label(), stands);
  assert.deepEqual(phone.memory.state().rules, [1, 8, 1901], "the undone rule did not come back");
  assert.notEqual(reg.tags.get(REMOTE_TAG), older, "and the registry has the newer one again");
  assert.equal(phone.sync.counts().older, 1);
  // A registry that lost its tag: a second device that is behind pushes its own, and the first does not take it.
  const desk = await device(reg);
  reg.tags.set(REMOTE_TAG, older);
  await desk.sync.sync();
  reg.tags.delete(REMOTE_TAG);
  assert.equal((await desk.sync.sync()).answer, "pushed");
  assert.equal((await phone.sync.sync()).answer, "pushed");
  assert.equal(phone.memory.label(), stands);
  assert.equal((await desk.sync.sync()).answer, "took");
  assert.equal(desk.memory.label(), stands);
  // Stated limit: a device that has never synced has agreed on nothing, and takes what it is handed.
  reg.tags.set(REMOTE_TAG, older);
  const fresh = await device(reg);
  assert.equal((await fresh.sync.sync()).answer, "took");
  assert.deepEqual(fresh.memory.state().rules, [1, 7, 1901]);
});

// Found by the SI session: with "no higher" refused, two devices at the same count each refused the other's for ever.
test("two devices that each made a state before either synced, and sync at the same moment, agree within three syncs", async () => {
  const reg = registry();
  const a = await device(reg), b = await device(reg);
  await a.teach({ rules: [1, 7, 1901] });
  await b.teach({ rules: [1, 8, 1901, 1, 9, 1901] });
  await Promise.all([a.sync.sync(), b.sync.sync()]);
  for (const d of [a, b, a]) await d.sync.sync();
  assert.equal(a.memory.label(), b.memory.label());
  assert.equal((await a.sync.sync()).answer, "same");
  assert.equal((await b.sync.sync()).answer, "same");
  // Both change once from the state they agree on and push past each other.
  await a.teach({ rules: [1, 7, 1901, 1, 10, 1901] });
  await b.teach({ rules: [1, 11, 1901] });
  await Promise.all([a.sync.sync(), b.sync.sync()]);
  for (const d of [a, b, a]) await d.sync.sync();
  assert.equal(a.memory.label(), b.memory.label());
});
