// The storage decisions come from the built LexLean app (kappa-rules/kappa-storage.holo), not from JavaScript. Each
// answer here is the app's; a changed rule in the model changes these, and a holo that is not its own build is refused.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { refusal, holds, ask } from "../kappa-decide.mjs";
import { loadArchive } from "../vendor/prism-code/src/index.mjs";

test("upload's sign-or-refuse is the app's answer, in the order a caller can act on", async () => {
  assert.equal(await refusal({ held: 2, need: 2, asking: 1, unmet: 1 }), "sign", "enough holders sign whatever else was refused");
  assert.equal(await refusal({ held: 0, need: 2, asking: 1, unmet: 2 }), "refuse: payment");
  assert.equal(await refusal({ held: 1, need: 2, asking: 0, unmet: 1 }), "refuse: terms");
  assert.equal(await refusal({ held: 0, need: 2, asking: 0, unmet: 1 }), "refuse: unheld", "terms alone would not have been enough");
  assert.equal(await refusal({ held: 5, need: 0, asking: 0, unmet: 0 }), "refuse: unheld", "a need of zero never signs");
});

test("a store holds an object only when it takes writes, failed nothing and placed every block", async () => {
  assert.equal(await holds({ takesWrites: true, failed: 0, placed: 10, total: 10 }), true);
  assert.equal(await holds({ takesWrites: true, failed: 1, placed: 9, total: 10 }), false);
  assert.equal(await holds({ takesWrites: false, failed: 0, placed: 10, total: 10 }), false);
  assert.equal(await holds({ takesWrites: true, failed: 0, placed: 9, total: 10 }), false, "a block neither placed nor failed is not held");
  assert.equal(await ask(Uint8Array.of(0)), "refuse: malformed");
});

test("the app loads only as its own build: one changed byte is refused", async () => {
  const bytes = new Uint8Array(readFileSync(new URL("../kappa-rules/kappa-storage.holo", import.meta.url)));
  assert.equal((await loadArchive(bytes, {})).identities.verified, true);
  const bent = bytes.slice(); bent[bent.length >> 1] ^= 1;
  await assert.rejects(loadArchive(bent, {}));
});

test("which link refuses, and which head counts, are the app's answers", async () => {
  const { link, chosen, later, LINK_FACTS } = await import("../kappa-decide.mjs");
  const all = Object.fromEntries(LINK_FACTS.map((k) => [k, true]));
  assert.equal(await link(all), "ok");
  assert.equal(await link({}), "the head is not well formed");
  assert.equal(await link({ ...all, namespaceIsSigner: false, prismAllows: false }), "the bucket is not the signer's own", "another's bucket is named before the signature");
  assert.equal(await link({ ...all, logKeepsPrior: false }), "a later head's log drops records of an earlier one");
  assert.equal(await link({ ...all, prismAllows: false }), "Prism ID");
  assert.equal(await chosen({ live: 0, ends: 0 }), "none");
  assert.equal(await chosen({ live: 3, ends: 1 }), "current");
  assert.equal(await chosen({ live: 2, ends: 2 }), "fork");
  assert.equal(await later(1, 2), true); assert.equal(await later(2, 2), false);
});

test("whether a pointer is taken or kept, and a channel step and quorum, are the app's answers", async () => {
  const d = await import("../kappa-decide.mjs");
  const good = { keyOk: true, sigOk: true, sizeOk: true, formKnown: true, signed: true };
  assert.equal(await d.pointer(good), "ok");
  assert.equal(await d.pointer({ ...good, signed: false }), "pointer.signature");
  assert.equal(await d.pointer({}), "pointer.key");
  assert.equal(await d.kept({ trusted: false, haveKept: true, keptSeq: 0, seq: 9 }), "pointer.untrusted");
  assert.equal(await d.kept({ trusted: true, haveKept: true, keptSeq: 3, seq: 4 }), "keep");
  assert.equal(await d.kept({ trusted: true, haveKept: true, keptSeq: 4, seq: 4 }), "already kept");
  assert.equal(await d.kept({ trusted: true, haveKept: true, keptSeq: 5, seq: 4 }), "older than the one kept");
  const flags = { held: true, signed: true, trusted: true, hasNow: true, nowSeq: 1, topSeq: 2, same: false, descends: true };
  assert.equal(await d.step(flags), "moved");
  assert.equal(await d.step({ ...flags, descends: false }), "conflict");
  assert.equal(await d.step({ ...flags, signed: false }), "signature");
  assert.equal(await d.quorum(2, 2), true); assert.equal(await d.quorum(1, 2), false); assert.equal(await d.quorum(5, 0), false);
});

test("KN-44: whether the kept checkpoint is used, and the step a moved release meets against the last whole one, are the app's answers", async () => {
  const d = await import("../kappa-decide.mjs");
  assert.equal(await d.checkpoint({ named: true, matches: true }), "use");
  assert.equal(await d.checkpoint({ named: true, matches: false }), "absent");
  assert.equal(await d.checkpoint({ named: false, matches: true }), "absent");
  assert.equal(await d.floor({ step: 1, haveWhole: true, seqOk: true, wholeSeq: 2, seq: 1 }), 3, "older than the last whole one");
  assert.equal(await d.floor({ step: 1, haveWhole: true, seqOk: true, wholeSeq: 2, seq: 3 }), 1);
  assert.equal(await d.floor({ step: 1, haveWhole: true, seqOk: false, wholeSeq: 2, seq: 1 }), 1, "a record that is not a count is none");
  assert.equal(await d.floor({ step: 2, haveWhole: true, seqOk: true, wholeSeq: 2, seq: 2 }), 2);
});
