// κ trees: an object's bytes as raw leaf blocks of at most 262144 bytes, named by their CIDs (codec raw), listed in
// order by index nodes, canonical DAG-CBOR { size, parts: [Link] } with at most 4096 parts each. The object is named by
// its top node's CID. Unlike a chain, every leaf's CID is known once the index nodes are read, so all leaves can be
// fetched at once, from many holders, and a byte range needs only the leaves it covers. Every block is checked against
// its CID as it arrives; sizes are checked against the nodes that list them.
import { blake3, toHex } from "./hash.mjs";
import { cidOf, labelOfCid } from "./kappa-cid.mjs";
import { Link, encode, decode, cidOfBlock, PAYLOAD } from "./kappa-blocks.mjs";

export const FANOUT = 4096;
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
export const cidOfLeaf = (bytes) => cidOf(`blake3:${toHex(blake3(bytes))}`, "raw");

/** The tree of `bytes`: { root, blocks: Map CID -> bytes, leaves }. The same bytes and fanout always give the same root. */
export function toTree(bytes, { fanout = FANOUT } = {}) {
  if (!(fanout >= 2 && fanout <= FANOUT)) refuse("tree.shape", `fanout is 2 to ${FANOUT}`);
  const blocks = new Map();
  let level = [];
  for (let at = 0; at < bytes.length || level.length === 0; at += PAYLOAD) {
    const leaf = bytes.subarray(at, Math.min(bytes.length, at + PAYLOAD)), cid = cidOfLeaf(leaf);
    blocks.set(cid, leaf); level.push({ cid, size: leaf.length });
    if (bytes.length === 0) break;
  }
  const leaves = level.length;
  do {
    const up = [];
    for (let i = 0; i < level.length; i += fanout) {
      const parts = level.slice(i, i + fanout), size = parts.reduce((n, p) => n + p.size, 0);
      const node = encode({ size, parts: parts.map((p) => new Link(p.cid)) }), cid = cidOfBlock(node);
      blocks.set(cid, node); up.push({ cid, size });
    }
    level = up;
  } while (level.length > 1);
  return { root: level[0].cid, blocks, leaves };
}

// A pool of `parallel` workers over `items`.
async function pool(items, parallel, work) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(parallel, items.length)) }, async () => { while (next < items.length) { const i = next++; await work(items[i], i); } }));
}

async function fetchChecked(cid, get) {
  const bytes = await get(cid);
  if (!bytes) refuse("tree.missing", `block ${cid} is not held`);
  const { codec } = labelOfCid(cid);
  if ((codec === "raw" ? cidOfLeaf(bytes) : cidOfBlock(bytes)) !== cid) refuse("tree.kappa", `block ${cid}: its bytes are not this κ`);
  if (bytes.length > PAYLOAD + 512 * FANOUT) refuse("tree.size", "block too large");
  return { codec, bytes };
}

/**
 * The leaves of the tree named `root`, as [{ cid, offset, size }], reading only index nodes (all of a level at once).
 * Refuses a node that is not { size, parts }, sizes that do not add up, a leaf over 262144 bytes, or a tree whose
 * leaves are not all full but the last (so a leaf's offset is its index times 262144).
 */
export async function leavesOf(root, get, { parallel = 64 } = {}) {
  if (labelOfCid(root).codec !== "dag-cbor") refuse("tree.shape", "a tree is named by an index node");
  // Each entry: { cid, parent } (parent: index in the level above, or -1). Offsets come from the sizes nodes declare,
  // in order, and each parent's children must add up to the parent's size.
  let level = [{ cid: root, parent: -1 }], above = null; const leaves = [];
  for (let depth = 0; level.length; depth += 1) {
    if (depth > 8) refuse("tree.shape", "too deep");
    const nodes = new Array(level.length);
    await pool(level, parallel, async (n, i) => {
      const node = decode((await fetchChecked(n.cid, get)).bytes);
      if (!node || typeof node !== "object" || Object.keys(node).sort().join() !== "parts,size" || !Number.isSafeInteger(node.size) || node.size < 0 || !Array.isArray(node.parts) || !node.parts.length || node.parts.length > FANOUT || node.parts.some((p) => !(p instanceof Link))) refuse("tree.shape", "an index node is { size, parts: [Link] }");
      nodes[i] = node;
    });
    const at = above ? above.map((p) => p.offset) : [0];
    for (const [i, n] of level.entries()) { n.size = nodes[i].size; n.offset = at[Math.max(0, n.parent)]; if (n.parent >= 0) at[n.parent] += n.size; }
    if (above) above.forEach((p, i) => { if (at[i] !== p.offset + p.size) refuse("tree.size", `node ${p.cid} says ${p.size} bytes; its parts add to ${at[i] - p.offset}`); });
    const next = [];
    for (const [i, node] of nodes.entries()) {
      const kinds = new Set(node.parts.map((p) => labelOfCid(p.cid).codec));
      if (kinds.size !== 1) refuse("tree.shape", "a node lists leaves or nodes, not both");
      if (kinds.has("raw")) {
        let offset = level[i].offset, left = node.size;
        for (const p of node.parts) { const size = Math.min(PAYLOAD, left); if (size <= 0 && node.size) refuse("tree.size", "more leaves than bytes"); leaves.push({ cid: p.cid, offset, size }); offset += size; left -= size; }
        if (left > 0) refuse("tree.size", "fewer leaves than bytes");
      } else for (const p of node.parts) next.push({ cid: p.cid, parent: i });
    }
    above = level; level = next;
  }
  for (let i = 0; i < leaves.length; i += 1) if (leaves[i].offset !== i * PAYLOAD) refuse("tree.size", "leaves are full but the last");
  return leaves;
}

/**
 * The bytes from `start` to `end` (default: the whole object) of the tree named `root`, fetched `parallel` blocks at a
 * time through get(cid) -> bytes | null, each checked. Only the leaves the range covers are fetched.
 */
export async function fromTree(root, get, { parallel = 64, start = 0, end = Infinity } = {}) {
  const leaves = await leavesOf(root, get, { parallel });
  const total = leaves.length ? leaves.at(-1).offset + leaves.at(-1).size : 0;
  end = Math.min(end, total); start = Math.max(0, Math.min(start, end));
  const out = new Uint8Array(end - start);
  const wanted = leaves.filter((l) => l.offset < end && l.offset + l.size > start);
  await pool(wanted, parallel, async (l) => {
    const { bytes } = await fetchChecked(l.cid, get);
    if (bytes.length !== l.size) refuse("tree.size", `leaf ${l.cid} has ${bytes.length} bytes, not ${l.size}`);
    const from = Math.max(start, l.offset), to = Math.min(end, l.offset + l.size);
    out.set(bytes.subarray(from - l.offset, to - l.offset), from - start);
  });
  return out;
}
