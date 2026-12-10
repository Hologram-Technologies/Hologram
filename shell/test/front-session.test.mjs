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

test("the session is good for device sync only: a share, a grant and a settle checked under it are refused", async () => {
  const s = await frontSession({ origin: ORIGIN, held: phone, Prism });
  const { delegation } = await s.identity.sign(new Uint8Array(1));
  assert.equal(delegation.envelope.body.payload.scope, "device-sync");
  // What sharing a project, the agent inbox's grants and settling ask: the session, with no scope or their own.
  for (const scope of [undefined, "share", "grant", "settle", "payment"]) {
    await assert.rejects(verifySession(delegation, { fresh: 0, ...(scope ? { scope } : {}) }), { code: "scope" }, `refused for ${scope ?? "no scope"}`);
  }
  assert.equal((await verifySession(delegation, { fresh: 0, scope: "device-sync" })).account, phone.prism);
  // The frame's own session, unscoped, is good everywhere as before, device sync included.
  const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const sessionKey = Buffer.from(await crypto.subtle.exportKey("raw", keys.publicKey)).toString("base64url");
  const envelope = await Prism.signAction(phone, "prism/session/1", { sessionKey, expires: Date.now() + 60000 }, { now: Date.now(), audience: ORIGIN });
  const frames = { app: ORIGIN, envelope, records: [...phone.log.values()] };
  assert.equal((await verifySession(frames, { fresh: 0 })).account, phone.prism);
  assert.equal((await verifySession(frames, { fresh: 0, scope: "device-sync" })).account, phone.prism);
  // A scope that is not a name is refused too.
  const odd = await Prism.signAction(phone, "prism/session/1", { sessionKey, expires: Date.now() + 60000, scope: ["device-sync"] }, { now: Date.now(), audience: ORIGIN });
  await assert.rejects(verifySession({ app: ORIGIN, envelope: odd, records: [...phone.log.values()] }, { fresh: 0, scope: "device-sync" }), { code: "scope" });
});

test("a page hidden for a while drops its session for good, and a hidden page makes none", async () => {
  const page = new EventTarget();
  page.visibilityState = "visible";
  const s = await frontSession({ origin: ORIGIN, held: phone, Prism, page, hidden: 30 });
  page.visibilityState = "hidden"; page.dispatchEvent(new Event("visibilitychange"));
  page.visibilityState = "visible"; page.dispatchEvent(new Event("visibilitychange"));
  await new Promise((done) => setTimeout(done, 60));
  assert.ok(s.identity.account(), "seen again in time: kept");
  page.visibilityState = "hidden"; page.dispatchEvent(new Event("visibilitychange"));
  await new Promise((done) => setTimeout(done, 60));
  assert.equal(s.dropped, true);
  assert.equal(s.identity.account(), null);
  await assert.rejects(s.identity.sign(new Uint8Array(1)), { code: "front.expired" });
  await assert.rejects(frontSession({ origin: ORIGIN, held: phone, Prism, page }), { code: "front.hidden" });
});
