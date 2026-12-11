import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { ready, blake3, toHex } from "../hash.mjs";
import { labelOfCid } from "../kappa-cid.mjs";
import { PAYLOAD, decode } from "../kappa-blocks.mjs";
import { toTree, blocksOf } from "../kappa-tree.mjs";
import { unixfsOf, LINKS } from "../kappa-unixfs.mjs";

await ready;
const bytesOf = (n) => { const b = new Uint8Array(n); for (let i = 0; i < n; i += 1) b[i] = (Math.imul(i + 1, 2654435761) >>> 24) & 255; return b; };

// A reader written from the dag-pb and UnixFS specs, independent of the writer: links (field 2: Hash 1, Name 2,
// Tsize 3) and Data (field 1: Type 1, filesize 3, blocksizes 4). It checks every block against its CID's digest.
function readVarint(b, at) { let n = 0, m = 1; for (;;) { const x = b[at++]; n += (x & 127) * m; if (x < 128) return [n, at]; m *= 128; } }
function fields(b) { const out = []; let at = 0; while (at < b.length) { let k; [k, at] = readVarint(b, at); const f = k >> 3, w = k & 7; if (w === 0) { let v; [v, at] = readVarint(b, at); out.push([f, v]); } else if (w === 2) { let n; [n, at] = readVarint(b, at); out.push([f, b.subarray(at, at + n)]); at += n; } else throw new Error("wire " + w); } return out; }
const B32 = "abcdefghijklmnopqrstuvwxyz234567";
const cidText = (bytes) => { let out = "b", v = 0, bits = 0; for (const x of bytes) { v = (v << 8) | x; bits += 8; while (bits >= 5) { out += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) out += B32[(v << (5 - bits)) & 31]; return out; };
async function readFile(root, get) {
  const parts = [];
  const walk = async (cid) => {
    const bytes = await get(cid); assert.ok(bytes, `missing ${cid}`);
    assert.equal(`blake3:${toHex(blake3(bytes))}`, labelOfCid(cid).label, "block matches its CID");
    if (labelOfCid(cid).codec === "raw") { parts.push(bytes); return; }
    const f = fields(bytes), links = f.filter(([n]) => n === 2).map(([, v]) => fields(v)), data = fields(f.find(([n]) => n === 1)[1]);
    assert.equal(data.find(([n]) => n === 1)[1], 2, "UnixFS File");
    const sizes = data.filter(([n]) => n === 4).map(([, v]) => v);
    assert.equal(sizes.length, links.length);
    assert.ok(f.findIndex(([n]) => n === 1) > f.findLastIndex(([n]) => n === 2), "links come before data");
    for (const l of links) await walk(cidText(l.find(([n]) => n === 1)[1]));
  };
  await walk(root);
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out;
}

test("unixfs view: the same bytes as the chain, leaves equal to the chain's payloads, one or several levels", async () => {
  for (const n of [0, 5, PAYLOAD, PAYLOAD * 3 + 7, PAYLOAD * (LINKS + 2) + 1]) {
    const bytes = bytesOf(n), tree = toTree(bytes), { blocks } = await blocksOf(tree.root, async (c) => tree.blocks.get(c));
    const payloads = blocks.map((b) => decode(tree.blocks.get(b.cid)).data), view = unixfsOf(payloads);
    const leafBytes = new Map(view.leaves.map((l, i) => [l.cid, payloads[i]]));
    assert.deepEqual(await readFile(view.root, async (c) => view.nodes.get(c) ?? leafBytes.get(c)), bytes, `${n} bytes`);
    if (blocks.length === 1) assert.equal(view.root, view.leaves[0].cid, "a one-block object is its raw leaf");
    else assert.ok(view.root.startsWith("bafybgi") || labelOfCid(view.root).codec === "dag-pb");
  }
});

const dhtInstalled = existsSync(new URL("../mcp-bridge/node_modules/bittorrent-dht/package.json", import.meta.url));
test("a holder serves the unixfs view from the chain blocks it keeps, and any base URL works as a source", { skip: !dhtInstalled && "the bridge's DHT library is not installed" }, async () => {
  const { openNode, ready: dhtReady } = await import("../mcp-bridge/pointer.mjs");
  const { openHolder, pullTree } = await import("../mcp-bridge/kappa-share.mjs");
  const dht = await openNode({ bootstrap: false, host: "127.0.0.1" }); await dhtReady(dht, "127.0.0.1");
  const h = await openHolder(dht, { host: "127.0.0.1" });
  try {
    const bytes = bytesOf(PAYLOAD * 5 + 3), tree = toTree(bytes);
    for (const b of tree.blocks.values()) await h.hold(b, { quiet: true });
    const before = h.held(), root = await h.holdView(tree.root);
    assert.equal(h.held() - before, 6 + 1, "six raw leaves, cut from the blocks on request, and one dag-pb node");
    const get = async (cid) => { const r = await fetch(`http://127.0.0.1:${h.port}/ipfs/${cid}?format=raw`); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; };
    assert.deepEqual(await readFile(root, get), bytes);
    assert.deepEqual(await pullTree(null, tree.root, { sources: [`http://127.0.0.1:${h.port}`] }), bytes, "a URL source");
    await assert.rejects(pullTree(null, tree.root, { sources: ["http://127.0.0.1:9/"] }), { code: "kappa.unfound" });
  } finally { await h.close(); dht.destroy(); }
});
