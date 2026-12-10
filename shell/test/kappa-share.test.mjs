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

test("an object pushed on one device is pulled by its κ on another, checked; a lying holder is not believed", { skip: share && dhtInstalled ? false : "npm ci in shell/mcp-bridge first" }, async () => {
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
