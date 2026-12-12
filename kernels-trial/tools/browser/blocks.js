// Fetches a file's κ blocks for the engine's worker and hands them over in order through shared memory: a ring of
// block slots after a 64-byte header of three counters (blocks ready, blocks the program has read past, failed).
//
// Every choice is the model's, not this file's: Load.Plan (kernels-trial/lexlean-dot/src/Load/Plan.lex.tex), built
// by LexLean into loader.wasm, says how many fetches run at once, how many blocks are held, whether block k may
// start, which source to try after a failure and when to give up, each block's offset and length, and the order.
// This file only fetches what it is told to, checks every byte against the block list's CIDs (each node and block,
// each next link, each size, as kappa-tree.mjs's fromTree does), and writes the payload into its slot.
//
// Sources, in the order the model's source numbers name them: byte ranges of the file's URL (holohub.io's resolve,
// followed once), each block rebuilt as { data, next? } and its CID checked; then whole blocks from `base` + CID.
import { blocksOf } from "./shell/kappa-tree.mjs";
import { decode, encode, cidOfBlock, Link } from "./shell/kappa-blocks.mjs";

onmessage = async ({ data: { root, base, bytes: fileUrl, plan: planProgram } }) => {
  let ctrl = null;
  const fail = (e) => { if (ctrl) { Atomics.store(ctrl, 2, 1); Atomics.notify(ctrl, 0); } postMessage({ say: "wasm: stopped: a block: " + (e?.message ?? e) }); };
  try {
    const plan = (await WebAssembly.instantiate(typeof planProgram === "string" ? await (await fetch(planProgram)).arrayBuffer() : planProgram)).instance.exports;
    const choose = (q, a = 0, b = 0) => { const v = plan.choice(BigInt(q), BigInt(a), BigInt(b)); if (v === 0xffffffffffffffffn) throw new Error(`the plan could not answer question ${q}`); return Number(v); };
    const [PARALLEL, RING, MAY_START, SOURCE_AFTER, COUNT, OFFSET, LENGTH, ORDER] = [0, 1, 2, 3, 4, 5, 6, 7];
    const parallel = choose(PARALLEL), ring = choose(RING);
    const shared = new SharedArrayBuffer(64 + ring * 262144);
    ctrl = new Int32Array(shared, 0, 3); const slots = new Uint8Array(shared, 64);
    const get = async (cid) => { const r = await fetch(base + cid); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; };
    const t = performance.now();
    const { size, blocks } = await blocksOf(root, get);
    if (choose(COUNT, size) !== blocks.length) throw new Error("the plan and the block list disagree on the number of blocks");
    blocks.forEach((b, k) => { if (choose(OFFSET, size, k) !== b.offset || choose(LENGTH, size, k) !== b.size) throw new Error(`the plan and the block list disagree on block ${k}`); });
    postMessage({ list: { size, first: blocks[0].size, count: blocks.length }, shared, ring });
    let ranged = null;
    if (fileUrl) { const r = await fetch(fileUrl, { headers: { range: "bytes=0-0" } }); if (r.status === 206) ranged = r.url; }
    const fromRange = async (b) => {
      const r = await fetch(ranged, { headers: { range: `bytes=${b.offset}-${b.offset + b.size - 1}` } });
      if (r.status !== 206) throw new Error(`range for block ${b.cid}: status ${r.status}`);
      const data = new Uint8Array(await r.arrayBuffer());
      if (cidOfBlock(encode({ data, ...(b.next ? { next: new Link(b.next) } : {}) })) !== b.cid) throw new Error(`block ${b.cid}: the bytes at ${b.offset} are not this κ`);
      return data;
    };
    const fromBlocks = async (b) => {
      const bytes = await get(b.cid);
      if (!bytes) throw new Error(`block ${b.cid} is not held`);
      if (cidOfBlock(bytes) !== b.cid) throw new Error(`block ${b.cid}: its bytes are not this κ`);
      const block = decode(bytes), keys = Object.keys(block);
      if (!(block.data instanceof Uint8Array) || keys.some((x) => x !== "data" && x !== "next")) throw new Error("a block is { data, next? }");
      if ((block.next?.cid ?? null) !== b.next) throw new Error(`block ${b.cid}: its next link is not the list's`);
      return block.data;
    };
    const sources = ranged ? [fromRange, fromBlocks] : [fromBlocks];
    let retries = 0;
    const payloadOf = async (b) => {
      for (let attempt = 0; ; attempt += 1) {
        const s = choose(SOURCE_AFTER, attempt, sources.length);
        if (s >= sources.length) throw new Error(`block ${b.cid}: every source failed (${attempt} tries)`);
        try { const data = await sources[s](b); if (data.length !== b.size) throw new Error(`block ${b.cid} has ${data.length} bytes, not ${b.size}`); return data; }
        catch (e) { last = e; retries += 1; }
      }
    };
    let last = null;
    const done = new Set(); let ready = 0, next = 0, waits = 0;
    await Promise.all(Array.from({ length: parallel }, async () => {
      while (next < blocks.length) {
        const i = choose(ORDER, next++), b = blocks[i];
        for (let c = Atomics.load(ctrl, 1); !choose(MAY_START, i, c); c = Atomics.load(ctrl, 1)) { waits += 1; await Atomics.waitAsync(ctrl, 1, c).value; }
        let data;
        try { data = await payloadOf(b); } catch (e) { throw last ?? e; }
        slots.set(data, (i % ring) * 262144);
        done.add(i);
        while (done.has(ready)) { done.delete(ready); ready += 1; }
        Atomics.store(ctrl, 0, ready); Atomics.notify(ctrl, 0);
      }
    }));
    postMessage({ say: `wasm: streamed ${blocks.length} blocks (${size} bytes) by κ${ranged ? ` as ranges from ${new URL(ranged).host}` : ""}, each checked; the plan (LexLean's Load.Plan) chose ${parallel} at a time, at most ${ring} held; ${retries} retries; ${((performance.now() - t) / 1000).toFixed(2)} s; the loader waited for the program ${waits} times` });
  } catch (e) { fail(e); }
};
