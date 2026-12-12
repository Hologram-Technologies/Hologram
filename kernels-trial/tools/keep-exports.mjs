// Rewrites a wasm module's export section to keep only the named exports (and the memory),
// so binaryen's wasm-opt can then remove every function nothing reachable calls.
// Usage: node keep-exports.mjs <in.wasm> <out.wasm> name1,name2,...
import { readFileSync, writeFileSync } from "node:fs";

const [input, output, list] = process.argv.slice(2);
const keep = new Set(list.split(","));
const b = readFileSync(input);
let p = 8;
const u = () => { let r = 0, s = 0, x; do { x = b[p++]; r += (x & 0x7f) * 2 ** s; s += 7; } while (x & 0x80); return r; };
const leb = (n) => { const o = []; do { let x = n & 0x7f; n = Math.floor(n / 128); if (n) x |= 0x80; o.push(x); } while (n); return Buffer.from(o); };
const parts = [b.subarray(0, 8)];
const kept = [];
while (p < b.length) {
  const start = p, id = b[p++], size = u(), end = p + size;
  if (id !== 7) { parts.push(b.subarray(start, end)); p = end; continue; }
  const n = u(), entries = [];
  for (let i = 0; i < n; i++) {
    const s = p, len = u(), name = b.subarray(p, p + len).toString(); p += len;
    const kind = b[p++]; u();
    if (keep.has(name) || (kind === 2 && name === "memory")) { entries.push(b.subarray(s, p)); kept.push(name); }
  }
  const body = Buffer.concat([leb(entries.length), ...entries]);
  parts.push(Buffer.from([7]), leb(body.length), body);
  p = end;
}
const missing = [...keep].filter((name) => !kept.includes(name));
if (missing.length) { console.error(`missing exports: ${missing.join(", ")}`); process.exit(1); }
writeFileSync(output, Buffer.concat(parts));
console.log(`kept ${kept.length} exports: ${kept.join(", ")}`);
