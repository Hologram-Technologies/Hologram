// Reads binaryen's call graph (wasm-opt --print-call-graph, Graphviz text on stdin) and prints, for each function
// named on the command line by a substring, one shortest chain of calls from an export to it.
import { readFileSync } from "node:fs";
const dot = readFileSync(0, "utf8");
const edges = new Map(), exported = new Set();
for (const line of dot.split("\n")) {
  let m = line.match(/^\s*"([^"]+)"\s*->\s*"([^"]+)"/);
  if (m) { (edges.get(m[1]) ?? edges.set(m[1], []).get(m[1])).push(m[2]); continue; }
  m = line.match(/^\s*"([^"]+)"\s*\[.*color\s*=\s*"?(green|blue)/);
  if (m) exported.add(m[1]);
}
const roots = process.argv.slice(3).length ? process.argv.slice(3) : [...exported];
for (const want of process.argv[2].split(",")) {
  const prev = new Map(), queue = [];
  for (const r of roots) { prev.set(r, null); queue.push(r); }
  let hit = null;
  while (queue.length && !hit) { const f = queue.shift(); if (f.includes(want)) { hit = f; break; } for (const g of edges.get(f) ?? []) if (!prev.has(g)) { prev.set(g, f); queue.push(g); } }
  if (!hit) { console.log(`${want}: not reached from ${roots.length} roots`); continue; }
  const chain = []; for (let f = hit; f; f = prev.get(f)) chain.unshift(f.slice(0, 110));
  console.log(`${want}:\n  ${chain.join("\n  -> ")}`);
}
