// The bridge-side pointer helper on a DHT of five nodes on 127.0.0.1 only, bootstrapped from each other: nothing reaches
// the internet. The publisher signs with Node's own Ed25519; the helper finds, checks and republishes without the key.
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
// The DHT library is loaded only on use, so whether it is installed is asked of the bridge folder itself.
const dhtInstalled = existsSync(new URL("../mcp-bridge/node_modules/bittorrent-dht/package.json", import.meta.url));
import { generateKeyPairSync, sign } from "node:crypto";
// The DHT library is the bridge's own dependency (mcp-bridge/package.json); where it is not installed, this is skipped.
const bridge = await import("../mcp-bridge/pointer.mjs").catch(() => null);
const { openNode, ready, getPointer, republish, targetOf } = bridge ?? {};
import { pointerValue, signedBytes, bytesHex } from "../kappa-pointer.mjs";

test("found by key on a loopback DHT, checked, ignored under another key, and republished without the key", { skip: bridge && dhtInstalled ? false : "npm ci in hosts/web/mcp-bridge first" }, async () => {
  const first = await openNode({ bootstrap: false, host: "127.0.0.1" });
  await ready(first, "127.0.0.1");
  const nodes = [first];
  for (let i = 0; i < 4; i += 1) { const d = await openNode({ bootstrap: [`127.0.0.1:${first.address().port}`], host: "127.0.0.1" }); await ready(d, "127.0.0.1"); nodes.push(d); }
  try {
    await new Promise((r) => setTimeout(r, 1000));
    for (const d of nodes) { assert.equal(d.address().address, "127.0.0.1"); for (const n of d.toJSON().nodes) assert.equal(n.host, "127.0.0.1"); }
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const key = bytesHex(publicKey.export({ format: "der", type: "spki" }).subarray(-32));
    const index = "blake3:" + "c3".repeat(32), v = Buffer.from(pointerValue(index));
    await new Promise((res, rej) => nodes[1].put({ k: Buffer.from(key, "hex"), v, seq: 1, sign: (b) => sign(null, b, privateKey) }, (e) => (e ? rej(e) : res())));
    const found = await getPointer(nodes[4], key);
    assert.deepEqual([found.key, found.seq, found.index], [key, 1, index]);
    const other = bytesHex(generateKeyPairSync("ed25519").publicKey.export({ format: "der", type: "spki" }).subarray(-32));
    assert.equal(await getPointer(nodes[4], other), null, "nothing under a key that published nothing");
    const late = await openNode({ bootstrap: [`127.0.0.1:${first.address().port}`], host: "127.0.0.1" }); await ready(late, "127.0.0.1"); nodes.push(late);
    await new Promise((r) => setTimeout(r, 500));
    assert.ok((await republish(late, found.record)) >= 1, "a node with no key puts the signed record again");
    await assert.rejects(republish(late, { ...found.record, value: found.record.value.replace("c3", "c4") }), (e) => e.code === "pointer.signature");
    assert.equal(targetOf(key).length, 20);
  } finally { for (const d of nodes) d.destroy(); }
});
