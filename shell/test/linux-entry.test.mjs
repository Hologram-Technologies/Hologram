// The front door's way straight into Linux (linux-entry.mjs): what is done for someone who has come in, and what a
// refusal says.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { doorPlan, entryPlan, MACHINE, manifestHere, progressWords, refusalWords, screenSize, screenWords } from "../linux-entry.mjs";

test("in the app coming in leads to Linux; in a browser, or after choosing Hologram's desktop, it does not", () => {
  assert.equal(entryPlan({ bridge: {}, later: false }), "linux");
  assert.equal(entryPlan({ bridge: undefined, later: false }), "nothing");
  assert.equal(entryPlan({ bridge: {}, later: true }), "nothing");
  assert.equal(MACHINE, "desktop");
});

test("a refusal is one plain sentence, with the app's reason when it gives one", () => {
  assert.equal(refusalWords({ code: "machine.busy" }), "Linux is still starting or going to sleep. Try again in a moment.");
  assert.equal(refusalWords({ code: "machine.grant" }), "This window may not use the Linux machine.");
  assert.equal(refusalWords({ code: "machine.failed", message: "Windows Hypervisor Platform is off" }), "Linux could not start on this computer: Windows Hypervisor Platform is off");
  assert.equal(refusalWords(undefined), "Linux could not start on this computer.");
});

test("the image is the one the release names, whole, and none otherwise", async () => {
  assert.deepEqual(await manifestHere(async () => ({ ok: true, json: async () => ({ base: "blake3:ab", parts: {} }) })), { base: "blake3:ab", parts: {} });
  assert.equal(await manifestHere(async () => ({ ok: false })), null);
  assert.equal(await manifestHere(async () => { throw new Error("offline"); }), null);
});

test("getting the image says how far it is, in megabytes, and that it happens once", () => {
  assert.equal(progressWords({ stage: "disk", done: 120e6, total: 305e6 }), "Getting Linux, this once: 120 of 305 MB");
  assert.equal(progressWords({ stage: "boot", done: 0, total: 0 }), "Getting Linux, this once");
  assert.equal(progressWords({ stage: "import", done: 0, total: 1 }), "Getting Linux ready. This happens once.");
  assert.equal(progressWords(), "Starting Linux");
});

test("the screen asked for is every device pixel of the box, in whole eights, so it comes up and is never scaled", () => {
  assert.deepEqual(screenSize(1627, 1217, 1), [1624, 1216]);
  assert.deepEqual(screenSize(1280, 720, 2), [2560, 1440]);
  assert.deepEqual(screenSize(1280.5, 719.5, 1.5), [1920, 1072]);
  assert.deepEqual(screenSize(10, 10, 1), [320, 200]);
});

test("the door's rule is the proved model's, on every one of its 32 rows", () => {
  const table = JSON.parse(readFileSync(new URL("./door-table.json", import.meta.url), "utf8"));
  assert.equal(table.rows.length, 32);
  for (const row of table.rows) {
    const facts = { who: row.who === "in", later: row.later === "yes", bridge: row.bridge === "present", peer: row.peer === "offers", wasm: row.wasm === "ready" };
    assert.equal(doorPlan(facts), row.answer, row.request);
  }
  // A value that is not exactly true opens nothing: the model counts a fact only when it is 1.
  assert.equal(doorPlan({ who: true, bridge: "yes" }), "web");
  assert.equal(doorPlan({ who: 1, bridge: true }), "welcome");
  assert.equal(doorPlan(), "welcome");
});

test("a machine whose screen cannot be read is said so in words, never left as a black box", () => {
  assert.equal(screenWords(new Error("the screen came in a form this page cannot read")), "Linux started, but its screen could not be shown: the screen came in a form this page cannot read");
  assert.equal(screenWords(), "Linux started, but its screen could not be shown.");
});
