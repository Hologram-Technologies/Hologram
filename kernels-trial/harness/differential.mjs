// Differential test: R4's SIMD128 kernels against the scalar kernels UORust lifts, on random and edge inputs.
// Usage: node differential.mjs <path to r4_kernels_wasm.wasm> [cases]
import { readFileSync } from "node:fs";

const [file, countArg] = process.argv.slice(2);
const cases = Number(countArg ?? 1_000_000);
const { instance } = await WebAssembly.instantiate(readFileSync(file));
const k = instance.exports;
const base = k.slot();
const mem = () => new DataView(k.memory.buffer);

// A fixed generator (xorshift32), so every run checks the same inputs.
let seed = 0x9e3779b9;
const next = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed; };

function fill(mode) {
  const m = mem();
  for (let i = 0; i < 32; i++) {
    const w8 = mode === 1 ? -128 : mode === 2 ? 127 : (next() & 0xff) - 128;
    m.setInt8(base + i, w8);
  }
  for (let i = 0; i < 16; i++) m.setUint8(base + 32 + i, mode === 1 ? 0x00 : mode === 2 ? 0xff : next() & 0xff);
  for (let i = 0; i < 32; i++) {
    const a = mode === 1 ? 32767 : mode === 2 ? -32768 : (next() & 0xffff) - 32768;
    m.setInt16(base + 48 + 2 * i, a, true);
  }
}

let mismatches = 0;
const t0 = performance.now();
for (let c = 0; c < cases; c++) {
  fill(c === 0 ? 1 : c === 1 ? 2 : 0);
  const a8 = k.i8_scalar(), b8 = k.i8_simd(), a4 = k.i4_scalar(), b4 = k.i4_simd();
  if (a8 !== b8 || a4 !== b4) {
    if (mismatches++ < 5) console.log(`mismatch at case ${c}: i8 ${a8} vs ${b8}, i4 ${a4} vs ${b4}`);
  }
}
const checkMs = performance.now() - t0;

const n = 2_000_000, rate = {};
for (const [name, which] of [["i8_scalar", 0], ["i8_simd", 1], ["i4_scalar", 2], ["i4_simd", 3]]) {
  k.bench(which, 10_000);
  const s = performance.now();
  k.bench(which, n);
  rate[name] = Math.round((n * 32) / ((performance.now() - s) / 1000) / 1e6);
}
const report = { cases: cases * 2, mismatches, checkMs: Math.round(checkMs), megaMacsPerSecond: rate };
console.log(JSON.stringify(report));
process.exit(mismatches === 0 ? 0 : 1);
