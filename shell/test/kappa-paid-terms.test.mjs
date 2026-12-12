// Paid stores and the person's terms, before anything is signed: a paid holder (kappa-paid-holder.mjs) on loopback,
// read and written by registrySource unchanged; a terms check that keeps every byte away from a store it does not pass.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { ready, blake3, toHex } from "../hash.mjs";
import { registrySource, place } from "../kappa-providers.mjs";
import { upload, HEAD_ACTION } from "../kappa-upload.mjs";
import { paidHolder } from "../kappa-paid-holder.mjs";
await ready;
const Prism = await import("../frame/source/identity/prism-id.mjs");
const enc = new TextEncoder();
const OFFER = "bafyr4i" + "a".repeat(52), RECEIPT = "bafyr4i" + "b".repeat(52);
const memory = (name) => { const m = new Map(); let puts = 0; return { name, kind: "s3", held: m, get puts() { return puts; }, put: async (c, b) => { puts += 1; m.set(c, b); }, get: async (c) => m.get(c) ?? null }; };

async function serve(handle) {
  const s = createServer(handle); await new Promise((r) => s.listen(0, "127.0.0.1", r));
  return { base: `http://127.0.0.1:${s.address().port}/`, close: () => new Promise((r) => s.close(r)) };
}
const person = async () => {
  const me = await Prism.createPrism({ deviceClass: "browser" });
  const sign = (action, payload) => Prism.signAction(me, action, payload, { now: Date.now(), audience: "hub.test" });
  return { me, sign, submit: async ({ envelope }) => (envelope.body.action === HEAD_ACTION ? { ok: true } : null) };
};

test("a paid store asks first, nothing is signed; with a receipt for that version it holds every block", async () => {
  const asked = [];
  const holder = paidHolder({ offer: OFFER, accept: ({ receipt, request, offer }) => { asked.push({ receipt, request, offer }); return offer === OFFER && request === asked.want && asked.bytes[receipt] ? { ok: true, bytes: asked.bytes[receipt] } : { ok: false }; } });
  const srv = await serve(holder.handle);
  try {
    const { sign, submit } = await person();
    const paid = registrySource("paid", { base: srv.base, namespace: "demo" });
    const files = new Map([["a.txt", enc.encode("hello")], ["b.bin", new Uint8Array(200000)]]);
    let signed = 0; const counting = (...a) => { signed += 1; return sign(...a); };
    const e = await upload({ bucket: "me/v", files, targets: [paid], sign: counting, submit }).catch((x) => x);
    assert.equal(e.code, "providers.payment"); assert.equal(e.offer, OFFER); assert.match(e.request, /^bafyr4/);
    assert.equal(signed, 0, "nothing signed"); assert.equal(holder.held.size, 0, "nothing held");
    assert.deepEqual(e.payments.map((p) => [p.name, p.offer, p.request]), [["paid", OFFER, e.request]]);
    assert.equal(e.rows[0].failed.length, e.rows[0].placed + e.rows[0].failed.length, "no block held");

    const wrong = await upload({ bucket: "me/v", files, targets: [paid], sign, submit, receipts: { paid: "bafyr4i" + "c".repeat(52) } }).catch((x) => x);
    assert.equal(wrong.code, "providers.payment", "a receipt that does not pay is refused");

    assert.ok(e.bytes > 200000, "the refusal says how many block bytes the version needs");
    const SHORT = "bafyr4i" + "e".repeat(52);
    asked.want = e.request; asked.bytes = { [SHORT]: e.bytes - 1, [RECEIPT]: e.bytes };
    const short = await upload({ bucket: "me/v", files, targets: [paid], sign, submit, receipts: { paid: SHORT } }).catch((x) => x);
    assert.equal(short.code, "providers.payment", "a receipt one byte short holds less than the version, so nothing is signed");
    holder.held.clear();
    const ok = await upload({ bucket: "me/v", files, targets: [paid], sign, submit, receipts: new Map([["paid", RECEIPT]]) });
    assert.deepEqual(ok.holders, ["paid"]); assert.equal(holder.held.size, ok.blocks);
    assert.equal(ok.head.version, e.request, "the receipt paid for exactly the version that was signed");
    assert.ok(asked.slice(-2).every((a) => a.request === e.request && a.offer === OFFER));
    const bigger = new Map([...files, ["c.bin", new Uint8Array(100000).fill(7)]]);
    const reuse = await upload({ bucket: "me/v", files: bigger, targets: [paid], sign, submit, receipts: { paid: RECEIPT } }).catch((x) => x);
    assert.equal(reuse.code, "providers.payment", "the receipt pays for its own version only");
    assert.notEqual(reuse.request, e.request);
  } finally { await srv.close(); }
});

test("a store the person's terms do not pass is sent no byte; the refusal names it, before payment or anything else", async () => {
  const { sign, submit } = await person();
  const good = memory("good"), bad = memory("bad");
  const terms = async (t) => (t.name === "bad" ? { go: false, reason: "keeps data for training" } : { go: true });
  const files = new Map([["x.txt", enc.encode("x")]]);
  const e = await upload({ bucket: "me/t", files, targets: [good, bad], need: 2, sign, submit, terms }).catch((x) => x);
  assert.equal(e.code, "providers.terms"); assert.equal(e.reason, "keeps data for training");
  assert.deepEqual(e.unmet, [{ name: "bad", reason: "keeps data for training" }]);
  assert.equal(bad.puts, 0, "not one byte to the store that did not agree");
  const one = await upload({ bucket: "me/t", files, targets: [good, bad], need: 1, sign, submit, terms });
  assert.deepEqual(one.holders, ["good"], "enough stores agreed, so it goes ahead without the other");
  const thrown = await place(new Map(), [bad], { terms: async () => { throw new Error("terms unreadable"); } });
  assert.equal(thrown[0].terms, "terms unreadable", "a terms check that fails counts as not agreed");
});

test("a paid holder refuses bytes that are not their κ, and serves what it holds for free", async () => {
  const holder = paidHolder({ offer: OFFER, accept: () => ({ ok: true, bytes: 4 }) }), srv = await serve(holder.handle);
  try {
    const url = `${srv.base}v2/demo/blobs/blake3:${"0".repeat(64)}`, req = "bafyr4i" + "d".repeat(52);
    const r = await fetch(url, { method: "PUT", headers: { "x-hologram-request": req, "x-hologram-receipt": RECEIPT }, body: enc.encode("not that") });
    assert.equal(r.status, 400);
    const ask = await fetch(url, { method: "PUT", body: enc.encode("x") });
    assert.equal(ask.status, 402); assert.equal(ask.headers.get("x-hologram-offer"), OFFER);
    assert.equal((await fetch(url)).status, 404);
    const put = (b) => fetch(`${srv.base}v2/demo/blobs/blake3:${toHex(blake3(b))}`, { method: "PUT", headers: { "x-hologram-request": req, "x-hologram-receipt": RECEIPT }, body: b });
    assert.equal((await put(enc.encode("abc"))).status, 201);
    assert.equal((await put(enc.encode("abc"))).status, 201, "a block already counted costs nothing again");
    const over = await put(enc.encode("de"));
    assert.equal(over.status, 402, "4 bytes paid, 3 used: 2 more is past it");
    assert.equal((await over.json()).reason, "this receipt's bytes are used up");
    assert.equal((await put(enc.encode("f"))).status, 201);
  } finally { await srv.close(); }
});
