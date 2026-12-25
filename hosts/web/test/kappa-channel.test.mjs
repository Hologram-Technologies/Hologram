// Channels: "latest" as a chain of promotions signed by k of n keys, each a κ-addressed block, the channel named by its
// first promotion's CID. Signatures made by WebCrypto are also checked against Node's own Ed25519.
import assert from "node:assert/strict";
import test from "node:test";
import { verify, createPublicKey } from "node:crypto";
import { ready } from "../hash.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";
import { cidOf } from "../kappa-cid.mjs";
import { unwrap, encode } from "../kappa-blocks.mjs";
import { promote, shapeOf, signersOk, openChannels, draft, cosign, seal, CHANNEL_REPOSITORY } from "../kappa-channel.mjs";
await ready;
const subtle = globalThis.crypto.subtle;
const keyPair = async () => { const k = await subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]); return { ...k, raw: new Uint8Array(await subtle.exportKey("raw", k.publicKey)) }; };
const head = (n) => cidOf("blake3:" + n.toString(16).padStart(2, "0").repeat(32), "dag-cbor");
const holder = (...ps) => { const m = new Map(ps.flat().map((p) => [p.cid, p.bytes])); return async (cid) => m.get(cid) ?? null; };
const newStore = () => openStore(memoryBacking(new Map()), kernels);
let K;
const by = (...ix) => ix.map((i) => ({ index: i, privateKey: K[i].privateKey }));
const keys = () => K.map((k) => k.raw);
async function chain(n, { from = null, root = null, other = 0, signers = by(0, 1) } = {}) {
  const out = []; let prev = from;
  for (let i = 0; i < n; i += 1) {
    const seq = prev ? prev.seq + 1 : 0;
    const p = await promote({ channel: "skills", seq, prev: prev?.cid ?? null, root: seq ? root : null, head: head(seq + 1 + other), keys: keys(), need: 2 }, signers);
    root ??= p.cid; out.push({ ...p, seq }); prev = { cid: p.cid, seq };
  }
  return { list: out, root };
}

test("a promotion is a DAG-CBOR block signed by its signers; Node's Ed25519 agrees; one signer is not enough", async () => {
  K = await Promise.all([keyPair(), keyPair(), keyPair()]);
  const { list: [p] } = await chain(1);
  const s = shapeOf(p.bytes);
  assert.deepEqual([s.seq, s.prev, s.root, s.head, s.need, s.keys.length], [0, null, null, head(1), 2, 3]);
  assert.equal(await signersOk(s, s), true);
  const { sigs, ...body } = unwrap(p.bytes);
  const spki = Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(K[1].raw)]);
  assert.ok(verify(null, encode(body), createPublicKey({ key: spki, format: "der", type: "spki" }), Buffer.from(sigs[1][1])));
  const one = await promote({ channel: "skills", seq: 0, head: head(1), keys: keys(), need: 2 }, by(0));
  assert.equal(await signersOk(shapeOf(one.bytes), shapeOf(one.bytes)), false, "1 of 3 where 2 are needed");
  const twice = seal(draft({ channel: "skills", seq: 0, head: head(1), keys: keys(), need: 2 }), [[0, sigs[0][1]], [0, sigs[0][1]]]);
  assert.throws(() => shapeOf(twice.bytes), (e) => e.code === "channel.shape", "one signer counted once");
});

test("a device trusts a channel by its first CID, follows it, and refuses forks, short quorums, other channels and tampering", async () => {
  K = await Promise.all([keyPair(), keyPair(), keyPair()]);
  const { list: main, root } = await chain(3, { signers: by(0, 2) });
  const ch = openChannels({ store: newStore(), trusted: () => new Set([root]) });
  assert.deepEqual(await ch.advance(main[2].cid, holder(main)), { moved: true, head: head(3), seq: 2, root }, "from nothing to seq 2, every step checked");
  assert.equal((await ch.advance(main[1].cid, holder(main))).moved, false);
  const fork = (await chain(2, { from: { cid: main[1].cid, seq: 1 }, root, other: 100 })).list;
  await assert.rejects(ch.advance(fork[0].cid, holder(main, fork)), (e) => e.code === "channel.conflict", "a second promotion at seq 2, properly signed");
  await assert.rejects(ch.advance(fork[1].cid, holder(main, fork)), (e) => e.code === "channel.conflict", "a longer history from a fork");
  const short = (await chain(1, { from: { cid: main[2].cid, seq: 2 }, root, signers: by(1) })).list;
  await assert.rejects(ch.advance(short[0].cid, holder(main, short)), (e) => e.code === "channel.signature", "one key alone cannot promote");
  const other = await chain(1);
  await assert.rejects(ch.advance(other.list[0].cid, holder(other.list)), (e) => e.code === "channel.untrusted", "another channel, same keys");
  const next = (await chain(1, { from: { cid: main[2].cid, seq: 2 }, root, signers: by(1, 2) })).list;
  const bad = new Map([[next[0].cid, Uint8Array.from(next[0].bytes, (b, i) => (i === 10 ? b ^ 1 : b))]]);
  await assert.rejects(ch.advance(next[0].cid, async (c) => bad.get(c)), (e) => e.code === "channel.kappa");
  assert.equal((await ch.advance(next[0].cid, holder(next))).seq, 3, "any 2 of the 3 keys");
  assert.equal((await ch.current(root)).cid, next[0].cid);
});

test("k of the old keys can hand the channel to new keys, and the old keys alone then cannot promote", async () => {
  K = await Promise.all([keyPair(), keyPair(), keyPair()]);
  const { list: [g], root } = await chain(1);
  const fresh = await Promise.all([keyPair(), keyPair()]);
  const body = draft({ channel: "skills", seq: 1, prev: g.cid, root, head: head(2), keys: fresh.map((k) => k.raw), need: 2 });
  const handover = seal(body, [[0, await cosign(body, K[0].privateKey)], [2, await cosign(body, K[2].privateKey)]]);
  const ch = openChannels({ store: newStore(), trusted: () => new Set([root]) });
  assert.equal((await ch.advance(handover.cid, holder([g, handover]))).seq, 1);
  const oldTry = await promote({ channel: "skills", seq: 2, prev: handover.cid, root, head: head(3), keys: keys(), need: 2 }, by(0, 1));
  await assert.rejects(ch.advance(oldTry.cid, holder([oldTry])), (e) => e.code === "channel.signature");
  const newOk = await promote({ channel: "skills", seq: 2, prev: handover.cid, root, head: head(3), keys: fresh.map((k) => k.raw), need: 2 }, [{ index: 0, privateKey: fresh[0].privateKey }, { index: 1, privateKey: fresh[1].privateKey }]);
  assert.equal((await ch.advance(newOk.cid, holder([newOk]))).seq, 2);
});

test("KN-44: a checkpoint whose bytes are not its name gives no current, and the next advance sets a good one", async () => {
  K = await Promise.all([keyPair(), keyPair(), keyPair()]);
  const { list: main, root } = await chain(3);
  const real = newStore();
  let bent = null;
  const store = { ...real, getBlob: async (label) => (label === bent ? Uint8Array.of(1, 2, 3) : real.getBlob(label)) };
  const ch = openChannels({ store, trusted: () => new Set([root]) });
  assert.equal((await ch.advance(main[2].cid, holder(main))).seq, 2);
  bent = await real.getTag(CHANNEL_REPOSITORY, root);
  assert.equal(await ch.current(root), null, "other bytes under the checkpoint's name count as absent");
  const next = (await chain(1, { from: { cid: main[2].cid, seq: 2 }, root })).list;
  assert.deepEqual(await ch.advance(next[0].cid, holder(main, next)), { moved: true, head: head(4), seq: 3, root }, "walked again from the first promotion, with no \"moved meanwhile\"");
  assert.equal((await ch.current(root)).cid, next[0].cid);
});

test("KN-44: a damaged step in the middle of the way back is fetched again, and the walk still ends", async () => {
  K = await Promise.all([keyPair(), keyPair(), keyPair()]);
  const { list: main, root } = await chain(4);
  const real = newStore();
  let bent = null;
  const ch = openChannels({ store: { ...real, getBlob: async (label) => (label === bent ? Uint8Array.of(1, 2, 3) : real.getBlob(label)) }, trusted: () => new Set([root]) });
  assert.equal((await ch.advance(main[1].cid, holder(main))).seq, 1);
  bent = (await real.putBlob(main[2].bytes)).label;
  assert.deepEqual(await ch.advance(main[3].cid, holder(main)), { moved: true, head: head(4), seq: 3, root }, "the damaged step was asked of the holders");
  assert.equal((await ch.current(root)).cid, main[3].cid);
});

test("KN-44: when nobody asked holds the good bytes of a damaged step, the walk is refused by name and the checkpoint stays", async () => {
  K = await Promise.all([keyPair(), keyPair(), keyPair()]);
  const { list: main, root } = await chain(4);
  const real = newStore();
  let bent = null;
  const ch = openChannels({ store: { ...real, getBlob: async (label) => (label === bent ? Uint8Array.of(1, 2, 3) : real.getBlob(label)) }, trusted: () => new Set([root]) });
  assert.equal((await ch.advance(main[1].cid, holder(main))).seq, 1);
  bent = (await real.putBlob(main[2].bytes)).label;
  await assert.rejects(ch.advance(main[3].cid, holder(main[0], main[1], main[3])), (e) => e.code === "channel.missing");
  assert.equal((await ch.current(root)).cid, main[1].cid, "the device stays at the last whole version");
});
