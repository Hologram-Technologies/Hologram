import { test } from "node:test";
import assert from "node:assert/strict";
import { bridgeLink, keptPairings } from "../agent-bridge.mjs";
import { ruleId } from "../agent-always.mjs";

test("a pairing is kept on the device across pages by its fingerprint, and Disconnect drops it with its rules", async () => {
  const box = new Map();
  const storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)) };
  const one = keptPairings(storage);
  const rule = { tool: "machine.run", id: "ubuntu", cwd: "/model/foundation/home/holo", command: "ls" };
  await one.set("fp1", { fp: "fp1", allowed: "network", controls: true, unasked: false, live: true, rules: [{ tool: "machine.run", prefix: "echo" }, rule] });
  // A reload: a new store over the same storage has it.
  const two = keptPairings(storage);
  const link = bridgeLink({ kernels: {}, tools: () => ({}), pairings: two });
  assert.deepEqual(link.pairings()[0].rules, [rule], "a rule of the earlier form is dropped");
  assert.equal(await link.unrule("fp1", "machine.run echo"), false);
  assert.equal(await link.unrule("fp1", ruleId(rule)), true);
  assert.deepEqual(link.pairings()[0].rules, []);
  assert.equal(two.list().length, 1);
  assert.equal(two.forget("fp1"), true);
  assert.equal(await keptPairings(storage).get("fp1"), undefined);
  // With no storage, it is kept for the page only.
  const none = keptPairings(null);
  await none.set("fp2", { fp: "fp2" });
  assert.equal((await none.get("fp2")).fp, "fp2");
});

test("a remembered pairing is dialled again on its own, with backoff, and never with a card; close() ends it", async () => {
  const { bridgeLink } = await import("../agent-bridge.mjs");
  const box = new Map();
  const storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)) };
  const dials = [];
  const sockets = [];
  const socket = (url) => {
    const t = new EventTarget();
    t.send = () => {};
    t.close = () => t.dispatchEvent(new Event("close"));
    dials.push(url);
    sockets.push(t);
    // The first dial finds nothing on the port; the second opens.
    queueMicrotask(() => t.dispatchEvent(new Event(dials.length === 1 ? "error" : "open")));
    return t;
  };
  const none = bridgeLink({ kernels: {}, tools: () => ({}), socket, pairings: keptPairings(storage) });
  assert.equal(none.keep(7358), false, "nothing remembered: nothing dialled");
  assert.equal(dials.length, 0);
  const kept = keptPairings(storage);
  await kept.set("fp1", { fp: "fp1", allowed: "network", live: true });
  const link = bridgeLink({ kernels: {}, tools: () => ({}), socket, pairings: kept });
  assert.equal(link.keep(7358), true);
  await new Promise((r) => setTimeout(r, 1300));
  assert.deepEqual(dials, ["ws://127.0.0.1:7358", "ws://127.0.0.1:7358"], "dialled again after the first found nothing");
  link.close();
  await new Promise((r) => setTimeout(r, 2200));
  assert.equal(dials.length, 2, "close() ends the dialling");
});

test("keep waits for a project: with none open yet it dials once one is", async () => {
  const { bridgeLink } = await import("../agent-bridge.mjs");
  const box = new Map();
  const storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)) };
  const kept = keptPairings(storage);
  await kept.set("fp1", { fp: "fp1", allowed: "network", live: true });
  const dials = [];
  const socket = (url) => { const t = new EventTarget(); t.send = () => {}; t.close = () => {}; dials.push(url); queueMicrotask(() => t.dispatchEvent(new Event("open"))); return t; };
  let open = null;
  const link = bridgeLink({ kernels: {}, tools: () => open, socket, pairings: kept });
  assert.equal(link.keep(7358), true);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(dials.length, 0, "no project: not dialled yet");
  open = {};
  await new Promise((r) => setTimeout(r, 1200));
  assert.equal(dials.length, 1, "dialled once the project opened");
  link.close();
});

test("the person's Connect takes the bridge from the keeper: no second link, no fight, and it is watched afterwards", async () => {
  const { bridgeLink } = await import("../agent-bridge.mjs");
  const box = new Map();
  const storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)) };
  const kept = keptPairings(storage);
  await kept.set("fp1", { fp: "fp1", allowed: "network", live: true });
  const sockets = [];
  const socket = (url) => { const t = new EventTarget(); t.send = () => {}; t.close = () => t.dispatchEvent(new Event("close")); sockets.push(t); queueMicrotask(() => t.dispatchEvent(new Event("open"))); return t; };
  const link = bridgeLink({ kernels: {}, tools: () => ({}), socket, pairings: kept });
  link.keep(7358);
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(sockets.length, 1);
  await link.connect(7358, { approve: async () => null });
  await new Promise((r) => setTimeout(r, 2500));
  assert.equal(sockets.length, 2, "the keeper's link gave way to the person's, and nothing dialled again");
  // The person's link ends: the keeper that now watches it dials again.
  sockets[1].close();
  await new Promise((r) => setTimeout(r, 1300));
  assert.equal(sockets.length, 3);
  link.close();
});
