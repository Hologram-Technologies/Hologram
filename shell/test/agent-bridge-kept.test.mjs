import { test } from "node:test";
import assert from "node:assert/strict";
import { keptPairings } from "../agent-bridge.mjs";

test("a pairing is kept on the device across pages by its fingerprint, and Disconnect drops it with its rules", async () => {
  const box = new Map();
  const storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)) };
  const one = keptPairings(storage);
  await one.set("fp1", { fp: "fp1", allowed: "network", controls: true, unasked: false, live: true, rules: [{ tool: "machine.run", prefix: "echo" }] });
  // A reload: a new store over the same storage has it.
  const two = keptPairings(storage);
  assert.deepEqual((await two.get("fp1")).rules, [{ tool: "machine.run", prefix: "echo" }]);
  assert.equal(two.list().length, 1);
  assert.equal(two.forget("fp1"), true);
  assert.equal(await keptPairings(storage).get("fp1"), undefined);
  // With no storage, it is kept for the page only.
  const none = keptPairings(null);
  await none.set("fp2", { fp: "fp2" });
  assert.equal((await none.get("fp2")).fp, "fp2");
});
