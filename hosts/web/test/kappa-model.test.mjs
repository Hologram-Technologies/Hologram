// A model's files fetched into a device store in the order a first reply needs them, each block checked, and one
// answer to "is the local copy complete?". Holders and the store are in memory.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ready } from "../hash.mjs";
import { toTree, fromTree } from "../kappa-tree.mjs";
import { PAYLOAD } from "../kappa-blocks.mjs";
import { openSources } from "../kappa-sources.mjs";
import { planModel, fetchModel, complete } from "../kappa-model.mjs";
await ready;
const bytesOf = (n, seed) => new Uint8Array(n).map((_, i) => (i * 31 + (i >> 8) + seed) & 255);

function model() {
  const held = new Map(), files = [];
  for (const [path, size, need, seed] of [["config.json", 600, "first", 1], ["tokenizer.json", PAYLOAD + 900, "first", 2], ["model.safetensors", 6 * PAYLOAD + 123, "weights", 3], ["pytorch_model.bin", 3 * PAYLOAD, undefined, 4]]) {
    const data = bytesOf(size, seed), t = toTree(data);
    for (const [c, b] of t.blocks) held.set(c, b);
    files.push({ path, size, list: t.root, ...(need ? { need } : {}), data });
  }
  return { files, holder: { name: "hub", kind: "ipfs-gateway", get: async (c) => held.get(c) ?? null }, held };
}
const store = () => { const m = new Map(); return { m, has: async (c) => m.has(c), keep: async (c, b) => { m.set(c, b); } }; };

test("the plan fetches what a first reply needs, then the weights front to back, and nothing else", async () => {
  const { files, holder } = model(), get = openSources([holder]).get;
  const plan = await planModel(files, get);
  assert.deepEqual(plan.files.map((f) => f.path), ["config.json", "tokenizer.json", "model.safetensors"]);
  const paths = plan.blocks.map((b) => b.path);
  assert.equal(paths.lastIndexOf("tokenizer.json") < paths.indexOf("model.safetensors"), true, "every first-file block before any weight block");
  const w = plan.blocks.filter((b) => b.path === "model.safetensors");
  assert.deepEqual(w.map((b) => b.offset), [...w.map((b) => b.offset)].sort((a, b) => a - b), "weights from the front of the file");
  assert.equal(plan.blocks.length, 1 + 2 + 7);
  await assert.rejects(planModel(files.map((f) => ({ ...f, need: f.need === "weights" ? undefined : f.need })), get), (e) => e.code === "model.plan");
  await assert.rejects(planModel(files.map((f) => (f.path === "config.json" ? { ...f, size: 601 } : f)), get), (e) => e.code === "model.plan");
});

test("fetching fills the store in plan order; complete is said only when every planned block is held", async () => {
  const { files, holder } = model(), get = openSources([holder]).get, s = store();
  const plan = await planModel(files, get), seen = [];
  assert.deepEqual(await complete(plan, s.has), { complete: false, held: 0, total: 10, missing: plan.blocks.map((b) => b.cid) });
  const done = await fetchModel(plan, { get, has: s.has, keep: s.keep, parallel: 1, onBlock: (e) => seen.push(e.path) });
  assert.equal(done.complete, true); assert.equal(done.held, 10);
  assert.deepEqual(seen, plan.blocks.map((b) => b.path));
  const w = files.find((f) => f.path === "model.safetensors");
  assert.deepEqual(await fromTree(w.list, async (c) => s.m.get(c) ?? (await holder.get(c))), w.data, "the stored blocks are the file");
});

test("a holder that lies or lacks blocks leaves the copy incomplete, and a later run fetches only what is missing", async () => {
  const { files, holder, held } = model(), s = store();
  const plan = await planModel(files, holder.get);
  const lost = plan.blocks.filter((b) => b.path === "model.safetensors").slice(-2).map((b) => b.cid);
  const liar = { name: "liar", kind: "held", get: async (c) => (lost.includes(c) ? new Uint8Array([1]) : null) };
  const partial = { name: "partial", kind: "ipfs-gateway", get: async (c) => (lost.includes(c) ? null : held.get(c) ?? null) };
  const first = await fetchModel(plan, { get: openSources([liar, partial], { hedge: 5 }).get, has: s.has, keep: s.keep, parallel: 4 });
  assert.deepEqual({ complete: first.complete, held: first.held, missing: first.missing.sort() }, { complete: false, held: 8, missing: [...lost].sort() });
  assert.equal([...s.m.values()].some((b) => b.length === 1), false, "the liar's bytes were never kept");
  let asked = 0; const counting = { name: "hub", kind: "ipfs-gateway", get: async (c) => { asked += 1; return held.get(c) ?? null; } };
  const second = await fetchModel(plan, { get: openSources([counting]).get, has: s.has, keep: s.keep });
  assert.equal(second.complete, true); assert.equal(asked, 2, "only the two missing blocks were asked for");
  s.m.delete(plan.blocks[0].cid);
  assert.equal((await complete(plan, s.has)).complete, false, "a block gone from the store is seen at once");
});
