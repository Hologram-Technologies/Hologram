// Lists where each float-typed signature is used: by an import (module.name), by a defined function (its name),
// or only by call_indirect (counted). Usage: node float-types.mjs module.wasm
import { readFileSync } from "node:fs";
const b = readFileSync(process.argv[2]); let p = 8;
const u = () => { let r = 0, s = 0, x; do { x = b[p++]; r += (x & 0x7f) * 2 ** s; s += 7; } while (x & 0x80); return r; };
const str = () => { const l = u(); const v = b.subarray(p, p + l).toString(); p += l; return v; };
const floaty = new Set(), users = new Map(), funcTypes = [], names = new Map(); let imports = 0; let code = null;
const add = (t, who) => { if (floaty.has(t)) (users.get(t) ?? users.set(t, []).get(t)).push(who); };
while (p < b.length) {
  const id = b[p++], size = u(), end = p + size;
  if (id === 1) { const n = u(); for (let t = 0; t < n; t++) { if (b[p++] !== 0x60) { console.log("non-function type"); break; } let f = false; for (let k = 0; k < 2; k++) { const m = u(); for (let j = 0; j < m; j++) { const v = b[p++]; if (v === 0x7c || v === 0x7d) f = true; } } if (f) floaty.add(t); } }
  if (id === 2) { const n = u(); for (let i = 0; i < n; i++) { const m = str(), nm = str(), k = b[p++]; if (k === 0) { const t = u(); add(t, `import ${m}.${nm}`); imports++; } else if (k === 1) { p++; const f = u(); u(); if (f & 1) u(); } else if (k === 2) { const f = u(); u(); if (f & 1) u(); } else if (k === 3) p += 2; else if (k === 4) { p++; u(); } } }
  if (id === 3) { const n = u(); for (let i = 0; i < n; i++) funcTypes.push(u()); }
  if (id === 10) code = [p, end];
  if (id === 0) { const nm = str(); if (nm === "name") while (p < end) { const sid = b[p++], ss = u(), se = p + ss; if (sid === 1) { const n = u(); for (let i = 0; i < n; i++) { const idx = u(); names.set(idx, str()); } } p = se; } }
  p = end;
}
funcTypes.forEach((t, i) => add(t, `function ${(names.get(imports + i) ?? `func${imports + i}`).slice(0, 110)}`));
// call_indirect is 0x11 typeidx tableidx: count byte patterns naming a float type (an over-count, never an under-count)
if (code) for (let q = code[0]; q < code[1] - 2; q++) if (b[q] === 0x11) { p = q + 1; const t = u(); if (floaty.has(t)) add(t, "call_indirect (pattern)"); }
console.log(`${floaty.size} float types`);
for (const t of floaty) { const list = users.get(t) ?? []; const counts = {}; for (const w of list) counts[w] = (counts[w] ?? 0) + 1; console.log(`type ${t}: ${Object.entries(counts).map(([w, c]) => c > 1 ? `${w} x${c}` : w).join("; ") || "unused"}`); }
