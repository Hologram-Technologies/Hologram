// kappa-model.mjs: a model's files reach the device in the background, block by block, each checked against its κ,
// in the order a first reply needs them; and one plain answer to "is the local copy complete?".
//
// The caller names the files, as { path, size, list } where `list` is the CID of the file's block list (the hub's
// revision descriptor gives these; this module does not read descriptors). `need` says which files a reply needs:
// "first" (config, tokenizer: tiny, needed before anything runs), "weights" (the one weight file the engine reads),
// or nothing (not fetched). The order is fixed by kind and position, never measured (kappa-rules fetchRank):
//   every block of a "first" file, then the weight blocks from the front of the file to the back.
// Blocks are fetched `parallel` at a time through `get` (openSources over any holders, so each is checked), and each
// is handed to `keep(cid, bytes)`, the device's own store. Nothing here decides where the bytes come from.
//
// Completeness is a set, not a counter: the local copy is complete when the store holds every block the block lists
// of the needed files name (kappa-rules complete). A takeover asks `complete(plan, has)`, which reads the store
// itself, so a crash, a second tab or a cleared cache cannot leave a stale "yes".
import { blocksOf } from "./kappa-tree.mjs";

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const NEED = { first: 0, weights: 1 };

/** The fetch plan: [{ cid, path, offset, size, next, rank }] in fetch order, plus the files it covers. */
export async function planModel(files, getList, { parallel = 16 } = {}) {
  const chosen = files.filter((f) => f.need in NEED);
  if (!chosen.some((f) => f.need === "weights")) refuse("model.plan", "a plan names the weight file the engine reads");
  const lists = await Promise.all(chosen.map((f) => blocksOf(String(f.list), getList, { parallel })));
  const blocks = [];
  chosen.forEach((f, i) => {
    if (lists[i].size !== f.size) refuse("model.plan", `${f.path}: its block list holds ${lists[i].size} bytes, not ${f.size}`);
    lists[i].blocks.forEach((b, at) => blocks.push({ ...b, path: f.path, rank: [NEED[f.need], i, at] }));
  });
  blocks.sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1] || a.rank[2] - b.rank[2]);
  return { files: chosen.map((f, i) => ({ path: f.path, need: f.need, size: f.size, blocks: lists[i].blocks.length })), blocks };
}

/** Whether the store holds every block of the plan. `has(cid)` asks the store. Gives { complete, held, total, missing }. */
export async function complete(plan, has) {
  let held = 0; const missing = [];
  for (const b of plan.blocks) if (await has(b.cid)) held += 1; else missing.push(b.cid);
  return { complete: plan.blocks.length > 0 && missing.length === 0, held, total: plan.blocks.length, missing };
}

/**
 * Fetches the plan's blocks the store lacks, in plan order, `parallel` at a time. `get(cid)` gives checked bytes or
 * null; `keep(cid, bytes)` stores them. `onBlock({ path, offset, size, held, total })` is told after each. A block no
 * holder gave stays missing; the run reports it and does not retry. Gives complete(plan, has) at the end.
 */
export async function fetchModel(plan, { get, has, keep, parallel = 16, onBlock = () => {} }) {
  const todo = []; for (const b of plan.blocks) if (!(await has(b.cid))) todo.push(b);
  let next = 0, held = plan.blocks.length - todo.length;
  await Promise.all(Array.from({ length: Math.min(parallel, todo.length) }, async () => {
    for (;;) {
      const b = todo[next++]; if (!b) return;
      const bytes = await get(b.cid);
      if (!bytes) continue;
      await keep(b.cid, bytes); held += 1;
      onBlock({ path: b.path, offset: b.offset, size: b.size, held, total: plan.blocks.length });
    }
  }));
  return complete(plan, has);
}
