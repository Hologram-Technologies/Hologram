// Every block made here is one a strict reader of the UOR Containers specification (afflom/containers) accepts:
// canonical DAG-CBOR { data, next? }, at most 262144 payload bytes, linked by a dag-cbor BLAKE3 CIDv1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ready, blake3, toHex } from "../hash.mjs";
import { PAYLOAD, encode, decode, wrap, unwrap, cidOfBlock, Link, toBlocks, fromBlocks } from "../kappa-blocks.mjs";
import { labelOfCid, cidOf } from "../kappa-cid.mjs";
import { toTree } from "../kappa-tree.mjs";
import { putObject, writeBucket } from "../kappa-bucket.mjs";
import { draft, seal } from "../kappa-channel.mjs";
import { toCustody } from "../kappa-custody.mjs";
import { storeChunked } from "../kappa-chunks.mjs";
import { openSources } from "../kappa-sources.mjs";
await ready;

const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const bytesOf = (n, seed = 0) => new Uint8Array(n).map((_, i) => (i * 17 + seed + (i >> 7)) & 255);

// The specification's rules for one block, written out here and sharing no code with the modules under test but the
// CBOR decoder (which refuses anything not canonical).
function strict(cid, bytes) {
  assert.equal(labelOfCid(cid).codec, "dag-cbor", `${cid} is a dag-cbor link`);
  assert.equal(labelOfCid(cid).label, `blake3:${toHex(blake3(bytes))}`, `${cid} is the BLAKE3 of its block`);
  const block = decode(bytes), keys = Object.keys(block).sort().join();
  assert.ok(keys === "data" || keys === "data,next", `${cid} has only data and next, not ${keys}`);
  assert.ok(block.data instanceof Uint8Array && block.data.length <= PAYLOAD, `${cid} carries at most ${PAYLOAD} bytes`);
  if (block.next) { assert.ok(block.next instanceof Link && labelOfCid(block.next.cid).codec === "dag-cbor"); assert.ok(block.data.length > 0, "no empty payload before a next"); }
}

test("the specification's vector: the object abc is one block with these bytes and this κ", () => {
  const { root, blocks } = toBlocks(new TextEncoder().encode("abc"));
  assert.equal(blocks.size, 1);
  assert.equal(hex(blocks.get(root)), "a1646461746143616263");
  const { label } = labelOfCid(root);
  assert.match(label, /^blake3:7185[0-9a-f]{56}f553$/);
});

test("every block of an object, its block list, a bucket, a promotion and a custody record passes a strict reader", async () => {
  const all = new Map(), take = (m) => { for (const [c, b] of m) all.set(c, b); };
  const big = toTree(bytesOf(3 * PAYLOAD + 5), { fanout: 2 }); take(big.blocks);
  const entries = new Map();
  for (let i = 0; i < 400; i += 1) { const o = putObject(bytesOf(100 + i, i), { type: "text/plain" }); take(o.blocks); entries.set(`dir/${i}`, o.entry); }
  const v = writeBucket(entries); take(v.blocks);
  const p = seal(draft({ channel: "c", seq: 0, head: v.version, keys: [new Uint8Array(32).fill(7)], need: 1 }), []); all.set(p.cid, p.bytes);
  take(toCustody(bytesOf(70000, 9)).blocks);
  assert.ok(all.size > 400);
  for (const [cid, bytes] of all) strict(cid, bytes);
});

test("a chunk-stored object's index and block list pass a strict reader; its chunks are the holder's own raw blocks", async () => {
  const data = bytesOf(600000, 3), held = new Map();
  await storeChunked(data.length, async (a, b) => data.subarray(a, b), { put: async (c, b) => { held.set(c, b); } });
  let nodes = 0, chunks = 0;
  for (const [cid, bytes] of held) { if (labelOfCid(cid).codec === "raw") chunks += 1; else { strict(cid, bytes); nodes += 1; } }
  assert.ok(nodes >= 2 && chunks >= 2);
});

test("a chain is read in the sequence layout only: a short block after the first, or an empty last block, is refused", async () => {
  const chain = (payloads) => { const m = new Map(); let next = null; for (const p of [...payloads].reverse()) { const b = encode({ data: p, ...(next ? { next: new Link(next) } : {}) }); next = cidOfBlock(b); m.set(next, b); } return { root: next, get: async (c) => m.get(c) ?? null }; };
  const full = bytesOf(PAYLOAD, 1), ok = chain([bytesOf(8, 2), full, full]);
  assert.equal((await fromBlocks(ok.root, ok.get)).length, 8 + 2 * PAYLOAD);
  for (const bad of [[full, bytesOf(8, 2)], [bytesOf(8, 2), new Uint8Array(0)], [bytesOf(8, 2), bytesOf(8, 3), full]]) {
    const c = chain(bad);
    await assert.rejects(fromBlocks(c.root, c.get), (e) => e.code === "blocks.size");
  }
});

test("a structured value is one { data } block: too large, a bare DAG-CBOR node, or a block with a next is refused", () => {
  const value = { kind: "x", n: 1 };
  assert.deepEqual(unwrap(wrap(value)), value);
  strict(cidOfBlock(wrap(value)), wrap(value));
  assert.throws(() => wrap({ big: new Uint8Array(PAYLOAD) }), (e) => e.code === "blocks.size");
  assert.throws(() => unwrap(encode(value)), (e) => e.code === "blocks.shape");
  assert.throws(() => unwrap(encode({ data: encode(value), next: new Link(cidOfBlock(wrap(value))) })), (e) => e.code === "blocks.shape");
});

test("a CID whose varints are not in their shortest form is refused", () => {
  const B32 = "abcdefghijklmnopqrstuvwxyz234567";
  const b32 = (bytes) => { let out = "", bits = 0, value = 0; for (const b of bytes) { value = (value << 8) | b; bits += 8; while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; } } return bits ? out + B32[(value << (5 - bits)) & 31] : out; };
  const digest = [...blake3(new Uint8Array(1))];
  assert.equal(`b${b32([1, 0x71, 0x1e, 32, ...digest])}`, cidOf(`blake3:${hex(digest)}`, "dag-cbor"));
  assert.throws(() => labelOfCid(`b${b32([0x81, 0x00, 0x71, 0x1e, 32, ...digest])}`), (e) => e.code === "cid.varint");
});

test("a source that sends more bytes than a block can have is struck, even when the hash matches", async () => {
  const huge = bytesOf(262273, 5), cid = cidOfBlock(huge);
  const s = openSources([{ name: "huge", get: async () => huge }], { hedge: 5 });
  assert.equal(await s.get(cid), null);
  assert.deepEqual(s.struck(), ["huge"]);
});
