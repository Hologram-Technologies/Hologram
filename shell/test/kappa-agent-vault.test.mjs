// Agents create vaults with no person in the loop and no server that admits them, anchored in Prism ID
// (kappa-agent-vault.mjs). Every reader checks the chain of head records itself; the board that tells where the newest
// head is may lie. Each test names what would make it fail.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ready } from "../hash.mjs";
import * as Prism from "../frame/source/identity/prism-id.mjs";
import { HEAD_ACTION, namespaceOf } from "../kappa-upload.mjs";
import { openBucket, readObject } from "../kappa-bucket.mjs";
import { createAgentAccount, ARRIVE_ACTION } from "../agent-account.mjs";
import { agentVaults, checkVault, headRecord, recordVault, VAULT_AUDIENCE } from "../kappa-agent-vault.mjs";
import { kernels } from "./helpers.mjs";
await ready;

const enc = new TextEncoder();
const store = () => { const m = new Map(); return { m, name: "store", kind: "s3", get: async (c) => m.get(c) ?? null, put: async (c, b) => { m.set(c, b); } }; };
const board = () => { const t = new Map(); return { t, announce: async (v, c) => { t.set(v, [...(t.get(v) ?? []), c]); }, tips: async (v) => t.get(v) ?? [] }; };
const files = (n, size = 70000) => new Map(Array.from({ length: n }, (_, i) => [`part-${i}.bin`, new Uint8Array(size).map((_, j) => (i * 31 + j) & 255)]));
const world = () => { const s = store(), b = board(); return { s, b, make: (session, over = b) => agentVaults({ Prism, session, targets: [s], read: s.get, board: over }) }; };

test("an agent with its own Prism ID creates, updates and seals a vault with nobody's press, and any reader checks it alone", async () => {
  const w = world(), me = await createAgentAccount(kernels, Prism), agent = w.make(me);
  const first = await agent.publish("checkpoints", files(3));
  assert.equal(first.vault, `${namespaceOf(me.prism)}/checkpoints`); assert.equal(first.head.seq, 0);
  const second = await agent.publish("checkpoints", files(5));
  assert.equal(second.head.prev, first.head.version, "an update follows the vault's current head");
  const seen = await checkVault(Prism, await w.b.tips(second.vault), w.s.get);
  assert.equal(seen.current.head.version, second.head.version); assert.equal(seen.current.agent, true, "no passkey signed it");
  const v = await openBucket(seen.current.head.version, w.s.get);
  assert.deepEqual(await readObject(await v.lookup("part-4.bin"), w.s.get), files(5).get("part-4.bin"));
  const sealed = await agent.publish("notes", new Map([["log.txt", enc.encode("agent-private run notes")]]), { isPrivate: true });
  assert.equal(sealed.sealed, true);
  assert.equal([...w.s.m.values()].some((b) => new TextDecoder("latin1").decode(b).includes("run notes")), false);
});

test("a lying board cannot pass a false head: another's signature, a false size, a cut log, a broken link; a stale board only hides", async () => {
  const w = world(), a = await createAgentAccount(kernels, Prism), b = await createAgentAccount(kernels, Prism), A = w.make(a);
  const r0 = await A.publish("data", files(1)), r1 = await A.publish("data", files(2));
  const put = async (rec) => { for (const [c, x] of rec.blocks) await w.s.put(c, x); return rec.cid; };
  const next = { ...r1.head, seq: 2, prev: r1.head.version, version: r0.head.version };
  const signed = async (who, head) => Prism.signAction(who, HEAD_ACTION, head, { now: Date.now(), audience: VAULT_AUDIENCE });
  const bHead = { ...next, log: await Prism.logRoot(b.log) };
  const lies = {
    "b signs into a's vault": await put(headRecord({ head: bHead, envelope: await signed(b, bHead), records: [...b.log.values()], prev: r1.record })),
    "a false size": await put(headRecord({ head: { ...next, size: 1 }, envelope: await signed(a, { ...next, size: 1 }), records: [...a.log.values()], prev: r1.record })),
    "a log that is not the one signed": await put(headRecord({ head: next, envelope: await signed(a, next), records: [], prev: r1.record })),
    "skips a link": await put(headRecord({ head: next, envelope: await signed(a, next), records: [...a.log.values()], prev: r0.record })),
    "signed for one host": await put(headRecord({ head: next, envelope: await Prism.signAction(a, HEAD_ACTION, next, { now: Date.now(), audience: "https://holohub.io" }), records: [...a.log.values()], prev: r1.record })),
  };
  const seen = await checkVault(Prism, [r1.record, ...Object.values(lies)], w.s.get);
  assert.equal(seen.current.head.version, r1.head.version, "the honest newest head stays current");
  assert.equal(seen.refused.length, Object.keys(lies).length, JSON.stringify(seen.refused));
  assert.equal((await checkVault(Prism, [r0.record], w.s.get)).current.head.seq, 0, "a stale hint shows an older head, and only that");
});

test("two heads at one seq are a fork: neither counts; one runtime's own publishes never fork", async () => {
  const w = world(), a = await createAgentAccount(kernels, Prism), A = w.make(a);
  const r0 = await A.publish("data", files(1));
  const [x, y] = await Promise.all([A.publish("data", files(2)), A.publish("data", files(3))]);
  assert.deepEqual([x.head.seq, y.head.seq].sort(), [1, 2], "one vault's publishes run one at a time");
  // the same agent on a second runtime that has heard only of the first head
  const fork = await w.make(a, { tips: async () => [r0.record], announce: async () => {} }).publish("data", files(4));
  const seen = await checkVault(Prism, [x.record, fork.record], w.s.get);
  assert.equal(seen.fork, true); assert.equal(seen.current.head.seq, 0, "the reader stays on the head both share");
});

test("a person's delegate writes into the person's namespace within its scope; after revocation its heads stop counting", async () => {
  const w = world(), person = await Prism.createPrism({ deviceClass: "browser" });
  const link = async (scope) => {
    const offer = await Prism.createLinkOffer(person, { now: Date.now(), role: "delegate", scope });
    const device = await Prism.createDevice({ deviceClass: "native", protection: "software" });
    const request = await Prism.requestLink(device, offer.offer);
    const acc = await Prism.acceptLinkRequest(person, offer.pending, request, { now: Date.now(), confirmCode: await Prism.linkCode(offer.offer.secret, request.device) });
    person.log = acc.session.log; return Prism.completeLink(device, offer.offer, acc.response);
  };
  const writer = await link([HEAD_ACTION]), W = w.make(writer);
  const r0 = await W.publish("reports", files(1));
  assert.equal(r0.vault.split("/")[0], namespaceOf(person.prism));
  const reader = await link([ARRIVE_ACTION]);
  await assert.rejects(w.make(reader).publish("other", files(1)), (e) => e.code === "upload.refused" && /scope/.test(e.reason));
  const r1 = await W.publish("reports", files(2));
  const rev = await Prism.revokeDevice(person, writer.device.id, { rotate: false }); person.log = rev.log;
  const seen = await checkVault(Prism, [r1.record], w.s.get, { logs: [person.log] });
  assert.equal(seen.current, null, "every head the revoked device signed stops counting once the reader has the revocation");
  const p = await w.make(person).publish("reports", files(3));
  assert.equal(p.head.seq, 0, "the person starts the vault again from the last head a live device signed");
  await assert.rejects(W.publish("reports", files(4)), (e) => e.code === "upload.refused");
});

test("a vault pointer is a signed hint to the newest head record; the reader still checks the chain", async () => {
  const { vaultPointerValue, signedBytes, checkPointer, bytesHex } = await import("../kappa-pointer.mjs");
  const w = world(), a = await createAgentAccount(kernels, Prism), r = await w.make(a).publish("data", files(1));
  const k = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const key = bytesHex(new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey))), v = vaultPointerValue(r.record);
  const sig = bytesHex(new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, k.privateKey, signedBytes(1, v))));
  const p = await checkPointer({ key, seq: 1, value: new TextDecoder().decode(v), sig });
  assert.equal(p.record, r.record);
  assert.equal((await checkVault(Prism, [p.record], w.s.get)).current.head.version, r.head.version);
  await assert.rejects(checkPointer({ key, seq: 2, value: new TextDecoder().decode(v), sig }), (e) => e.code === "pointer.signature");
});

test("a private record follows its owner: saved sealed, loaded newest on another reader, unreadable to anyone else", async () => {
  const w = world(), me = await createAgentAccount(kernels, Prism), other = await createAgentAccount(kernels, Prism);
  const terms = recordVault({ Prism, session: me, vaults: w.make(me), read: w.s.get, board: w.b, name: "terms" });
  assert.equal(await terms.load(), null, "nothing saved yet");
  await terms.save({ terms: { b: 2, a: 1 }, withdrawn: [] });
  await terms.save({ terms: { a: 1, b: 3 }, withdrawn: ["x"] });
  assert.equal([...w.s.m.values()].some((b) => new TextDecoder("latin1").decode(b).includes("withdrawn")), false, "sealed on the stores");
  const again = recordVault({ Prism, session: me, vaults: w.make(me), read: w.s.get, board: w.b, name: "terms" });
  assert.deepEqual(await again.load(), { terms: { a: 1, b: 3 }, withdrawn: ["x"] }, "the newest, from the board alone");
  const theirs = recordVault({ Prism, session: other, vaults: w.make(other), read: w.s.get, board: { ...w.b, tips: () => w.b.tips(terms.vault) }, name: "terms" });
  await assert.rejects(theirs.load(), "another Prism ID cannot open the key");
});
