// An agent creates vaults with no person in the loop, anchored in Prism ID (kappa-agent-vault.mjs). The agent's own
// account is agent-account.mjs createAgentAccount; a person's delegate is Prism ID's own link with a scoped bind.
// Each test names what would make it fail.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ready } from "../hash.mjs";
import * as Prism from "../frame/source/identity/prism-id.mjs";
import { HEAD_ACTION, namespaceOf } from "../kappa-upload.mjs";
import { openBucket, readObject } from "../kappa-bucket.mjs";
import { createAgentAccount, ARRIVE_ACTION } from "../agent-account.mjs";
import { agentVaults, vaultHost } from "../kappa-agent-vault.mjs";
import { kernels } from "./helpers.mjs";
await ready;

const AUD = "https://holohub.io", enc = new TextEncoder();
const store = (name) => { const m = new Map(); return { m, name, kind: "s3", get: async (c) => m.get(c) ?? null, put: async (c, b) => { m.set(c, b); } }; };
function hub() { const held = store("hub"); return { held, host: vaultHost({ Prism, audience: AUD, read: held.get }) }; }
const files = (n, size = 70000) => new Map(Array.from({ length: n }, (_, i) => [`part-${i}.bin`, new Uint8Array(size).map((_, j) => (i * 31 + j) & 255)]));

test("an agent with its own Prism ID creates, updates and seals a vault with nobody's press, and anyone reads it back", async () => {
  const { held, host } = hub(), me = await createAgentAccount(kernels, Prism);
  const agent = agentVaults({ Prism, session: me, hub: host, targets: [held], audience: AUD });
  const first = await agent.publish("checkpoints", files(3));
  assert.equal(first.vault, `${namespaceOf(me.prism)}/checkpoints`); assert.equal(first.head.seq, 0);
  const second = await agent.publish("checkpoints", files(5));
  assert.equal(second.head.seq, 1); assert.equal(second.head.prev, first.head.version, "an update follows the vault's current head");
  const v = await openBucket(second.head.version, held.get);
  assert.deepEqual(await readObject(await v.lookup("part-4.bin"), held.get), files(5).get("part-4.bin"), "a reader with no key gets the bytes back");
  const sealed = await agent.publish("notes", new Map([["log.txt", enc.encode("agent-private run notes")]]), { isPrivate: true });
  assert.equal(sealed.sealed, true);
  assert.equal([...held.m.values()].some((b) => new TextDecoder("latin1").decode(b).includes("run notes")), false, "a private vault leaves no readable byte with the holder");
  const row = host.list().find((r) => r.id === first.vault);
  assert.equal(row.agent, true, "the host can tell from the signed log that no passkey signed it"); assert.equal(row.files, 5);
});

test("the host refuses what is not the signer's own, a replay, a false size and the second of two racing updates", async () => {
  const { held, host } = hub(), a = await createAgentAccount(kernels, Prism), b = await createAgentAccount(kernels, Prism);
  const A = agentVaults({ Prism, session: a, hub: host, targets: [held], audience: AUD });
  const r = await A.publish("data", files(1));
  // another agent cannot write into a's namespace: the head names a's bucket but b signs it
  const forged = { ...r.head, seq: 1, prev: r.head.version };
  const bEnv = await Prism.signAction(b, HEAD_ACTION, forged, { now: Date.now(), audience: AUD });
  assert.equal((await host.admit({ head: forged, envelope: bEnv, records: [...b.log.values()] })).admitted, false);
  // the same signed head sent again
  assert.equal((await host.admit({ head: r.head, envelope: r.envelope, records: [...a.log.values()] })).admitted, false);
  // a head whose size is not the version's own
  const lie = { ...r.head, seq: 1, prev: r.head.version, size: r.head.size + 1 };
  const lieEnv = await Prism.signAction(a, HEAD_ACTION, lie, { now: Date.now(), audience: AUD });
  assert.equal((await host.admit({ head: lie, envelope: lieEnv, records: [...a.log.values()] })).admitted, false);
  // two updates signed against the same head: exactly one is admitted
  const race = await Promise.allSettled([A.publish("data", files(2)), A.publish("data", files(3))]);
  assert.equal(race.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(race.find((x) => x.status === "rejected").reason.code, "upload.refused");
  // a log that does not resolve to the Prism ID it claims
  assert.equal((await host.admit({ head: forged, envelope: bEnv, records: [] })).admitted, false);
});

test("a person's delegate publishes into the person's namespace only within its scope, and not after it is revoked", async () => {
  const { held, host } = hub(), person = await Prism.createPrism({ deviceClass: "browser" });
  const link = async (scope) => {
    const offer = await Prism.createLinkOffer(person, { now: Date.now(), role: "delegate", scope });
    const device = await Prism.createDevice({ deviceClass: "native", protection: "software" });
    const request = await Prism.requestLink(device, offer.offer);
    const accepted = await Prism.acceptLinkRequest(person, offer.pending, request, { now: Date.now(), confirmCode: await Prism.linkCode(offer.offer.secret, request.device) });
    Object.assign(person, { log: accepted.session.log });
    return Prism.completeLink(device, offer.offer, accepted.response);
  };
  const writer = await link([HEAD_ACTION]);
  const W = agentVaults({ Prism, session: writer, hub: host, targets: [held], audience: AUD });
  const r = await W.publish("reports", files(1));
  assert.equal(r.vault.split("/")[0], namespaceOf(person.prism), "a delegate's vault is the person's");
  const reader = await link([ARRIVE_ACTION]);
  const R = agentVaults({ Prism, session: reader, hub: host, targets: [held], audience: AUD });
  await assert.rejects(R.publish("other", files(1)), (e) => e.code === "upload.refused" && /scope/.test(e.reason), "a delegate whose scope does not name vault heads is refused");
  // the person revokes the writer; the host hears the revocation with the person's next log and keeps it
  const revoked = await Prism.revokeDevice(person, writer.device.id, { rotate: false });
  Object.assign(person, { log: revoked.log ?? revoked.session?.log ?? person.log });
  const P = agentVaults({ Prism, session: person, hub: host, targets: [held], audience: AUD });
  await P.publish("mine", files(1));
  await assert.rejects(W.publish("reports", files(2)), (e) => e.code === "upload.refused", "an old log cannot hide a revocation the host has heard");
});
