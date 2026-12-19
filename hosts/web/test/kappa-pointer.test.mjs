// The pointer to the current skills index: a BEP 44 record, checked with WebCrypto's Ed25519 against signatures made
// by Node's own Ed25519 (an independent signer), and kept per key only when newer.
import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPairSync, sign } from "node:crypto";
import { memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";
import { pointerValue, signedBytes, checkPointer, openPointers, bytesHex } from "../kappa-pointer.mjs";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const key = bytesHex(publicKey.export({ format: "der", type: "spki" }).subarray(-32));
const record = (seq, index, k = privateKey) => { const v = pointerValue(index); return { key, seq, value: new TextDecoder().decode(v), sig: bytesHex(sign(null, signedBytes(seq, v), k)) }; };
const A = "blake3:" + "a1".repeat(32), B = "blake3:" + "b2".repeat(32);

test("the signed bytes are BEP 44's: bencoded seq and v", () => {
  assert.equal(new TextDecoder().decode(signedBytes(7, new TextEncoder().encode("hi"))), "3:seqi7e1:v2:hi");
});

test("a pointer checks under its key; a changed value, seq or key, or a value that names no κ, is refused", async () => {
  assert.deepEqual(await checkPointer(record(1, A)), { key, seq: 1, index: A });
  const r = record(1, A);
  await assert.rejects(checkPointer({ ...r, value: r.value.replace("a1", "a2") }), (e) => e.code === "pointer.signature");
  await assert.rejects(checkPointer({ ...r, seq: 2 }), (e) => e.code === "pointer.signature");
  const other = bytesHex(generateKeyPairSync("ed25519").publicKey.export({ format: "der", type: "spki" }).subarray(-32));
  await assert.rejects(checkPointer({ ...r, key: other }), (e) => e.code === "pointer.signature");
  await assert.rejects(checkPointer({ ...r, value: "something else" }), (e) => e.code === "pointer.value");
  assert.throws(() => pointerValue("sha256:00"), (e) => e.code === "pointer.index");
});

test("a device keeps one pointer per key, only a newer one replaces it, and a forged one never does", async () => {
  const p = openPointers({ store: openStore(memoryBacking(new Map()), kernels), trusted: () => new Set([key]) });
  assert.equal((await p.take(record(1, A))).kept, true);
  assert.equal((await p.take(record(1, A))).kept, false);
  assert.equal((await p.take(record(2, B))).index, B);
  assert.equal((await p.take(record(1, A))).kept, false, "an older one changes nothing");
  await assert.rejects(p.take(record(9, A, generateKeyPairSync("ed25519").privateKey)), (e) => e.code === "pointer.signature");
  assert.equal((await p.get(key)).index, B);
  const untrusted = openPointers({ store: openStore(memoryBacking(new Map()), kernels) });
  await assert.rejects(untrusted.take(record(1, A)), (e) => e.code === "pointer.untrusted", "a key the device was not given is ignored");
});

test("a channel pointer names the newest promotion by CID; it checks the same way and refuses anything else", async () => {
  const { channelPointerValue } = await import("../kappa-pointer.mjs");
  const { cidOf } = await import("../kappa-cid.mjs");
  const cid = cidOf("blake3:" + "d4".repeat(32), "dag-cbor");
  const v = channelPointerValue(cid);
  const r = { key, seq: 3, value: new TextDecoder().decode(v), sig: bytesHex(sign(null, signedBytes(3, v), privateKey)) };
  assert.deepEqual(await checkPointer(r), { key, seq: 3, promotion: cid });
  assert.throws(() => channelPointerValue(cidOf("blake3:" + "d4".repeat(32), "raw")), (e) => e.code === "pointer.index");
});
