// zlib's Brotli compression here writes stored meta-blocks (node/zlib.mjs brotliStored): held to Node's own decoder.
import assert from "node:assert/strict";
import test from "node:test";
import { brotliDecompressSync } from "node:zlib";
import { brotliStored } from "../node/zlib.mjs";

test("Brotli as stored meta-blocks: Node's decoder reads back every length, across the 64 KiB block boundary", () => {
  for (const n of [0, 1, 7, 65535, 65536, 65537, 200000]) {
    const input = new Uint8Array(n);
    for (let i = 0; i < n; i += 1) input[i] = (i * 31 + (i >> 8)) & 0xff;
    const back = brotliDecompressSync(brotliStored(input));
    assert.deepEqual(new Uint8Array(back), input, `length ${n}`);
  }
});
