// A drawn scene as a stream of pieces named by address. After the html-projection session's page/stream.mjs, with the
// vocabulary passed in (it comes from the game's record) instead of imported. A piece is a record { c, f, k }: its
// kind, its own fields, and the addresses of its children; its address is the record address of kappa.mjs (BLAKE3 of
// the canonical text), so one address covers everything under it. A frame carries a root address and only the pieces
// the other side has not been sent. The receiver recomputes every address before it keeps a piece.
import { recordAddress } from "../../kappa.mjs";

/** `kinds`: [[name, field kind, ...]], field kinds "nat", "string", "list". */
export function sender(kinds) {
  let seen = new Set();
  const memo = new WeakMap(), named = new Map(), kids = new Map();
  const walk = (value, out) => {
    const known = memo.get(value);
    if (known && seen.has(known)) return known;
    const shape = kinds[value.c], f = [], k = [];
    for (let at = 1; at < shape.length; at++) {
      const v = value[`f${at - 1}`];
      if (shape[at] === "nat") f.push(String(v)); else if (shape[at] === "string") f.push(v);
      else for (let x = v; x !== null; x = x.t) k.push(walk(x.h, out));
    }
    const node = { c: value.c, f, k }, text = `${value.c}${JSON.stringify(f)}${k.join("")}`;
    let address = named.get(text);
    if (!address) { address = recordAddress(node); named.set(text, address); if (named.size > 20000) named.clear(); }
    memo.set(value, address);
    if (!seen.has(address)) { seen.add(address); kids.set(address, k); out.push([address, node]); }
    return address;
  };
  const reach = (address, live) => { if (live.has(address)) return; live.add(address); for (const c of kids.get(address) ?? []) reach(c, live); };
  return {
    /** With `trim`, both sides forget every piece this frame does not reach; the frame says so (`trim: true`). */
    frame(value, trim = false) { const nodes = [], root = walk(value, nodes); if (trim) { const live = new Set(); reach(root, live); seen = live; for (const a of kids.keys()) if (!live.has(a)) kids.delete(a); named.clear(); } return { root, nodes, trim }; }, has(pieces) { for (const [a, n] of pieces) { seen.add(a); kids.set(a, n.k); } }, held: () => seen.size };
}

/** Keeps pieces by address. `take(frame)` checks and adds them and returns the tree: { c, f: [...], k: [tree...] }, one object per address. */
export function receiver(kinds, kept = null) {
  const nodes = new Map(), built = new Map();
  const add = (address, node) => {
    if (recordAddress(node) !== address) throw new Error("a piece does not match its address");
    const shape = kinds[node.c];
    if (!shape) throw new Error("a piece is not of the vocabulary");
    for (const child of node.k) if (!nodes.has(child)) throw new Error("a piece names a child that was not sent");
    nodes.set(address, node);
  };
  const build = (address) => {
    let v = built.get(address);
    if (v) return v;
    const node = nodes.get(address), shape = kinds[node.c];
    v = { c: node.c, f: [], k: node.k.map(build) };
    let at = 0;
    for (let i = 1; i < shape.length; i++) if (shape[i] === "nat") v.f.push(Number(node.f[at++])); else if (shape[i] === "string") v.f.push(node.f[at++]);
    built.set(address, v);
    return v;
  };
  const reach = (address, into, done) => { if (done.has(address)) return; done.add(address); const n = nodes.get(address); for (const c of n.k) reach(c, into, done); into.push([address, n]); };
  if (kept) for (const [a, n] of kept.nodes) add(a, n);
  return {
    take(frame) { for (const [a, n] of frame.nodes) add(a, n); if (!nodes.has(frame.root)) throw new Error("the root was not sent"); if (frame.trim) this.trim(frame.root); return build(frame.root); },
    /** The root and every piece under it, children before parents, to keep for the next start. */
    keep(root) { const into = []; reach(root, into, new Set()); return { root, nodes: into }; },
    /** Drops every piece the given root does not reach, so a long game does not grow without end. Returns the addresses kept. */
    trim(root) { const into = []; reach(root, into, new Set()); const live = new Set(into.map(([a]) => a)); for (const a of nodes.keys()) if (!live.has(a)) { nodes.delete(a); built.delete(a); } return live; },
    held: () => nodes.size,
  };
}
