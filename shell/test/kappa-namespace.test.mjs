// Whose bucket: the namespace is the signer's own Prism ID, so a host needs no list of owners. `admit` is run here as
// a host would run it, with real Prism IDs (software key, no passkey) and Prism ID's own verifyAction. Also: a store
// is proved for a person by writing, reading back and removing one block. Every store is in memory.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ready } from "../hash.mjs";
import { openStorage } from "../kappa-storage.mjs";
import { openBucket } from "../kappa-bucket.mjs";
import { upload, admit, headOf, namespaceOf, bucketOf, HEAD_ACTION } from "../kappa-upload.mjs";
import { prove } from "../kappa-providers.mjs";
await ready;
const Prism = await import("../frame/source/identity/prism-id.mjs");
const AUDIENCE = "https://hub.test", enc = new TextEncoder();
const memory = (name, more = {}) => { const m = new Map(); return { name, kind: "s3", held: m, put: async (c, b) => { m.set(c, b); }, get: async (c) => m.get(c) ?? null, remove: async (c) => { m.delete(c); }, ...more }; };
const signer = (s, audience = AUDIENCE, at = () => Date.now()) => (action, payload) => Prism.signAction(s, action, payload, { now: at(), audience });

// A host: knows each person's Prism ID log, keeps one head per bucket, and decides with admit and nothing else.
function host(people, stores) {
  const heads = new Map(), seen = new Set(), logs = new Map(people.map((p) => [p.prism, p.log])), said = [];
  const get = async (c) => { for (const s of stores) { const b = await s.get(c); if (b) return b; } return null; };
  return {
    heads, said,
    async submit({ head, envelope }) {
      const r = await admit({ head, envelope }, {
        prior: heads.get(head?.bucket) ?? null,
        verify: (e) => (logs.has(e.body.prism) ? Prism.verifyAction(e.body.prism, logs.get(e.body.prism), e, { audience: AUDIENCE, now: Date.now(), seen }) : { allowed: false, reason: "unknown person" }),
        measure: async (v) => { try { const b = await openBucket(v, get); return { count: b.count, size: b.size }; } catch { return null; } },
      });
      said.push(r.reason); if (!r.admitted) return null;
      heads.set(head.bucket, head); return { seq: head.seq };
    },
  };
}

test("a person's namespace is their Prism ID, and a bucket under it is admitted with no list of owners", async () => {
  const me = await Prism.createPrism({ deviceClass: "browser" }), a = memory("a");
  assert.match(namespaceOf(me.prism), /^[0-9a-f]{64}$/);
  assert.throws(() => namespaceOf("someone"), (e) => e.code === "upload.prism");
  const hub = host([me], [a]), bucket = bucketOf(me.prism, "files");
  const one = await upload({ bucket, prism: me.prism, files: new Map([["a.txt", enc.encode("one")]]), targets: [a], sign: signer(me), submit: hub.submit });
  assert.equal(one.admitted.seq, 0);
  const two = await upload({ bucket, prism: me.prism, files: new Map([["a.txt", enc.encode("two")], ["b.txt", enc.encode("b")]]), after: one.head, targets: [a], sign: signer(me), submit: hub.submit });
  assert.equal(two.admitted.seq, 1);
  const s = openStorage({ sources: [{ name: "hub", resolve: async (b) => hub.heads.get(b)?.version ?? null }, a] });
  assert.equal((await s.info(bucket)).count, 2);
});

test("nobody can write into another person's namespace, whatever they sign", async () => {
  const me = await Prism.createPrism({ deviceClass: "browser" }), other = await Prism.createPrism({ deviceClass: "browser" });
  const a = memory("a"), hub = host([me, other], [a]), mine = bucketOf(me.prism, "files");
  // the device refuses before anything is placed
  await assert.rejects(upload({ bucket: mine, prism: other.prism, files: new Map([["x", enc.encode("x")]]), targets: [a], sign: signer(other), submit: hub.submit }), (e) => e.code === "upload.namespace");
  assert.equal(a.held.size, 0, "nothing was placed");
  // a device that skips that check is refused by the host: a true signature, by the wrong person
  await assert.rejects(upload({ bucket: mine, files: new Map([["x", enc.encode("x")]]), targets: [a], sign: signer(other), submit: hub.submit }), (e) => e.code === "upload.refused");
  assert.equal(hub.said.at(-1), "the bucket is not the signer's own");
  assert.equal(hub.heads.size, 0);
});

test("admit refuses each thing that is not exactly a fresh, following, truthful head signed for this host", async () => {
  const me = await Prism.createPrism({ deviceClass: "browser" }), a = memory("a"), hub = host([me], [a]), bucket = bucketOf(me.prism, "files");
  const first = await upload({ bucket, prism: me.prism, files: new Map([["a", enc.encode("1")]]), targets: [a], sign: signer(me), submit: hub.submit });
  const next = await upload({ bucket, prism: me.prism, files: new Map([["a", enc.encode("22")]]), after: first.head, targets: [a], sign: signer(me), submit: async () => ({ held: true }) });
  const again = async (change, sign = signer(me)) => { const head = { ...next.head, ...change }; const r = await hub.submit({ head, envelope: await sign(HEAD_ACTION, head) }); return r ? "ok" : hub.said.at(-1); };
  assert.equal(await again({ seq: 5 }), "the head does not follow the bucket's current head");
  assert.equal(await again({ count: 9 }), "count or size is not the version's own");
  assert.equal(await again({ size: 1 }), "count or size is not the version's own");
  assert.equal(await again({ version: "bafyr4i" + "a".repeat(52) }), "the version cannot be read from any holder");
  assert.match(await again({}, signer(me, "https://elsewhere.test")), /^Prism ID: /);
  assert.match(await again({}, signer(me, AUDIENCE, () => Date.now() - 3600000)), /^Prism ID: /);
  const good = await signer(me)(HEAD_ACTION, next.head);
  assert.equal((await hub.submit({ head: { ...next.head, size: 3 }, envelope: good })), null); assert.equal(hub.said.at(-1), "the signed payload is not this head");
  assert.equal((await hub.submit({ head: next.head, envelope: await signer(me)("something/else", next.head) })), null); assert.equal(hub.said.at(-1), "not a bucket head action");
  assert.deepEqual(await hub.submit({ head: next.head, envelope: good }), { seq: 1 });
  assert.equal((await hub.submit({ head: next.head, envelope: good })), null, "the same envelope twice is a replay");
  assert.equal(headOf(next.head).seq, 1);
});

test("a store is proved by one block written, read back, checked and removed; a store that lies or drops is not", async () => {
  const good = memory("good"), r = await prove(good);
  assert.deepEqual({ wrote: r.wrote, readBack: r.readBack, missingIsAbsent: r.missingIsAbsent, removed: r.removed, proved: r.proved }, { wrote: true, readBack: true, missingIsAbsent: true, removed: true, proved: true });
  assert.equal(good.held.size, 0, "the test block is not left behind");
  const forgetful = memory("forgetful", { put: async () => {} });
  assert.equal((await prove(forgetful)).proved, false);
  const swapping = memory("swapping", { get: async () => new Uint8Array([1, 2, 3]) });
  const sw = await prove(swapping); assert.equal(sw.proved, false); assert.match(sw.why, /same bytes/);
  const down = memory("down", { put: async () => { throw new Error("PUT answered 403"); } });
  const d = await prove(down); assert.equal(d.proved, false); assert.match(d.why, /403/);
  const readOnly = { name: "ro", kind: "s3", get: async () => null };
  assert.equal((await prove(readOnly)).why, "this store takes no writes with what was given");
});

test("a head may name the signer's log, which is signed with it and cannot be changed after", async () => {
  const me = await Prism.createPrism({ deviceClass: "browser" }), a = memory("a"), hub = host([me], [a]), bucket = bucketOf(me.prism, "files");
  const log = await Prism.logRoot(me.log);
  const one = await upload({ bucket, prism: me.prism, log, files: new Map([["a", enc.encode("1")]]), targets: [a], sign: signer(me), submit: hub.submit });
  assert.equal(one.head.log, log); assert.equal(one.envelope.body.payload.log, log);
  assert.throws(() => headOf({ ...one.head, log: "not a log" }), (e) => e.code === "upload.log");
  const next = await upload({ bucket, prism: me.prism, log, files: new Map([["a", enc.encode("2")]]), after: one.head, targets: [a], sign: signer(me), submit: async () => ({ held: true }) });
  const env = await signer(me)(HEAD_ACTION, next.head);
  const { log: _drop, ...without } = next.head;
  assert.equal(await hub.submit({ head: without, envelope: env }), null); assert.equal(hub.said.at(-1), "the signed payload is not this head");
  assert.equal(await hub.submit({ head: { ...next.head, log: "sha256:" + "0".repeat(64) }, envelope: env }), null); assert.equal(hub.said.at(-1), "the signed payload is not this head");
  assert.deepEqual(await hub.submit({ head: next.head, envelope: env }), { seq: 1 });
});
