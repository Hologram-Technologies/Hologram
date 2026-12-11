// float-free: shows a WebAssembly module or a WGSL shader has no floating point. For wasm it walks every instruction
// of every function and every type, import, local, global and block type, and counts f32/f64/f32x4/f64x2 uses; what
// it cannot read (GC types, newer prefixes) it refuses rather than passes. For WGSL it reads the source, comments
// left out, for float types and float literals. Zero means the file cannot compute with floats.
// Usage: node tools/float-free.mjs <file.wasm|file.wgsl>... ; exit 1 when any float is found.
import { readFileSync } from "node:fs";

const F = new Set([0x7d, 0x7c]); // f32, f64 value types
const SCALAR = (op) => [0x2a, 0x2b, 0x38, 0x39, 0x43, 0x44].includes(op) || (op >= 0x5b && op <= 0x66) ||
  (op >= 0x8b && op <= 0xa6) || (op >= 0xa8 && op <= 0xab) || (op >= 0xae && op <= 0xbf);
const SIMD = (op) => [0x13, 0x14, 0x1f, 0x20, 0x21, 0x22, 0x5e, 0x5f, 0x67, 0x68, 0x69, 0x6a, 0x74, 0x75, 0x7a, 0x94].includes(op) ||
  (op >= 0x41 && op <= 0x4c) || (op >= 0xe0 && op <= 0xff) || (op >= 0x101 && op <= 0x108) || (op >= 0x10d && op <= 0x110);

// WGSL: f32, f16 and their vectors and matrices, the float builtins' shorthands, and any float literal.
export function floatFreeWgsl(text) {
  const src = String(text).replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
  const re = /\b(f16|f32|(?:vec[234]|mat[234]x[234])[fh])\b|(?<![\w.])(?:\d+\.\d*|\.\d+|\d+(?:\.\d*)?[eE][+-]?\d+|\d+[fh])(?![\w.])/g;
  return [...src.matchAll(re)].map((m) => m[0]);
}

export function floatFree(bytes) {
  let p = 8; const found = [];
  if (bytes[6] === 0x01) { // a component: scan each core module it carries
    while (p < bytes.length) { const id = bytes[p++]; let r = 0, s = 0, b; do { b = bytes[p++]; r += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80);
      if (id === 1) found.push(...floatFree(bytes.subarray(p, p + r))); p += r; }
    return found;
  }
  const u = () => { let r = 0, s = 0, b; do { b = bytes[p++]; r += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80); return r; };
  const sleb = () => { let b; do { b = bytes[p++]; } while (b & 0x80); };
  const memarg = () => { const a = u(); if (a & 0x40) u(); u(); };
  const valtype = (where) => { const t = bytes[p++]; if (F.has(t)) found.push(where); else if (t === 0x63 || t === 0x64) sleb(); };
  const blocktype = () => { const t = bytes[p]; if (t === 0x40) p++; else if (F.has(t)) { found.push("block type"); p++; } else if (t >= 0x6f || t === 0x7b || t === 0x7e || t === 0x7f) valtype("block"); else sleb(); };
  const code = (end, untilEnd = false) => {
    while (p < end) {
      if (untilEnd && bytes[p] === 0x0b) { p++; return; }
      const op = bytes[p++];
      if (SCALAR(op)) { found.push(`op 0x${op.toString(16)}`); if (op === 0x43) { p += 4; continue; } if (op === 0x44) { p += 8; continue; } if (op <= 0x39) { memarg(); continue; } continue; }
      if (op === 0x02 || op === 0x03 || op === 0x04 || op === 0x06) blocktype();
      else if ([0x07, 0x08, 0x09, 0x0c, 0x0d, 0x10, 0x12, 0x14, 0x15, 0x18, 0x20, 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x3f, 0x40, 0xd2, 0xd5, 0xd6].includes(op)) u();
      else if (op === 0x0e) { const n = u(); for (let i = 0; i <= n; i++) u(); }
      else if (op === 0x11 || op === 0x13) { u(); u(); }
      else if (op === 0x1c) { const n = u(); for (let i = 0; i < n; i++) valtype("select type"); }
      else if (op >= 0x28 && op <= 0x3e) memarg();
      else if (op === 0x41 || op === 0x42 || op === 0xd0) sleb();
      else if (op === 0xfc) { const s = u(); if (s <= 7) found.push(`op 0xfc ${s}`); else if ([8, 10, 12, 14].includes(s)) { u(); u(); } else if (s <= 17) u(); else throw new Error(`0xfc ${s}`); }
      else if (op === 0xfe) { const s = u(); if (s === 3) p++; else memarg(); }
      else if (op === 0xfd) { const s = u(); if (SIMD(s)) found.push(`simd 0x${s.toString(16)}`);
        if (s <= 11 || s === 0x5c || s === 0x5d) memarg(); else if (s === 12 || s === 13) p += 16; else if (s >= 0x15 && s <= 0x22) p++; else if (s >= 0x54 && s <= 0x5b) { memarg(); p++; } }
      else if (op === 0x1f || op === 0xfb) throw new Error(`unsupported prefix 0x${op.toString(16)}`);
      else if ((op > 0x1b && op < 0x20 && op !== 0x1c) || (op > 0xc4 && op < 0xd0) || op > 0xd6) throw new Error(`unknown op 0x${op.toString(16)} at ${p - 1}`);
    }
  };
  while (p < bytes.length) {
    const id = bytes[p++], size = u(), end = p + size;
    if (id === 1) { const n = u(); for (let i = 0; i < n; i++) { if (bytes[p] === 0x60) { p++; for (let k = 0; k < 2; k++) { const m = u(); for (let j = 0; j < m; j++) valtype("signature"); } } else throw new Error(`type form 0x${bytes[p].toString(16)} is not read`); } }
    else if (id === 2) { const n = u(); const name = () => { const len = u(); p += len; };
      for (let i = 0; i < n; i++) { name(); name(); const kind = bytes[p++];
        if (kind === 0x00) u(); else if (kind === 0x01) { p++; const f = u(); u(); if (f & 1) u(); }
        else if (kind === 0x02) { const f = u(); u(); if (f & 1) u(); } else if (kind === 0x03) { valtype("imported global"); p++; }
        else throw new Error(`import kind 0x${kind.toString(16)} is not read`); } }
    else if (id === 6) { const n = u(); for (let i = 0; i < n; i++) { valtype("global"); p++; code(end, true); } p = end; }
    else if (id === 10) { const n = u(); for (let i = 0; i < n; i++) { const len = u(), fend = p + len; const g = u(); for (let j = 0; j < g; j++) { u(); valtype("local"); } code(fend - 1); p = fend; } }
    p = end;
  }
  return found;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/").replace(/^\//, "")}` || process.argv[1]?.endsWith("float-free.mjs")) {
  let bad = 0;
  for (const f of process.argv.slice(2)) {
    const found = /\.wgsl$/i.test(f) ? floatFreeWgsl(readFileSync(f, "utf8")) : floatFree(readFileSync(f));
    const kinds = {}; for (const x of found) { const k = x.split(" ")[0]; kinds[k] = (kinds[k] || 0) + 1; }
    console.log(`${found.length === 0 ? "float-free" : "FLOAT"} ${found.length} ${JSON.stringify(kinds)} ${f}`);
    if (found.length) bad = 1;
  }
  process.exitCode = bad;
}
