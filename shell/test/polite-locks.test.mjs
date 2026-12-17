// The desktop's locks (polite-locks.mjs): never in line for the store, and the lock given back when told.
import assert from "node:assert/strict";
import test from "node:test";
import { politeLocks } from "../polite-locks.mjs";

// One lock, as the browser's Web Locks keep it: held until its callback's promise settles.
function fakeLocks() {
  let holder = null;
  return {
    get held() { return holder !== null; },
    request(name, options, callback) {
      if (holder && options.ifAvailable) return Promise.resolve(callback(null));
      if (holder) return new Promise(() => {});
      holder = name;
      return Promise.resolve(callback({ name })).finally(() => { holder = null; });
    },
  };
}

test("the desktop takes the store's lock only when it is free, gives it back, and takes it again for a download", async () => {
  const browser = fakeLocks();
  const locks = politeLocks(browser);
  let told = null;
  await Promise.race([locks.request("store", { mode: "exclusive", ifAvailable: true }, (held) => { told = held; return new Promise(() => {}); }), new Promise((r) => setTimeout(r, 10))]);
  assert.ok(told && browser.held && locks.held);
  locks.release();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(browser.held, false, "given back: the next app writes");
  assert.equal(await locks.hold(), true);
  assert.ok(browser.held);
  locks.release();
});

test("the desktop never waits in line: an app that holds the lock keeps it", async () => {
  const browser = fakeLocks();
  browser.request("store", { ifAvailable: true }, () => new Promise(() => {}));
  const locks = politeLocks(browser);
  let told = "untold";
  await locks.request("store", { mode: "exclusive", ifAvailable: true }, (held) => { told = held; });
  assert.equal(told, null);
  let waited = false;
  locks.request("store", { mode: "exclusive" }, () => { waited = true; });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(waited, false);
  assert.equal(await locks.hold(), false);
});

test("a page that only reads is told at once that the lock is not free: it takes nothing and waits for nothing", async () => {
  const { readerLocks } = await import("../polite-locks.mjs");
  let told = "nothing yet";
  await readerLocks.request("holospace-store", { mode: "exclusive", ifAvailable: true }, (held) => { told = held; });
  assert.equal(told, null);
  assert.equal(readerLocks.held, false);
  assert.equal(await readerLocks.hold(), false);
  readerLocks.release();
});
