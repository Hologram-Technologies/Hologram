// The order sources are asked in, and a bucket's name found through a signed pointer of the kind the Mainline DHT holds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { ready } from "../hash.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";
import { putObject, writeBucket } from "../kappa-bucket.mjs";
import { promote, openChannels } from "../kappa-channel.mjs";
import { channelPointerValue, signedBytes, bytesHex } from "../kappa-pointer.mjs";
import { arrange, heldSource, KIND_ORDER } from "../kappa-sources.mjs";
import { pointerSource } from "../kappa-providers.mjs";
import { openStorage, StorageError } from "../kappa-storage.mjs";
await ready;
const subtle = globalThis.crypto.subtle;
const src = (name, kind) => ({ name, kind, get: async () => null });
const names = (list) => list.map((s) => s.name);

test("sources are asked free and unowned first, billed stores last; a person's order, only and ignore win", () => {
  const all = [src("r2", "s3"), src("reg", "kappa-registry"), src("gw", "ipfs-gateway"), src("odd"), src("b2", "s3"), src("peer", "iroh"), src("mine", "held")];
  assert.deepEqual(names(arrange(all)), ["mine", "peer", "gw", "reg", "r2", "b2", "odd"]);
  assert.deepEqual(names(arrange(all, { order: ["b2", "ipfs-gateway"] })), ["b2", "gw", "mine", "peer", "reg", "r2", "odd"]);
  assert.deepEqual(names(arrange(all, { only: ["s3", "mine"] })), ["mine", "r2", "b2"]);
  assert.deepEqual(names(arrange(all, { ignore: ["s3", "odd"] })), ["mine", "peer", "gw", "reg"]);
  assert.deepEqual(names(arrange(all, { only: ["nobody"] })), []);
  assert.equal(KIND_ORDER.at(-1), "s3");
});

const files = new Map([["a.txt", new TextEncoder().encode("first")]]);
function bucketOf(text) {
  const blocks = new Map(), o = putObject(new TextEncoder().encode(text));
  for (const [c, b] of o.blocks) blocks.set(c, b);
  const made = writeBucket(new Map([["a.txt", o.entry]]));
  for (const [c, b] of made.blocks) blocks.set(c, b);
  return { version: made.version, blocks };
}
const keyPair = async () => { const k = await subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]); return { ...k, raw: new Uint8Array(await subtle.exportKey("raw", k.publicKey)) }; };
const whole = async (it) => { const parts = []; for await (const p of it) parts.push(p); return Buffer.concat(parts).toString(); };

test("a bucket is found through a signed pointer and a channel; a forged or stale record changes nothing", async () => {
  const K = await Promise.all([keyPair(), keyPair(), keyPair()]), signers = [0, 1].map((i) => ({ index: i, privateKey: K[i].privateKey }));
  const v1 = bucketOf("first"), v2 = bucketOf("second"), held = new Map([...v1.blocks, ...v2.blocks]);
  const p0 = await promote({ channel: "b", seq: 0, head: v1.version, keys: K.map((k) => k.raw), need: 2 }, signers);
  const p1 = await promote({ channel: "b", seq: 1, prev: p0.cid, root: p0.cid, head: v2.version, keys: K.map((k) => k.raw), need: 2 }, signers);
  const lone = await promote({ channel: "b", seq: 1, prev: p0.cid, root: p0.cid, head: v1.version, keys: K.map((k) => k.raw), need: 2 }, signers.slice(0, 1));
  for (const p of [p0, p1, lone]) held.set(p.cid, p.bytes);

  const pub = generateKeyPairSync("ed25519"), key = pub.publicKey.export({ format: "der", type: "spki" }).subarray(12).toString("hex");
  const record = (seq, cid, k = pub.privateKey) => { const v = channelPointerValue(cid); return { key, seq, value: new TextDecoder().decode(v), sig: bytesHex(sign(null, signedBytes(seq, v), k)) }; };
  let onDht = null;
  const channels = openChannels({ store: openStore(memoryBacking(new Map()), kernels), trusted: () => new Set([p0.cid]) });
  const dht = pointerSource("dht", { find: async () => onDht, buckets: { "ns/b": { key, channel: p0.cid } }, channels });
  const s = openStorage({ sources: [heldSource("held", held), dht] });
  assert.deepEqual(s.sources().map((x) => [x.name, x.kind, x.names, x.blocks]), [["held", "held", false, true], ["dht", "mainline-dht", true, false]]);

  await assert.rejects(s.info("ns/other"), (e) => e instanceof StorageError && e.code === "BucketNotFound");
  await assert.rejects(s.info("ns/b"), (e) => e.code === "BucketNotFound", "nothing on the DHT and no checkpoint yet");
  onDht = record(1, p0.cid);
  assert.equal((await s.info("ns/b")).version, v1.version);
  assert.equal(await whole(await s.get("ns/b", "a.txt")), "first");

  onDht = record(2, p1.cid, generateKeyPairSync("ed25519").privateKey);
  assert.equal((await s.info("ns/b")).version, v1.version, "a record signed by another key");
  onDht = record(2, lone.cid);
  assert.equal((await s.info("ns/b")).version, v1.version, "a promotion one key signed where two are needed");
  onDht = record(2, p1.cid);
  assert.equal((await s.info("ns/b")).version, v2.version);
  assert.equal(await whole(await s.get("ns/b", "a.txt")), "second");
  onDht = record(1, p0.cid);
  assert.equal((await s.info("ns/b")).version, v2.version, "an older record does not move it back");
  onDht = null;
  assert.equal((await s.info("ns/b")).version, v2.version, "the DHT answers nothing: the checkpoint still serves");
});

test("every provider a person can pick has facts to compare, each with its date; an unconfirmed figure is marked", async () => {
  const { PROVIDER_FACTS, AS_OF, COMMON_SMALL_PRINT } = await import("../kappa-provider-facts.mjs");
  const { PROVIDERS } = await import("../kappa-providers.mjs");
  assert.match(AS_OF, /^\d{4}-\d{2}-\d{2}$/); assert.ok(COMMON_SMALL_PRINT.length >= 4);
  for (const id of Object.keys(PROVIDERS)) if (id !== "custom") assert.ok(PROVIDER_FACTS[id], `facts for ${id}`);
  for (const [id, r] of Object.entries(PROVIDER_FACTS)) {
    assert.ok(Object.hasOwn(PROVIDERS, r.via), `${id} is reached through a listed adapter`);
    assert.ok(r.label && r.storage && r.egress && Array.isArray(r.smallPrint), id);
    assert.equal(typeof r.confirmed, "boolean"); assert.equal(typeof r.termsOpened, "boolean");
    for (const u of [r.pricing, r.terms]) assert.equal(new URL(u).protocol, "https:", id);
  }
  assert.equal(PROVIDER_FACTS["google-cloud"].confirmed, false);
  assert.ok(PROVIDER_FACTS.wasabi.smallPrint.some((l) => l.includes("90 days")));
});
