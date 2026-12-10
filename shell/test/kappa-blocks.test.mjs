// A chain of named blocks read as a checked stream (shell/kappa-blocks.mjs).
import assert from "node:assert/strict";
import { test } from "node:test";
import { blake3, toHex } from "../hash.mjs";
import { MOST, blockName, blockRead, blockStream, blockWrite, blocksOf, contentOf } from "../kappa-blocks.mjs";

const bytesOf = (n, seed = 7) => { const out = new Uint8Array(n); let x = seed; for (let i = 0; i < n; i += 1) { x = (x * 1103515245 + 12345) & 0x7fffffff; out[i] = x >> 16; } return out; };
const code = async (run) => { try { await run(); return null; } catch (error) { return error.code ?? String(error); } };

test("a block is written in one form and read back, at each length's header", () => {
  for (const n of [0, 1, 23, 24, 255, 256, 65535, 65536, MOST]) {
    const data = bytesOf(n);
    const last = blockWrite(data);
    assert.deepEqual(blockRead(last), { data, next: null }, `${n}`);
    if (n === 0) continue;
    const linked = blockWrite(data, "ab".repeat(32));
    assert.equal(blockRead(linked).next, "ab".repeat(32));
    assert.deepEqual(blockRead(linked).data, data);
  }
  assert.equal(blockWrite(bytesOf(MOST), "00".repeat(32)).length, 262201, "a full block with a link");
  assert.equal(blockWrite(bytesOf(MOST)).length, 262155, "a full last block");
});

test("a block of any other shape is refused", async () => {
  const good = blockWrite(bytesOf(300), "cd".repeat(32));
  const cases = {
    trailing: Uint8Array.from([...blockWrite(bytesOf(5)), 0]),
    "long header": Uint8Array.from([0xa1, 0x64, 0x64, 0x61, 0x74, 0x61, 0x58, 5, 1, 2, 3, 4, 5]),
    "wrong key": Uint8Array.from([0xa1, 0x64, 0x64, 0x61, 0x74, 0x62, 0x40]),
    "three parts": Uint8Array.from([0xa3, ...good.subarray(1)]),
    "cut link": good.subarray(0, good.length - 1),
    "other hash": (() => { const b = good.slice(); b[b.length - 34] = 0x12; return b; })(),
    "empty with a link": Uint8Array.from([0xa2, 0x64, 0x64, 0x61, 0x74, 0x61, 0x40, ...good.subarray(good.length - 46)]),
  };
  for (const [name, bytes] of Object.entries(cases)) assert.match(await code(() => blockRead(bytes)), /^block\./, name);
  assert.equal(await code(() => blockWrite(bytesOf(MOST + 1))), "block.data");
  assert.equal(await code(() => blockWrite(new Uint8Array(0), "ab".repeat(32))), "block.next");
});

test("content is cut from the end, streamed in order, and is the same bytes", async () => {
  for (const n of [0, 1, MOST, MOST + 1, 3 * MOST + 4321]) {
    const content = bytesOf(n, n + 1);
    const { name, blocks } = blocksOf(content);
    assert.equal(blocks.size, Math.max(1, Math.ceil(n / MOST)), `${n}`);
    const sizes = [];
    for await (const data of blockStream(name, async (at) => blocks.get(at))) sizes.push(data.length);
    assert.deepEqual(sizes.slice(1), sizes.slice(1).map(() => MOST), "only the first block may be short");
    const read = await contentOf(name, async (at) => blocks.get(at));
    assert.deepEqual(read.bytes, content);
    assert.equal(read.label, `blake3:${toHex(blake3(content))}`);
    assert.notEqual(read.label, `blake3:${name}`, "the content's κ and the first block's name are two kinds");
  }
});

test("a block that is not the one named is refused before any of it is given out", async () => {
  const content = bytesOf(2 * MOST + 10);
  const { name, blocks } = blocksOf(content);
  const names = [...blocks.keys()];
  const altered = new Map(blocks);
  const second = blocks.get(names[1]).slice(); second[100] ^= 1;
  altered.set(names[1], second);
  const got = [];
  const why = await code(async () => { for await (const data of blockStream(name, async (at) => altered.get(at))) got.push(data.length); });
  assert.equal(why, "block.name");
  assert.equal(got.length, 1, "the first block was given, the altered one was not");
  assert.equal(await code(async () => { for await (const _ of blockStream(name, async () => undefined)) { /* none */ } }), "block.name");
  assert.equal(await code(async () => { for await (const _ of blockStream("xyz", async () => null)) { /* none */ } }), "block.name");
  assert.equal(await code(async () => { for await (const _ of blockStream(name, async (at) => blocks.get(at), { most: 2 })) { /* none */ } }), "block.long");
});

test("a block already held is not asked for again", async () => {
  const content = bytesOf(2 * MOST + 10);
  const { name, blocks } = blocksOf(content);
  const held = new Map();
  let asked = 0;
  const get = async (at) => { asked += 1; return blocks.get(at); };
  await contentOf(name, get, { held });
  assert.equal(asked, 3);
  await contentOf(name, get, { held });
  assert.equal(asked, 3);
  const changed = content.slice(); changed[0] ^= 1;
  const again = blocksOf(changed);
  for (const [at, bytes] of again.blocks) blocks.set(at, bytes);
  await contentOf(again.name, get, { held });
  assert.equal(asked, 4, "a change at the start asks for one new block: the tail is shared");
});
