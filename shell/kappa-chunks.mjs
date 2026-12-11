// kappa-chunks.mjs: storing objects as content-defined chunks while serving them as the containers spec's blocks.
//
// The spec's blocks ({data, next?}, cut from the end, each naming the next) give every object one address that any
// reader checks. But a block's address covers the next block's address, so an edit anywhere changes every block
// before it: an appended tail shares nothing with the old object. So a holder keeps chunks cut by content instead,
// each a raw block addressed by its BLAKE3 (an edit changes only the chunks it touches), and rebuilds any spec block
// from them when asked, checking the rebuilt bytes against the block's address before giving them out.
//
// Chunks: a gear rolling hash over the bytes; a chunk ends where the hash's top 16 bits are zero, after at least
// 8 KiB and at most 128 KiB (about 64 KiB on average). The gear table is the first 1024 bytes of BLAKE3's extended
// output of "hologram.chunks/1 gear", read as 256 little-endian 32-bit words. Cuts depend only on the bytes, so the
// same bytes cut the same way wherever they sit in an object.
//
// κ addressing: every chunk and index node is named by its κ label, "blake3:" and the lowercase hex BLAKE3 of its
// canonical bytes (the UOR-ADDR label form, on its BLAKE3 axis); a chunk's canonical bytes are the chunk itself. A
// CID (raw for chunks, dag-cbor for index nodes, multihash BLAKE3-256) only carries that label: kappaOf(cid) gives it.
//
// An object's chunk index, { kind: "hologram.chunks/2", list, size, part: [Link], lens: [n] } for at most 4096 chunks,
// or { kind, list, size, tree: [Link], lens: [n] } above that, names the object's block list (kappa-tree.mjs) so the
// spec blocks can be rebuilt in order. Every key is four bytes long, so the map's keys sort the same by DAG-CBOR's rule
// (length, then bytes) and by RFC 8949 §4.2.1's (bytes), which UOR-ADDR's CBOR realization uses: one encoding is
// canonical under both, and its κ label is the BLAKE3 of exactly those bytes. Chunk indexes and block lists are
// stored; spec blocks are not.
import { blake3, toHex } from "./hash.mjs";
import { cidOf, labelOfCid } from "./kappa-cid.mjs";
import { encode, wrap, unwrap, Link, cidOfBlock, PAYLOAD } from "./kappa-blocks.mjs";
import { toTreeStreaming, blocksOf } from "./kappa-tree.mjs";

export const CHUNKS_KIND = "hologram.chunks/2";
export const MIN = 8192, MAX = 131072, FANOUT = 4096;
const MASK = 0xffff0000;
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const GEAR = (() => { const b = blake3(new TextEncoder().encode("hologram.chunks/1 gear"), 1024), g = new Uint32Array(256); for (let i = 0; i < 256; i += 1) g[i] = (b[4 * i] | (b[4 * i + 1] << 8) | (b[4 * i + 2] << 16) | (b[4 * i + 3] << 24)) >>> 0; return g; })();
/** The κ label of a chunk: "blake3:" and the hex BLAKE3 of its bytes. */
export const kappaOfChunk = (bytes) => `blake3:${toHex(blake3(bytes))}`;
export const cidOfChunk = (bytes) => cidOf(kappaOfChunk(bytes), "raw");
/** The κ label a CID carries. */
export const kappaOf = (cid) => labelOfCid(cid).label;

/** A chunker fed bytes in any pieces: push(bytes) gives the chunks that piece completed, finish() the last one. */
export function chunker() {
  let held = [], heldLength = 0, h = 0;
  const take = (pieces, n) => { const out = new Uint8Array(n); let at = 0; for (const p of pieces) { out.set(p, at); at += p.length; } return out; };
  return {
    push(bytes) {
      const done = []; let start = 0;
      for (let i = 0; i < bytes.length; i += 1) {
        h = ((h << 1) + GEAR[bytes[i]]) >>> 0;
        const n = heldLength + i + 1 - start;
        if ((n >= MIN && (h & MASK) === 0) || n >= MAX) { done.push(take([...held, bytes.subarray(start, i + 1)], n)); held = []; heldLength = 0; start = i + 1; h = 0; }
      }
      if (start < bytes.length) { held.push(bytes.slice(start)); heldLength += bytes.length - start; }
      return done;
    },
    finish() { const last = heldLength ? [take(held, heldLength)] : []; held = []; heldLength = 0; h = 0; return last; },
  };
}

/** The chunks of bytes held whole. */
export function chunksOf(bytes) { const c = chunker(); return [...c.push(bytes), ...c.finish()]; }

/**
 * Stores an object of `size` bytes read through readRange(start, end) as chunks: put(cid, bytes) receives each new
 * chunk, the block list's nodes and the chunk index, never a spec block. Gives { index, list, chain, size, chunks,
 * fresh } where fresh counts the chunk bytes put that `has(cid)` did not already hold.
 */
export async function storeChunked(size, readRange, { put, has = async () => false, window = 64 } = {}) {
  const tree = await toTreeStreaming(size, readRange, async (cid, bytes, kind) => { if (kind === "node") await put(cid, bytes); }, { window });
  const c = chunker(), links = [], lengths = []; let fresh = 0;
  const keep = async (chunk) => { const cid = cidOfChunk(chunk); if (!(await has(cid))) { await put(cid, chunk); fresh += chunk.length; } links.push(cid); lengths.push(chunk.length); };
  const step = window * PAYLOAD;
  for (let at = 0; at < size; at += step) for (const chunk of c.push(await readRange(at, Math.min(size, at + step)))) await keep(chunk);
  for (const chunk of c.finish()) await keep(chunk);
  const index = await indexOf(tree.root, size, links, lengths, put);
  return { index, kappa: kappaOf(index), list: tree.root, chain: tree.chain, size, chunks: links.length, fresh };
}

async function indexOf(list, size, links, lengths, put) {
  const node = (fields) => { const bytes = wrap({ kind: CHUNKS_KIND, list: new Link(list), ...fields }); return { cid: cidOfBlock(bytes), bytes }; };
  let level = [];
  for (let i = 0; i < Math.max(1, links.length); i += FANOUT) {
    const ls = lengths.slice(i, i + FANOUT), n = node({ size: ls.reduce((a, b) => a + b, 0), part: links.slice(i, i + FANOUT).map((c) => new Link(c)), lens: ls });
    await put(n.cid, n.bytes); level.push({ cid: n.cid, size: ls.reduce((a, b) => a + b, 0) });
  }
  while (level.length > 1) {
    const up = [];
    for (let i = 0; i < level.length; i += FANOUT) {
      const part = level.slice(i, i + FANOUT), s = part.reduce((a, p) => a + p.size, 0), n = node({ size: s, tree: part.map((p) => new Link(p.cid)), lens: part.map((p) => p.size) });
      await put(n.cid, n.bytes); up.push({ cid: n.cid, size: s });
    }
    level = up;
  }
  return level[0].cid;
}

async function checked(cid, get, what) {
  const bytes = await get(cid);
  if (!bytes) refuse("chunks.missing", `${what} ${cid} is not held`);
  if (cidOfBlock(bytes) !== cid) refuse("chunks.kappa", `${what} ${cid}: its bytes are not this κ`);
  return bytes;
}

/** Reads a chunk index: { list, size, chunks: [{ cid, start, end }] }, every node checked. */
export async function readIndex(index, get) {
  const out = []; let list = null, total = null;
  const walk = async (cid, at, depth) => {
    if (depth > 4) refuse("chunks.shape", "too deep");
    const n = unwrap(await checked(cid, get, "chunk index"));
    const keys = n && typeof n === "object" ? Object.keys(n).sort().join() : "";
    if (n?.kind !== CHUNKS_KIND || !(n.list instanceof Link) || !Number.isSafeInteger(n.size) || (keys !== "kind,lens,list,part,size" && keys !== "kind,lens,list,size,tree")) refuse("chunks.shape", "a chunk index node is { kind, list, size, part | tree, lens }");
    list ??= n.list.cid; total ??= n.size;
    if (n.list.cid !== list) refuse("chunks.shape", "an index node names another list");
    const parts = n.part ?? n.tree, sizes = n.lens;
    if (!Array.isArray(parts) || !Array.isArray(sizes) || parts.length !== sizes.length || parts.length > FANOUT || parts.some((p) => !(p instanceof Link)) || sizes.some((s) => !Number.isSafeInteger(s) || s < 0) || sizes.reduce((a, b) => a + b, 0) !== n.size) refuse("chunks.shape", "an index node's parts and sizes disagree");
    for (let i = 0; i < parts.length; i += 1) {
      if (n.part) { if (sizes[i] < 1 || sizes[i] > MAX) refuse("chunks.shape", "a chunk is 1 to 131072 bytes"); out.push({ cid: parts[i].cid, start: at, end: at + sizes[i] }); }
      else await walk(parts[i].cid, at, depth + 1);
      at += sizes[i];
    }
  };
  await walk(index, 0, 0);
  return { list, size: total, chunks: out };
}

/**
 * A block source over chunk-stored objects: get(cid) gives a held block as `base` holds it, or rebuilds a spec block
 * of a learned object from its chunks and gives it only if its bytes are that block's κ. learn(index) makes an
 * object's spec blocks answerable (one read of its index and block list).
 */
export function chunkedSource(base) {
  const known = new Map(); // spec block CID -> { order, i, chunks, size }
  async function learn(index) {
    const { list, size, chunks } = await readIndex(index, base);
    const { blocks, size: listSize } = await blocksOfList(list, base);
    if (listSize !== size) refuse("chunks.size", "the chunk index and the block list give different sizes");
    const o = { order: blocks, chunks, size };
    blocks.forEach((cid, i) => known.set(cid, { o, i }));
    return { list, size, blocks: blocks.length };
  }
  async function range(o, start, end) {
    const out = new Uint8Array(end - start); let lo = 0, hi = o.chunks.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (o.chunks[m].start <= start) lo = m; else hi = m - 1; }
    for (let k = lo; k < o.chunks.length && o.chunks[k].start < end; k += 1) {
      const c = o.chunks[k], bytes = await base(c.cid);
      if (!bytes) refuse("chunks.missing", `chunk ${c.cid} is not held`);
      if (bytes.length !== c.end - c.start || cidOfChunk(bytes) !== c.cid) refuse("chunks.kappa", `chunk ${c.cid}: its bytes are not this κ`);
      const from = Math.max(start, c.start), to = Math.min(end, c.end);
      out.set(bytes.subarray(from - c.start, to - c.start), from - start);
    }
    return out;
  }
  async function get(cid) {
    const held = await base(cid); if (held) return held;
    const k = known.get(cid); if (!k) return null;
    const { o, i } = k, n = o.order.length, first = o.size - PAYLOAD * (n - 1), start = i === 0 ? 0 : first + PAYLOAD * (i - 1), end = i === 0 ? first : start + PAYLOAD;
    const block = encode({ data: await range(o, start, end), ...(i + 1 < n ? { next: new Link(o.order[i + 1]) } : {}) });
    if (cidOfBlock(block) !== cid) refuse("chunks.kappa", `rebuilt block ${cid} is not this κ: a chunk or the index is wrong`);
    return block;
  }
  return { get, learn };
}

async function blocksOfList(list, get) {
  const r = await blocksOf(list, get);
  return { blocks: r.blocks.map((b) => b.cid), size: r.size };
}
