// int8 vectors for the knowledge base (docs/RAG-ANYTHING.md): one contiguous matrix per model, a row per object, a map
// from the object's address to its row made once when the row is added (never a key derived per query), and search by
// Hologram's int8 kernel in WebAssembly SIMD (vectors/, 14 KB) with a top-k that never sorts the whole table. Where the
// module cannot be used (no WebAssembly SIMD, bytes that are not the pinned ones, a known answer that differs), the
// JavaScript loop answers instead: the same rows, the same ranking to within the query's rounding.
//
// Scores: the kernel quantizes the query to int8 too (exact integer sums, bit-identical on every engine); the
// JavaScript path keeps the query in float. Both rank by cosine on unit vectors.
import { blake3Hex } from "./vendor/prism-code/src/blake3.mjs";

/** A deterministic probe: 64 rows of 32 int8 values and a query, with the best 5 rows by float dot product. */
export function PROBE() {
  const k = 32, n = 64, rows = new Int8Array(n * k), scales = new Float32Array(n), q = new Float32Array(k);
  for (let i = 0; i < n; i += 1) { scales[i] = 0.01 + (i % 7) * 0.001; for (let j = 0; j < k; j += 1) rows[i * k + j] = ((i * 31 + j * 17) % 255) - 127; }
  for (let j = 0; j < k; j += 1) q[j] = Math.sin(j + 1);
  const scores = [...Array(n).keys()].map((i) => { let s = 0; for (let j = 0; j < k; j += 1) s += rows[i * k + j] * q[j]; return [i, s * scales[i]]; });
  const sorted = scores.sort((a, b) => b[1] - a[1]);
  return { k, n, rows, scales, q, answer: sorted.slice(0, 5).map(([i]) => i), score: new Map(scores) };
}

let module = null; // { exports, memory } once checked
let loading = null;
/** Opens the pinned module once; resolves to "wasm" or "js". Never throws. */
export function ready() {
  loading ??= (async () => {
    try {
      const { BASE64, LABEL, ANSWER } = await import("./vectors/wasm.mjs");
      const bin = atob(BASE64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      if (`blake3:${blake3Hex(bytes)}` !== LABEL) return "js";
      const { instance } = await WebAssembly.instantiate(bytes, {});
      const m = { exports: instance.exports, memory: instance.exports.memory };
      const p = PROBE();
      const got = wasmSearch(m, p.q, (rowsPtr) => new Int8Array(m.memory.buffer, rowsPtr, p.n * p.k).set(p.rows), p.scales, p.n, p.k, 5);
      // The kernel rounds the query to int8 too, so a near-tie may swap: the first three rows must be the reference's,
      // and every score within 3% of the float one for its row.
      if (JSON.stringify(ANSWER) !== JSON.stringify(p.answer) || JSON.stringify(got.slice(0, 3).map(([i]) => i)) !== JSON.stringify(ANSWER.slice(0, 3))) return "js";
      if (!got.every(([i, s]) => Math.abs(s - p.score.get(i)) <= 0.03 * Math.abs(p.score.get(i)))) return "js";
      module = m;
      return "wasm";
    } catch { return "js"; }
  })();
  return loading;
}

/** One search in a scratch area of the module (used by the probe). */
function wasmSearch(m, q, fillRows, scales, n, k, top) {
  const e = m.exports;
  const rows = e.alloc_bytes(n * k), sc = e.alloc_bytes(n * 4), qp = e.alloc_bytes(k * 4), out = e.alloc_bytes(n * 4), best = e.alloc_bytes(top * 4), bs = e.alloc_bytes(top * 4);
  fillRows(rows);
  new Float32Array(m.memory.buffer, sc, n).set(scales);
  new Float32Array(m.memory.buffer, qp, k).set(q);
  const c = e.search(qp, rows, sc, out, n, k, best, bs, top);
  const ids = new Uint32Array(m.memory.buffer, best, c), ss = new Float32Array(m.memory.buffer, bs, c);
  return [...ids].map((i, j) => [i, ss[j]]);
}

/**
 * A table of int8 rows of `dim` values: add(id, { q, scale }), has(id), remove(id), search(query, top) → [[id, score]]
 * best first, size, engine. Rows live in the module's memory when it is open (grown by doubling), else in typed arrays.
 */
export function openVectors({ dim = 384, engine = "best" } = {}) {
  const use = () => (engine === "js" ? null : module);
  const row = new Map(); // id -> row index
  const ids = [];
  let cap = 0, n = 0;
  // Where rows live: { rows: Int8Array view, scales: Float32Array view } over JS buffers or the module's memory.
  let at = null; // module pointers { rows, scales, q, out, best, bs } when in the module
  let js = { rows: new Int8Array(0), scales: new Float32Array(0) };
  const mem = () => module.memory.buffer;
  function grow(min) {
    const next = Math.max(1024, cap * 2, min);
    if (use()) {
      const e = module.exports;
      const p = { rows: e.alloc_bytes(next * dim), scales: e.alloc_bytes(next * 4), q: e.alloc_bytes(dim * 4), out: e.alloc_bytes(next * 4), best: e.alloc_bytes(256 * 4), bs: e.alloc_bytes(256 * 4) };
      if (at && n) { new Int8Array(mem(), p.rows, n * dim).set(new Int8Array(mem(), at.rows, n * dim)); new Float32Array(mem(), p.scales, n).set(new Float32Array(mem(), at.scales, n)); }
      else if (!at && n) { new Int8Array(mem(), p.rows, n * dim).set(js.rows.subarray(0, n * dim)); new Float32Array(mem(), p.scales, n).set(js.scales.subarray(0, n)); }
      at = p;
    } else {
      const rows = new Int8Array(next * dim), scales = new Float32Array(next);
      rows.set(js.rows.subarray(0, n * dim)); scales.set(js.scales.subarray(0, n));
      js = { rows, scales };
    }
    cap = next;
  }
  const rowsView = () => (at ? new Int8Array(mem(), at.rows, cap * dim) : js.rows);
  const scalesView = () => (at ? new Float32Array(mem(), at.scales, cap) : js.scales);

  function add(id, { q, scale }) {
    if (q.length !== dim) throw Object.assign(new Error(`a vector of ${q.length}, not ${dim}`), { code: "vectors.dim" });
    if (use() && !at && n) cap = 0; // the module opened since: move the rows into it on the next grow
    let i = row.get(id);
    if (i === undefined) { if (n >= cap || (use() && !at)) grow(n + 1); i = n++; row.set(id, i); ids[i] = id; }
    rowsView().set(q, i * dim);
    scalesView()[i] = scale;
  }
  function remove(id) {
    const i = row.get(id);
    if (i === undefined) return false;
    const last = n - 1, r = rowsView(), s = scalesView();
    if (i !== last) { r.copyWithin(i * dim, last * dim, last * dim + dim); s[i] = s[last]; ids[i] = ids[last]; row.set(ids[i], i); }
    row.delete(id); ids.length = last; n = last;
    return true;
  }
  /** The best `top` rows for a unit query (Float32Array of dim): [[id, score]], best first. `only(id)` may filter. */
  function search(query, top = 10) {
    if (!n) return [];
    top = Math.min(top, 256, n);
    if (at) {
      const e = module.exports;
      new Float32Array(mem(), at.q, dim).set(query);
      // The kernel rounds the query to int8 too: take four times the candidates, then score them again with the query
      // in float, so near-ties are ordered as the float dot product orders them.
      const want = Math.min(256, n, Math.max(32, top * 4));
      const c = e.search(at.q, at.rows, at.scales, at.out, n, dim, at.best, at.bs, want);
      const b = [...new Uint32Array(mem(), at.best, c)];
      const r = new Int8Array(mem(), at.rows, n * dim), sc = new Float32Array(mem(), at.scales, n);
      return b.map((i) => { let d = 0; const o = i * dim; for (let j = 0; j < dim; j += 1) d += r[o + j] * query[j]; return [ids[i], d * sc[i]]; }).sort((x, y) => y[1] - x[1]).slice(0, top);
    }
    const r = js.rows, s = js.scales, bestI = new Int32Array(top), bestS = new Float32Array(top).fill(-Infinity);
    let c = 0;
    for (let i = 0; i < n; i += 1) {
      let d = 0; const o = i * dim;
      for (let j = 0; j < dim; j += 1) d += r[o + j] * query[j];
      d *= s[i];
      if (c < top || d > bestS[c - 1]) {
        let j = c < top ? c : top - 1;
        while (j > 0 && bestS[j - 1] < d) { bestS[j] = bestS[j - 1]; bestI[j] = bestI[j - 1]; j -= 1; }
        bestS[j] = d; bestI[j] = i;
        if (c < top) c += 1;
      }
    }
    return [...bestI.subarray(0, c)].map((i, j) => [ids[i], bestS[j]]);
  }
  /** The score of one row, or null. */
  function score(id, query) {
    const i = row.get(id);
    if (i === undefined) return null;
    const r = rowsView(), o = i * dim; let d = 0;
    for (let j = 0; j < dim; j += 1) d += r[o + j] * query[j];
    return d * scalesView()[i];
  }
  /** Every row as [id, scale, q (a copy)], in row order: what a snapshot keeps. */
  function rows() {
    const r = rowsView(), sc = scalesView();
    return ids.slice(0, n).map((id, i) => [id, sc[i], r.slice(i * dim, (i + 1) * dim)]);
  }
  return Object.freeze({ add, remove, search, score, rows, has: (id) => row.has(id), get size() { return n; }, get engine() { return at ? "wasm" : "js"; } });
}
