// The shell's JavaScript block code against the same vectors the LexLean model and its generated Rust are held to.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { toBlocks } from "../../../hosts/web/kappa-blocks.mjs";
const v = JSON.parse(readFileSync(new URL("../vectors/blocks.json", import.meta.url), "utf8"));
const hex = (b) => Buffer.from(b).toString("hex");
let checked = 0;
for (const o of v.objects) {
  const payload = o.payload !== undefined ? Buffer.from(o.payload, "hex") : Uint8Array.from({ length: o.payloadLength }, (_, i) => i % 256);
  const { root, blocks } = toBlocks(new Uint8Array(payload));
  assert.equal(blocks.size, o.blocks, o.name);
  assert.equal(root, o.first?.cid ?? o.firstCid, o.name);
  if (o.first) assert.equal(hex(blocks.get(root)), o.first.block, o.name);
  if (o.firstBlockHead) assert.ok(hex(blocks.get(root)).startsWith(o.firstBlockHead), o.name);
  if (o.lastCid) assert.ok(blocks.has(o.lastCid), o.name);
  checked++;
}
console.log(`block vectors, JavaScript: ${checked} objects equal the shared vectors`);
