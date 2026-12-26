// q-facts.mjs: what Q saw and did in a Linux machine, as a κ-named chain in the shell's own store.
import assert from "node:assert/strict";
import test from "node:test";
import { FACT_REPOSITORY, FACT_SCHEMA, factBytes, machineKappa, qFacts, readFact } from "../q-facts.mjs";
import { blobPath, labelOf, memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";

const enc = new TextEncoder(), dec = new TextDecoder();
const root = (n) => `blake3:${String(n).padStart(64, "0")}`;

test("a fact's bytes are one spelling: keys in order, so the same fact has the same address", () => {
  const a = factBytes({ kind: "machine.look", machine: root(1), prev: null, count: 0, at: 5, screen: root(2) });
  const b = factBytes({ screen: root(2), at: 5, count: 0, prev: null, machine: root(1), kind: "machine.look" });
  assert.deepEqual(a, b);
  assert.equal(readFact(a).schema, FACT_SCHEMA);
  assert.equal(readFact(enc.encode("{}")), null);
  assert.equal(machineKappa("ubuntu"), machineKappa("ubuntu"));
  assert.notEqual(machineKappa("ubuntu"), machineKappa("desktop"));
});

test("looks, commands and typing chain per machine; a still screen writes nothing; secrets are labels, never text", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  let t = 1000;
  const facts = qFacts({ open: async () => store, now: () => t++, lock: null });
  assert.ok(await facts.note("ubuntu", "machine.look", { screen: root(7) }));
  assert.equal(await facts.note("ubuntu", "machine.look", { screen: root(7) }), null, "the same screen again: no fact");
  await facts.note("ubuntu", "machine.run", { command: "echo hunter2 | sudo -S true", out: "ok", code: 0 });
  await facts.note("ubuntu", "machine.type", { text: "my password" });
  await facts.note("ubuntu", "machine.point", { action: "click", to: { x: 3, y: 4 } });
  await facts.note("desktop", "machine.look", { screen: root(9) });
  const chain = await facts.walk("ubuntu");
  assert.deepEqual(chain.map((f) => f.kind), ["machine.point", "machine.type", "machine.run", "machine.look"]);
  assert.deepEqual(chain.map((f) => f.count), [3, 2, 1, 0]);
  assert.equal(chain.at(-1).prev, null);
  for (let i = 0; i < chain.length - 1; i++) assert.equal(chain[i].prev, chain[i + 1].label, "each names the one before");
  assert.equal(chain[0].label, await facts.head("ubuntu"));
  // Nothing typed or run is in a fact as text; the store holds it under its label, on this device.
  const run = chain[2];
  assert.equal(run.cmd, labelOf(enc.encode("echo hunter2 | sudo -S true")));
  assert.ok(!JSON.stringify(chain).includes("hunter2") && !JSON.stringify(chain).includes("my password"));
  await facts.note("ubuntu", "machine.key", { keys: "KeyS+KeyE+KeyC" });
  assert.ok(!dec.decode(factBytes(await facts.walk("ubuntu", 1).then(([f]) => f))).includes("KeyS"), "a key is never in a fact's bytes");
  assert.equal(dec.decode(await store.getBlob(run.cmd)), "echo hunter2 | sudo -S true");
  // Machines keep their own chains, under the hex of their κ (the store refuses a colon in a tag).
  assert.equal((await facts.walk("desktop")).length, 1);
  assert.ok(await store.getTag(FACT_REPOSITORY, machineKappa("desktop").slice(7)));
  assert.deepEqual(facts.counts(), { written: 6, still: 1, failed: 0, error: "" });
});

test("writes at once to one machine all land, in one chain, none lost", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  const facts = qFacts({ open: async () => store, lock: null });
  await Promise.all(Array.from({ length: 12 }, (_, i) => facts.note("ubuntu", "machine.key", { keys: `Key${i}` })));
  const chain = await facts.walk("ubuntu", 100);
  assert.equal(chain.length, 12);
  assert.deepEqual(chain.map((f) => f.count), Array.from({ length: 12 }, (_, i) => 11 - i));
});

test("with no store, or a store that refuses, the call recorded goes on: nothing thrown", async () => {
  const none = qFacts({ open: async () => null, lock: null });
  assert.equal(await none.note("ubuntu", "machine.look", { screen: root(1) }), null);
  const broken = qFacts({ open: async () => ({ putBlob: async () => { throw new Error("full"); }, getTag: async () => null }), lock: null });
  assert.equal(await broken.note("ubuntu", "machine.run", { command: "ls" }), null);
  assert.equal(broken.counts().failed, 1);
  assert.match(broken.counts().error, /full/);
});

test("two looks of the same new screen at once write one fact; a reloaded page does not rewrite a still screen", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  const facts = qFacts({ open: async () => store, lock: null });
  await Promise.all([facts.note("ubuntu", "machine.look", { screen: root(3) }), facts.note("ubuntu", "machine.look", { screen: root(3) })]);
  assert.equal((await facts.walk("ubuntu")).length, 1);
  const reloaded = qFacts({ open: async () => store, lock: null });
  assert.equal(await reloaded.note("ubuntu", "machine.look", { screen: root(3) }), null);
  assert.equal((await reloaded.walk("ubuntu")).length, 1);
});

test("planted: a head whose object is gone is kept aside by its name, then the chain starts again (KN-53)", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  await store.setTag(FACT_REPOSITORY, machineKappa("ubuntu").slice(7), root(5));
  const facts = qFacts({ open: async () => store, lock: null });
  assert.deepEqual(await facts.walk("ubuntu"), [], "walk stops, it does not throw");
  assert.ok(await facts.note("ubuntu", "machine.run", { command: "ls" }), JSON.stringify(facts.counts()));
  assert.equal(await store.getTag(`aside/${FACT_REPOSITORY}`, root(5).slice(7)), root(5), "the old head's name is kept aside");
  assert.ok(await facts.note("ubuntu", "machine.run", { command: "pwd" }));
  const chain = await facts.walk("ubuntu");
  assert.deepEqual(chain.map((f) => [f.count, f.prev === null]), [[1, false], [0, true]]);
  assert.equal(facts.counts().failed, 0);
});

test("planted: a damaged head is kept aside under its own name, then the chain starts again (KN-53)", async () => {
  const map = new Map();
  const store = openStore(memoryBacking(map), kernels);
  const facts = qFacts({ open: async () => store, lock: null });
  const first = await facts.note("ubuntu", "machine.run", { command: "ls" });
  // Someone edits the browser's storage, and the page is opened again.
  map.set(blobPath(first), enc.encode("not the manifest"));
  const again = qFacts({ open: async () => store, lock: null });
  assert.ok(await again.note("ubuntu", "machine.run", { command: "pwd" }), JSON.stringify(again.counts()));
  assert.equal(await store.getTag(`aside/${FACT_REPOSITORY}`, first.slice(7)), first, "the damaged head's name is kept aside");
  assert.deepEqual((await again.walk("ubuntu")).map((f) => [f.count, f.prev]), [[0, null]]);
});

test("planted: a head that could not be read now writes nothing, and the next note goes on from it (KN-53)", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  const first = await qFacts({ open: async () => store, lock: null }).note("ubuntu", "machine.run", { command: "ls" });
  // The page is opened again while the store is busy for one read.
  let busy = true;
  const getObject = store.getObject;
  const flaky = { ...store, getObject: async (label, options) => { if (busy) { busy = false; throw Object.assign(new Error("the store is busy"), { code: "store.busy" }); } return getObject(label, options); } };
  const again = qFacts({ open: async () => flaky, lock: null });
  assert.equal(await again.note("ubuntu", "machine.run", { command: "pwd" }), null, "no fact over a head that could not be read");
  assert.equal(again.counts().failed, 1);
  assert.equal(await store.getTag(FACT_REPOSITORY, machineKappa("ubuntu").slice(7)), first, "the head stays");
  const next = await again.note("ubuntu", "machine.run", { command: "pwd" });
  assert.ok(next, JSON.stringify(again.counts()));
  assert.deepEqual((await again.walk("ubuntu")).map((f) => [f.count, f.prev]), [[1, first], [0, null]], "the chain goes on from the old head");
});
