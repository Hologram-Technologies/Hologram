// Kernel answers kept past a session (kernel.mjs keepAnswersIn; docs/prompts/TAURI-GPUI-PROMPT.md 6.8, step 1d): an answer is
// a function of the holo's label and the request alone, so it is kept under the derivation of those two and a later
// session takes it back instead of asking the guest again.
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { ANSWER_MEMO, loadKernels } from "../kernel.mjs";
import { derive } from "../vendor/prism-code/src/journey/proof-cache.mjs";

const shell = new URL("../", import.meta.url);
const pinned = JSON.parse(await readFile(new URL("kernels/kernel.json", shell), "utf8")).onDemand.find((k) => k.name === "runtime");
const holoBytes = new Uint8Array(await readFile(new URL(pinned.holo, shell)));
// The runtime kernel opened as the one holo, as a page opens its kernels.
const open = async () => (await loadKernels({ holoBytes, pin: pinned.blake3 })).withVectors(null);
const memory = () => {
  const kept = new Map();
  let gets = 0, puts = 0;
  return { kept, counts: () => ({ gets, puts }), get: async (k) => { gets += 1; return kept.get(k) ?? null; }, put: async (k, v) => { puts += 1; kept.set(k, v); } };
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test("an answer is kept under the derivation of the holo's label and the request, and a later session takes it back", async () => {
  const memo = memory();
  const first = await open();
  first.keepAnswersIn(memo);
  assert.equal(await first.appwindow.decide("self yes"), "allow");
  assert.equal(await first.appwindow.decide("self no"), "tooManyWindows");
  await settle();
  const key = derive(ANSWER_MEMO, [pinned.blake3, "appwindow self yes"]);
  assert.equal(memo.kept.get(key), "allow", "kept under derive(holo label, request)");
  assert.equal(memo.kept.size, 2);

  // A new session over the same store: the answer is taken back, not asked of the guest. Shown by a planted answer
  // the guest would never give: what comes back is the store's.
  memo.kept.set(key, "planted");
  const again = await open();
  again.keepAnswersIn(memo);
  assert.equal(await again.appwindow.decide("self yes"), "planted", "the kept answer is used, the guest is not asked");
  // Another holo's label is another key: nothing kept for one kernel answers for another.
  assert.notEqual(derive(ANSWER_MEMO, ["blake3:" + "0".repeat(64), "appwindow self yes"]), key);
});

test("without a memo, or with one that fails, the guest answers", async () => {
  const none = await open();
  assert.equal(await none.appwindow.decide("self yes"), "allow");
  const broken = await open();
  broken.keepAnswersIn({ get: async () => { throw new Error("unreadable"); }, put: async () => { throw new Error("unwritable"); } });
  assert.equal(await broken.appwindow.decide("undeclared yes"), "undeclaredOrigin");
  broken.keepAnswersIn(null);
  assert.equal(await broken.appwindow.decide("self yes"), "allow");
});

test("admission is never kept: the store asks it of every blob it reads, so a memo read through the store must not ask it again", async () => {
  const memo = memory();
  const k = await open();
  k.keepAnswersIn(memo);
  await k.admission.decide("matches blake3 runtime none");
  await settle();
  assert.equal(memo.counts().gets, 0, "the memo was not read for admission");
  assert.equal(memo.kept.size, 0, "nor written");
});
