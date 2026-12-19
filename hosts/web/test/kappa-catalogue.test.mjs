// The catalogue: every provider in one list, offered free first and decentralized first, and each opened as a source
// whose answers are checked like any other.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ready } from "../hash.mjs";
import { CATALOGUE, offeredBefore, openProvider, deviceSource } from "../kappa-catalogue.mjs";
import { PROVIDER_FACTS } from "../kappa-provider-facts.mjs";
import { memoryBacking } from "../backing.mjs";
import { openSources } from "../kappa-sources.mjs";
import { toTree, fromTree } from "../kappa-tree.mjs";
await ready;

test("every provider is offered once, both centralized and decentralized, free before paid and decentralized first", () => {
  const ids = CATALOGUE.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of Object.keys(PROVIDER_FACTS)) assert.ok(ids.includes(id), id);
  assert.ok(CATALOGUE.some((r) => r.network === "decentralized") && CATALOGUE.some((r) => r.network === "one company"));
  const FREE = ["no account", "free tier", "trial", "paid"];
  for (let i = 1; i < CATALOGUE.length; i++) {
    const a = CATALOGUE[i - 1], b = CATALOGUE[i];
    assert.ok(FREE.indexOf(a.free) <= FREE.indexOf(b.free), `${a.id} before ${b.id}`);
    if (a.free === b.free) assert.ok(!(a.network === "one company" && b.network === "decentralized"), `${a.id} before ${b.id}`);
    assert.equal(offeredBefore(b, a), false);
  }
  assert.equal(CATALOGUE[0].free, "no account"); assert.equal(CATALOGUE.at(-1).free, "paid");
});

test("each row opens as a source; one that lacks what it needs is refused before anything is asked", () => {
  for (const r of CATALOGUE) {
    if (r.id === "mainline-dht") { assert.throws(() => openProvider(r.id), (e) => e.code === "catalogue.host"); continue; }
    const s = openProvider(r.id, { backing: memoryBacking(), gateway: "https://gw.example", base: "https://reg.example", namespace: "a/b", table: new Map(), url: () => "https://x.example/f", bucket: "b", accessKeyId: "k", secretAccessKey: "s", account: "acct", endpoint: "https://s3.example" });
    assert.equal(typeof s.get, "function", r.id);
    if (r.does === "read, write") assert.equal(typeof (s.put ?? s.keep), "function", r.id);
  }
  assert.throws(() => openProvider("nobody"), (e) => e.code === "catalogue.unknown");
  assert.throws(() => openProvider("fil-one", { bucket: "b" }), (e) => e.code === "catalogue.needs");
  assert.throws(() => openProvider("ipfs-gateway"), (e) => e.code === "catalogue.needs");
  assert.equal(typeof openProvider("filebase", { bucket: "b", accessKeyId: "k", secretAccessKey: "s", gateway: "https://gw.example" }).pin, "function");
});

test("this device keeps blocks, and its answers are checked like any holder's", async () => {
  const data = new Uint8Array(700000).map((_, i) => i * 7), t = toTree(data);
  const backing = memoryBacking(), dev = deviceSource(backing);
  for (const [c, b] of t.blocks) await dev.keep(c, b);
  assert.deepEqual(await fromTree(t.root, openSources([dev]).get), data);
  const [first] = t.blocks.keys(); await backing.put(`blocks/${first}`, new Uint8Array([9]));
  const src = openSources([dev]);
  assert.equal(await src.get(first), null); assert.deepEqual(src.struck(), ["this device"]);
});
