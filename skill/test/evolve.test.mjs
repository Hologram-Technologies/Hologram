// The unified-vision slice, end to end against the built skill kernel (skill/web/evolve.mjs over the real holo).
// Run: node --test skill/test/evolve.test.mjs  (after prism-code build in skill/, which writes the holo).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as E from "../web/evolve.mjs";

const HOLO = fileURLToPath(new URL(process.env.EVOLVE_HOLO ?? "../app/.prism/build/holospace-skill-kernel.holo", import.meta.url));
const TABLE = [5, 1, 2, 3, 4, 5, 2, 1, 30, 2, 31, 32];
const OPEN21 = { words: [10, 21], calls: [1, 1, 21] }, OPEN22 = { words: [10, 22], calls: [1, 1, 22] };
const RULES = (min) => (rt) => `${rt.state.slice(0, 8).join(" ")} ${min} 0 0 0 0`;
const SKILL = (rt, skill) => `${rt.state.slice(0, 8).join(" ")} ${rt.state[8]} ${TABLE.join(" ")} ${skill}`;

async function start() {
  const store = E.memoryStore();
  const root = E.putHolo(store, readFileSync(HOLO));
  const cid0 = E.genesis(store, root, 2);
  return { store, root, cid0, keys: await E.makeKeys(), rt: await E.openModel(store, cid0) };
}

test("R1: the model is opened by its κ alone, and a tampered model, checker or pin is refused", async () => {
  const { store, root, cid0, rt } = await start();
  assert.equal(rt.cid, cid0);
  assert.equal(rt.checkerCid, root);
  assert.ok(rt.vectors > 0);
  const bad = E.memoryStore(store.held);
  const block = new Uint8Array(store.held.get(cid0)); block[block.length - 2] ^= 1;
  bad.held.set(cid0, block);
  await assert.rejects(E.openModel(bad, cid0), { code: "blocks.kappa" });
  const badHolo = E.memoryStore(store.held);
  const first = new Uint8Array(store.held.get(root)); first[first.length - 9] ^= 1;
  badHolo.held.set(root, first);
  await assert.rejects(E.openModel(badHolo, cid0), { code: "blocks.kappa" });
  const elsewhere = store.putValue({ model: E.MODEL, state: `${Array(8).fill(7).join(" ")} 2 0 0`, parent: E.ZERO });
  await assert.rejects(E.openModel(store, elsewhere), { code: "blocks.missing" });
});

test("rule 8 end to end: learn, exam, sign, run with no model, rule steps, live view, undo", async () => {
  const { store, keys, rt: first } = await start();
  let rt = first;
  // Q finishes two tasks with a model; the person confirms each, and only then is it recorded into the exam.
  // Planted: Q writes a task into the exam itself (owning the ruler). Refused; the κ stays.
  const qRecord = await E.recordTask(store, keys, rt, await E.sign(store, keys.q, E.ROLE.q, rt.cid, 10, E.taskRecord(OPEN21)));
  assert.equal(qRecord.message, "refused: Q never signs a rule step");
  assert.equal(qRecord.cid, rt.cid);
  for (const t of [OPEN21, OPEN22]) rt = await E.openModel(store, (await E.recordTask(store, keys, rt, await E.sign(store, keys.person, E.ROLE.person, rt.cid, 10, E.taskRecord(t)))).cid);
  assert.match(await E.view(rt), /recorded runs in the exam: 2/);
  // Q learns one skill from them: open <note>.
  const skill = await E.learn(rt, OPEN21, OPEN22, TABLE);
  assert.equal(skill, "2 0 10 1 0 1 1 1 1 0");
  // Planted: a skill that answers a recorded run differently fails the exam; the model's κ does not move.
  const wrong = await E.apply(store, keys, rt, await E.sign(store, keys.q, E.ROLE.q, rt.cid, 7, SKILL(rt, "2 0 10 1 0 1 1 1 0 21")));
  assert.equal(wrong.message, "refused: the skill fails the exam of recorded runs");
  assert.equal(wrong.cid, rt.cid);
  // Planted: a tool outside the pinned checker's table.
  const tool9 = await E.apply(store, keys, rt, await E.sign(store, keys.q, E.ROLE.q, rt.cid, 7, SKILL(rt, "2 0 10 1 0 1 9 1 1 0")));
  assert.equal(tool9.message, "refused: the pinned checker does not admit the skill");
  // Planted: Q's key claiming to be the person.
  const forged = await E.apply(store, keys, rt, await E.sign(store, keys.q, E.ROLE.person, rt.cid, 7, RULES(1)(rt)));
  assert.equal(forged.message, "refused: the step is not signed");
  // Q proposes the learned skill: the pinned checker admits it and it passes the exam.
  const before = rt.cid;
  const added = await E.apply(store, keys, rt, await E.sign(store, keys.q, E.ROLE.q, rt.cid, 7, SKILL(rt, skill)));
  assert.equal(added.message, "accepted");
  rt = await E.openModel(store, added.cid);
  assert.match(await E.view(rt), /admitted skills: 1/);
  // Planted: a step that extends an older κ.
  const stale = await E.apply(store, keys, rt, await E.sign(store, keys.q, E.ROLE.q, before, 7, SKILL(rt, skill)));
  assert.equal(stale.message, "refused: the step does not chain from the running model");
  // The skill runs with no model: no network at all during the run.
  const fetchBefore = globalThis.fetch; let calls = 0;
  globalThis.fetch = () => { calls += 1; throw new Error("no network"); };
  const ran = await E.run(store, keys, rt, await E.sign(store, keys.verifier, E.ROLE.verifier, rt.cid, 8, E.runPayload(0, [10, 23])));
  globalThis.fetch = fetchBefore;
  assert.deepEqual(ran.outcome, [3, 1, 1, 23]);
  assert.equal(calls, 0);
  assert.notEqual(ran.cid, rt.cid);
  // Recording never changes an outcome: the same run against another log of records gives the same calls.
  const other = await E.openModel(store, ran.cid);
  assert.deepEqual((await E.run(store, keys, other, await E.sign(store, keys.verifier, E.ROLE.verifier, other.cid, 8, E.runPayload(0, [10, 23])))).outcome, ran.outcome);
  // Planted: Q records its own run. Same outcome, and the exam is left as it was.
  const qRun = await E.run(store, keys, rt, await E.sign(store, keys.q, E.ROLE.q, rt.cid, 8, E.runPayload(0, [10, 23])));
  assert.deepEqual(qRun.outcome, ran.outcome);
  assert.equal(qRun.cid, rt.cid);
  // Planted: Q signs a rule step (a stricter exam). Refused; the κ stays.
  const qRule = await E.apply(store, keys, rt, await E.sign(store, keys.q, E.ROLE.q, rt.cid, 7, RULES(3)(rt)));
  assert.equal(qRule.message, "refused: Q never signs a rule step");
  assert.equal(qRule.cid, rt.cid);
  // Q's "skill step" that moves the checker is a rule step too.
  const moved = await E.apply(store, keys, rt, await E.sign(store, keys.q, E.ROLE.q, rt.cid, 7, `${Array(8).fill(9).join(" ")} 2 ${TABLE.join(" ")} ${skill}`));
  assert.equal(moved.message, "refused: Q never signs a rule step");
  // The person signs it: accepted, and what the page shows follows from the new model.
  const pRule = await E.apply(store, keys, rt, await E.sign(store, keys.person, E.ROLE.person, rt.cid, 7, RULES(3)(rt)));
  assert.equal(pRule.message, "accepted");
  const stricter = await E.openModel(store, pRule.cid);
  assert.match(await E.view(stricter), /at least 3 of them fitting/);
  // Q cannot undo the rule step; the person can, and the model is exactly the one before (same κ).
  const qUndo = await E.undo(store, keys, stricter, await E.sign(store, keys.q, E.ROLE.q, stricter.cid, 9, ""));
  assert.equal(qUndo.message, "refused: Q never signs a rule step");
  const pUndo = await E.undo(store, keys, stricter, await E.sign(store, keys.person, E.ROLE.person, stricter.cid, 9, ""));
  assert.equal(pUndo.message, "accepted");
  assert.equal(pUndo.cid, rt.cid);
  // Q may undo its own skill step.
  const skillUndo = await E.undo(store, keys, rt, await E.sign(store, keys.q, E.ROLE.q, rt.cid, 9, ""));
  assert.equal(skillUndo.message, "accepted");
  assert.equal(skillUndo.cid, before);
});

test("autonomous: no person signs anything; the verifier records, Q learns, the checker decides, rules only tighten", async () => {
  const { store, keys, rt: first } = await start();
  const OPEN23 = { words: [10, 23], calls: [1, 1, 23] };
  const one = await E.cycle(store, keys, first, OPEN21, TABLE);
  assert.deepEqual([one.recorded, one.proposed, one.tightened], ["accepted", "refused: the pinned checker does not admit the skill", "refused: the recorded runs allow no tighter exam"]);
  const two = await E.cycle(store, keys, await E.openModel(store, one.cid), OPEN22, TABLE);
  assert.deepEqual([two.recorded, two.proposed, two.tightened], ["accepted", "accepted", "refused: the recorded runs allow no tighter exam"]);
  let rt = await E.openModel(store, two.cid);
  assert.match(await E.view(rt), /admitted skills: 1/);
  // A third task of the same shape: recorded, the skill it would make is already held, and the model's own rule
  // tightens the exam to the three runs the skill fits. No person, no button.
  const three = await E.cycle(store, keys, rt, OPEN23, TABLE);
  assert.deepEqual([three.recorded, three.proposed, three.tightened], ["accepted", "refused: the pinned checker does not admit the skill", "accepted"]);
  const strict = await E.openModel(store, three.cid);
  assert.match(await E.view(strict), /at least 3 of them fitting/);
  const ran = await E.run(store, keys, strict, await E.sign(store, keys.verifier, E.ROLE.verifier, strict.cid, 8, E.runPayload(0, [10, 24])));
  assert.deepEqual(ran.outcome, [3, 1, 1, 24]);
  // Asking again changes nothing: the runs allow no tighter exam. Q may not ask at all.
  const again = await E.tighten(store, keys, strict, await E.sign(store, keys.verifier, E.ROLE.verifier, strict.cid, 12, ""));
  assert.deepEqual([again.message, again.cid], ["refused: the recorded runs allow no tighter exam", strict.cid]);
  const qTighten = await E.tighten(store, keys, strict, await E.sign(store, keys.q, E.ROLE.q, strict.cid, 12, ""));
  assert.equal(qTighten.message, "refused: Q never signs a rule step");
  const looser = await E.apply(store, keys, strict, await E.sign(store, keys.verifier, E.ROLE.verifier, strict.cid, 7, RULES(1)(strict)));
  assert.equal(looser.message, "refused: the verifier only tightens the rules");
  assert.equal(looser.cid, strict.cid);
  const moved = await E.apply(store, keys, strict, await E.sign(store, keys.verifier, E.ROLE.verifier, strict.cid, 7, `${Array(8).fill(9).join(" ")} 3 0 0 0 0`));
  assert.equal(moved.message, "refused: the verifier only tightens the rules");
  const undoTighten = await E.undo(store, keys, strict, await E.sign(store, keys.verifier, E.ROLE.verifier, strict.cid, 9, ""));
  assert.equal(undoTighten.message, "refused: the verifier only tightens the rules");
  // Planted: Q writes its own exam record.
  const qRecord = await E.recordTask(store, keys, strict, await E.sign(store, keys.q, E.ROLE.q, strict.cid, 10, E.taskRecord(OPEN21)));
  assert.equal(qRecord.message, "refused: Q never signs a rule step");
});

test("one agreed head: concurrent steps never fork the model", async () => {
  const { store, keys, rt } = await start();
  const w = E.writer(store, rt.cid);
  const task = (n) => E.taskRecord({ words: [10, 200 + n], calls: [1, 1, 200 + n] });
  // Ten records signed at once against the same model: the first is accepted, the rest no longer chain.
  const signed = await Promise.all(Array.from({ length: 10 }, (_, n) => E.sign(store, keys.verifier, E.ROLE.verifier, rt.cid, 10, task(n))));
  const raced = await Promise.all(signed.map((s) => w.step((now) => E.recordTask(store, keys, now, s))));
  assert.deepEqual(raced.map((r) => r.message), ["accepted", ...Array(9).fill("refused: the step does not chain from the running model")]);
  // Signed inside the writer, against the head each is given: all ten are kept, in one chain.
  const kept = await Promise.all(Array.from({ length: 10 }, (_, n) => w.step(async (now) => E.recordTask(store, keys, now, await E.sign(store, keys.verifier, E.ROLE.verifier, now.cid, 10, task(10 + n))))));
  assert.ok(kept.every((r) => r.message === "accepted"));
  assert.match(await E.view(await E.openModel(store, w.head())), /recorded runs in the exam: 11/);
});

test("the model holds hundreds of records, and the exam stops tightening at its ceiling", async () => {
  const { store, keys, rt } = await start();
  const w = E.writer(store, rt.cid);
  const TASK = (n) => ({ words: [10, 300 + n], calls: [1, 1, 300 + n] });
  for (let n = 0; n < 12; n++) await w.step((now) => E.cycle(store, keys, now, TASK(n), TABLE));
  const after = await E.openModel(store, w.head());
  assert.equal(after.state[8], 3);
  for (let n = 12; n < 400; n++) await w.step(async (now) => E.recordTask(store, keys, now, await E.sign(store, keys.verifier, E.ROLE.verifier, now.cid, 10, E.taskRecord(TASK(n)))));
  assert.match(await E.view(await E.openModel(store, w.head())), /recorded runs in the exam: 400/);
});
