// Push and pull by κ through a DHT of nodes bound to 127.0.0.1 only: a device serves and announces skill texts; another
// finds the holder by κ (label or CID), fetches, and keeps the bytes only when they hash to the κ.
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
// The DHT library is loaded only on use, so whether it is installed is asked of the bridge folder itself.
const dhtInstalled = existsSync(new URL("../mcp-bridge/node_modules/bittorrent-dht/package.json", import.meta.url));
import { blake3, ready as hashReady, toHex } from "../hash.mjs";
import { cidOf } from "../kappa-cid.mjs";
const share = await import("../mcp-bridge/kappa-share.mjs").catch(() => null);

test("an object pushed on one device is pulled by its κ on another, checked; a lying holder is not believed", { skip: share && dhtInstalled ? false : "npm ci in hosts/web/mcp-bridge first" }, async () => {
  await hashReady;
  const { openNode, ready } = await import("../mcp-bridge/pointer.mjs");
  const { serveObjects, announce, pull } = share;
  const first = await openNode({ bootstrap: false, host: "127.0.0.1" }); await ready(first, "127.0.0.1");
  const nodes = [first], servers = [];
  const join = async () => { const d = await openNode({ bootstrap: [`127.0.0.1:${first.address().port}`], host: "127.0.0.1" }); await ready(d, "127.0.0.1"); nodes.push(d); return d; };
  try {
    for (let i = 0; i < 3; i += 1) await join();
    const text = new TextEncoder().encode("\\begin{lexlean}{Skill}\n…a skill's canonical text…\n\\end{lexlean}\n");
    const hex = toHex(blake3(text)), label = `blake3:${hex}`;
    const a = await join();
    const served = await serveObjects(new Map([[hex, text]]), { host: "127.0.0.1" }); servers.push(served);
    await announce(a, [label], served.port);
    const b = await join();
    const t0 = Date.now();
    const got = await pull(b, cidOf(label, "raw"));
    assert.equal(Buffer.from(got.bytes).toString(), Buffer.from(text).toString());
    assert.equal(got.from, `127.0.0.1:${served.port}`);
    const ms = Date.now() - t0;
    // a holder serving other bytes under that κ is not believed
    const otherText = new TextEncoder().encode("something else");
    const liar = await serveObjects(new Map([[toHex(blake3(otherText)), otherText]]), { host: "127.0.0.1" }); servers.push(liar);
    const wrongHex = "00".repeat(32);
    const evil = await serveObjects(new Map([[wrongHex, otherText]]), { host: "127.0.0.1" }); servers.push(evil);
    await announce(a, [`blake3:${wrongHex}`], evil.port);
    await assert.rejects(pull(b, `blake3:${wrongHex}`, { wait: 2000 }), (e) => e.code === "kappa.unfound" && /not this κ/.test(e.message));
    await assert.rejects(pull(b, `blake3:${"11".repeat(32)}`, { wait: 500 }), (e) => e.code === "kappa.unfound");
    console.log(`# pulled by κ through the loopback DHT in ${ms} ms`);
  } finally { for (const s of servers) await s.close(); for (const d of nodes) d.destroy(); }
});

test("blocks are served as an IPFS trustless gateway serves them: by CID, raw, immutable, GET and HEAD", async () => {
  const { serveObjects } = await import("../mcp-bridge/kappa-share.mjs");
  const { toBlocks } = await import("../kappa-blocks.mjs");
  const { labelOfCid } = await import("../kappa-cid.mjs");
  const { root, blocks } = toBlocks(new TextEncoder().encode("a skill's text"));
  const objects = new Map([[labelOfCid(root).label.slice(7), blocks.get(root)]]);
  const s = await serveObjects(objects, { host: "127.0.0.1" });
  try {
    const base = `http://127.0.0.1:${s.port}/ipfs/${root}`;
    const a = await fetch(`${base}?format=raw`);
    assert.equal(a.headers.get("content-type"), "application/vnd.ipld.raw");
    assert.match(a.headers.get("cache-control"), /immutable/);
    assert.deepEqual(new Uint8Array(await a.arrayBuffer()), blocks.get(root));
    assert.equal((await fetch(base, { headers: { accept: "application/vnd.ipld.raw" } })).status, 200);
    assert.equal((await fetch(base)).status, 406, "only the verifiable raw form is served");
    assert.equal((await fetch(`${base}?format=raw`, { method: "HEAD" })).headers.get("content-length"), String(blocks.get(root).length));
  } finally { await s.close(); }
});

test("pullTree: a block list read from several holders at once, each block checked, index nodes kept last", async () => {
  const { ready: r } = await import("../hash.mjs"); await r;
  const { toTree } = await import("../kappa-tree.mjs");
  const { serveObjects, pullTree } = await import("../mcp-bridge/kappa-share.mjs");
  const { blake3, toHex } = await import("../hash.mjs");
  const bytes = new Uint8Array(9 * 262144 + 5); for (let i = 0; i < bytes.length; i += 1) bytes[i] = (i * 13 + (i >> 18) * 7 + (i >> 8)) & 255;
  const { root, blocks } = toTree(bytes);
  const all = new Map([...blocks.values()].map((b) => [toHex(blake3(b)), b]));
  const half = new Map([...all].filter((_, i) => i % 2 === 0));
  const bad = new Map([...all].map(([h, b]) => { const t = Uint8Array.from(b); if (t.length) t[0] ^= 1; return [h, t]; }));
  const servers = await Promise.all([all, half, bad].map((m) => serveObjects(m, { host: "127.0.0.1" })));
  try {
    const order = [];
    const got = await pullTree(null, root, { parallel: 8, perHolder: 2, holders: new Set(servers.map((s) => `127.0.0.1:${s.port}`)), keep: async (_, cid, kind) => order.push([cid, kind]) });
    assert.deepEqual(got, bytes);
    assert.equal(order.length, blocks.size);
    assert.ok(order.at(-1)[0] === root && order.at(-1)[1] === "node" && order.slice(0, -1).every(([, k]) => k === "block"), "chain blocks first, the index node last");
    const part = await pullTree(null, root, { start: 262140, end: 262150, holders: new Set([`127.0.0.1:${servers[0].port}`]) });
    assert.deepEqual(part, bytes.subarray(262140, 262150));
  } finally { for (const s of servers) await s.close(); }
});

test("pullTree: a source that answers 429 or 503 is paused and asked again, not dropped", async () => {
  const { ready: r } = await import("../hash.mjs"); await r;
  const { toTree } = await import("../kappa-tree.mjs");
  const { pullTree } = await import("../mcp-bridge/kappa-share.mjs");
  const { createServer } = await import("node:http");
  const bytes = new Uint8Array(6 * 262144 + 9); for (let i = 0; i < bytes.length; i += 1) bytes[i] = (i * 7 + (i >> 9)) & 255;
  const { root, blocks } = toTree(bytes);
  // Each block is refused on its first two asks (429 with Retry-After 0, then 503) and given on the third, whatever
  // order the requests arrive in, so the outcome does not depend on timing.
  const asked = new Map();
  let refused = 0;
  const s = createServer((q, res) => {
    const cid = /\/ipfs\/([a-z0-9]+)/.exec(q.url)[1], n = (asked.get(cid) ?? 0) + 1;
    asked.set(cid, n);
    if (n === 1) { refused += 1; res.writeHead(429, { "retry-after": "0" }); return res.end(); }
    if (n === 2) { refused += 1; res.writeHead(503); return res.end(); }
    const b = blocks.get(cid); res.writeHead(b ? 200 : 404); res.end(b);
  });
  await new Promise((ok) => s.listen(0, "127.0.0.1", ok));
  try {
    const got = await pullTree(null, root, { parallel: 8, perHolder: 4, sources: [`http://127.0.0.1:${s.address().port}`] });
    assert.deepEqual(got, bytes);
    assert.equal(refused, 2 * blocks.size, "every block was refused twice, and every block still came");
    assert.deepEqual([...asked.values()].sort(), Array(blocks.size).fill(3), "each block was asked exactly three times");
  } finally { s.close(); }
});

test("pullTree: a source that never recovers is dropped after its retries, and the read is refused, not stalled", async () => {
  const { ready: r } = await import("../hash.mjs"); await r;
  const { toTree } = await import("../kappa-tree.mjs");
  const { pullTree } = await import("../mcp-bridge/kappa-share.mjs");
  const { createServer } = await import("node:http");
  const { root } = toTree(new Uint8Array(3 * 262144).fill(5));
  let asked = 0;
  const s = createServer((q, res) => { asked += 1; res.writeHead(503, { "retry-after": "0" }); res.end(); });
  await new Promise((ok) => s.listen(0, "127.0.0.1", ok));
  try {
    const t0 = Date.now();
    await assert.rejects(pullTree(null, root, { sources: [`http://127.0.0.1:${s.address().port}`], retries: 4 }), (e) => e.code === "kappa.unfound");
    assert.equal(asked, 4, "asked exactly `retries` times");
    assert.ok(Date.now() - t0 < 5000);
  } finally { s.close(); }
});
