// Sources for stores that do not keep blocks under our CIDs as plain keys: an IPFS pinning store (a CAR in, a gateway
// out), a network with its own ids (a table from CID to id), and a host of plain files (a table of byte ranges).
// Every store here is a stand-in on loopback or in memory.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { ready } from "../hash.mjs";
import { toBlocks, fromBlocks } from "../kappa-blocks.mjs";
import { bytesOfCid, labelOfCid } from "../kappa-cid.mjs";
import { openSources, KIND_ORDER, arrange } from "../kappa-sources.mjs";
import { carOf, pinSource, mappedSource, rangedSource, rangesOf, httpRange, place } from "../kappa-providers.mjs";

await ready;
const bytesOf = (n, seed = 7) => new Uint8Array(n).map((_, i) => (i * 31 + (i >> 8) + seed) & 255);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// Reads a CARv1 back into { root, blocks } the way an importing store would.
function readCar(car) {
  const varint = (at) => { let n = 0, s = 1; for (;;) { const b = car[at++]; n += (b & 0x7f) * s; if (!(b & 0x80)) return [n, at]; s *= 128; } };
  let [len, at] = varint(0); const head = car.subarray(at, at + len); at += len;
  const blocks = new Map(); let first = null;
  while (at < car.length) { [len, at] = varint(at); const cid = car.subarray(at, at + 36), data = car.slice(at + 36, at + len); at += len; const key = Buffer.from(cid).toString("hex"); blocks.set(key, data); first ??= key; }
  return { head, blocks };
}

/** A pinning store: PUT with x-amz-meta-import: car stores the blocks and reports a CID; GET /ipfs/<cid> serves a block. `lie` makes it report another CID. */
async function pinStore({ lie = false } = {}) {
  const held = new Map(), objects = new Map(), calls = [];
  const server = createServer((req, res) => {
    const chunks = []; req.on("data", (c) => chunks.push(c)); req.on("end", () => {
      calls.push(`${req.method} ${req.url.split("?")[0]}`);
      if (req.url.startsWith("/ipfs/")) { const cid = req.url.slice(6).split("?")[0]; let b; try { b = held.get(Buffer.from(bytesOfCid(cid)).toString("hex")); } catch { b = null; } if (!b) { res.writeHead(404).end(); return; } res.writeHead(200, { "content-type": "application/vnd.ipld.raw" }).end(b); return; }
      if (req.method === "PUT") {
        if (!req.headers.authorization || req.headers["x-amz-meta-import"] !== "car" || !/x-amz-meta-import/.test(req.headers.authorization)) { res.writeHead(403).end(); return; }
        const { blocks } = readCar(new Uint8Array(Buffer.concat(chunks))); for (const [k, v] of blocks) held.set(k, v);
        const root = lie ? "bafyr4iaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" : req.headers["x-test-root"] ?? null;
        objects.set(req.url, root); res.writeHead(200, root ? { "x-amz-meta-cid": root } : {}).end(); return;
      }
      if (req.method === "HEAD") { res.writeHead(objects.has(req.url) ? 200 : 404, objects.get(req.url) ? { "x-amz-meta-cid": objects.get(req.url) } : {}).end(); return; }
      if (req.method === "DELETE") { objects.delete(req.url); res.writeHead(204).end(); return; }
      res.writeHead(405).end();
    });
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${server.address().port}`, held, objects, calls, close: () => new Promise((ok) => server.close(ok)) };
}

test("carOf writes a CAR a store can import: every block under its CID bytes, and a wrong block refused", () => {
  const { root, blocks } = toBlocks(bytesOf(600000));
  const car = carOf(root, blocks), back = readCar(car);
  assert.equal(back.blocks.size, blocks.size);
  for (const [cid, b] of blocks) assert.ok(same(back.blocks.get(Buffer.from(bytesOfCid(cid)).toString("hex")), b));
  const wrong = new Map(blocks); wrong.set(root, new Uint8Array([1, 2, 3]));
  assert.throws(() => carOf(root, wrong), (e) => e.code === "providers.block");
  assert.throws(() => carOf(root, new Map()), (e) => e.code === "providers.car");
});

test("a pinning store: one CAR goes up, the store's reported CID must be ours, and blocks come back by CID through its gateway", async (t) => {
  const store = await pinStore(); t.after(store.close);
  const data = bytesOf(700000, 3), { root, blocks } = toBlocks(data);
  // the stand-in reports the root named in the CAR header the way an importer does; here it is handed over in a test header
  const f = (url, init = {}) => fetch(url, { ...init, headers: { ...init.headers, "x-test-root": root } });
  const pin = pinSource("pin", { endpoint: store.url, bucket: "b", gateway: store.url, accessKeyId: "AK", secretAccessKey: "SK", fetch: f });
  const done = await pin.pin(root, blocks);
  assert.deepEqual({ root: done.root, blocks: done.blocks }, { root, blocks: blocks.size });
  const reader = pinSource("pin", { gateway: store.url });
  assert.equal(reader.pin, undefined, "no key, no pinning");
  const src = openSources([reader]);
  assert.ok(same(await fromBlocks(root, src.get), data));
  assert.equal(src.sources().filter((s) => s.struck).length, 0);
});

test("a pinning store that reports another CID is not believed: the upload is removed and the pin refused", async (t) => {
  const store = await pinStore({ lie: true }); t.after(store.close);
  const { root, blocks } = toBlocks(bytesOf(1000));
  const pin = pinSource("pin", { endpoint: store.url, bucket: "b", gateway: store.url, accessKeyId: "AK", secretAccessKey: "SK" });
  await assert.rejects(pin.pin(root, blocks), (e) => e.code === "providers.pin" && /not bafyr4i/.test(e.message));
  assert.equal(store.objects.size, 0, "nothing is left behind under the person's key");
  assert.ok(store.calls.some((c) => c.startsWith("DELETE ")));
});

test("a network with its own ids: the table says where a block is, and what comes back is still checked", async () => {
  const net = new Map(), ids = new Map(); let n = 0;
  const table = { get: async (c) => ids.get(c) ?? null, set: async (c, id) => { ids.set(c, id); } };
  const source = mappedSource("net", { table, read: async (id) => net.get(id) ?? null, write: async (b) => { const id = `tx-${n += 1}`; net.set(id, b); return id; } });
  const data = bytesOf(550000, 9), { root, blocks } = toBlocks(data);
  const rows = await place(blocks, [source]);
  assert.equal(rows[0].placed, blocks.size); assert.equal(rows[0].failed.length, 0);
  assert.ok([...ids.values()].every((id) => /^tx-\d+$/.test(id)), "the network chose the ids");
  const src = openSources([source]);
  assert.ok(same(await fromBlocks(root, src.get), data));
  // a table that points a CID at other bytes gets its source struck, and nothing wrong is returned
  const bad = mappedSource("bad", { table: { get: async () => "tx-1", set: async () => {} }, read: async (id) => net.get(id) });
  const other = [...blocks.keys()].find((c) => ids.get(c) !== "tx-1");
  const guarded = openSources([bad]);
  assert.equal(await guarded.get(other), null);
  assert.equal(guarded.sources().filter((s) => s.struck).length, 1);
  assert.equal(await mappedSource("empty", { table: { get: async () => null }, read: async () => null }).get(root), null);
});

test("a host of plain files: blocks are rebuilt from byte ranges and match the chain's own CIDs", async (t) => {
  const file = bytesOf(900000, 5);
  const server = createServer((req, res) => {
    const m = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range ?? "");
    if (req.url !== "/f/model.bin") { res.writeHead(404).end(); return; }
    if (!m) { res.writeHead(200).end(file); return; }
    res.writeHead(206, { "content-range": `bytes ${m[1]}-${m[2]}/${file.length}` }).end(file.subarray(Number(m[1]), Number(m[2]) + 1));
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok)); t.after(() => new Promise((ok) => server.close(ok)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const { root, blocks } = toBlocks(file), rows = rangesOf(file);
  assert.deepEqual(rows.map((r) => r.cid), [...blocks.keys()].reverse(), "the same CIDs toBlocks gives, first block first");
  assert.equal(rows[0].cid, root);
  assert.equal(rows.reduce((s, r) => s + r.length, 0), file.length);
  const table = new Map(rows.map((r) => [r.cid, { id: "model.bin", ...r }]));
  const source = rangedSource("files", { table: { get: async (c) => table.get(c) ?? null }, range: httpRange({ url: (id) => `${base}/f/${id}` }) });
  const src = openSources([source]);
  assert.ok(same(await fromBlocks(root, src.get), file));
  // a table row shifted by one byte rebuilds another block, which is struck
  const off = new Map(table); const r1 = rows[1]; off.set(r1.cid, { id: "model.bin", ...r1, offset: r1.offset + 1 });
  const wrong = openSources([rangedSource("off", { table: { get: async (c) => off.get(c) ?? null }, range: httpRange({ url: (id) => `${base}/f/${id}` }) })]);
  assert.equal(await wrong.get(r1.cid), null); assert.equal(wrong.sources().filter((s) => s.struck).length, 1);
  assert.equal(rangesOf(new Uint8Array()).length, 1);
});

test("order by kind: a network with its own ids is asked after IPFS and before anything that bills", () => {
  assert.deepEqual([...KIND_ORDER], ["held", "iroh", "mainline-dht", "ipfs-gateway", "ipfs-routing", "mapped", "kappa-registry", "s3"]);
  const mk = (name, kind) => ({ name, kind, get: async () => null });
  assert.deepEqual(arrange([mk("s", "s3"), mk("m", "mapped"), mk("g", "ipfs-gateway"), mk("h", "held")]).map((s) => s.name), ["h", "g", "m", "s"]);
  labelOfCid("bafyr4ighifwjc7giouazkum5672lgxkscst5lthbhqfiuturoxhr4ywkzy");
});
