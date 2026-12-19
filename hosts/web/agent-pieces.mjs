// Model weights by BLAKE3 piece table (docs/CURSOR-PARITY.md 2.7; D18, D20, D21): a model is pinned by one label,
// the label of its piece table; the table names every 1 MiB piece by its own label. Pieces are fetched by HTTP Range
// from any source in order (Hugging Face's CDN, a static mirror, a kappa-registry, the person's devices); no source
// is trusted: a piece is admitted only when its bytes are its label, a forged piece is dropped and fetched again from
// the next source, and that source is not asked for that piece again. An admitted piece is kept in the store by its
// label (the store re-hashes on read), so a model seen once loads again with the network off, and a piece shared by
// two models (or two versions of one) is fetched and kept once. Nothing is handed to an inference engine (wllama,
// Hologram compute, onnxruntime-web) until every piece of it is admitted.
import { canonical } from "./agent-context.mjs";
import { labelOf } from "./store.mjs";

export const PIECE_TABLE_SCHEMA = "holospace/piece-table/1";
export const PIECE = 1 << 20;
const enc = new TextEncoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };

/** The piece table of `bytes`, and its label (what a model is pinned by). */
export function pieceTable(bytes, { piece = PIECE, name = "" } = {}) {
  const pieces = [];
  for (let at = 0; at < bytes.length; at += piece) pieces.push(labelOf(bytes.subarray(at, Math.min(at + piece, bytes.length))));
  const table = { schema: PIECE_TABLE_SCHEMA, name, size: bytes.length, piece, pieces };
  return { table, label: labelOf(enc.encode(canonical(table))) };
}

/**
 * Open a pinned model: `label` is what it is pinned by, `table` its piece table (from anywhere: it is held to the
 * label). `sources`: base URLs that serve the whole file with Range. `store` keeps admitted pieces (putBlob/getBlob).
 * Gives { piece(i), bytes(), blob(), stats }: stats counts pieces from the store, fetched, and forged ones dropped.
 */
export function openPieces({ label, table, sources = [], fetch = globalThis.fetch, store, parallel = 6 }) {
  if (labelOf(enc.encode(canonical(table))) !== label || table?.schema !== PIECE_TABLE_SCHEMA) refuse("pieces.table", "the piece table is not the one the model is pinned by");
  const stats = { stored: 0, fetched: 0, forged: 0, bytes: 0 };
  const shunned = new Map(); // source -> Set of piece indexes it served wrong
  const held = new Map();

  async function piece(i) {
    if (!Number.isSafeInteger(i) || i < 0 || i >= table.pieces.length) refuse("pieces.index", `there is no piece ${i}`);
    if (held.has(i)) return held.get(i);
    const want = table.pieces[i];
    const work = (async () => {
      const kept = await store?.getBlob(want).catch(() => null);
      if (kept && labelOf(kept) === want) { stats.stored += 1; return kept; }
      const start = i * table.piece, end = Math.min(start + table.piece, table.size) - 1;
      for (const source of sources) {
        if (shunned.get(source)?.has(i)) continue;
        let bytes = null;
        try {
          const response = await fetch(source, { headers: { Range: `bytes=${start}-${end}` } });
          if (response.status === 206 || response.status === 200) {
            const all = new Uint8Array(await response.arrayBuffer());
            // A server that ignores Range sends the whole file: take the piece's span of it.
            bytes = response.status === 200 && all.length === table.size ? all.subarray(start, end + 1) : all;
          }
        } catch { bytes = null; }
        if (bytes && labelOf(bytes) === want) {
          stats.fetched += 1; stats.bytes += bytes.length;
          await store?.putBlob(bytes);
          return bytes;
        }
        if (bytes) stats.forged += 1;
        if (!shunned.has(source)) shunned.set(source, new Set());
        shunned.get(source).add(i);
      }
      refuse("pieces.unavailable", `no source gave piece ${i} as ${want}`, { piece: i });
    })();
    held.set(i, work);
    work.catch(() => held.delete(i));
    return work;
  }

  /** Every piece, admitted, as one buffer: what an engine is handed, and only then. */
  async function bytes() {
    const out = new Uint8Array(table.size);
    let next = 0;
    const lane = async () => { while (next < table.pieces.length) { const i = next++; out.set(await piece(i), i * table.piece); } };
    await Promise.all(Array.from({ length: Math.min(parallel, table.pieces.length) }, lane));
    return out;
  }

  return Object.freeze({ piece, bytes, blob: async () => new Blob([await bytes()]), stats, size: table.size, count: table.pieces.length });
}
