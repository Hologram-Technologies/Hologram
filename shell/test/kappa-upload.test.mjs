// An upload end to end on one machine: files cut into blocks, placed on stores, a head signed by a real Prism ID
// (frame/source/identity/prism-id.mjs, software key, no passkey), admitted by a host that checks it with Prism ID's
// own verifyAction, then the bucket read back by name. The host here is a stand-in written for this test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ready } from "../hash.mjs";
import { openStorage } from "../kappa-storage.mjs";
import { upload, headOf, HEAD_ACTION } from "../kappa-upload.mjs";
await ready;
const Prism = await import("../frame/source/identity/prism-id.mjs");
const AUDIENCE = "hub.test";
const enc = new TextEncoder();
const memory = (name, { broken = false, forgetful = false } = {}) => { const m = new Map(); return { name, kind: "s3", held: m, put: async (c, b) => { if (broken) throw new Error("down"); if (!forgetful) m.set(c, b); }, get: async (c) => m.get(c) ?? null }; };
const whole = async (it) => { const parts = []; for await (const p of it) parts.push(p); return Buffer.concat(parts).toString(); };

// A host that admits a head only when its owner's Prism ID signed exactly it, for this host, and it follows the last one.
function host(owner, log) {
  const heads = new Map(), seen = new Set();
  return {
    heads,
    async submit({ head, envelope }) {
      const r = await Prism.verifyAction(owner, log, envelope, { audience: AUDIENCE, now: Date.now(), seen });
      if (!r.allowed || envelope.body.action !== HEAD_ACTION) return null;
      if (JSON.stringify(envelope.body.payload) !== JSON.stringify(head)) return null;
      const now = heads.get(head.bucket) ?? null;
      if (now ? head.seq !== now.seq + 1 || head.prev !== now.version : head.seq !== 0) return null;
      heads.set(head.bucket, head); return { seq: head.seq };
    },
    names: { name: "hub", resolve: async (b) => heads.get(b)?.version ?? null },
  };
}

test("files are placed, then signed by the person's Prism ID, then admitted, then read back by name", async () => {
  const me = await Prism.createPrism({ deviceClass: "browser" }), other = await Prism.createPrism({ deviceClass: "browser" });
  const signer = (s) => (action, payload) => Prism.signAction(s, action, payload, { now: Date.now(), audience: AUDIENCE });
  const hub = host(me.prism, me.log), a = memory("a"), b = memory("b");
  const one = await upload({ bucket: "me/files", files: new Map([["note.txt", enc.encode("first")], ["pic.bin", { bytes: new Uint8Array(300000), type: "image/x" }]]), targets: [a, b], need: 2, sign: signer(me), submit: hub.submit });
  assert.deepEqual([one.head.seq, one.head.prev, one.head.count, one.head.size, one.holders], [0, null, 2, 300005, ["a", "b"]]);
  assert.equal(one.envelope.body.prism, me.prism); assert.equal(a.held.size, one.blocks);
  const s = openStorage({ sources: [hub.names, a, b] });
  assert.equal(await whole(await s.get("me/files", "note.txt")), "first");
  assert.equal((await s.head("me/files", "pic.bin")).type, "image/x");

  const two = await upload({ bucket: "me/files", files: new Map([["note.txt", enc.encode("second")]]), after: one.head, targets: [a], sign: signer(me), submit: hub.submit });
  assert.deepEqual([two.head.seq, two.head.prev], [1, one.head.version]);
  assert.equal(await whole(await openStorage({ sources: [hub.names, a] }).get("me/files", "note.txt")), "second");
  assert.equal((await openStorage({ sources: [hub.names, a] }).info("me/files")).parent, one.head.version);

  const no = (code) => (e) => e.code === code;
  await assert.rejects(upload({ bucket: "me/files", files: new Map([["x", enc.encode("x")]]), after: two.head, targets: [a], sign: signer(other), submit: hub.submit }), no("upload.refused"), "another person's Prism ID");
  await assert.rejects(upload({ bucket: "me/files", files: new Map([["x", enc.encode("x")]]), after: one.head, targets: [a], sign: signer(me), submit: hub.submit }), no("upload.refused"), "a head that does not follow the newest");
  const tampering = async (action, payload) => { const e = await signer(me)(action, payload); e.body.payload = { ...payload, version: one.head.version }; return e; };
  await assert.rejects(upload({ bucket: "me/files", files: new Map([["x", enc.encode("x")]]), after: two.head, targets: [a], sign: tampering, submit: hub.submit }), no("upload.refused"), "an envelope changed after signing");
  assert.equal(hub.heads.get("me/files").version, two.head.version, "the bucket is unchanged by every refusal");
});

test("nothing is signed unless enough stores hold every block", async () => {
  let asked = 0;
  const sign = async () => { asked += 1; return {}; }, submit = async () => ({});
  const files = new Map([["a", enc.encode("a")]]), no = (code) => (e) => e.code === code;
  await assert.rejects(upload({ bucket: "me/files", files, targets: [memory("down", { broken: true }), memory("forgetful", { forgetful: true })], sign, submit }), (e) => e.code === "upload.unheld" && e.rows.length === 2);
  await assert.rejects(upload({ bucket: "me/files", files, targets: [memory("a"), memory("down", { broken: true })], need: 2, sign, submit }), no("upload.unheld"));
  await assert.rejects(upload({ bucket: "me/files", files, targets: [], sign, submit }), no("upload.unheld"));
  assert.equal(asked, 0, "the person was never asked to sign");
  await assert.rejects(upload({ bucket: "me/files", files, targets: [memory("a")] }), no("upload.signer"));
  assert.throws(() => headOf({ bucket: "nope", version: "x", seq: 0, count: 0, size: 0 }), no("upload.bucket"));
  const v = (await upload({ bucket: "me/files", files, targets: [memory("a")], sign, submit })).head;
  assert.throws(() => headOf({ ...v, seq: 1 }), no("upload.seq")); assert.throws(() => headOf({ ...v, seq: 1, prev: v.version }), no("upload.version"));
});

test("a head's count and size are what the version itself gives, so a host can recompute them", async () => {
  const a = memory("a"), files = new Map([["x", enc.encode("12345")], ["y/z", new Uint8Array(400000)], ["empty", new Uint8Array(0)]]);
  let head; await upload({ bucket: "me/files", files, targets: [a], sign: async () => ({}), submit: async (s) => { head = s.head; return {}; } });
  const info = await openStorage({ sources: [{ name: "n", resolve: async () => head.version }, a] }).info("me/files");
  assert.deepEqual([head.count, head.size], [info.count, info.size]); assert.deepEqual([head.count, head.size], [3, 400005]);
  assert.deepEqual(Object.keys(head).sort(), ["bucket", "count", "prev", "seq", "size", "version"]);
});
