import { readFileSync } from "node:fs";
import { floatFree } from "./float-free.mjs";
const b = readFileSync(process.argv[2]);
let p = 8; const u = () => { let r = 0, s = 0, x; do { x = b[p++]; r += (x & 0x7f) * 2 ** s; s += 7; } while (x & 0x80); return r; };
let imports = 0, bodies = [], names = new Map();
while (p < b.length) { const id = b[p++], size = u(), end = p + size;
  if (id === 2) { const n = u(); for (let i = 0; i < n; i++) { let l = u(); p += l; l = u(); p += l; const k = b[p++]; if (k === 0) { u(); imports++; } else if (k === 1) { p++; const f = u(); u(); if (f & 1) u(); } else if (k === 2) { const f = u(); u(); if (f & 1) u(); } else if (k === 3) { p += 2; } else if (k === 4) { p++; u(); } } }
  if (id === 10) { const n = u(); for (let i = 0; i < n; i++) { const len = u(); bodies.push([p, len]); p += len; } }
  if (id === 0) { const nl = u(); const nm = b.subarray(p, p + nl).toString(); p += nl; if (nm === "name") { while (p < end) { const sid = b[p++], ss = u(), se = p + ss; if (sid === 1) { const n = u(); for (let i = 0; i < n; i++) { const idx = u(), l = u(); names.set(idx, b.subarray(p, p + l).toString()); p += l; } } p = se; } } }
  p = end; }
// wrap each body as a tiny module: type section can't be reconstructed cheaply, so count ops by scanning body with a fake module of one function
const hdr = Buffer.from([0,97,115,109,1,0,0,0]);
const leb = (n) => { const o = []; do { let x = n & 0x7f; n = Math.floor(n / 128); if (n) x |= 0x80; o.push(x); } while (n); return o; };
const hits = [];
bodies.forEach(([s, len], i) => { const body = b.subarray(s, s + len); const sec = Buffer.concat([Buffer.from(leb(1)), Buffer.from(leb(len)), body]);
  const mod = Buffer.concat([hdr, Buffer.from([10]), Buffer.from(leb(sec.length)), sec]);
  const f = floatFree(mod); if (f.length) hits.push([f.length, names.get(imports + i) || `func${imports + i}`]); });
hits.sort((a, c) => c[0] - a[0]); console.log(`${hits.length} functions use floats; names known: ${names.size}`); for (const [n, nm] of hits.slice(0, 40)) console.log(n, nm.slice(0, 140));
