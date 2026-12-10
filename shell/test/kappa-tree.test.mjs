import { test } from "node:test";
import assert from "node:assert/strict";
import { ready } from "../hash.mjs";
import { toTree, fromTree, leavesOf, FANOUT } from "../kappa-tree.mjs";
import { PAYLOAD, encode, cidOfBlock, Link } from "../kappa-blocks.mjs";

await ready;
const bytesOf = (n, seed = 1) => { const b = new Uint8Array(n); for (let i = 0; i < n; i += 1) b[i] = (i * 31 + seed * 7 + (i >> 9)) & 255; return b; };
const getter = (blocks) => async (cid) => blocks.get(cid) ?? null;

test("trees: bytes back exactly, any size, one level or several", async () => {
  for (const [n, fanout] of [[0, FANOUT], [1, FANOUT], [PAYLOAD, FANOUT], [PAYLOAD + 1, FANOUT], [3 * PAYLOAD - 5, FANOUT], [9 * PAYLOAD + 3, 2], [7 * PAYLOAD, 3]]) {
    const bytes = bytesOf(n), { root, blocks, leaves } = toTree(bytes, { fanout });
    assert.equal(leaves, Math.max(1, Math.ceil(n / PAYLOAD)));
    assert.ok(root.startsWith("bafyr4i"));
    assert.deepEqual(await fromTree(root, getter(blocks)), bytes, `${n} bytes, fanout ${fanout}`);
    assert.equal(toTree(bytes, { fanout }).root, root, "the same bytes give the same root");
  }
});

test("trees: leaves are fetched at once, and a range fetches only the leaves it covers", async () => {
  const bytes = bytesOf(40 * PAYLOAD + 11), { root, blocks } = toTree(bytes);
  let now = 0, most = 0, asked = 0;
  const slow = async (cid) => { now += 1; asked += 1; most = Math.max(most, now); await new Promise((r) => setTimeout(r, 5)); now -= 1; return blocks.get(cid); };
  assert.deepEqual(await fromTree(root, slow, { parallel: 16 }), bytes);
  assert.equal(most, 16);
  asked = 0;
  const part = await fromTree(root, slow, { start: 5 * PAYLOAD - 3, end: 6 * PAYLOAD + 4 });
  assert.deepEqual(part, bytes.subarray(5 * PAYLOAD - 3, 6 * PAYLOAD + 4));
  assert.equal(asked, 1 + 3, "the index node and three leaves");
});

test("trees: tampered, missing, lying sizes and mixed nodes are refused", async () => {
  const bytes = bytesOf(5 * PAYLOAD + 9), { root, blocks } = toTree(bytes);
  const leaf = [...blocks.keys()].find((c) => c.startsWith("bafkr4i"));
  const bad = new Map(blocks); const t = Uint8Array.from(blocks.get(leaf)); t[0] ^= 1; bad.set(leaf, t);
  await assert.rejects(fromTree(root, getter(bad)), { code: "tree.kappa" });
  const gone = new Map(blocks); gone.delete(leaf);
  await assert.rejects(fromTree(root, getter(gone)), { code: "tree.missing" });
  const leaves = await leavesOf(root, getter(blocks));
  const put = (node) => { const b = encode(node), c = cidOfBlock(b); blocks.set(c, b); return c; };
  await assert.rejects(fromTree(put({ size: 5 * PAYLOAD + 10, parts: leaves.map((l) => new Link(l.cid)) }), getter(blocks)), { code: "tree.size" });
  await assert.rejects(fromTree(put({ size: 4 * PAYLOAD, parts: leaves.map((l) => new Link(l.cid)) }), getter(blocks)), { code: "tree.size" });
  await assert.rejects(fromTree(put({ size: bytes.length, parts: [new Link(root), new Link(leaf)] }), getter(blocks)), { code: "tree.shape" });
  await assert.rejects(fromTree(put({ size: bytes.length, parts: [], extra: 1 }), getter(blocks)), { code: "tree.shape" });
  await assert.rejects(fromTree(leaf, getter(blocks)), { code: "tree.shape" });
});
