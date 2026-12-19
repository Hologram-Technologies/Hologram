// Why is a function still in the module when nothing calls it? Rust keeps a trait method alive through a vtable:
// the function sits in the table, the vtable (in a data segment) holds its table index, and some live code loads
// the vtable's address with i32.const. For each name substring given: its table index, the vtables that hold it
// (with their neighbours, which name the type), and the functions whose code loads an address in those vtables.
import { readFileSync } from "node:fs";
const b = readFileSync(process.argv[2]);
let p = 8;
const u = () => { let r = 0, s = 0, x; do { x = b[p++]; r += (x & 0x7f) * 2 ** s; s += 7; } while (x & 0x80); return r; };
const constExpr = () => { const op = b[p++]; let v = 0; if (op === 0x41) { let s = 0, x; do { x = b[p++]; v |= (x & 0x7f) << s; s += 7; } while (x & 0x80); if (s < 32 && (x & 0x40)) v |= -1 << s; } else u(); p++; return v >>> 0; };
let imports = 0; const names = new Map(), table = [], data = [], bodies = [];
while (p < b.length) {
  const id = b[p++], size = u(), end = p + size;
  if (id === 2) { const n = u(); for (let i = 0; i < n; i++) { let l = u(); p += l; l = u(); p += l; const k = b[p++]; if (k === 0) { u(); imports++; } else if (k === 1) { p++; const f = u(); u(); if (f & 1) u(); } else if (k === 2) { const f = u(); u(); if (f & 1) u(); } else if (k === 3) p += 2; else if (k === 4) { p++; u(); } } }
  if (id === 9) { const n = u(); for (let i = 0; i < n; i++) { const flags = u(); if (flags === 0) { const off = constExpr(); const m = u(); for (let j = 0; j < m; j++) table[off + j] = u(); } else { console.log(`elem segment form ${flags} not read`); p = end; break; } } }
  if (id === 10) { const n = u(); for (let i = 0; i < n; i++) { const len = u(); bodies.push([p, len]); p += len; } }
  if (id === 11) { const n = u(); for (let i = 0; i < n; i++) { const flags = u(); if (flags === 0) { const off = constExpr(); const len = u(); data.push([off, p, len]); p += len; } else if (flags === 1) { const len = u(); p += len; } else { u(); const off = constExpr(); const len = u(); data.push([off, p, len]); p += len; } } }
  if (id === 0) { const nl = u(); const nm = b.subarray(p, p + nl).toString(); p += nl; if (nm === "name") while (p < end) { const sid = b[p++], ss = u(), se = p + ss; if (sid === 1) { const n = u(); for (let i = 0; i < n; i++) { const idx = u(), l = u(); names.set(idx, b.subarray(p, p + l).toString()); p += l; } } p = se; } }
  p = end;
}
const nameOf = (f) => (names.get(f) ?? `func${f}`).slice(0, 110);
const word = (addr) => { for (const [off, at, len] of data) if (addr >= off && addr + 4 <= off + len) return b.readUInt32LE(at + addr - off); return undefined; };
const loaders = (lo, hi) => { const out = new Set(); bodies.forEach(([s, len], i) => { for (let q = s; q < s + len - 1; q++) if (b[q] === 0x41) { let v = 0, sh = 0, x, r = q + 1; do { x = b[r++]; v |= (x & 0x7f) << sh; sh += 7; } while ((x & 0x80) && sh < 35); if (sh < 32 && (x & 0x40)) v |= -1 << sh; v >>>= 0; if (v >= lo && v <= hi) out.add(nameOf(imports + i)); } }); return [...out]; };
console.log(`table ${table.length} entries, data segments ${data.length}, functions ${bodies.length}`);
for (const want of process.argv[3].split(",")) {
  const fs = [...names].filter(([, n]) => n.includes(want)).map(([f]) => f);
  for (const f of fs.slice(0, 2)) {
    const slots = table.flatMap((g, t) => (g === f ? [t] : []));
    console.log(`\n${want}: ${nameOf(f)}\n  table slots: ${slots.join(", ") || "none"}`);
    for (const t of slots) for (const [off, at, len] of data) for (let q = 0; q + 4 <= len; q += 4) if (b.readUInt32LE(at + q) === t) {
      const addr = off + q;
      const around = [-12, -8, -4, 0, 4, 8].map((d) => word(addr + d)).map((v) => (v !== undefined && table[v] !== undefined ? nameOf(table[v]).slice(0, 70) : String(v)));
      console.log(`  vtable word at ${addr}: ${around.join(" | ")}`);
      console.log(`  code loading an address in [${addr - 24}, ${addr}]: ${loaders(addr - 24, addr).slice(0, 6).join(" ; ") || "none"}`);
    }
  }
}
