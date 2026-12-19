// Model weights by BLAKE3 piece table (docs/CURSOR-PARITY.md 2.7; D18, D21): a forged piece from one source is dropped
// and fetched from another; a table that is not the pinned one is refused before anything is fetched; a model seen
// once loads again with the network off; a server that ignores Range still yields only verified pieces; a piece no
// source gives right is refused, never handed on.
import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes } from "node:crypto";
import { memoryBacking, openStore } from "../store.mjs";
import { openPieces, pieceTable } from "../agent-pieces.mjs";
import { kernels } from "./helpers.mjs";

const weights = new Uint8Array(randomBytes(5 * (1 << 20) + 12345)); // five whole pieces and a tail
const { table, label } = pieceTable(weights, { name: "fixture-model" });

/** A source: serves Range from `bytes`, forging the pieces in `forge`, ignoring Range if `whole`. */
function source(bytes, { forge = new Set(), whole = false, down = false } = {}) {
  return async (_url, init) => {
    if (down) throw new TypeError("network is off");
    if (whole) return new Response(bytes, { status: 200 });
    const [, a, b] = /bytes=(\d+)-(\d+)/.exec(init.headers.Range);
    const part = bytes.slice(Number(a), Number(b) + 1);
    if (forge.has(Math.floor(Number(a) / table.piece))) part[0] ^= 0xff;
    return new Response(part, { status: 206 });
  };
}
const via = (map) => async (url, init) => map[url](url, init);

test("a forged piece from one source is dropped and fetched from the next; the model is the pinned bytes", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  const m = openPieces({ label, table, store, sources: ["https://cdn.example/m", "https://mirror.example/m"], fetch: via({ "https://cdn.example/m": source(weights, { forge: new Set([2, 4]) }), "https://mirror.example/m": source(weights) }) });
  const got = await m.bytes();
  assert.ok(Buffer.from(got).equals(Buffer.from(weights)));
  assert.equal(m.stats.forged, 2, "two forged pieces dropped");
  assert.equal(m.stats.fetched, table.pieces.length);
});

test("a table that is not the pinned one is refused before anything is fetched", () => {
  let asked = 0;
  const forged = { ...table, pieces: [...table.pieces].reverse() };
  assert.throws(() => openPieces({ label, table: forged, sources: ["x"], fetch: async () => { asked += 1; } }), (e) => e.code === "pieces.table");
  assert.equal(asked, 0);
});

test("seen once, the model loads again with the network off, from the store by κ", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  await openPieces({ label, table, store, sources: ["https://cdn.example/m"], fetch: via({ "https://cdn.example/m": source(weights) }) }).bytes();
  const offline = openPieces({ label, table, store, sources: ["https://cdn.example/m"], fetch: via({ "https://cdn.example/m": source(weights, { down: true }) }) });
  assert.ok(Buffer.from(await offline.bytes()).equals(Buffer.from(weights)));
  assert.deepEqual([offline.stats.stored, offline.stats.fetched], [table.pieces.length, 0]);
});

test("a server that ignores Range still gives only verified pieces; a piece no source gives right is refused", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  const whole = openPieces({ label, table, store, sources: ["https://static.example/m"], fetch: via({ "https://static.example/m": source(weights, { whole: true }) }) });
  assert.ok(Buffer.from(await whole.bytes()).equals(Buffer.from(weights)));
  const bad = openPieces({ label, table, store: openStore(memoryBacking(new Map()), kernels), sources: ["https://cdn.example/m"], fetch: via({ "https://cdn.example/m": source(weights, { forge: new Set([1]) }) }) });
  await assert.rejects(bad.piece(1), (e) => e.code === "pieces.unavailable");
  await assert.rejects(bad.bytes(), (e) => e.code === "pieces.unavailable", "never handed on with a bad piece");
});
