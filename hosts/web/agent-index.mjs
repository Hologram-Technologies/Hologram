// The codebase index (docs/CURSOR-PARITY.md 2.4; HK-32): Cursor's codebase search, lexical first, as Cursor itself
// moved to in 2026 (trigram regex search and symbols), in the tab, by BLAKE3.
//
// Every file is named by its κ (store.mjs labelOf). What a file contributes (its trigrams, its symbols) is computed
// once per κ and kept in one table shared by every branch, session and holospace in this tab: the same bytes are never
// read twice, and a branch that changes three files costs three files. The index of a tree is named by its root κ,
// the label of its sorted [path, κ] listing, so the same tree gives the same index κ anywhere, and a tree seen before
// is a lookup. The index word decides each file before it is read: an ignored or ungranted secret-bearing file is
// never indexed, and the index never leaves the tab here (target "local").
import { askAll } from "./agent-kernel.mjs";
import { canonical, isSecretClass, workspaceIgnores } from "./agent-context.mjs";
import { filesOf } from "./agent-branch.mjs";
import { labelOf } from "./store.mjs";
import { chunksOf as chunkText } from "./agent-embed.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder();
export const INDEX_SCHEMA = "holospace/codebase-index/1";
const FILE_MOST = 1 << 20; // a file over 1 MiB is not indexed: generated or binary, never worth a trigram table
const LINE_MOST = 400;

/** Definitions, per file kind: the name is the regular expression's first group. */
const DEFINES = [
  [/\.(m?[jt]sx?|cjs)$/, /^\s*(?:export\s+(?:default\s+)?)?(?:async\s+)?(?:function\*?\s+([A-Za-z_$][\w$]*)|class\s+([A-Za-z_$][\w$]*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=|(?:interface|type|enum)\s+([A-Za-z_$][\w$]*))/],
  [/\.py$/, /^\s*(?:async\s+)?(?:def|class)\s+([A-Za-z_]\w*)/],
  [/\.rs$/, /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:fn|struct|enum|trait|type|const|static|mod)\s+([A-Za-z_]\w*)/],
  [/\.go$/, /^\s*(?:func(?:\s*\([^)]*\))?\s+([A-Za-z_]\w*)|type\s+([A-Za-z_]\w*))/],
  [/\.lex\.tex$/, /(?:^|[{,\s])name:\s*([A-Za-z_][\w.]*)\s*[,}]/],
  [/\.lean$/, /^\s*(?:@\[[^\]]*\]\s*)?(?:private\s+|protected\s+)?(?:def|theorem|lemma|structure|inductive|abbrev|instance)\s+([A-Za-z_][\w.]*)/],
];

/** Lower-cased trigrams of a text, as numbers (three UTF-16 units folded into one 48-bit key). */
function trigramsOf(text) {
  const out = new Set();
  const t = text.toLowerCase();
  for (let i = 0; i + 3 <= t.length; i += 1) out.add(t.charCodeAt(i) * 4294967296 + t.charCodeAt(i + 1) * 65536 + t.charCodeAt(i + 2));
  return out;
}

/** One file's contribution, by its κ: computed once in this tab. */
const BY_LABEL = new Map();
/** A file's chunks by its κ, and a chunk's int8 vector by (model, text): each computed once in this tab. */
const CHUNKS = new Map();
const VECTORS = new Map();
function entryOf(label, bytes, path) {
  let e = BY_LABEL.get(label);
  if (e) return e;
  const text = dec.decode(bytes);
  const define = DEFINES.find(([file]) => file.test(path))?.[1];
  const symbols = [];
  if (define) text.split("\n").forEach((line, i) => { const m = define.exec(line); const name = m?.slice(1).find(Boolean); if (name) symbols.push([name, i + 1]); });
  e = { trigrams: trigramsOf(text), symbols, text };
  BY_LABEL.set(label, e);
  return e;
}

/** The literal runs a regular expression must contain (its trigrams narrow the files to read), or null if none. */
function literalsOf(pattern) {
  const runs = [];
  let run = "";
  for (let i = 0; i < pattern.length; i += 1) {
    const c = pattern[i];
    if (c === "[") { // a character class: none of its text is literal; skip to its end
      runs.push(run); run = "";
      i += 1; if (pattern[i] === "^") i += 1; if (pattern[i] === "]") i += 1;
      while (i < pattern.length && pattern[i] !== "]") i += pattern[i] === "\\" ? 2 : 1;
      continue;
    }
    if (c === "\\" && i + 1 < pattern.length) { const n = pattern[i + 1]; if (/[.*+?^${}()|[\]\\/\-]/.test(n)) { run += n; i += 1; continue; } runs.push(run); run = ""; i += 1; continue; }
    if (/[.*+?^${}()|[\]]/.test(c)) { if ("*?{".includes(c)) run = run.slice(0, -1); runs.push(run); run = ""; if (c === "|") return null; continue; }
    run += c;
  }
  runs.push(run);
  const long = runs.filter((r) => r.length >= 3);
  return long.length ? long : null;
}

/**
 * An index over a branch's files (agent-branch.mjs), or any vfs, under `root`. `privacy` is the holospace's class.
 * Gives { refresh(), label, search(pattern, opts), symbols(prefix, opts), files() }. refresh() brings it to the
 * tree as it is now and gives { label, indexed, skipped, read } (read: files whose κ was new to this tab).
 */
export function openIndex({ kernels, vfs, root = "/workspace", privacy = "open", grants = new Set() }) {
  let current = { label: null, files: new Map() }; // path -> { label, entry }
  const decided = new Map(); // path facts -> answer, so a file is asked once per its facts

  async function refresh() {
    const ignored = workspaceIgnores(vfs.fs, root);
    const all = filesOf(vfs, root);
    const facts = [];
    for (const path of all.keys()) {
      const f = { place: "workspace", ignored: ignored(path) ? "yes" : "no", kind: isSecretClass(path) ? "secret" : "plain", grant: grants.has(path) ? "granted" : "none", target: "local", privacy };
      const key = canonical(f);
      if (!decided.has(key)) facts.push([key, f]);
    }
    const unique = [...new Map(facts).entries()];
    const answers = await askAll(kernels, unique.map(([, f]) => ["index", f]));
    unique.forEach(([key], i) => decided.set(key, answers[i]));
    const files = new Map();
    let read = 0, skipped = 0;
    for (const [path, bytes] of all) {
      const f = { place: "workspace", ignored: ignored(path) ? "yes" : "no", kind: isSecretClass(path) ? "secret" : "plain", grant: grants.has(path) ? "granted" : "none", target: "local", privacy };
      if (decided.get(canonical(f)) !== "index" || bytes.length > FILE_MOST) { skipped += 1; continue; }
      const kept = current.files.get(path);
      const label = kept && kept.size === bytes.length && kept.bytes === bytes ? kept.label : labelOf(bytes);
      if (!BY_LABEL.has(label)) read += 1;
      files.set(path, { label, size: bytes.length, bytes, entry: entryOf(label, bytes, path) });
    }
    const listing = [...files].map(([path, f]) => [path, f.label]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    current = { label: labelOf(enc.encode(canonical({ schema: INDEX_SCHEMA, files: listing }))), files };
    return { label: current.label, indexed: files.size, skipped, read };
  }

  /**
   * Lines matching a regular expression (or a literal, with `literal: true`), files narrowed by trigram first.
   * Gives [{ path, line, text }], at most `limit`, in path order.
   */
  function search(pattern, { literal = false, dir = "", limit = 200, ignoreCase = false } = {}) {
    const source = literal ? String(pattern).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : String(pattern);
    let re; try { re = new RegExp(source, ignoreCase ? "i" : ""); } catch { return { error: "not a regular expression" }; }
    const need = literalsOf(source)?.flatMap((r) => [...trigramsOf(r)]) ?? null;
    const out = [];
    for (const [path, f] of [...current.files].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      if (dir && !path.startsWith(`${dir.replace(/\/$/, "")}/`)) continue;
      if (need && !need.every((t) => f.entry.trigrams.has(t))) continue;
      const lines = f.entry.text.split("\n");
      for (let i = 0; i < lines.length && out.length < limit; i += 1) if (re.test(lines[i])) out.push({ path, line: i + 1, text: lines[i].slice(0, LINE_MOST) });
      if (out.length >= limit) break;
    }
    return out;
  }

  /** Definitions whose name starts with `prefix` (case-insensitive), exact names first. [{ name, path, line }]. */
  function symbols(prefix, { limit = 50 } = {}) {
    const p = String(prefix).toLowerCase();
    const out = [];
    for (const [path, f] of current.files) for (const [name, line] of f.entry.symbols) if (name.toLowerCase().startsWith(p)) out.push({ name, path, line });
    return out.sort((a, b) => (a.name.toLowerCase() === p) - (b.name.toLowerCase() === p) ? (b.name.toLowerCase() === p) - (a.name.toLowerCase() === p) : a.name.length - b.name.length || (a.path < b.path ? -1 : 1)).slice(0, limit);
  }

  /**
   * Cursor's codebase search, for an agent: the words of a question, each a definition first, then where the words
   * occur together, ranked by how many of them a file has. [{ path, line, text, why }].
   */
  function codebase(query, { limit = 30 } = {}) {
    const words = [...new Set(String(query).split(/[^A-Za-z0-9_$]+/).filter((w) => w.length >= 3))].slice(0, 8);
    const out = [];
    const seen = new Set();
    for (const w of words) for (const s of symbols(w, { limit: 5 })) {
      const key = `${s.path}:${s.line}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ path: s.path, line: s.line, text: current.files.get(s.path).entry.text.split("\n")[s.line - 1].slice(0, LINE_MOST), why: `defines ${s.name}` });
    }
    const scored = [];
    for (const [path, f] of current.files) {
      const hits = words.filter((w) => [...trigramsOf(w)].every((t) => f.entry.trigrams.has(t)) && f.entry.text.toLowerCase().includes(w.toLowerCase()));
      if (hits.length) scored.push([hits.length, path, hits]);
    }
    scored.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1));
    for (const [, path, hits] of scored) {
      if (out.length >= limit) break;
      const lines = current.files.get(path).entry.text.split("\n");
      const i = lines.findIndex((l) => hits.some((h) => l.toLowerCase().includes(h.toLowerCase())));
      const key = `${path}:${i + 1}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ path, line: i + 1, text: lines[i].slice(0, LINE_MOST), why: `has ${hits.join(", ")}` });
    }
    return out.slice(0, limit);
  }

  /**
   * Semantic search (D18, D21): the indexed files' chunks embedded in the tab by `embedder` (agent-embed.mjs), each
   * chunk once per (model, text) κ, kept as int8; the query embedded and the chunks ranked by cosine. Only files the
   * index word admitted are ever embedded. [{ path, line, text, score }], best first.
   */
  async function semantic(query, { embedder, k = 10 } = {}) {
    const { quantize } = await import("./agent-embed.mjs");
    const chunksOf = chunkText;
    const chunks = [];
    for (const [path, f] of current.files) {
      let cs = CHUNKS.get(f.label);
      if (!cs) { cs = chunksOf(path, f.entry.text); CHUNKS.set(f.label, cs); }
      for (const c of cs) chunks.push({ ...c, path });
    }
    // Each distinct chunk once, shortest first so a batch pads little; batches as large as the engine runs best.
    const missing = [...new Map(chunks.filter((c) => !VECTORS.has(`${embedder.model}|${c.text}`)).map((c) => [c.text, c])).values()].sort((a, b) => a.text.length - b.text.length);
    const size = embedder.batch ?? 16;
    for (let i = 0; i < missing.length; i += size) {
      const batch = missing.slice(i, i + size);
      const vs = await embedder.embed(batch.map((c) => c.text));
      batch.forEach((c, j) => VECTORS.set(`${embedder.model}|${c.text}`, quantize(vs[j])));
    }
    const [q] = await embedder.embed([String(query)], { query: true });
    const scored = chunks.map((c) => {
      const { q: v, scale } = VECTORS.get(`${embedder.model}|${c.text}`);
      let s = 0; for (let i = 0; i < v.length; i += 1) s += v[i] * q[i];
      return { path: c.path, line: c.line, text: c.text.slice(0, LINE_MOST * 4), score: s * scale };
    });
    return scored.sort((a, b) => b.score - a.score).slice(0, k);
  }

  /**
   * The int8 vectors this tab holds for the current tree's chunks under `model`, by each chunk text's κ (3.10: what
   * another of the person's devices may adopt): [[chunk κ, scale, vector bytes]], sorted by κ.
   */
  function vectorTable(model) {
    const out = new Map();
    for (const [path, f] of current.files) {
      for (const c of CHUNKS.get(f.label) ?? []) {
        const v = VECTORS.get(`${model}|${c.text}`);
        if (v) out.set(labelOf(enc.encode(c.text)), [v.scale, v.q]);
      }
    }
    return [...out].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, [scale, q]]) => [k, scale, q]);
  }
  /** Takes `table` (vectorTable's) for `model`: each chunk of the current tree whose text has that κ gets its vector. */
  function adoptVectors(model, table) {
    const byLabel = new Map(table.map(([k, scale, q]) => [k, { scale, q }]));
    let adopted = 0;
    for (const [path, f] of current.files) {
      let cs = CHUNKS.get(f.label);
      if (!cs) { cs = chunkText(path, f.entry.text); CHUNKS.set(f.label, cs); }
      for (const c of cs) { const v = byLabel.get(labelOf(enc.encode(c.text))); if (v && !VECTORS.has(`${model}|${c.text}`)) { VECTORS.set(`${model}|${c.text}`, v); adopted += 1; } }
    }
    return adopted;
  }

  return Object.freeze({ refresh, search, symbols, codebase, semantic, vectorTable, adoptVectors, get label() { return current.label; }, files: () => [...current.files.keys()].sort() });
}
