import { test } from "node:test";
import assert from "node:assert/strict";
import { ready } from "../hash.mjs";
import { PAYLOAD, encode, cidOfBlock, Link } from "../kappa-blocks.mjs";
import { blocksOf } from "../kappa-tree.mjs";
import { toCustody, recoverCustody, readCustody, challenge, CUSTODY_KIND } from "../kappa-custody.mjs";

await ready;
const bytesOf = (n) => { const b = new Uint8Array(n); for (let i = 0; i < n; i += 1) b[i] = (i * 29 + (i >> 10)) & 255; return b; };
const holding = (blocks, drop = new Set()) => async (cid) => (drop.has(cid) ? null : blocks.get(cid) ?? null);
const blocksOfPart = async (list, blocks) => [list, ...(await blocksOf(list, holding(blocks))).blocks.map((b) => b.cid)];

// Three holders, one per part (each also has the record); a getter that asks the holders still up, in order.
async function holdersOf(c) {
  const maps = [];
  for (const list of c.parts) { const m = new Map([[c.record, c.blocks.get(c.record)]]); for (const cid of await blocksOfPart(list, c.blocks)) m.set(cid, c.blocks.get(cid)); maps.push(m); }
  return (down = []) => async (cid) => { for (const [i, m] of maps.entries()) if (!down.includes(i) && m.has(cid)) return m.get(cid); return null; };
}

test("custody: any two of three holders give the object back, for odd, even, empty and multi-block sizes", async () => {
  for (const n of [0, 1, 2, 7, PAYLOAD * 2 + 1, PAYLOAD * 3]) {
    const bytes = bytesOf(n), c = toCustody(bytes), up = await holdersOf(c);
    for (const down of [[], [0], [1], [2]]) assert.deepEqual(await recoverCustody(c.record, up(down)), bytes, `${n} bytes, holder ${down} down`);
    if (n > 2) await assert.rejects(recoverCustody(c.record, up([0, 2])), { code: "custody.parts" });
  }
});

test("custody: a record that lies about its object or its parts is refused", async () => {
  const bytes = bytesOf(PAYLOAD + 3), c = toCustody(bytes), r = await readCustody(c.record, holding(c.blocks));
  const put = (v) => { const b = encode(v), cid = cidOfBlock(b); c.blocks.set(cid, b); return cid; };
  const other = toCustody(bytesOf(PAYLOAD + 5)); for (const [k, v] of other.blocks) c.blocks.set(k, v);
  const rec = (object, parts, part = r.part) => put({ kind: CUSTODY_KIND, object: new Link(object), size: r.size, part, parts: parts.map((p) => new Link(p)) });
  await assert.rejects(recoverCustody(rec(other.parts[0], r.parts), holding(c.blocks)), { code: "custody.object" });
  const drop = async (list) => new Set(await blocksOfPart(list, c.blocks));
  await assert.rejects(recoverCustody(rec(r.object, [r.parts[0], r.parts[1], other.parts[2]]), holding(c.blocks, await drop(other.parts[2]))), { code: "custody.parity" }, "the part not read is checked too");
  await assert.rejects(recoverCustody(rec(r.object, [r.parts[0], r.parts[1], other.parts[2]]), holding(c.blocks, await drop(r.parts[1]))), { code: "custody.parts" }, "a part of the wrong length does not count");
  await assert.rejects(readCustody(rec(r.object, r.parts, r.part + 1), holding(c.blocks)), { code: "custody.shape" });
  assert.deepEqual(await recoverCustody(c.record, holding(c.blocks)), bytes);
});

test("custody: a challenge passes only for a holder that can give the chosen block", async () => {
  const c = toCustody(bytesOf(PAYLOAD * 4 + 9));
  assert.equal(await challenge(c.parts[1], holding(c.blocks), 0.7), true);
  const { blocks } = await blocksOf(c.parts[1], holding(c.blocks));
  const k = Math.floor(0.7 * blocks.length);
  assert.equal(await challenge(c.parts[1], holding(c.blocks, new Set([blocks[k].cid])), 0.7), false);
  const tampered = new Map(c.blocks); const t = Uint8Array.from(c.blocks.get(blocks[k].cid)); t[3] ^= 1; tampered.set(blocks[k].cid, t);
  assert.equal(await challenge(c.parts[1], holding(tampered), 0.7), false);
});

