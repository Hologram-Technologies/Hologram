// The release gate (tools/release-gate.mjs): the site is published only when the newest promotion moves the
// checkpoint the site serves. Keys are made here with WebCrypto; nothing is stored.
//   node --test tools/release-gate.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { promote } from "../shell/kappa-channel.mjs";
import { decide, manifestOf, commitOf } from "./release-gate.mjs";

const subtle = globalThis.crypto.subtle;
const A = "a".repeat(40), B = "b".repeat(40), C = "c".repeat(40);

async function signers(n) {
  const pairs = await Promise.all(Array.from({ length: n }, () => subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])));
  const keys = await Promise.all(pairs.map(async (p) => new Uint8Array(await subtle.exportKey("raw", p.publicKey))));
  return { keys, priv: pairs.map((p) => p.privateKey) };
}

/** A channel of releases of `commits`, each signed by the first `k` of 3 keys, 2 needed. */
async function channel(commits, k = 2) {
  const { keys, priv } = await signers(3);
  const blocks = new Map();
  const chain = [];
  for (const [seq, commit] of commits.entries()) {
    const m = manifestOf(commit); blocks.set(m.cid, m.bytes);
    const prev = chain[seq - 1] ?? null;
    const by = Array.from({ length: seq === 0 ? 2 : k }, (_, i) => ({ index: i, privateKey: priv[i] }));
    const p = await promote({ channel: "gethologram", seq, prev: prev?.cid ?? null, root: chain[0]?.cid ?? null, head: m.cid, keys, need: 2 }, by);
    blocks.set(p.cid, p.bytes); chain.push(p);
  }
  return { blocks, chain, keys, priv, pin: { root: chain[0].cid } };
}

const same = () => [];
const onlyReleases = () => ["deploy/releases/x"];

test("a manifest names one commit, and its bytes are its CID", () => {
  const m = manifestOf(A);
  assert.equal(commitOf(m.cid, m.bytes), A);
  assert.throws(() => commitOf(m.cid, manifestOf(B).bytes), { code: "release.manifest" });
});

test("no pinned channel: nothing is published", async () => {
  const r = await decide({ pin: null, blocks: new Map(), live: null, building: A, changed: same });
  assert.equal(r.deploy, false);
});

test("the first release publishes; the same release again does not", async () => {
  const { blocks, chain, pin } = await channel([A]);
  assert.equal((await decide({ pin, blocks, live: null, building: A, changed: onlyReleases })).deploy, true);
  const again = await decide({ pin, blocks, live: chain[0].bytes, building: A, changed: onlyReleases });
  assert.equal(again.deploy, false);
  assert.match(again.why, /already current/);
});

test("a newer release publishes; an older one served by the site does not move back", async () => {
  const { blocks, chain, pin } = await channel([A, B, C]);
  assert.equal((await decide({ pin, blocks, live: chain[1].bytes, building: C, changed: same })).deploy, true);
  // The site already serves seq 2, and only seq 0 and 1 are committed: the newest committed is older.
  const older = new Map([...blocks].filter(([cid]) => cid !== chain[2].cid));
  const r = await decide({ pin, blocks: older, live: chain[2].bytes, building: B, changed: same });
  assert.equal(r.deploy, false);
  assert.match(r.why, /older than the checkpoint/);
});

test("a release signed by one key where two are needed is refused", async () => {
  const { blocks, chain, pin } = await channel([A, B], 1);
  await assert.rejects(decide({ pin, blocks, live: chain[0].bytes, building: B, changed: same }), { code: "channel.signature" });
});

test("a build that differs from the released commit outside deploy/releases is not published", async () => {
  const { blocks, pin } = await channel([A]);
  const r = await decide({ pin, blocks, live: null, building: B, changed: () => ["shell/home.mjs", "deploy/releases/x"] });
  assert.equal(r.deploy, false);
  assert.match(r.why, /outside deploy\/releases: shell\/home\.mjs/);
});

test("a promotion on another channel is not this site's release", async () => {
  const mine = await channel([A]);
  const theirs = await channel([B]);
  const r = await decide({ pin: mine.pin, blocks: theirs.blocks, live: null, building: B, changed: same });
  assert.equal(r.deploy, false);
  assert.match(r.why, /no promotion on the pinned channel/);
});

test("two promotions at the newest seq are a conflict", async () => {
  const { blocks, chain, keys, priv, pin } = await channel([A, B]);
  const m = manifestOf(C); blocks.set(m.cid, m.bytes);
  const fork = await promote({ channel: "gethologram", seq: 1, prev: chain[0].cid, root: chain[0].cid, head: m.cid, keys, need: 2 }, [{ index: 0, privateKey: priv[0] }, { index: 1, privateKey: priv[1] }]);
  blocks.set(fork.cid, fork.bytes);
  await assert.rejects(decide({ pin, blocks, live: chain[0].bytes, building: C, changed: same }), { code: "channel.conflict" });
});
