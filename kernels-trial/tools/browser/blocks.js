// Fetches a file's blocks by κ for the engine's worker, in parallel, and hands them over in order through shared
// memory: a ring of `ring` block slots after a 64-byte header of three counters (blocks ready, blocks the program has
// read past, failed). Every node and block is checked against its CID, each block's next link against the list and
// its payload size, as kappa-tree.mjs's fromTree does; a block is fetched only once its slot is free, so at most
// `ring` blocks are held however large the file. Test loader for the page; the blocks come from the page's server.
import { blocksOf } from "./shell/kappa-tree.mjs";
import { decode, cidOfBlock } from "./shell/kappa-blocks.mjs";

onmessage = async ({ data: { root, base, shared, ring, parallel } }) => {
  const ctrl = new Int32Array(shared, 0, 3), slots = new Uint8Array(shared, 64);
  const fail = (e) => { Atomics.store(ctrl, 2, 1); Atomics.notify(ctrl, 0); postMessage({ say: "wasm: stopped: a block: " + (e?.message ?? e) }); };
  try {
    const get = async (cid) => { const r = await fetch(base + cid); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; };
    const t = performance.now();
    const { size, blocks } = await blocksOf(root, get);
    const first = blocks[0].size;
    postMessage({ list: { size, first, count: blocks.length } });
    const done = new Set(); let ready = 0, next = 0, waits = 0;
    await Promise.all(Array.from({ length: parallel }, async () => {
      while (next < blocks.length) {
        const i = next++, b = blocks[i];
        for (let c = Atomics.load(ctrl, 1); i >= c + ring; c = Atomics.load(ctrl, 1)) { waits += 1; await Atomics.waitAsync(ctrl, 1, c).value; }
        const bytes = await get(b.cid);
        if (!bytes) throw new Error(`block ${b.cid} is not held`);
        if (cidOfBlock(bytes) !== b.cid) throw new Error(`block ${b.cid}: its bytes are not this κ`);
        const block = decode(bytes), keys = Object.keys(block);
        if (!(block.data instanceof Uint8Array) || keys.some((x) => x !== "data" && x !== "next")) throw new Error("a block is { data, next? }");
        if ((block.next?.cid ?? null) !== b.next) throw new Error(`block ${b.cid}: its next link is not the list's`);
        if (block.data.length !== b.size) throw new Error(`block ${b.cid} has ${block.data.length} bytes, not ${b.size}`);
        slots.set(block.data, (i % ring) * 262144);
        done.add(i);
        while (done.has(ready)) { done.delete(ready); ready += 1; }
        Atomics.store(ctrl, 0, ready); Atomics.notify(ctrl, 0);
      }
    }));
    postMessage({ say: `wasm: streamed ${blocks.length} blocks (${size} bytes) by κ, each checked, ${parallel} at a time, at most ${ring} held, in ${((performance.now() - t) / 1000).toFixed(2)} s; the loader waited for the program ${waits} times` });
  } catch (e) { fail(e); }
};
