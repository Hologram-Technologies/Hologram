// The person's Prism ID for device sync on a page without the frame (front-session.mjs): a session signed as the frame
// signs one, checked by verifySession; signals it signs pass device sync's check; a stranger's do not; it ends.
import assert from "node:assert/strict";
import test from "node:test";
import { checkSignal, signSignal } from "../device-sync.mjs";
import { SESSION_MS, frontSession } from "../front-session.mjs";
import * as Prism from "../frame/source/identity/prism-id.mjs";
import { verifySession } from "../frame/source/frame/panels.mjs";

const ORIGIN = "https://gethologram.ai";

async function linkedPair() {
  const id = await Prism.createPrism();
  const { uri, pending } = await Prism.createLinkOffer(id, { now: Date.now() });
  const offer = Prism.parseLinkUri(uri);
  const device = await Prism.createDevice();
  const request = await Prism.requestLink(device, offer);
  const accepted = await Prism.acceptLinkRequest(id, pending, request, { now: Date.now(), confirmCode: await Prism.linkCode(offer.secret, device.record) });
  return [accepted.session, await Prism.completeLink(device, offer, accepted.response)];
}
/** A relay in memory: topic -> listeners. */
function memoryBus() {
  const topics = new Map();
  return {
    subscribe(topic, fn) { if (!topics.has(topic)) topics.set(topic, new Set()); topics.get(topic).add(fn); return () => topics.get(topic).delete(fn); },
    async publish(topic, bytes) { for (const fn of topics.get(topic) ?? []) fn(bytes); },
  };
}
const hello = (from) => ({ type: "hello", from, to: "*", session: "a".repeat(32), at: Date.now() });
const [phone, computer] = await linkedPair();

test("a front page's session is the device's own, checked as the frame's is, and lasts an hour", async () => {
  const s = await frontSession({ origin: ORIGIN, held: phone, Prism });
  const me = s.identity.account();
  assert.deepEqual([me.id, me.key], [phone.prism, phone.device.id]);
  assert.ok(s.expires - Date.now() <= SESSION_MS && s.expires - Date.now() > SESSION_MS - 5000);
  const signed = await signSignal(s.identity, hello(phone.device.id));
  const checked = await checkSignal(signed, { verify: verifySession, account: phone.prism, origin: ORIGIN });
  assert.equal(checked.from, phone.device.id);
});

test("signals checked by another device of the id pass; a stranger's, or one naming another device, do not", async () => {
  const mine = await frontSession({ origin: ORIGIN, held: computer, Prism });
  const ok = await checkSignal(await signSignal(mine.identity, hello(computer.device.id)), { verify: verifySession, account: phone.prism, origin: ORIGIN });
  assert.equal(ok.from, computer.device.id);
  // Signed with the computer's own session, but saying it is the phone: refused.
  await assert.rejects(checkSignal(await signSignal(mine.identity, hello(phone.device.id)), { verify: verifySession, account: phone.prism, origin: ORIGIN }), { code: "signal.device" });
  const stranger = await frontSession({ origin: ORIGIN, held: await Prism.createPrism(), Prism });
  await assert.rejects(checkSignal(await signSignal(stranger.identity, hello(stranger.identity.account().key)), { verify: verifySession, account: phone.prism, origin: ORIGIN }), { code: "signal.identity" });
  // A session for another site is not this one's.
  const elsewhere = await frontSession({ origin: "https://example.com", held: phone, Prism });
  await assert.rejects(checkSignal(await signSignal(elsewhere.identity, hello(phone.device.id)), { verify: verifySession, account: phone.prism, origin: ORIGIN }), { code: "signal.app" });
});

test("the id's app channel: what one device seals, another of the id opens; a stranger hears nothing", async () => {
  const bus = memoryBus();
  const heard = [];
  const one = await (await frontSession({ origin: ORIGIN, held: phone, Prism, bus })).channel(() => {});
  await (await frontSession({ origin: ORIGIN, held: computer, Prism, bus })).channel((value) => heard.push(value));
  const strange = [];
  await (await frontSession({ origin: ORIGIN, held: await Prism.createPrism(), Prism, bus })).channel((value) => strange.push(value));
  await one.send({ hello: "from the phone" });
  await new Promise((done) => setTimeout(done, 50));
  assert.deepEqual(heard, [{ hello: "from the phone" }]);
  assert.deepEqual(strange, []);
});

test("an ended session signs nothing and names no account; with no Prism ID here there is none", async () => {
  const s = await frontSession({ origin: ORIGIN, held: phone, Prism, lasts: 1 });
  await new Promise((done) => setTimeout(done, 5));
  assert.equal(s.identity.account(), null);
  await assert.rejects(s.identity.sign(new Uint8Array(1)), { code: "front.expired" });
  await assert.rejects(frontSession({ origin: ORIGIN, held: {}, Prism }), { code: "front.identity" });
});
