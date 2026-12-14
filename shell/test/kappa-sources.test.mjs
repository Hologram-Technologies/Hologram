// openSources: only bytes that match their CID come back; a source that lies is struck; misses fall through.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { ready } from "../hash.mjs";
import { toBlocks } from "../kappa-blocks.mjs";
import { openSources, gatewaySource, heldSource } from "../kappa-sources.mjs";
await ready;

const data = new Uint8Array(300000).map((_, i) => (i * 13 + (i >> 8)) & 255);
const { blocks } = toBlocks(data), cids = [...blocks.keys()];
const liar = { name: "liar", get: async (c) => new TextEncoder().encode("not " + c) };
const slow = (name, ms) => ({ name, get: (c, signal) => new Promise((ok) => { const t = setTimeout(() => ok(blocks.get(c)), ms); signal?.addEventListener("abort", () => { clearTimeout(t); ok(null); }); }) });
const broken = { name: "broken", get: async () => { throw new Error("down"); } };

test("correct bytes win over a liar, and the liar is struck and not asked again", async () => {
  let asked = 0; const counted = { name: "liar", get: async (c) => { asked += 1; return liar.get(c); } };
  const s = openSources([counted, heldSource("held", blocks)], { hedge: 5 });
  for (const c of cids) assert.deepEqual(await s.get(c), blocks.get(c));
  assert.deepEqual(s.struck(), ["liar"]);
  assert.equal(asked, 1);
});

test("a miss or an error falls through to the next source; nothing held anywhere gives null", async () => {
  const empty = heldSource("empty", new Map());
  const s = openSources([empty, broken, heldSource("held", blocks)], { hedge: 1000 });
  assert.deepEqual(await s.get(cids[0]), blocks.get(cids[0]));
  assert.equal(await openSources([empty, broken], { hedge: 5 }).get(cids[0]), null);
  assert.equal(await openSources([], {}).get(cids[0]), null);
});

test("a slow source does not hold up a faster one after the hedge delay", async () => {
  const s = openSources([slow("slow", 2000), heldSource("held", blocks)], { hedge: 10 });
  const t = Date.now(); assert.deepEqual(await s.get(cids[0]), blocks.get(cids[0]));
  assert.ok(Date.now() - t < 1000);
});

test("a source that only lies gives null, never its bytes", async () => {
  assert.equal(await openSources([liar], { hedge: 5 }).get(cids[0]), null);
});

test("a trustless gateway source: 200 gives the block, 404 is a miss, wrong bytes are refused", async () => {
  let lie = false;
  const srv = createServer((q, r) => {
    const cid = new URL(q.url, "http://x").pathname.replace(/^\/ipfs\//, "");
    if (lie) { r.writeHead(200).end("wrong"); return; }
    const b = blocks.get(cid); if (!b) { r.writeHead(404).end(); return; }
    r.writeHead(200, { "content-type": "application/vnd.ipld.raw" }).end(b);
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    assert.deepEqual(await openSources([gatewaySource("gw", base)]).get(cids[1]), blocks.get(cids[1]));
    assert.equal(await openSources([gatewaySource("gw", base)], { hedge: 5 }).get("bafkr4" + "a".repeat(53)).catch(() => "refused"), "refused");
    lie = true;
    const s = openSources([gatewaySource("gw", base)], { hedge: 5 });
    assert.equal(await s.get(cids[1]), null); assert.deepEqual(s.struck(), ["gw"]);
  } finally { srv.close(); }
});
