import { test } from "node:test";
import assert from "node:assert/strict";
import { ready } from "../hash.mjs";
import { toTree, fromTree, blocksOf, FANOUT } from "../kappa-tree.mjs";
import { PAYLOAD, encode, decode, wrap, cidOfBlock, Link, toBlocks, fromBlocks } from "../kappa-blocks.mjs";

await ready;
const bytesOf = (n, seed = 1) => { const b = new Uint8Array(n); for (let i = 0; i < n; i += 1) b[i] = (i * 31 + seed * 7 + (i >> 9)) & 255; return b; };
const getter = (blocks) => async (cid) => blocks.get(cid) ?? null;

test("block lists: the same chain as kappa-blocks, read back exactly, one level or several", async () => {
  for (const [n, fanout] of [[0, FANOUT], [1, FANOUT], [PAYLOAD, FANOUT], [PAYLOAD + 1, FANOUT], [3 * PAYLOAD - 5, FANOUT], [9 * PAYLOAD + 3, 2], [7 * PAYLOAD, 3]]) {
    const bytes = bytesOf(n), { root, chain, blocks } = toTree(bytes, { fanout });
    assert.equal(chain, toBlocks(bytes).root, "the object is still the chain");
    assert.deepEqual(await fromBlocks(chain, getter(blocks)), bytes, "the chain reads on its own");
    assert.deepEqual(await fromTree(root, getter(blocks)), bytes, `${n} bytes, fanout ${fanout}`);
    assert.equal(toTree(bytes, { fanout }).root, root);
  }
});

test("block lists: blocks are fetched at once, and a range fetches only the blocks it covers", async () => {
  const bytes = bytesOf(40 * PAYLOAD + 11), { root, blocks } = toTree(bytes);
  let now = 0, most = 0, asked = 0;
  const slow = async (cid) => { now += 1; asked += 1; most = Math.max(most, now); await new Promise((r) => setTimeout(r, 5)); now -= 1; return blocks.get(cid); };
  assert.deepEqual(await fromTree(root, slow, { parallel: 16 }), bytes);
  assert.equal(most, 16);
  asked = 0;
  const first = 11; // the short block comes first
  const from = first + 5 * PAYLOAD - 3, to = first + 6 * PAYLOAD + 4;
  assert.deepEqual(await fromTree(root, slow, { start: from, end: to }), bytes.subarray(from, to));
  assert.equal(asked, 1 + 3, "the index node and three blocks");
  assert.deepEqual(await fromTree(root, slow, { start: 3, end: 9 }), bytes.subarray(3, 9));
});

test("block lists: tampered, missing, reordered, lying sizes and foreign chains are refused", async () => {
  const bytes = bytesOf(5 * PAYLOAD + 9), { root, chain, blocks } = toTree(bytes);
  const { blocks: list } = await blocksOf(root, getter(blocks));
  const leaf = list[2].cid;
  const bad = new Map(blocks); const t = Uint8Array.from(blocks.get(leaf)); t[5] ^= 1; bad.set(leaf, t);
  await assert.rejects(fromTree(root, getter(bad)), { code: "tree.kappa" });
  const gone = new Map(blocks); gone.delete(leaf);
  await assert.rejects(fromTree(root, getter(gone)), { code: "tree.missing" });
  const put = (node) => { const b = wrap(node), c = cidOfBlock(b); blocks.set(c, b); return c; };
  const links = list.map((b) => new Link(b.cid));
  const swapped = [links[0], links[2], links[1], ...links.slice(3)];
  await assert.rejects(fromTree(put({ size: bytes.length, chain: new Link(chain), blocks: swapped }), getter(blocks)), { code: "tree.shape" });
  await assert.rejects(fromTree(put({ size: bytes.length + 1, chain: new Link(chain), blocks: links }), getter(blocks)), { code: "tree.size" });
  await assert.rejects(fromTree(put({ size: bytes.length, chain: new Link(chain), blocks: links.slice(1) }), getter(blocks)), { code: "tree.shape" });
  const other = toTree(bytesOf(PAYLOAD, 9)); for (const [c, b] of other.blocks) blocks.set(c, b);
  await assert.rejects(fromTree(put({ size: bytes.length, chain: new Link(other.chain), blocks: links }), getter(blocks)), { code: "tree.shape" });
  await assert.rejects(fromTree(put({ size: bytes.length, chain: new Link(chain), blocks: links, extra: 1 }), getter(blocks)), { code: "tree.shape" });
  assert.ok(decode(blocks.get(chain)).next, "the chain's own links are untouched");
});

test("block lists, streamed: the same chain, nodes and root as toTree, end-first windows, nothing held whole", async () => {
  const { toTreeStreaming } = await import("../kappa-tree.mjs");
  for (const [n, fanout, window] of [[0, FANOUT, 64], [1, FANOUT, 64], [PAYLOAD, FANOUT, 1], [PAYLOAD * 9 + 3, 2, 4], [PAYLOAD * 7, 3, 64], [PAYLOAD * 20 + 1, FANOUT, 3]]) {
    const bytes = bytesOf(n), want = toTree(bytes, { fanout }), got = new Map(); let biggest = 0, order = [];
    const r = await toTreeStreaming(n, async (a, b) => { biggest = Math.max(biggest, b - a); return bytes.slice(a, b); }, async (cid, b, kind) => { got.set(cid, b); order.push(kind); }, { fanout, window });
    assert.equal(r.root, want.root, `${n} bytes`); assert.equal(r.chain, want.chain);
    assert.deepEqual([...got.keys()].sort(), [...want.blocks.keys()].sort());
    for (const [c, b] of got) assert.deepEqual(b, want.blocks.get(c));
    assert.ok(biggest <= window * PAYLOAD);
    assert.ok(order.lastIndexOf("block") < order.indexOf("node"), "chain blocks first, then nodes");
  }
});
