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

/** A light stem: plural and past endings off, so "copied" meets "copies" and "stores" meets "stored". */
export const stemOf = (w) => w.length > 4 ? w.replace(/(?:ies|ied)$/, "i").replace(/(?:sses)$/, "ss").replace(/(?:ing|ed|es|s)$/, "") : w;
/** The words of a text (lower case, three letters or more), for linking names an extractor missed. */
const wordsOf = (text) => new Set(text.toLowerCase().match(/[a-z_$][a-z0-9_$]{2,}/g) ?? []);

/** A chunk's part of the graph, by its κ: entities, the pairs mentioned near each other, its words. Kept once. */
const PARTS = new Map();
export function partOf(chunk) {
  const label = chunk.label ?? chunkAddress(chunk.text);
  const code = CODE.test(chunk.path ?? "") || chunk.from === "code";
  let p = PARTS.get(`${EXTRACTOR}|${code ? 1 : 0}|${label}`);
  if (p) return p;
  const entities = entitiesOf(chunk.text, code ? "x.js" : "");
  const pairs = [];
  // Near each other: each entity with the next four it is mentioned with (LightRAG asks a model; this keeps O(n)).
  for (let i = 0; i < entities.length; i += 1) for (let j = i + 1; j < Math.min(entities.length, i + 5); j += 1) {
    const [a, b] = [entities[i].key, entities[j].key].sort();
    pairs.push(`${a}\u0000${b}`);
  }
  p = { label, entities, pairs, words: wordsOf(chunk.text) };
  PARTS.set(`${EXTRACTOR}|${code ? 1 : 0}|${label}`, p);
  return p;
}

const SINGLE = /^[a-z_$][a-z0-9_$]{2,}$/;
/** A pair of names mentioned near each other, with the chunks that do: one shape for all, its ends read when asked. */
class Relation {
  constructor(key) { this.key = key; this.chunks = new Set(); }
  get a() { return this.key.slice(0, this.key.indexOf("\u0000")); }
  get b() { return this.key.slice(this.key.indexOf("\u0000") + 1); }
  get weight() { return this.chunks.size; }
}

/**
 * A graph that grows and shrinks with its chunks (the time of a change is the change's, not the base's): add(chunk)
 * and remove(label) touch only that chunk's entities, pairs and words. A chunk held by several documents is counted,
 * and leaves with the last. `setExtra` gives a chunk a model part's grounded entities and pairs (HK-65, HK-66). A
 * one-word name found anywhere links every chunk whose words hold it, kept by an index of words.
 * Gives { add, remove, setExtra, label, entities, relations, chunks, neighbours, query, stats }.
 */
export function openGraph() {
  const byLabel = new Map(); // label -> { ...chunk, label, part, refs, extra }
  const entities = new Map(); // key -> { key, name, type, chunks: Set<label>, from: Map<label, n> }
  const relations = new Map(); // "a\0b" -> { a, b, chunks: Set<label> }; its weight is how many chunks hold it
  const words = new Map(); // word -> Set<label>
  const stems = new Map(); // stem -> Set<word>: the word channel, kept per vocabulary word, not per chunk
  let label = null;

  function entityIn(e, l) {
    let n = entities.get(e.key);
    if (!n) {
      n = { key: e.key, name: e.name, type: e.type, chunks: new Set(), from: new Map(), ...(e.by ? { by: e.by } : {}) };
      entities.set(e.key, n);
      if (SINGLE.test(e.key)) for (const w of words.get(e.key) ?? []) n.chunks.add(w);
    }
    n.from.set(l, (n.from.get(l) ?? 0) + 1);
    n.chunks.add(l);
  }
  function entityOut(key, l) {
    const n = entities.get(key);
    if (!n) return;
    const c = (n.from.get(l) ?? 0) - 1;
    if (c > 0) { n.from.set(l, c); return; }
    n.from.delete(l);
    if (!n.from.size) { entities.delete(key); return; }
    if (!(SINGLE.test(key) && words.get(key)?.has(l))) n.chunks.delete(l);
  }
  function pairIn(k, l) {
    let r = relations.get(k);
    if (!r) relations.set(k, (r = new Relation(k)));
    r.chunks.add(l);
  }
  function pairOut(k, l) {
    const r = relations.get(k);
    if (!r) return;
    r.chunks.delete(l);
    if (!r.chunks.size) relations.delete(k);
  }
  // A model part's pairs, less those the chunk's own part holds already: a chunk counts a pair once.
  const pairsOfExtra = (c) => { const own = new Set(c.part.pairs); return (c.extra?.pairs ?? []).map(([a, b]) => [a, b].sort().join("\u0000")).filter((k) => !own.has(k)); };
  /** A name's neighbours, from its own chunks' pairs: [[other, relation]]. Local: no table of neighbours is kept. */
  function neighboursOf(key) {
    const n = entities.get(key);
    if (!n) return undefined;
    const out = new Map();
    for (const l of n.from.keys()) {
      const c = byLabel.get(l);
      for (const k of [...c.part.pairs, ...pairsOfExtra(c)]) {
        const i = k.indexOf("\u0000"), a = k.slice(0, i), b = k.slice(i + 1);
        const other = a === key ? b : b === key ? a : null;
        if (other !== null && !out.has(other)) out.set(other, relations.get(k));
      }
    }
    return [...out].filter(([, r]) => r);
  }
  function attach(c) {
    const l = c.label;
    for (const w of c.part.words) {
      let set = words.get(w);
      if (!set) { words.set(w, (set = new Set())); const st = stemOf(w); let ws = stems.get(st); if (!ws) stems.set(st, (ws = new Set())); ws.add(w); }
      set.add(l); entities.get(w)?.chunks.add(l);
    }
    for (const e of c.part.entities) entityIn(e, l);
    for (const e of c.extra?.entities ?? []) entityIn({ ...e, by: "model" }, l);
    for (const k of c.part.pairs) pairIn(k, l);
    for (const k of pairsOfExtra(c)) pairIn(k, l);
  }
  function detach(c) {
    const l = c.label;
    for (const k of c.part.pairs) pairOut(k, l);
    for (const k of pairsOfExtra(c)) pairOut(k, l);
    for (const e of c.part.entities) entityOut(e.key, l);
    for (const e of c.extra?.entities ?? []) entityOut(e.key, l);
    for (const w of c.part.words) {
      const set = words.get(w); set?.delete(l);
      if (set && !set.size) { words.delete(w); const st = stemOf(w), ws = stems.get(st); ws?.delete(w); if (ws && !ws.size) stems.delete(st); }
      const n = entities.get(w); if (n && !n.from.has(l)) n.chunks.delete(l);
    }
  }

  /** Adds a chunk { text, label?, path?, ... }; a chunk already held is counted again, not read again. */
  function add(chunk) {
    const part = partOf(chunk);
    const held = byLabel.get(part.label);
    if (held) { held.refs += 1; return held; }
    const c = { ...chunk, label: part.label, part, refs: 1, extra: null };
    byLabel.set(c.label, c);
    attach(c);
    label = null;
    return c;
  }
  /** Removes one hold on a chunk; the chunk leaves with its last. */
  function remove(l) {
    const c = byLabel.get(l);
    if (!c) return false;
    c.refs -= 1;
    if (c.refs > 0) return false;
    detach(c);
    byLabel.delete(l);
    label = null;
    return true;
  }
  /** A model part for a chunk (its grounded rows), in place of any before. */
  function setExtra(l, extra) {
    const c = byLabel.get(l);
    if (!c) return;
    detach(c); c.extra = extra; attach(c);
  }

  const idf = (n) => Math.log(1 + byLabel.size / (1 + n.chunks.size));
  function byName(question) {
    const seeds = new Map();
    for (const e of entitiesOf(question)) if (entities.has(e.key)) seeds.set(e.key, 1);
    // A plain word of the question seeds by name only when the name is rare: held by at most one chunk in ten, or by one.
    for (const w of wordsOf(question)) if (entities.has(w) && !STOP.has(w) && entities.get(w).chunks.size <= Math.max(1, byLabel.size / 10)) seeds.set(w, Math.max(seeds.get(w) ?? 0, 0.8));
    return [...seeds].map(([k, s]) => [k, s * idf(entities.get(k))]).sort((a, b) => b[1] - a[1]);
  }
  // Weighted reciprocal-rank fusion: exact channels (names the question writes, its words, chunks by meaning) count
  // fully; channels reached through an entity's meaning count half, since a near name (an identifier like `loggedIn`
  // for "logins") brings every chunk that names it, and would drown the chunks that are themselves close.
  function fuse(lists, k) {
    const score = new Map(), why = new Map();
    for (const { items, weight } of lists) items.forEach(([l, w], i) => {
      score.set(l, (score.get(l) ?? 0) + weight / (60 + i));
      if (!why.has(l)) why.set(l, []);
      if (why.get(l).length < 3) why.get(l).push(w);
    });
    return [...score].sort((a, b) => b[1] - a[1]).slice(0, k).map(([l, s]) => { const { part, refs, extra, ...c } = byLabel.get(l); return { ...c, score: s, why: why.get(l) }; });
  }
  const firstOf = (set, n) => { const out = []; for (const x of set) { out.push(x); if (out.length >= n) break; } return out; };

  /**
   * LightRAG's modes over this graph. `vectors` (optional) gives meaning as the vector tables' best rows for the
   * question: { entities: [[key, score]], chunks: [[label, score]] }, best first (vectors.mjs). Nothing here scans
   * every row: a relation's meaning is its ends', read for the relations of the best entities only.
   * Gives [{ ...chunk, score, why }].
   */
  function query(question, { k = 8, mode = "mix", vectors = null, hops = 1, most = 12, aliases = new Map(), hidden = new Set() } = {}) {
    const lists = [];
    // The person's corrections: a merged name answers as the one it was merged into, with both names' chunks; a hidden
    // name seeds nothing.
    const canon = (key) => { let x = key, n = 0; while (aliases.has(x) && n++ < 8) x = aliases.get(x); return x; };
    const merged = new Map();
    for (const [from] of aliases) { const into = canon(from); if (!merged.has(into)) merged.set(into, []); merged.get(into).push(from); }
    const fold = (seeds) => { const m = new Map(); for (const [key, s] of seeds) { const c = canon(key); if (!hidden.has(c) && !hidden.has(key) && (entities.has(c) || merged.has(c))) m.set(c, Math.max(m.get(c) ?? 0, s)); } return [...m].sort((a, b) => b[1] - a[1]); };
    const named = fold(byName(question));
    const near = new Map(fold((vectors?.entities ?? []).filter(([key]) => entities.has(key))).slice(0, most));
    // Each seed gives its chunks its score; one hop gives its strongest neighbours' chunks a part of it.
    const local = (seeds) => {
      const score = new Map(), why = new Map();
      const give = (l, s, w) => { score.set(l, (score.get(l) ?? 0) + s); if (!why.has(l)) why.set(l, w); };
      for (const [key, s] of seeds.slice(0, most)) {
        const n = entities.get(key) ?? entities.get(merged.get(key)?.[0]);
        if (!n) continue;
        for (const alias of [key, ...(merged.get(key) ?? [])]) { const e = entities.get(alias); if (e) for (const l of firstOf(e.chunks, 8)) give(l, s, `names ${n.name}`); }
        if (hops > 0) for (const [other, r] of (neighboursOf(key) ?? []).sort((a, b) => b[1].weight - a[1].weight).slice(0, 3)) {
          const o = entities.get(other);
          if (!o) continue;
          for (const l of firstOf(o.chunks, 4)) if (!n.chunks.has(l)) give(l, s * 0.5 * Math.min(1, r.weight / 2 + 0.5), `${n.name} → ${o.name}`);
        }
      }
      return [...score].sort((a, b) => b[1] - a[1]).map(([l]) => [l, why.get(l)]);
    };
    if (mode === "local" || mode === "mix" || mode === "hybrid") {
      if (named.length) lists.push({ items: local(named), weight: 1 });
      if (near.size) lists.push({ items: local([...near].filter(([key]) => !named.some(([n]) => n === key))), weight: 0.5 });
    }
    if ((mode === "global" || mode === "mix" || mode === "hybrid") && near.size) {
      // Relations by meaning: those of the entities nearest the question, scored by their two ends (an end not among
      // the nearest counts as the least of them); only relations seen twice or more.
      const floor = Math.min(...near.values());
      const scored = new Map();
      for (const [key] of near) for (const [other, r] of neighboursOf(key) ?? []) if (r.weight > 1 && !scored.has(r.key)) scored.set(r.key, [r, (near.get(key) + (near.get(other) ?? floor)) / 2]);
      const top = [...scored.values()].sort((x, y) => y[1] - x[1]).slice(0, most);
      lists.push({ weight: 0.5, items: top.flatMap(([r]) => firstOf(r.chunks, 2).map((l) => [l, `${entities.get(r.a)?.name ?? r.a} – ${entities.get(r.b)?.name ?? r.b}`])) });
    }
    if (mode !== "local" && mode !== "global" && mode !== "hybrid") {
      // Words: each of the question's stems scored by its rarity (BM25's idf, no length term: chunks are bounded).
      const score = new Map();
      for (const st of new Set([...wordsOf(question)].filter((w) => !STOP.has(w)).map(stemOf))) {
        const ws = stems.get(st);
        if (!ws) continue;
        const post = ws.size === 1 ? words.get([...ws][0]) : new Set([...ws].flatMap((w) => [...words.get(w)]));
        if (!post || post.size > byLabel.size / 2) continue;
        const w = Math.log(1 + (byLabel.size - post.size + 0.5) / (post.size + 0.5));
        for (const l of post) score.set(l, (score.get(l) ?? 0) + w);
      }
      if (score.size) lists.push({ weight: 1, items: [...score].sort((a, b) => b[1] - a[1]).slice(0, most * 2).map(([l]) => [l, "has the question's words"]) });
    }
    if ((mode === "naive" || mode === "mix") && vectors?.chunks?.length) {
      lists.push({ weight: 1, items: vectors.chunks.filter(([l]) => byLabel.has(l)).slice(0, most * 2).map(([l]) => [l, "close in meaning"]) });
    }
    return fuse(lists, k);
  }

  const stats = () => ({ chunks: byLabel.size, entities: entities.size, relations: relations.size });
  return Object.freeze({
    add, remove, setExtra, query, stats, entities, relations, chunks: byLabel,
    neighbours: { get: neighboursOf },
    /** The graph's address: the κ of its sorted chunk labels and extractor; computed when asked, kept until a change. */
    get label() { label ??= kappaOf({ kind: "graph", schema: GRAPH_SCHEMA, extractor: EXTRACTOR, chunks: [...byLabel.keys()].sort() }); return label; },
  });
}

/** A graph over chunks [{ path, line, text, label? }], with model parts `extras` (label -> { entities, pairs }). */
export function buildGraph(chunks, { extras = new Map() } = {}) {
  const g = openGraph();
  for (const c of chunks) g.add(c);
  for (const [l, x] of extras) g.setExtra(l, x);
  return g;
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
