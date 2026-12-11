// Reads binaryen's call graph (wasm-opt --print-call-graph, Graphviz on stdin). For each function named on the
// command line by a substring, walks callers backwards and prints one shortest chain up to an "Export" or an
// "Indirect Target" (a function reached through the table, such as a fmt trait method), as binaryen names them.
import { readFileSync } from "node:fs";
const dot = readFileSync(0, "utf8");
const callers = new Map(), nodes = new Set();
for (const line of dot.split("\n")) {
  const m = line.match(/^\s*"([^"]+)"\s*->\s*"([^"]+)"/);
  if (m) { nodes.add(m[1]); nodes.add(m[2]); (callers.get(m[2]) ?? callers.set(m[2], []).get(m[2])).push(m[1]); }
}
const top = (f) => f === "Export" || f === "Indirect Target" || f === "Import";
for (const want of process.argv[2].split(",")) {
  const starts = [...nodes].filter((n) => n.includes(want));
  if (!starts.length) { console.log(`${want}: no node`); continue; }
  for (const s of starts.slice(0, 2)) {
    const next = new Map([[s, null]]), queue = [s]; let hit = null;
    while (queue.length) { const f = queue.shift(); if (top(f)) { hit = f; break; } for (const c of callers.get(f) ?? []) if (!next.has(c)) { next.set(c, f); queue.push(c); } }
    const chain = []; for (let f = hit; f; f = next.get(f)) chain.push(f.slice(0, 120));
    console.log(`${want} (${hit ?? "no caller"}):\n  ${chain.join("\n  -> ")}`);
  }
}
const idx = [...(callers.entries())].filter(([, cs]) => cs.includes("Indirect Target")).length;
console.log(`functions reached through the table: ${idx}`);
