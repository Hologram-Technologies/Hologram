// Replaces the bodies of named functions with a trap (`unreachable`), keeping their types, so a module whose only
// float instructions sit in code it cannot reach (JSON and float printing, kept by trait tables) has none left.
// A call to one would stop the engine loudly; it would never compute with a float. Prints each function replaced.
// Usage: node trap-out.mjs in.wasm out.wasm substring[,substring...]
import { readFileSync, writeFileSync } from "node:fs";
const [inp, out, list] = process.argv.slice(2);
const b = readFileSync(inp), wants = list.split(",");
const leb = (n) => { const o = []; do { let x = n & 0x7f; n = Math.floor(n / 128); if (n) x |= 0x80; o.push(x); } while (n); return Buffer.from(o); };
let p = 8;
const u = () => { let r = 0, s = 0, x; do { x = b[p++]; r += (x & 0x7f) * 2 ** s; s += 7; } while (x & 0x80); return r; };
const sections = []; let imports = 0; const names = new Map();
while (p < b.length) {
  const start = p, id = b[p++], size = u(), body = p, end = p + size;
  sections.push({ id, start, body, end });
  if (id === 2) { const n = u(); for (let i = 0; i < n; i++) { let l = u(); p += l; l = u(); p += l; const k = b[p++]; if (k === 0) { u(); imports++; } else if (k === 1) { p++; const f = u(); u(); if (f & 1) u(); } else if (k === 2) { const f = u(); u(); if (f & 1) u(); } else if (k === 3) p += 2; else if (k === 4) { p++; u(); } } }
  if (id === 0) { const nl = u(); const nm = b.subarray(p, p + nl).toString(); p += nl; if (nm === "name") while (p < end) { const sid = b[p++], ss = u(), se = p + ss; if (sid === 1) { const n = u(); for (let i = 0; i < n; i++) { const idx = u(), l = u(); names.set(idx, b.subarray(p, p + l).toString()); p += l; } } p = se; } }
  p = end;
}
const parts = [b.subarray(0, 8)]; let replaced = 0;
for (const s of sections) {
  if (s.id !== 10) { parts.push(b.subarray(s.start, s.end)); continue; }
  p = s.body; const n = u(); const bodies = [leb(n)];
  for (let i = 0; i < n; i++) {
    const len = u(), at = p; p += len;
    const name = names.get(imports + i) ?? "";
    if (wants.some((w) => name.includes(w))) { const trap = Buffer.from([0x00, 0x00, 0x0b]); bodies.push(leb(trap.length), trap); replaced++; console.log(`trapped ${name.slice(0, 120)}`); }
    else bodies.push(leb(len), b.subarray(at, at + len));
  }
  const content = Buffer.concat(bodies);
  parts.push(Buffer.from([10]), leb(content.length), content);
}
writeFileSync(out, Buffer.concat(parts));
console.log(`${replaced} function bodies replaced by a trap`);
if (!replaced) process.exit(1);
