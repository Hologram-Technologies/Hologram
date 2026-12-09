// Q's memory (window-frame-memory.mjs) over the shell's real store and the pinned kernel: one address per state, each
// state naming the one before, read back after a reload, and nothing that is not a state followed.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openKernels, onDemandOf } from "../kernel.mjs";
import { ready as hashReady } from "../hash.mjs";
import { labelOf, memoryBacking, openStore } from "../store.mjs";
import { openRules, openMeans } from "../desk-kernel.mjs";
import { FRAME_CODES } from "../ui-surfaces.mjs";
import { qRules, qMeans, wordNumber, commandNumber } from "../window-frame-q.mjs";
import { MEMORY_REPOSITORY, MEMORY_TAG, MEMORY_TYPE, memoryBytes, qMemory, readMemory } from "../window-frame-memory.mjs";

const shell = new URL("../", import.meta.url);
const bytes = async (path) => new Uint8Array(await readFile(new URL(path, shell)));
const pinned = JSON.parse(new TextDecoder().decode(await bytes("kernels/kernel.json")));
await hashReady;
const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
const ask = openRules({ bytes }), askMeans = openMeans({ bytes });
const DARK = { kind: FRAME_CODES.on.theme, a: FRAME_CODES.theme.dark };
const LABEL = /^blake3:[0-9a-f]{64}$/;
const storeOn = (map) => openStore(memoryBacking(map), kernels);
const memoryOn = (map) => qMemory({ open: async () => storeOn(map), delay: 0 });

test("a state has one spelling and so one address, and what is not a state is none", () => {
  const a = memoryBytes({ rules: [1, 7, 1901], means: [3, 4], prev: null });
  assert.equal(labelOf(a), labelOf(memoryBytes({ means: [3, 4], prev: null, rules: [1, 7, 1901] })));
  assert.notEqual(labelOf(a), labelOf(memoryBytes({ rules: [1, 7, 1902], means: [3, 4] })));
  assert.deepEqual(readMemory(a), { prev: null, rules: [1, 7, 1901], means: [3, 4], count: 0 });
  assert.equal(readMemory(memoryBytes({ count: 7 })).count, 7);
  assert.equal(readMemory(new TextEncoder().encode('{"schema":"hologram/q-memory/1","rules":[],"means":[],"prev":null,"count":-1}')), null);
  const enc = new TextEncoder();
  for (const not of ["{", "[]", '{"schema":"other","rules":[],"means":[],"prev":null}', '{"schema":"hologram/q-memory/1","rules":[-1],"means":[],"prev":null}', '{"schema":"hologram/q-memory/1","rules":[],"means":"x","prev":null}', '{"schema":"hologram/q-memory/1","rules":[],"means":[],"prev":"sha256:00"}']) assert.equal(readMemory(enc.encode(not)), null, not);
});

test("what Q was taught is one object under one address, found again by a page loaded later", async () => {
  const map = new Map();
  const first = memoryOn(map);
  assert.equal(await first.ready, false, "nothing kept yet");
  assert.equal(first.label(), null);
  const rules = qRules({ ask, from: first.ready.then(() => first.state().rules), keep: (table) => first.keep({ rules: table }) });
  await rules.learn("night mode", DARK);
  await first.settled();
  const one = first.label();
  assert.match(one, LABEL);
  await rules.learn("lights low", DARK);
  await first.settled();
  const two = first.label();
  assert.notEqual(two, one, "a new state has a new address");
  assert.equal(first.state().prev, one, "and names the one before it");
  assert.deepEqual(first.counts(), { saved: 2, same: 0, conflicts: 0, failed: 0, renewed: 0 });
  // The store holds it as a registry would: a tag naming a manifest of this type, whose bytes are the state.
  const store = storeOn(map);
  assert.equal(await store.getTag(MEMORY_REPOSITORY, MEMORY_TAG), two);
  const object = await store.getObject(two);
  assert.equal(object.artifactType, MEMORY_TYPE);
  assert.deepEqual(readMemory(object.bytes), first.state());
  assert.ok(await store.getObject(one), "the state before is still there under its own address");
  // A page loaded later.
  const second = memoryOn(map);
  assert.equal(await second.ready, true);
  assert.equal(second.label(), two);
  const later = qRules({ ask, from: second.ready.then(() => second.state().rules), keep: (table) => second.keep({ rules: table }) });
  assert.equal(await later.find("mode night please"), commandNumber(DARK));
  assert.equal(await later.find("low lights"), commandNumber(DARK));
  assert.equal(await later.find("night"), 0);
  await second.settled();
  assert.equal(second.label(), two, "reading wrote nothing");
});

test("meanings come back too, and are put to their model again before one is followed", async () => {
  const map = new Map();
  const first = memoryOn(map);
  const means = qMeans({ ask: askMeans, from: first.ready.then(() => first.state().means), keep: (table) => first.keep({ means: table }) });
  assert.ok(await means.learn("lamp", "light"));
  await first.settled();
  const second = memoryOn(map);
  const later = qMeans({ ask: askMeans, from: second.ready.then(() => second.state().means), keep: (table) => second.keep({ means: table }) });
  await later.settled();
  assert.equal(later.canon("lamp"), "light");
  // A state planted in the store with a meaning the model does not keep (one command's word for another's) is not followed.
  const planted = new Map();
  const store = storeOn(planted);
  const { manifest } = await store.putObject(memoryBytes({ means: [wordNumber("dark"), wordNumber("light")] }), { artifactType: MEMORY_TYPE });
  await store.setTag(MEMORY_REPOSITORY, MEMORY_TAG, manifest);
  const third = memoryOn(planted);
  assert.equal(await third.ready, true);
  const wary = qMeans({ ask: askMeans, from: third.ready.then(() => third.state().means), keep: (table) => third.keep({ means: table }) });
  await wary.settled();
  assert.equal(wary.canon("dark"), "dark");
});

test("changes close together are one state, the same tables write nothing, and a second tab's state is not lost", async () => {
  const map = new Map();
  const a = memoryOn(map);
  await a.ready;
  a.keep({ rules: [1, 7, 1901] });
  a.keep({ means: [3, 4] });
  a.keep({ rules: [1, 8, 1901] });
  await a.settled();
  assert.deepEqual([a.counts().saved, a.state().rules, a.state().means], [1, [1, 8, 1901], [3, 4]]);
  a.keep({ rules: [1, 8, 1901] });
  await a.settled();
  assert.deepEqual([a.counts().saved, a.counts().same], [1, 1]);
  const b = memoryOn(map);
  await b.ready;
  b.keep({ rules: [1, 9, 1901] });
  await b.settled();
  a.keep({ rules: [1, 10, 1901] });
  await a.settled();
  assert.equal(a.counts().conflicts, 1);
  assert.equal(a.state().prev, b.label(), "the later state names the other tab's as the one before it");
  assert.deepEqual(a.state().rules, [1, 10, 1901]);
});

test("a tag that names what is not Q's memory, and a store that does not open, are both no memory and no fault", async () => {
  const map = new Map();
  const store = storeOn(map);
  const { manifest } = await store.putObject(new TextEncoder().encode("not a state"), { artifactType: MEMORY_TYPE });
  await store.setTag(MEMORY_REPOSITORY, MEMORY_TAG, manifest);
  const other = await store.putObject(memoryBytes({ rules: [1, 7, 1901] }), { artifactType: "application/vnd.other" });
  const m = memoryOn(map);
  assert.equal(await m.ready, false);
  await store.setTag(MEMORY_REPOSITORY, MEMORY_TAG, other.manifest);
  assert.equal(await memoryOn(map).ready, false, "another type's object is not read as memory");
  const none = qMemory({ open: async () => { throw new Error("no store here"); }, delay: 0 });
  await assert.rejects(none.ready);
  none.keep({ rules: [1, 7, 1901] });
  await none.settled();
  assert.equal(none.counts().failed, 1);
  const rules = qRules({ ask, from: none.ready.then(() => [], () => [1, wordNumber("web"), commandNumber(DARK)]) });
  assert.equal(await rules.find("web"), commandNumber(DARK), "the tables this page kept stand in");
});

// Found by the SI session: a window held the tables from when it loaded, so its next change erased what any other
// window had taught since.
test("two windows open at once: what either is taught, in turn or at the same moment, is there for both after a reload", async () => {
  const windowOn = (map) => {
    const memory = memoryOn(map);
    const part = (name) => ({ from: memory.ready.then(() => memory.state()[name]), fresh: () => memory.renewed().then((now) => now[name]), keep: (table) => memory.commit({ [name]: table }) });
    const means = qMeans({ ask: askMeans, ...part("means") });
    return { memory, means, rules: qRules({ ask, ...part("rules"), canon: means.canon }) };
  };
  const LIGHT = { kind: FRAME_CODES.on.theme, a: FRAME_CODES.theme.light };
  const map = new Map();
  const one = windowOn(map), two = windowOn(map);
  await Promise.all([one.memory.ready, two.memory.ready]);
  // In turn.
  await one.rules.learn("night mode", DARK); await one.memory.settled();
  await two.rules.learn("morning look", LIGHT); await two.memory.settled();
  await one.rules.learn("evening look", DARK); await one.memory.settled();
  await two.means.learn("lamp", "light"); await two.memory.settled();
  await one.means.learn("gloomy", "dark"); await one.memory.settled();
  // At the same moment.
  await Promise.all([one.rules.learn("cosy corner", DARK), two.rules.learn("bright desk", LIGHT)]);
  await Promise.all([one.memory.settled(), two.memory.settled()]);
  await one.rules.undo("morning look"); await one.memory.settled();
  const after = windowOn(map);
  await after.means.settled();
  for (const [words, command] of [["night mode", DARK], ["evening look", DARK], ["cosy corner", DARK], ["bright desk", LIGHT]]) assert.equal(await after.rules.find(words), commandNumber(command), words);
  assert.equal(await after.rules.find("morning look"), 0, "undone in the other window, and gone");
  assert.deepEqual([after.means.canon("lamp"), after.means.canon("gloomy")], ["light", "dark"]);
  // The chain holds every state: walking prev from the one that stands reaches the first, with no state named twice.
  const store = storeOn(map);
  const seen = new Set();
  for (let at = after.memory.label(); at; at = readMemory((await store.getObject(at)).bytes).prev) { assert.ok(!seen.has(at)); seen.add(at); }
  assert.ok(seen.size >= 8, `${seen.size} states in the chain`);
});
