// Guardians and details in account.mjs, end to end: two people's devices, each with its own Prism ID store, meet over
// Prism ID's in-memory relay. Node has no IndexedDB, so each device gets a small in-memory one, chosen per call by
// AsyncLocalStorage, so two devices' steps can run side by side.
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import test from "node:test";

const device = new AsyncLocalStorage();
// The few IndexedDB calls account.mjs makes: open, one store, get, put, delete, and the transaction's completion.
globalThis.indexedDB = {
  open() {
    const db = device.getStore();
    const opened = { result: null, onupgradeneeded: null, onsuccess: null, onerror: null };
    opened.result = {
      close() {},
      transaction() {
        const tx = { oncomplete: null, onerror: null, error: null };
        // A key in db.unreadable fails to read, as a browser's store can: the transaction ends in an error.
        tx.objectStore = () => ({
          get: (key) => { if (db.unreadable?.has(key)) tx.error = new Error(`could not read ${key}`); return { result: tx.error ? undefined : db.get(key) }; },
          put: (value, key) => { db.set(key, structuredClone(value)); return { result: key }; },
          delete: (key) => { db.delete(key); return { result: undefined }; },
        });
        queueMicrotask(() => (tx.error ? tx.onerror?.() : tx.oncomplete?.()));
        return tx;
      },
    };
    queueMicrotask(() => opened.onsuccess?.());
    return opened;
  },
};
const on = (db, work) => device.run(db, work);

const Prism = await import("../frame/source/identity/prism-id.mjs");
const account = await import("../account.mjs");

/** A device of a new Prism ID, kept in `db` as account.mjs keeps it, with its recovery kit waiting to be saved. */
async function newId(db) {
  const made = await Prism.createRecovery(await Prism.createPrism({ deviceClass: "browser", protection: "software" }), { threshold: 1, guardians: [{ paper: true }] });
  db.set("self", made.session);
  db.set("kit", { kind: "prism/recovery-kit/1", prism: made.session.prism, share: made.shares[0], records: [...made.session.log.values()] });
  return made.session;
}

test("a guardian keeps a share, the new kit alone recovers nothing, and the two together bring the id back", async () => {
  const bus = Prism.createMemoryBus();
  const network = { Prism, bus };
  const a = new Map();
  const b = new Map();
  const mine = await newId(a);
  await newId(b);

  // B offers to guard; A takes B's link.
  let link = null;
  const offered = new Promise((done) => { link = done; });
  const guarding = on(b, () => account.beGuardian({ network, onLink: link }));
  const guardianLink = await offered;
  assert.match(guardianLink, /^prism-guardian:[\w-]{43}$/);
  await on(a, () => account.addGuardian(guardianLink, { network }));
  await guarding;

  assert.deepEqual(await on(a, () => account.guardianState()), { guarded: true, guarding: 0 });
  assert.deepEqual(await on(b, () => account.guardianState()), { guarded: false, guarding: 1 });
  const kit = a.get("kit");
  assert.equal(kit.prism, mine.prism);
  assert.equal(kit.share.threshold, 2, "the new kit needs the guardian too");
  assert.equal(kit.share.guardian, "paper");

  // A loses every device. A's new device asks for help, as restore() does.
  const fresh = await Prism.createDevice({ deviceClass: "browser", protection: "software" });
  await assert.rejects(Prism.recoverPrism({ prism: kit.prism, records: kit.records, shares: [kit.share], device: fresh }), "the kit alone recovers nothing");
  const secret = account.b64u(crypto.getRandomValues(new Uint8Array(32)));
  const topic = await Prism.rendezvousTopic(secret);
  const released = new Promise((done) => bus.subscribe(topic, (bytes) => {
    const message = JSON.parse(new TextDecoder().decode(bytes));
    if (message.kind === "prism/guardian-release/1") done(message.share);
  }));
  await bus.publish(topic, new TextEncoder().encode(JSON.stringify({ kind: "prism/guardian-help/1", prism: kit.prism, recovery: kit.share.recovery, device: fresh.record })));

  // B finds the request; the code matches the one A's new device would show; B releases, once.
  const request = await on(b, () => account.findHelpRequest(`prism-help:${secret}`, { network }));
  assert.equal(request.code, await Prism.recoveryCode(kit.prism, fresh.record));
  await on(b, () => request.release());
  assert.deepEqual(await on(b, () => account.guardianState()), { guarded: false, guarding: 0 }, "a released share leaves the guardian's device");
  await assert.rejects(on(b, () => account.findHelpRequest(`prism-help:${secret}`, { network })), (error) => error.code === "account.share");

  const recovered = await Prism.recoverPrism({ prism: kit.prism, records: kit.records, shares: [kit.share, await released], device: fresh });
  assert.equal(recovered.session.prism, mine.prism);
});

test("a link that isn't a guardian's or a helper's is refused before anything is sent", async () => {
  const network = { Prism, bus: Prism.createMemoryBus() };
  await assert.rejects(account.addGuardian("prism-help:abc", { network }), (error) => error.code === "account.link");
  await assert.rejects(account.findHelpRequest("https://example.com", { network }), (error) => error.code === "account.link");
});

test("a kit that already has a guardian cannot take another without them", async () => {
  const network = { Prism, bus: Prism.createMemoryBus() };
  const a = new Map();
  await newId(a);
  a.set("kit", { ...a.get("kit"), share: { ...a.get("kit").share, threshold: 2 } });
  await assert.rejects(on(a, () => account.addGuardian(`prism-guardian:${"x".repeat(43)}`, { network })), (error) => error.code === "account.kit");
});

test("your details are kept sealed to the id, and a field cleared is gone", async () => {
  const network = { Prism, bus: Prism.createMemoryBus() };
  const a = new Map();
  await newId(a);
  // Details long enough that sealed bytes cannot spell them by chance (a 3-letter name did, about 1 run in 170).
  const name = "Ada Lovelace of the Analytical Engine", email = "ada.lovelace.analytical@example.com";
  await on(a, () => account.saveDetails({ name, email, unknown: "dropped" }, { network }));
  assert.deepEqual(await on(a, () => account.details({ network })), { name, email });
  const stored = JSON.stringify(a.get("details"));
  assert.ok(!stored.includes(name) && !stored.includes(email), "the stored record is sealed, not plain");
  await on(a, () => account.saveDetails({ email: "" }, { network }));
  assert.deepEqual(await on(a, () => account.details({ network })), { name });
});

test("a Prism ID this browser cannot read is refused, and the one kept still stands", async () => {
  const network = { Prism, bus: Prism.createMemoryBus() };
  const a = new Map();
  const mine = await newId(a);
  const kept = structuredClone(a.get("self"));
  a.unreadable = new Set(["self"]);
  for (let i = 0; i < 3; i += 1) await assert.rejects(on(a, () => account.details({ network })), (error) => error.code === "account.unreadable");
  assert.deepEqual(a.get("self"), kept, "nothing was saved over it");
  a.unreadable.clear();
  assert.deepEqual(await on(a, () => account.details({ network })), {});
  assert.equal(a.get("self").prism, mine.prism);
  // A browser that keeps nothing yet answers as before: no ID here, which is not a failed read.
  await assert.rejects(on(new Map(), () => account.details({ network })), (error) => error.code === "account.none");
});

test("details this browser cannot read are refused, not saved over", async () => {
  const network = { Prism, bus: Prism.createMemoryBus() };
  const a = new Map();
  await newId(a);
  const name = "Grace Brewster Murray Hopper of the Harvard Mark I", email = "grace.hopper.mark.one@example.com";
  await on(a, () => account.saveDetails({ name, email }, { network }));
  const kept = structuredClone(a.get("details"));
  a.unreadable = new Set(["details"]);
  await assert.rejects(on(a, () => account.details({ network })));
  await assert.rejects(on(a, () => account.saveDetails({ name: "", email: "" }, { network })));
  assert.deepEqual(a.get("details"), kept, "the record kept is the same bytes");
  a.unreadable.clear();
  assert.deepEqual(await on(a, () => account.details({ network })), { name, email });
  // With no details kept yet, the screen still starts empty.
  const b = new Map();
  await newId(b);
  assert.deepEqual(await on(b, () => account.details({ network })), {});
});
