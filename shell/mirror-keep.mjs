// mirror-keep.mjs: what a mirror view has been sent, kept by name on the person's device, so a page opened again, or a
// tile seen before, never travels twice. Pieces (BLAKE3-named records of the page) and tiles (BLAKE3-named 64-pixel
// squares) are kept in the browser's own database under their names; every one is checked against its name again when
// it is read back, so a kept copy that changed is dropped, never drawn.
//
// The host is told which names the view holds by a summary of them, a Bloom filter: a bit array with HASHES bits set
// for each name. A BLAKE3 name is already uniformly random, so its own bytes give the bit positions and nothing is
// hashed again. The summary can say "held" for a name that is not (about 1 in 1600 at 16 bits and 8 positions a name), never the
// reverse: the view asks again for a piece it lacks, and a tile it lacks restarts that picture whole. The same
// reconciliation of two sets of content names that hologram-compute's KappaSync does between peers.
import { blake3, toHex } from "./hash.mjs";
import { asLabel } from "./kappa-cid.mjs";
import { encode, cidOfBlock, toBlocks, Link, PAYLOAD } from "./kappa-blocks.mjs";

// A piece is one canonical DAG-CBOR block whose children are CID links, named by the block's CIDv1 (UOR Containers,
// afflom/containers at b859324443a6e43c3d3f19560a063127d60d33aa, as reference only); the wire carries it as JSON.
const linked = (kids) => kids.map((k) => new Link(k));
export const blockOfPiece = (r) => encode(r[0] === "d" ? ["d", r[1] ? new Link(r[1]) : null, r[2] ?? []] : r[0] === "e" ? ["e", r[1], r[2], linked(r[3]), ...(r[4] ? [[r[4][0], linked(r[4][1]), r[4][2] ?? null]] : [])] : r);
/** A piece's name: its block's CID, or, for a block over 262144 bytes (a long text or style), the CID of the first block
 * of its { data, next } chain, so no block is ever larger than the spec allows. */
export const nameOfRecord = (r) => { const b = blockOfPiece(r); return b.length > PAYLOAD ? toBlocks(b).root : cidOfBlock(b); };
/** The name of a piece from its JSON, or null when it is not a piece. */
export const nameOfPiece = (json) => { try { return nameOfRecord(JSON.parse(json)); } catch { return null; } };

const DB = "hologram-mirror";
const PIECES = "pieces";
const TILES = "tiles";
const MOST_PIECES = 200000;
const MOST_TILES = 4096;
export const BITS_PER = 16;
export const HASHES = 8;
const enc = new TextEncoder();

/** The bit positions of a name (a CID, a κ label, or bare hex) in a filter of `bits` bits: from its digest's own bytes. */
export function positionsOf(name, bits) {
  const hex = /^[0-9a-f]{64}$/.test(name) ? name : asLabel(name).slice(7);
  const out = [];
  for (let i = 0; i < HASHES; i += 1) out.push(parseInt(hex.substr(i * 8, 8), 16) % bits);
  return out;
}

/** A Bloom filter of `names`: { bits, bytes }. */
export function filterOf(names) {
  const bits = Math.max(1024, names.length * BITS_PER);
  const bytes = new Uint8Array(Math.ceil(bits / 8));
  for (const n of names) for (const p of positionsOf(n, bits)) bytes[p >> 3] |= 1 << (p & 7);
  return { bits, bytes };
}

/** Whether a filter may hold a name (false means it surely does not). */
export function mayHold(filter, name) {
  if (!filter) return false;
  for (const p of positionsOf(name, filter.bits)) if (!(filter.bytes[p >> 3] & (1 << (p & 7)))) return false;
  return true;
}

const open = () => new Promise((done, fail) => {
  const req = indexedDB.open(DB, 1);
  req.onupgradeneeded = () => { req.result.createObjectStore(PIECES); req.result.createObjectStore(TILES); };
  req.onsuccess = () => done(req.result);
  req.onerror = () => fail(req.error);
});
const all = (db, name, what) => new Promise((done) => {
  const req = db.transaction(name).objectStore(name)[what]();
  req.onsuccess = () => done(req.result);
  req.onerror = () => done([]);
});

/**
 * The device's keep. Gives { pieces: Map label -> json, tileNames: string[], tileOf(name) -> pixels | null (async),
 * keepPieces([[label, json]]), keepTiles([[name, pixels]]), filters() -> { pieces, tiles } }.
 */
export async function openKeep() {
  let db = null;
  try { db = await open(); } catch { db = null; }
  // Only the names are read at start; a piece is read when a page needs it (piecesOf), so opening is quick however
  // much is kept.
  let pieceNames = new Set();
  let tileNames = [];
  if (db) {
    const keys = await all(db, PIECES, "getAllKeys");
    if (keys.length > MOST_PIECES) db.transaction(PIECES, "readwrite").objectStore(PIECES).clear();
    else pieceNames = new Set(keys);
    tileNames = await all(db, TILES, "getAllKeys");
    if (tileNames.length > MOST_TILES) { db.transaction(TILES, "readwrite").objectStore(TILES).clear(); tileNames = []; }
  }
  const pending = { pieces: [], tiles: [] };
  let flushing = null;
  const flush = () => {
    flushing = null;
    if (!db) return;
    const tx = db.transaction([PIECES, TILES], "readwrite");
    for (const [k, v] of pending.pieces.splice(0)) tx.objectStore(PIECES).put(v, k);
    for (const [k, v] of pending.tiles.splice(0)) tx.objectStore(TILES).put(v, k);
  };
  const later = () => { flushing ??= setTimeout(flush, 500); };
  return {
    pieceNames,
    tileNames,
    /** The kept pieces of these labels, each checked against its label: Map label -> json. One read for all. */
    piecesOf(labels) {
      const want = labels.filter((l) => pieceNames.has(l));
      if (!db || !want.length) return Promise.resolve(new Map());
      return new Promise((done) => {
        const out = new Map();
        const tx = db.transaction(PIECES);
        const store = tx.objectStore(PIECES);
        for (const l of want) { const req = store.get(l); req.onsuccess = () => { const v = req.result; if (typeof v === "string" && nameOfPiece(v) === l) out.set(l, v); }; }
        tx.oncomplete = () => done(out);
        tx.onerror = tx.onabort = () => done(out);
      });
    },
    async tileOf(name) {
      if (!db) return null;
      const got = await new Promise((done) => { const req = db.transaction(TILES).objectStore(TILES).get(name); req.onsuccess = () => done(req.result ?? null); req.onerror = () => done(null); });
      return got && toHex(blake3(got)) === name ? got : null;
    },
    /** Every kept tile, each checked against its name: [[name, pixels]]. */
    async tiles() {
      if (!db) return [];
      const [keys, values] = await Promise.all([all(db, TILES, "getAllKeys"), all(db, TILES, "getAll")]);
      return keys.map((n, i) => [n, values[i]]).filter(([n, v]) => v && toHex(blake3(v)) === n);
    },
    keepPieces(entries) { for (const [l] of entries) pieceNames.add(l); pending.pieces.push(...entries); later(); },
    keepTiles(entries) { pending.tiles.push(...entries); later(); },
    filters: () => ({ pieces: filterOf([...pieceNames]), tiles: filterOf(tileNames) }),
  };
}
