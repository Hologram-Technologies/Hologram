// One publish makes a vault: files and one approval in; a private vault leaves the device sealed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ready } from "../hash.mjs";
import * as Prism from "../frame/source/identity/prism-id.mjs";
import { admit, namespaceOf } from "../kappa-upload.mjs";
import { openBucket, readObject } from "../kappa-bucket.mjs";
import { openPrivate, KEY } from "../kappa-private.mjs";
import { publishVault, nameFrom } from "../kappa-vault.mjs";
await ready;
const enc = new TextEncoder();
const store = (name) => { const m = new Map(); return { m, name, kind: "s3", get: async (c) => m.get(c) ?? null, put: async (c, b) => { m.set(c, b); } }; };
async function world() {
  const me = await Prism.createPrism({ deviceClass: "browser" }), a = store("device"), b = store("hub"), heads = new Map(), seen = new Set(), AUD = "https://holohub.io";
  const get = async (c) => (await a.get(c)) ?? (await b.get(c));
  const submit = async ({ head, envelope }) => { const r = await admit({ head, envelope }, { prior: heads.get(head.bucket) ?? null, verify: (e) => Prism.verifyAction(e.body.prism, me.log, e, { audience: AUD, now: Date.now(), seen }), measure: async (v) => { try { const x = await openBucket(v, get); return { count: x.count, size: x.size }; } catch { return null; } } }); if (r.admitted) heads.set(head.bucket, head); return r.admitted ? { seq: head.seq } : null; };
  return { me, a, b, get, submit, sign: (act, p) => Prism.signAction(me, act, p, { now: Date.now(), audience: AUD }), seal: (v) => Prism.sealPrivate(me, v), open: (s) => Prism.openPrivate(me, s) };
}

test("a vault is its first publish: no create step, named in the person's own namespace", async () => {
  const w = await world(), files = new Map([["README.md", enc.encode("# hi")], ["data/a.bin", new Uint8Array(300000).map((_, i) => i)]]);
  const r = await publishVault({ name: nameFrom("My Data"), files, prism: w.me.prism, sign: w.sign, targets: [w.a, w.b], submit: w.submit });
  assert.equal(r.vault, `${namespaceOf(w.me.prism)}/my-data`); assert.equal(r.head.seq, 0); assert.deepEqual(r.holders.sort(), ["device", "hub"]);
  const v = await openBucket(r.head.version, w.get);
  assert.deepEqual(await readObject((await v.lookup("data/a.bin")), w.get), files.get("data/a.bin"));
  await assert.rejects(publishVault({ name: "x", files: new Map(), prism: w.me.prism, sign: w.sign, targets: [w.a], submit: w.submit }), (e) => e.code === "vault.files");
  await assert.rejects(publishVault({ name: "Bad Name", files, prism: w.me.prism, sign: w.sign, targets: [w.a], submit: w.submit }), (e) => e.code === "vault.name");
  await assert.rejects(publishVault({ name: "y", files, prism: w.me.prism, sign: async () => { throw Object.assign(new Error("declined"), { code: "declined" }); }, targets: [w.a], submit: w.submit }), (e) => e.code === "declined");
});

test("a private vault leaves the device sealed: holders keep no name and no byte of a file", async () => {
  const w = await world(), secret = enc.encode("spending: 12.40 coffee"), files = new Map([["spending.csv", secret]]);
  const r = await publishVault({ name: "wallet", files, prism: w.me.prism, sign: w.sign, seal: w.seal, isPrivate: true, targets: [w.a], submit: w.submit });
  assert.equal(r.sealed, true);
  const held = [...w.a.m.values()].map((b) => new TextDecoder("latin1").decode(b)).join("");
  assert.equal(held.includes("spending"), false); assert.equal(held.includes("coffee"), false);
  const v = await openBucket(r.head.version, w.get), read = async (name, r = {}) => { const all = await readObject(await v.lookup(name), w.get); return r.end === undefined ? all : all.subarray(r.start ?? 0, r.end); };
  const { openKey } = await import("../kappa-private.mjs");
  const key = await openKey(await read(KEY), w.open), p = await openPrivate(key, read);
  assert.deepEqual(await p.get("spending.csv"), secret);
});
