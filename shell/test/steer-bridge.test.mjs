// Queue, send now and stop through the editor's one channel (docs/HOLO-BUILD-PLAN.md, step 1.11): ide-bridge.mjs's
// answer(), with the holospace's kernels, as the panel's host reaches it. A run with `steer` answers with its own
// result when its turn has come and gone; one sent now answers { steered: true } once the run under way took it;
// ai.stop ends the run at its next step. A call without `steer` is served as it always was.
import assert from "node:assert/strict";
import test from "node:test";
import { answer } from "../ide-bridge.mjs";
import { kernels } from "./helpers.mjs";

/** An agent whose run takes three steps, each waiting on the test; it records what it was handed at each. */
function agent() {
  const log = [], gates = [];
  const ai = {
    log,
    run: async (goal, { boundary = null } = {}) => {
      const entry = { goal, injected: [], steered: boundary !== null };
      log.push(entry);
      for (let step = 0; step < 3; step += 1) {
        await new Promise((go) => gates.push(go));
        const b = boundary?.();
        if (b?.stop) return { answer: null, stopped: "person" };
        entry.injected.push(...(b?.inject ?? []));
      }
      return { answer: `done: ${goal}` };
    },
    chat: async (question) => ({ answer: `said: ${question}` }),
    go: async (n = 1) => { for (let i = 0; i < n; i += 1) { for (let w = 0; !gates.length && w < 300; w += 1) await new Promise((r) => setTimeout(r, 1)); if (!gates.length) return; gates.shift()(); await new Promise((r) => setTimeout(r, 1)); } },
  };
  return ai;
}
const ask = (ai, call, args) => answer({ kernels, walled: true, space: {}, build: {}, ai, notify: () => {} }, call, [args]);

test("queued runs answer in order, each with its own result; one sent now is handed to the run and answers steered", async () => {
  const ai = agent();
  const one = ask(ai, "ai.run", { goal: "one", steer: "queue" });
  const two = ask(ai, "ai.run", { goal: "two", steer: "queue" });
  await ai.go(1);
  const now = ask(ai, "ai.run", { goal: "use the other file", steer: "now" });
  await new Promise((r) => setTimeout(r, 60)); // the call crosses the boundary kernel before it is handed over
  await ai.go(1);
  assert.deepEqual(await now, { steered: true });
  await ai.go(4);
  assert.deepEqual([await one, await two], [{ answer: "done: one" }, { answer: "done: two" }]);
  assert.deepEqual(ai.log.map((e) => [e.goal, e.injected]), [["one", ["use the other file"]], ["two", []]]);
});

test("ai.stop ends the run at its next step; what was queued is not run until the person sends again, and then runs first", async () => {
  const ai = agent();
  const one = ask(ai, "ai.run", { goal: "one", steer: "queue" });
  const two = ask(ai, "ai.run", { goal: "two", steer: "queue" });
  let twoDone = false;
  two.then(() => { twoDone = true; });
  await ai.go(1);
  assert.deepEqual(await ask(ai, "ai.stop", {}), { outcome: "stop" });
  await ai.go(1);
  assert.deepEqual(await one, { answer: null, stopped: "person" });
  await ai.go(2);
  assert.equal(twoDone, false);
  assert.deepEqual(ai.log.map((e) => e.goal), ["one"]);
  const three = ask(ai, "ai.run", { goal: "three", steer: "queue" });
  await ai.go(6);
  assert.deepEqual([await two, await three], [{ answer: "done: two" }, { answer: "done: three" }]);
  assert.deepEqual(ai.log.map((e) => e.goal), ["one", "two", "three"]);
  assert.deepEqual(await ask(ai, "ai.stop", {}), { outcome: "stop" }, "a stop with nothing running changes nothing");
});

test("a question in Ask mode waits its turn in the same line; a run that fails rejects its own call and the next still runs", async () => {
  const ai = agent();
  const one = ask(ai, "ai.run", { goal: "one", steer: "queue" });
  const q = ask(ai, "ai.chat", { question: "why?", steer: "queue" });
  let said = null;
  q.then((x) => { said = x; });
  await ai.go(2);
  assert.equal(said, null, "not before the run ends");
  await ai.go(1);
  assert.deepEqual([await one, await q], [{ answer: "done: one" }, { answer: "said: why?" }]);
  const failing = { run: async () => { throw Object.assign(new Error("the model failed"), { code: "agent.model" }); }, chat: ai.chat };
  const bad = ask(failing, "ai.run", { goal: "x", steer: "queue" });
  const good = ask(failing, "ai.chat", { question: "still here?", steer: "queue" });
  await assert.rejects(bad, { code: "agent.model" });
  assert.deepEqual(await good, { answer: "said: still here?" });
});

test("a call without steer is served as it always was: at once, with no boundary", async () => {
  const ai = agent();
  const a = ask(ai, "ai.run", { goal: "a" });
  const b = ask(ai, "ai.run", { goal: "b" });
  await ai.go(6);
  assert.deepEqual([await a, await b], [{ answer: "done: a" }, { answer: "done: b" }]);
  assert.deepEqual(ai.log.map((e) => e.steered), [false, false]);
  assert.deepEqual(await ask(ai, "ai.chat", { question: "hi" }), { answer: "said: hi" });
});

test("the run's window is told to the editor as numbers only, on the request's own stream", async () => {
  const told = [];
  const ai = { run: async (goal, { onContext }) => { onContext({ used: 900.4, window: 1000, compacted: 1, parts: { rules: 10, files: 20, tools: 30, pinned: 4, turns: 5, results: 6, summaries: 7, total: 82, extra: "not a part" }, secret: "nothing else crosses" }); onContext({ used: -1, window: "x", parts: null }); return { answer: goal }; }, chat: async () => ({}) };
  await answer({ kernels, walled: true, space: {}, build: {}, ai, notify: (m) => told.push(m) }, "ai.run", [{ goal: "a", stream: 7 }]);
  assert.deepEqual(told, [
    { stream: 7, kind: "context", used: 900, window: 1000, compacted: 1, parts: { rules: 10, files: 20, tools: 30, pinned: 4, turns: 5, results: 6, summaries: 7, total: 82 } },
    { stream: 7, kind: "context", used: 0, window: 0, compacted: 0, parts: { rules: 0, files: 0, tools: 0, pinned: 0, turns: 0, results: 0, summaries: 0, total: 0 } },
  ]);
});

// From the security review of 2026-12-03.
test("stop while a run waits for the person's yes: the approval is answered no, the run goes on to its next step and stops, and the line is free", async () => {
  let consent = null;
  const ai = {
    run: async (goal, { ask, boundary }) => {
      if (goal === "needs a yes") { consent = await ask([{ id: "c1", name: "run_command" }]); if (boundary().stop) return { answer: null, stopped: "person" }; }
      return { answer: `done: ${goal}` };
    },
    chat: async () => ({}),
  };
  const told = [];
  const ask = (name, args) => answer({ kernels, walled: true, space: {}, build: {}, ai, notify: (m) => told.push(m) }, name, [args]);
  const waiting = ask("ai.run", { goal: "needs a yes", steer: "queue", stream: 1 });
  for (let i = 0; i < 100 && !told.some((m) => m.kind === "ask"); i += 1) await new Promise((r) => setTimeout(r, 5));
  assert.ok(told.some((m) => m.kind === "ask"), "the run is waiting on the person");
  assert.deepEqual(await ask("ai.stop", {}), { outcome: "stop" });
  assert.deepEqual(await waiting, { answer: null, stopped: "person" });
  assert.deepEqual([...consent], [], "the approval was answered no");
  assert.deepEqual(await ask("ai.run", { goal: "next", steer: "queue", stream: 2 }), { answer: "done: next" }, "the next message starts a run");
});
