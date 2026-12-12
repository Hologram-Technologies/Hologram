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

test("the DHT source finds a holder through a router, asks it, and asks the router no more while that holder answers", async () => {
  const { routingSource, httpsBaseOf } = await import("../kappa-sources.mjs");
  assert.equal(httpsBaseOf("/dns4/holohub.io/tcp/443/https"), "https://holohub.io");
  assert.equal(httpsBaseOf("/dns/gw.example/tcp/8443/tls/http"), "https://gw.example:8443");
  assert.equal(httpsBaseOf("/ip4/1.2.3.4/udp/4001/quic-v1"), null);
  for (const host of ["localhost", "x.localhost", "nas.local", "db.internal", "router.home.arpa", "printer", "10.0.0.1"]) {
    assert.equal(httpsBaseOf(`/dns4/${host}/tcp/443/https`), null, `${host} is not a public name`);
  }
  let lookups = 0;
  const fetcher = async (url) => {
    if (url.startsWith("https://router.test/routing/v1/providers/")) {
      lookups += 1;
      return new Response(JSON.stringify({ Providers: [
        { Schema: "peer", Addrs: ["/ip4/1.2.3.4/tcp/4001", "/dns4/empty.test/tcp/443/https"] },
        { Schema: "peer", Addrs: ["/dns4/holder.test/tcp/443/https"] },
      ] }));
    }
    const m = /^https:\/\/holder\.test\/ipfs\/([^?]+)\?format=raw$/.exec(url);
    if (m && blocks.has(m[1])) return new Response(blocks.get(m[1]));
    return new Response("no", { status: 404 });
  };
  const s = openSources([routingSource("dht", "https://router.test", fetcher)], { hedge: 5 });
  for (const c of cids) assert.deepEqual(await s.get(c), blocks.get(c));
  assert.equal(lookups, 1, "one lookup served the whole object");
});

test("a DHT holder that lies is struck with its source; a router that names no holder gives null", async () => {
  const { routingSource } = await import("../kappa-sources.mjs");
  const lying = async (url) => url.includes("/routing/v1/providers/")
    ? new Response(JSON.stringify({ Providers: [{ Addrs: ["/dns4/liar.test/tcp/443/https"] }] }))
    : new Response("not the block");
  const s = openSources([routingSource("dht", "https://router.test", lying), heldSource("held", blocks)], { hedge: 5 });
  assert.deepEqual(await s.get(cids[0]), blocks.get(cids[0]));
  assert.deepEqual(s.struck(), ["dht"]);
  const none = async () => new Response(JSON.stringify({ Providers: [] }));
  assert.equal(await openSources([routingSource("dht", "https://router.test", none)], { hedge: 5 }).get(cids[0]), null);
});

test("a router cannot aim the device at more than five holders for one lookup", async () => {
  const { routingSource } = await import("../kappa-sources.mjs");
  const asked = new Set();
  const many = async (url) => {
    if (url.includes("/routing/v1/providers/")) {
      return new Response(JSON.stringify({ Providers: Array.from({ length: 40 }, (_, i) => ({ Addrs: [`/dns4/h${i}.example/tcp/443/https`] })) }));
    }
    asked.add(new URL(url).hostname);
    return new Response("no", { status: 404 });
  };
  assert.equal(await routingSource("dht", "https://router.test", many).get(cids[0]), null);
  assert.equal(asked.size, 5);
});
