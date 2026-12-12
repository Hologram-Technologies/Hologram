// Canonical DAG-CBOR and block chains, against values fixed by RFC 8949 and the IPLD DAG-CBOR rules.
import assert from "node:assert/strict";
import test from "node:test";
import { ready } from "../hash.mjs";
import { encode, decode, Link, toBlocks, fromBlocks, PAYLOAD, cidOfBlock } from "../kappa-blocks.mjs";
import { cidOf, labelOfCid } from "../kappa-cid.mjs";
await ready;
const hex = (b) => Buffer.from(b).toString("hex");

test("encodings fixed by RFC 8949 and DAG-CBOR: integers shortest, keys by length then bytes, tag 42 for links", () => {
  assert.equal(hex(encode(0)), "00"); assert.equal(hex(encode(23)), "17"); assert.equal(hex(encode(24)), "1818");
  assert.equal(hex(encode(1000)), "1903e8"); assert.equal(hex(encode(1000000)), "1a000f4240"); assert.equal(hex(encode(-1)), "20");
  assert.equal(hex(encode("a")), "6161"); assert.equal(hex(encode(new Uint8Array([1, 2]))), "420102");
  assert.equal(hex(encode([1, [2, 3]])), "8201820203");
  assert.equal(hex(encode({ b: 1, a: 2, aa: 3 })), "a3616102616201626161" + "03");
  const cid = cidOf("blake3:" + "af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262", "raw");
  assert.ok(hex(encode(new Link(cid))).startsWith("d82a5825000155"), "tag 42, 37 bytes, 0x00 then CIDv1 raw");
  assert.throws(() => encode(1.5), (e) => e.code === "cbor.number");
});

test("decoding takes only the canonical form back", () => {
  const v = { data: new Uint8Array([9]), next: new Link(cidOf("blake3:" + "11".repeat(32), "dag-cbor")) };
  const back = decode(encode(v));
  assert.deepEqual([...back.data], [9]); assert.equal(back.next.cid, v.next.cid);
  assert.throws(() => decode(Uint8Array.from([0x18, 0x05])), (e) => e.code === "cbor.canonical", "5 written long");
  assert.throws(() => decode(Uint8Array.from([0xa2, 0x61, 0x62, 0x01, 0x61, 0x61, 0x02])), (e) => e.code === "cbor.canonical", "keys out of order");
  assert.throws(() => decode(Uint8Array.from([0xf9, 0x3c, 0x00])), (e) => e.code === "cbor.simple", "a float");
});

test("an object becomes a chain cut from its end; read back block by block, each checked", async () => {
  for (const n of [0, 5, PAYLOAD, PAYLOAD + 1, 2 * PAYLOAD + 7]) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 31) & 0xff);
    const { root, blocks } = toBlocks(bytes);
    assert.equal(blocks.size, Math.max(1, Math.ceil(n / PAYLOAD)), `${n} bytes`);
    assert.equal(labelOfCid(root).codec, "dag-cbor");
    const back = await fromBlocks(root, async (c) => blocks.get(c) ?? null);
    assert.deepEqual(Buffer.from(back), Buffer.from(bytes));
    if (n > PAYLOAD) { const first = decode(blocks.get(root)); assert.equal(first.data.length, n % PAYLOAD || PAYLOAD); }
  }
  const { root, blocks } = toBlocks(Uint8Array.from({ length: PAYLOAD + 3 }, () => 7));
  const tampered = new Map(blocks); const [k, v] = [...blocks][1]; const bad = Uint8Array.from(v); bad[20] ^= 1; tampered.set(k, bad);
  await assert.rejects(fromBlocks(root, async (c) => tampered.get(c)), (e) => e.code === "blocks.kappa");
  assert.equal(cidOfBlock(blocks.get(root)), root);
});

test("a block cut from a larger buffer at any offset decodes the same", () => {
  const { blocks } = toBlocks(Uint8Array.from({ length: PAYLOAD + 99 }, (_, i) => (i * 31) & 255));
  for (const block of blocks.values()) for (const at of [1, 2, 3, 5]) {
    const big = new Uint8Array(block.length + 8); big.set(block, at);
    assert.deepEqual(decode(big.subarray(at, at + block.length)), decode(block));
  }
});
