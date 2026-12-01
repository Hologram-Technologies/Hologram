// A knowledge graph in the tab (docs/RAG-ANYTHING.md, proof of concept): LightRAG's entities and relations, made
// without a language model, by BLAKE3.
//
// Everything is an object addressed by its attributes: the κ (BLAKE3) of its canonical attributes (kappaOf). A chunk
// is { kind: "chunk", text }, an entity { kind: "entity", name }, a relation { kind: "relation", ends }, a part
// { kind: "part", extractor, chunk }, a graph { kind: "graph", extractor, chunks }. Each chunk is so named by its text. What a chunk gives the graph (its entities, the pairs of them it mentions
// together, its words) is a pure function of those bytes, computed once per κ and kept: the same paragraph in any
// file, tree or holospace is read once. The graph is the union of its chunks' parts, so adding a file adds its chunks,
// and removing one removes them; there is no merge step to redo and nothing to summarise. A graph is named by the κ of
// its sorted chunk labels and its extractor's version, so the same documents give the same graph κ anywhere.
//
// Retrieval follows LightRAG's modes without its per-query keyword call: "local" starts from entities (by name, or by
// meaning when an embedder is given) and reads their chunks and their neighbours'; "global" starts from relations;
// "naive" ranks chunks by meaning; words match entity names exactly. The lists are fused by reciprocal rank, and every
// chunk returned says why it was chosen. This module decides nothing about what may be read, sent or shown: the
// kernel words named in docs/RAG-ANYTHING.md do, and the body here only supplies them facts.
import { kappaOf } from "./agent-context.mjs";

export const GRAPH_SCHEMA = "holospace/knowledge-graph/1";
export const EXTRACTOR = "lexical/1"; // part of every graph's κ: a new extractor gives a new graph

const STOP = new Set("a an and are as at be but by for from has have if in into is it its of on or that the then there these this those to was were when where which while with not no yes can may must will what who how why each every any all one two we you they he she i our your their".split(" "));
const CODE = /\.(m?[jt]sx?|cjs|py|rs|go|lean|java|c|h|cpp|cs|rb|php|swift|kt)$/;
const DEFINE = /^\s*(?:export\s+(?:default\s+)?)?(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:function\*?|class|def|fn|struct|enum|trait|interface|type|func|theorem|structure|inductive)\s+([A-Za-z_$][\w$.]*)|^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/;

const keyOf = (name) => name.toLowerCase().replace(/\s+/g, " ").trim();
/** Addresses, each the κ of the object's attributes. */
export const chunkAddress = (text) => kappaOf({ kind: "chunk", text });
export const entityAddress = (key) => kappaOf({ kind: "entity", name: key });
export const relationAddress = (a, b) => kappaOf({ kind: "relation", ends: [a, b].sort() });
export const partAddress = (chunk) => kappaOf({ kind: "part", extractor: EXTRACTOR, chunk });

/** The entities one chunk names, in order of first mention: [{ key, name, type, at }]. Pure. */
export function entitiesOf(text, path = "") {
  const found = new Map();
  const add = (name, type, at) => {
    name = name.trim().replace(/[.,:;]+$/, "");
    const key = keyOf(name);
    if (key.length < 2 || key.length > 64 || STOP.has(key) || /^\d+$/.test(key)) return;
    const e = found.get(key);
    if (!e || at < e.at) found.set(key, { key, name, type: e?.type ?? type, at });
  };
  const each = (re, type, group = 1) => { for (const m of text.matchAll(re)) add(m[group], type, m.index); };
  if (CODE.test(path)) {
    let at = 0;
    for (const line of text.split("\n")) { const m = DEFINE.exec(line); const n = m?.[1] ?? m?.[2]; if (n) add(n, "symbol", at); at += line.length + 1; }
  }
  each(/^#{1,6}\s+(.+)$/gm, "heading");
  each(/`([^`\n]{2,48})`/g, "code");
  each(/\b([A-Z]{1,5}-\d{1,4})\b/g, "id"); // HK-32, D18, RFC-9728
  each(/\b([A-Z][A-Z0-9]{1,9})\b/g, "acronym");
  each(/\b([a-z]+(?:[A-Z][a-z0-9]*)+|[A-Za-z]+(?:_[A-Za-z0-9]+)+)\b/g, "identifier");
  // Capitalised names not at a sentence's start: one to four words ("Redwood", "Glacier Vault", "Lean's kernel" is two).
  for (const m of text.matchAll(/(?<![.!?]\s|^|\n)\b([A-Z][a-z0-9]+(?:[ -][A-Z][a-z0-9]+){0,3})\b/g)) add(m[1], "name", m.index);
  return [...found.values()].sort((a, b) => a.at - b.at);
}

/** The words of a text (lower case, three letters or more), for linking names an extractor missed. */
const wordsOf = (text) => new Set(text.toLowerCase().match(/[a-z_$][a-z0-9_$]{2,}/g) ?? []);

/** A chunk's part of the graph, by its κ: entities, the pairs mentioned near each other, its words. Kept once. */
const PARTS = new Map();
export function partOf(chunk) {
  const label = chunk.label ?? chunkAddress(chunk.text);
  let p = PARTS.get(`${EXTRACTOR}|${label}`);
  if (p) return p;
  const entities = entitiesOf(chunk.text, chunk.path);
  const pairs = [];
  // Near each other: each entity with the next four it is mentioned with (LightRAG asks a model; this keeps O(n)).
  for (let i = 0; i < entities.length; i += 1) for (let j = i + 1; j < Math.min(entities.length, i + 5); j += 1) {
    const [a, b] = [entities[i].key, entities[j].key].sort();
    pairs.push(`${a}\u0000${b}`);
  }
  p = { label, entities, pairs, words: wordsOf(chunk.text) };
  PARTS.set(`${EXTRACTOR}|${label}`, p);
  return p;
}

/**
 * A graph over chunks [{ path, line, text, label? }]. Gives { label, entities, relations, chunks, query, stats }.
 * Building is a union of kept parts; a name an extractor found anywhere links every chunk whose words contain it.
 */
export function buildGraph(chunks, { extras = new Map() } = {}) {
  const byLabel = new Map();
  const entities = new Map(); // key -> { key, name, type, chunks: Set<label> }
  const relations = new Map(); // "a\0b" -> { a, b, weight, chunks: Set<label> }
  for (const c of chunks) {
    const part = partOf(c);
    if (byLabel.has(part.label)) continue;
    byLabel.set(part.label, { ...c, label: part.label, part });
    for (const e of part.entities) {
      let n = entities.get(e.key);
      if (!n) entities.set(e.key, (n = { key: e.key, name: e.name, type: e.type, chunks: new Set() }));
      n.chunks.add(part.label);
    }
    for (const k of part.pairs) {
      let r = relations.get(k);
      if (!r) { const [a, b] = k.split("\u0000"); relations.set(k, (r = { a, b, weight: 0, chunks: new Set() })); }
      r.weight += 1; r.chunks.add(part.label);
    }
  }
  // Model parts (HK-65, grounded row by row by HK-66): their entities and pairs join the lexical ones, by the same keys.
  for (const [label, x] of extras) {
    if (!byLabel.has(label)) continue;
    for (const e of x.entities ?? []) {
      let n = entities.get(e.key);
      if (!n) entities.set(e.key, (n = { key: e.key, name: e.name, type: e.type, chunks: new Set(), by: "model" }));
      n.chunks.add(label);
    }
    for (const [a0, b0] of x.pairs ?? []) {
      const [a, b] = [a0, b0].sort(), k = `${a}\u0000${b}`;
      if (!entities.has(a) || !entities.has(b)) continue;
      let r = relations.get(k);
      if (!r) relations.set(k, (r = { a, b, weight: 0, chunks: new Set() }));
      r.weight += 1; r.chunks.add(label);
    }
  }
  // One-word names found anywhere link every chunk that uses the word (a symbol defined here, used there).
  const single = new Map([...entities].filter(([k]) => /^[a-z_$][a-z0-9_$]{2,}$/.test(k)));
  for (const [label, c] of byLabel) for (const w of c.part.words) single.get(w)?.chunks.add(label);
  const neighbours = new Map();
  for (const r of relations.values()) for (const [x, y] of [[r.a, r.b], [r.b, r.a]]) {
    if (!neighbours.has(x)) neighbours.set(x, []);
    neighbours.get(x).push([y, r]);
  }
  const label = kappaOf({ kind: "graph", schema: GRAPH_SCHEMA, extractor: EXTRACTOR, chunks: [...byLabel.keys()].sort() });
  const total = byLabel.size;
  const idf = (n) => Math.log(1 + total / (1 + n.chunks.size));

  /** Seed entities for a question by name: its own entities and its words that are names. [[key, score]]. */
  function byName(question) {
    const seeds = new Map();
    for (const e of entitiesOf(question)) if (entities.has(e.key)) seeds.set(e.key, 1);
    for (const w of wordsOf(question)) if (entities.has(w) && !STOP.has(w)) seeds.set(w, Math.max(seeds.get(w) ?? 0, 0.8));
    return [...seeds].map(([k, s]) => [k, s * idf(entities.get(k))]).sort((a, b) => b[1] - a[1]);
  }

  /** Ranked chunk lists fused by reciprocal rank. lists: [[[label, why], ...], ...]. */
  function fuse(lists, k) {
    const score = new Map(), why = new Map();
    for (const list of lists) list.forEach(([label, w], i) => {
      score.set(label, (score.get(label) ?? 0) + 1 / (60 + i));
      if (!why.has(label)) why.set(label, []);
      if (why.get(label).length < 3) why.get(label).push(w);
    });
    return [...score].sort((a, b) => b[1] - a[1]).slice(0, k)
      .map(([label, s]) => { const c = byLabel.get(label); return { label, path: c.path, line: c.line, text: c.text, score: s, why: why.get(label) }; });
  }

  /**
   * LightRAG's modes over this graph. `vectors` (optional) gives meaning: { entity(key) → score, relation(k) → score,
   * chunk(label) → score } for the question, computed by the caller from int8 vectors. Gives [{ path, line, text, why }].
   */
  function query(question, { k = 8, mode = "mix", vectors = null, hops = 1, most = 12 } = {}) {
    const lists = [];
    let seeds = byName(question);
    if (vectors?.entity) {
      const near = [...entities.keys()].map((key) => [key, vectors.entity(key)]).sort((a, b) => b[1] - a[1]).slice(0, most);
      seeds = [...new Map([...near, ...seeds]).entries()].sort((a, b) => b[1] - a[1]);
    }
    if (mode === "local" || mode === "mix" || mode === "hybrid") {
      // Each seed gives its chunks its score; one hop gives its strongest neighbours' chunks a part of it.
      const score = new Map(), why = new Map();
      const give = (l, s, w) => { score.set(l, (score.get(l) ?? 0) + s); if (!why.has(l)) why.set(l, w); };
      for (const [key, s] of seeds.slice(0, most)) {
        const n = entities.get(key);
        for (const l of [...n.chunks].slice(0, 8)) give(l, s, `names ${n.name}`);
        if (hops > 0) for (const [other, r] of (neighbours.get(key) ?? []).sort((a, b) => b[1].weight - a[1].weight).slice(0, 3)) {
          const o = entities.get(other);
          for (const l of [...o.chunks].slice(0, 4)) if (!n.chunks.has(l)) give(l, s * 0.5 * Math.min(1, r.weight / 2 + 0.5), `${n.name} → ${o.name}`);
        }
      }
      lists.push([...score].sort((a, b) => b[1] - a[1]).map(([l]) => [l, why.get(l)]));
    }
    if ((mode === "global" || mode === "mix" || mode === "hybrid") && (vectors?.relation || vectors?.entity)) {
      // A relation's meaning is its own vector when one is kept, or else its two ends' (relations are never embedded
      // by default: there are ten times as many as entities). Only relations seen twice or more are ranked.
      const near = new Map();
      if (!vectors.relation) for (const key of entities.keys()) near.set(key, vectors.entity(key));
      const of = vectors.relation ?? ((rk) => { const r = relations.get(rk); return (near.get(r.a) + near.get(r.b)) / 2; });
      const top = [...relations.entries()].filter(([, r]) => r.weight > 1).map(([rk, r]) => [rk, r, of(rk)]).sort((a, b) => b[2] - a[2]).slice(0, most);
      lists.push(top.flatMap(([, r]) => [...r.chunks].slice(0, 2).map((l) => [l, `${entities.get(r.a).name} – ${entities.get(r.b).name}`])));
    }
    if ((mode === "naive" || mode === "mix") && vectors?.chunk) {
      lists.push([...byLabel.keys()].map((l) => [l, vectors.chunk(l)]).sort((a, b) => b[1] - a[1]).slice(0, most * 2).map(([l]) => [l, "close in meaning"]));
    }
    return fuse(lists, k);
  }

  const stats = () => ({ chunks: total, entities: entities.size, relations: relations.size });
  return Object.freeze({ label, entities, relations, chunks: byLabel, neighbours, query, stats });
}

/**
 * The text each entity and relation is embedded by (what "meaning" is for them): an entity is its name and type; a
 * relation is its two names. Short strings: the embedder's cost is per token, so these cost a fraction of a chunk.
 */
export const entityText = (e) => `${e.name} (${e.type})`;
export const relationText = (r, entities) => `${entities.get(r.a).name} and ${entities.get(r.b).name}`;

/** Dot product of an int8 vector (with its scale) and a float query. */
export function dot({ q, scale }, v) {
  let s = 0; for (let i = 0; i < q.length; i += 1) s += q[i] * v[i];
  return s * scale;
}
