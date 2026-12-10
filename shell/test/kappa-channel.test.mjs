// Channels: "latest" as a signed chain of promotions, each a κ-addressed block. Signatures made by WebCrypto are also
// checked against Node's own Ed25519 (an independent verifier).
import assert from "node:assert/strict";
import test from "node:test";
import { verify, createPublicKey } from "node:crypto";
import { ready } from "../hash.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";
import { cidOf } from "../kappa-cid.mjs";
import { decode, encode, Link } from "../kappa-blocks.mjs";
import { promote, checkPromotion, openChannels, bytesHex } from "../kappa-channel.mjs";
await ready;
const subtle = globalThis.crypto.subtle;
const keyPair = async () => { const k = await subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]); return { ...k, raw: new Uint8Array(await subtle.exportKey("raw", k.publicKey)) }; };
const head = (n) => cidOf("blake3:" + n.toString(16).padStart(2, "0").repeat(32), "dag-cbor");
async function history(k, channel, n, from = null, other = 0) {
  const out = []; let prev = from?.cid ?? null;
  for (let seq = from ? from.seq + 1 : 0; out.length < n; seq += 1) { const p = await promote({ channel, publicKey: k.raw, privateKey: k.privateKey, seq, prev, head: head(seq + 1 + other) }); out.push({ ...p, seq }); prev = p.cid; }
  return out;
}
const holder = (...lists) => { const m = new Map(lists.flat().map((p) => [p.cid, p.bytes])); return async (cid) => m.get(cid) ?? null; };

test("a promotion is a signed DAG-CBOR block: it checks, Node's Ed25519 agrees, and any change is refused", async () => {
  const k = await keyPair();
  const [p] = await history(k, "skills", 1);
  const c = await checkPromotion(p.bytes);
  assert.deepEqual([c.cid, c.seq, c.prev, c.head, c.key], [p.cid, 0, null, head(1), bytesHex(k.raw)]);
  const block = decode(p.bytes); const { sig, ...body } = block;
  const spki = Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(k.raw)]);
  assert.ok(verify(null, encode(body), createPublicKey({ key: spki, format: "der", type: "spki" }), Buffer.from(sig)));
  await assert.rejects(checkPromotion(encode({ ...block, head: new Link(head(9)) })), (e) => e.code === "channel.signature");
  await assert.rejects(checkPromotion(encode({ ...block, seq: 1 })), (e) => e.code === "channel.shape" || e.code === "channel.signature");
});

test("a device moves forward along the chain, ignores older ones, and refuses untrusted keys and conflicts, keeping its checkpoint", async () => {
  const k = await keyPair(), stranger = await keyPair();
  const trusted = new Set([bytesHex(k.raw)]);
  const ch = openChannels({ store: openStore(memoryBacking(new Map()), kernels), trusted: () => trusted });
  const main = await history(k, "skills", 3);
  assert.deepEqual(await ch.advance(main[0].cid, holder(main)), { moved: true, head: head(1), seq: 0 });
  assert.deepEqual(await ch.advance(main[2].cid, holder(main)), { moved: true, head: head(3), seq: 2 }, "two steps at once, both checked");
  assert.equal((await ch.advance(main[1].cid, holder(main))).moved, false);
  const fork = await history(k, "skills", 2, { cid: main[1].cid, seq: 1 }, 100);
  await assert.rejects(ch.advance(fork[0].cid, holder(main, fork)), (e) => e.code === "channel.conflict", "a second promotion at seq 2");
  await assert.rejects(ch.advance(fork[1].cid, holder(main, fork)), (e) => e.code === "channel.conflict", "a longer history from a fork");
  assert.equal((await ch.current("skills", bytesHex(k.raw))).cid, main[2].cid, "the checkpoint is kept");
  const theirs = await history(stranger, "skills", 1);
  await assert.rejects(ch.advance(theirs[0].cid, holder(theirs)), (e) => e.code === "channel.untrusted");
  const more = await history(k, "skills", 1, { cid: main[2].cid, seq: 2 });
  const bad = new Map([[more[0].cid, Uint8Array.from(more[0].bytes, (b, i) => (i === 10 ? b ^ 1 : b))]]);
  await assert.rejects(ch.advance(more[0].cid, async (c) => bad.get(c)), (e) => e.code === "channel.kappa");
  await assert.rejects(ch.advance(cidOf("blake3:" + "77".repeat(32), "dag-cbor"), async () => null), (e) => e.code === "channel.missing");
  assert.equal((await ch.advance(more[0].cid, holder(more))).seq, 3);
});
