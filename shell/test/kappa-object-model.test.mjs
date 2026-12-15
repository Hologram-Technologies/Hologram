// The model of the object (hub/app/src/Kappa/ObjectRoute.lex.tex) and the shell's own block code say the same bytes:
// every example the model states for a block, a chain link, a CID and a chain's sizes is made again here.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PAYLOAD, Link, cidOfBlock, decode, encode, wrap } from "../kappa-blocks.mjs";
import { cidOf } from "../kappa-cid.mjs";

const model = await readFile(new URL("../../hub/app/src/Kappa/ObjectRoute.lex.tex", import.meta.url), "utf8");
const bytes = (hex) => Uint8Array.from(Buffer.from(hex, "hex")), hex = (b) => Buffer.from(b).toString("hex");
const examples = [...model.matchAll(/request := 0x([0-9a-f]+), response := 0x([0-9a-f]+)/g)].map(([, q, a]) => [bytes(q), bytes(a)]);
const of = (sub) => examples.filter(([q]) => q[1] === sub), text = (b) => new TextDecoder().decode(b);
const cid = (digest) => cidOf(`blake3:${hex(digest)}`, "dag-cbor");

test("a wrapped value is the shell's block, whatever order its fields came in", () => {
  const made = of(1).filter(([, a]) => a[0] === 0xa1);
  assert.ok(made.length >= 3);
  for (const [q, a] of made) {
    const value = {};
    for (let i = 3, left = q[2]; left > 0; left -= 1) {
      const key = text(q.subarray(i + 1, i + 1 + q[i])), at = i + 1 + q[i], size = Buffer.from(q.buffer, at, 4).readUInt32BE();
      value[key] = decode(q.slice(at + 4, at + 4 + size)); i = at + 4 + size;
    }
    assert.equal(hex(wrap(value)), hex(a));
  }
});
test("a payload's block, and one that links on, are the shell's", () => {
  assert.ok(of(2).length && of(3).length);
  for (const [q, a] of of(2)) assert.equal(hex(encode({ data: q.slice(2) })), hex(a));
  for (const [q, a] of of(3)) assert.equal(hex(encode({ data: q.slice(34), next: new Link(cid(q.subarray(2, 34))) })), hex(a));
});
test("a digest's CID text is the shell's", () => {
  const whole = of(4).filter(([q]) => q.length === 34);
  assert.ok(whole.length >= 4);
  for (const [q, a] of whole) assert.equal(cid(q.subarray(2)), text(a));
  assert.ok(whole.some(([, a]) => text(a) === cidOfBlock(of(1)[0][1])), "one of them names the first example's own block");
});
test("a chain's sizes are the shell's cut: every payload full but the first", () => {
  assert.ok(of(5).length);
  for (const [q, a] of of(5)) {
    const size = Number(Buffer.from(q).readBigUInt64BE(2)), blocks = Math.max(1, Math.ceil(size / PAYLOAD));
    assert.deepEqual([Number(Buffer.from(a).readBigUInt64BE(0)), Number(Buffer.from(a).readBigUInt64BE(8))], [blocks, size - (blocks - 1) * PAYLOAD]);
  }
});
