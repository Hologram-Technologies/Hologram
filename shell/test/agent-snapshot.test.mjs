// The Preview's snapshot (agent-lexlean.mjs editorSnapshot, latestOnly): one module's, the latest edit's only, and
// never queued in front of a job that waits in the toolchain's one-at-a-time host.
import assert from "node:assert/strict";
import test from "node:test";
import { editorSnapshot, latestOnly } from "../agent-lexlean.mjs";

const tick = () => new Promise((done) => setImmediate(done));

test("the snapshot asked is of the one module, by its path inside the model folder; the whole project where that is not known", async () => {
  const asked = [];
  const lexlean = async (o) => { asked.push(o); return { code: 0, stdout: JSON.stringify({ ok: 1 }), stderr: "", model: "app" }; };
  const projectOf = async () => "mine";
  const one = editorSnapshot({ lexlean, projectOf, modelOf: async () => "app" });
  assert.deepEqual(await one({ path: "mine/app/src/Home.lex.tex", text: "x" }), { ok: 1 });
  assert.deepEqual(asked[0].args, ["snapshot", "src/Home.lex.tex"]);
  assert.equal(asked[0].overlay[0][0], "app/src/Home.lex.tex");
  await one({ path: "mine/elsewhere/Home.lex.tex" });
  assert.deepEqual(asked[1].args, ["snapshot", "--all"], "a module outside the model folder: the whole project");
  await editorSnapshot({ lexlean, projectOf })({ path: "mine/app/src/Home.lex.tex" });
  assert.deepEqual(asked[2].args, ["snapshot", "--all"], "no model folder told: the whole project, as before");
  await editorSnapshot({ lexlean, projectOf, modelOf: async () => "" })({ path: "mine/src/Home.lex.tex" });
  assert.deepEqual(asked[3].args, ["snapshot", "src/Home.lex.tex"], "a model at the project's root");
  assert.equal(await editorSnapshot({ lexlean: async () => ({ code: 2, stdout: "" }), projectOf, modelOf: async () => "app" })({ path: "mine/app/src/Home.lex.tex" }), null, "a refusal keeps the last drawing");
});

test("of many edits only the latest is asked, and none while a job waits", async () => {
  let busy = true, release = null;
  const settled = () => new Promise((done) => { release = () => { busy = false; done(); }; });
  const ran = [];
  const ask = latestOnly(async (request) => { ran.push(request); return `drawn ${request}`; }, { busy: () => busy, settled });
  const answers = [ask(1), ask(2), ask(3)];
  await tick();
  assert.deepEqual(ran, [], "a verb runs: nothing is queued in front of it");
  release();
  assert.deepEqual(await Promise.all(answers), [undefined, undefined, "drawn 3"]);
  assert.deepEqual(ran, [3], "one snapshot, of the last edit");
  // An edit made while this one's own snapshot runs waits for it, and then is asked once.
  let finish = null;
  const slow = latestOnly((request) => new Promise((done) => { ran.push(request); finish = () => done(request); }));
  const a = slow("a"); await tick();
  const b = slow("b"), c = slow("c"); await tick();
  assert.deepEqual(ran.slice(1), ["a"]);
  finish(); await tick(); finish();
  assert.deepEqual(await Promise.all([a, b, c]), ["a", undefined, "c"]);
  // A failure is its own request's, and the next still runs.
  const failing = latestOnly(async (r) => { if (r === "bad") throw new Error("no"); return r; });
  await assert.rejects(failing("bad"), /no/);
  assert.equal(await failing("good"), "good");
});

test("the toolchain's host says when a job runs or waits", async () => {
  const { workerHost } = await import("../toolchain.mjs");
  const host = workerHost({ entry: new URL("./no-such-worker.mjs", import.meta.url), keep: false });
  assert.equal(host.waiting, 0);
  await host.settled();
});
