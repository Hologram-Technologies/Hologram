// A drawn tree as a stream of nodes named by address. A node is a record { c, f, k }: its kind, its own fields, and the
// addresses of its children. Its address is the record address of page/kappa.mjs (BLAKE3 of the canonical text), so a
// subtree's address covers everything under it. A frame carries a root address and only the nodes the other side has
// not been sent. The receiver recomputes every address before it keeps a node.
import { recordAddress } from "./kappa.mjs";
import { VOCABULARY } from "./render.mjs";

/** The sending side. `seen` is the set of addresses already sent. Returns { root, nodes: [[address, node]] }. */
export function sender() {
  const seen = new Set(), memo = new WeakMap();       // memo: a model value already walked keeps its address
  const named = new Map();                              // the exact text of a piece -> its address, so a piece seen before is not hashed again
  const walk = (value, out) => {
    const known = memo.get(value);
    if (known && seen.has(known)) return known;
    const shape = VOCABULARY[value.c], f = [], k = [];
    shape.fields.forEach((kind, at) => {
      const v = value[`f${at}`];
      if (kind === "nat") f.push(String(v)); else if (kind === "string") f.push(v);
      else for (let x = v; x !== null; x = x.t) k.push(walk(x.h, out));
    });
    const node = { c: value.c, f, k }, text = `${value.c}${JSON.stringify(f)}${k.join("")}`;
    let address = named.get(text);
    if (!address) { address = recordAddress(node); named.set(text, address); }
    memo.set(value, address);
    if (!seen.has(address)) { seen.add(address); out.push([address, node]); }
    return address;
  };
  return { frame(value) { const nodes = [], root = walk(value, nodes); return { root, nodes }; }, held: () => seen.size,
    /** The other side says which addresses it already holds (from a kept tree). */
    has(addresses) { for (const a of addresses) seen.add(a); } };
}

/** The receiving side. Keeps nodes by address; `take(frame)` checks and adds them and returns the tree as the renderer reads it. */
export function receiver(kept = null) {
  const nodes = new Map(), built = new Map();
  const add = (address, node) => {
    if (recordAddress(node) !== address) throw new Error("a node does not match its address");
    for (const child of node.k) if (!nodes.has(child)) throw new Error("a node names a child that was not sent");
    nodes.set(address, node);
  };
  const build = (address) => {
    let v = built.get(address);
    if (v) return v;
    const node = nodes.get(address), shape = VOCABULARY[node.c];
    if (!shape) throw new Error("a node is not of the vocabulary");
    v = { c: node.c };
    let at = 0;
    shape.fields.forEach((kind, i) => {
      if (kind === "nat") v[`f${i}`] = BigInt(node.f[at++]); else if (kind === "string") v[`f${i}`] = node.f[at++];
      else v[`f${i}`] = node.k.reduceRight((t, child) => ({ h: build(child), t }), null);
    });
    built.set(address, v);
    return v;
  };
  const reach = (address, into, done) => { if (done.has(address)) return; done.add(address); const n = nodes.get(address); for (const c of n.k) reach(c, into, done); into.push([address, n]); };
  if (kept) for (const [a, n] of kept.nodes) add(a, n);
  return {
    take(frame) { for (const [a, n] of frame.nodes) add(a, n); if (!nodes.has(frame.root)) throw new Error("the root was not sent"); return build(frame.root); },
    /** The root and every node under it, children before parents, to keep for the next start. */
    keep(root) { const into = []; reach(root, into, new Set()); return { root, nodes: into }; },
    held: () => nodes.size,
  };
}
