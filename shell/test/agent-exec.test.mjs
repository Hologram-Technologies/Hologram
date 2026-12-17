// The terminal agent (HK-30 exec, HK-31 taint): Cursor's run modes over the holospace's terminal; a command the word
// answers ask waits for the person's Run (over the IDE channel too); after untrusted content the network needs a yes;
// only the person clears a session's taint.
import assert from "node:assert/strict";
import test from "node:test";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { kernels } from "./helpers.mjs";

async function tools(opts = {}) {
  const live = createVfs(); live.fs.mkdir("/workspace", { recursive: true });
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "ex" });
  const ran = [];
  const exec = async (line) => { ran.push(line); return { status: 0, out: `ran ${line}\n` }; };
  return { t: agentTools({ kernels, branch, store, exec, ...opts }), ran };
}
const caller = (consent = []) => ({ granted: true, live: true, signed: true, bound: true, scope: "all", allowed: "network", consent: new Set(consent) });
const cmd = (id, command) => ({ id, name: "run_command", input: { command } });

test("auto: a command that stays in the holospace runs; one that reaches the network asks; a path outside is refused", async () => {
  const { t, ran } = await tools({ runMode: "auto" });
  const out = await t.call([cmd("a", "ls src"), cmd("b", "npm install left-pad"), cmd("c", "cat ../../etc/passwd")], caller());
  assert.deepEqual(out.map((o) => o.answer), ["ok", "ask", "exec refuse"]);
  assert.deepEqual(ran, ["ls src"]);
  assert.equal((await t.call([cmd("b", "npm install left-pad")], caller(["b"])))[0].answer, "ok", "the person's Run runs it");
});

test("every part of a line is weighed: one that reaches the network, or cannot be read, asks; listed means every part is listed", async () => {
  const { t } = await tools({ runMode: "auto" });
  for (const line of ["ls && npm install x", "ls; curl https://a.example", "ls | wget x", "ls\nnpm install x", "ls & pip install x", "echo $(curl https://a.example)"]) assert.equal((await t.call([cmd("a", line)], caller()))[0].answer, "ask", JSON.stringify(line));
  assert.equal((await t.call([cmd("a", "ls && cat x")], caller()))[0].answer, "ok");
  for (const line of ['cat "/etc/passwd"', 'cat "../x"', "cat ''/etc/passwd"]) assert.equal((await t.call([cmd("a", line)], caller()))[0].answer, "exec refuse", line);
  assert.equal((await t.call([cmd("a", 'cat "a/b c"')], caller()))[0].answer, "ok");
  const list = await tools({ runMode: "allowlist", allowlist: ["ls"] });
  assert.deepEqual((await list.t.call([cmd("a", "ls && cat x"), cmd("b", "ls; ls src")], caller())).map((o) => o.answer), ["ask", "ok"]);
});

test("ask every time, and allowlist", async () => {
  const ask = await tools({ runMode: "ask" });
  assert.equal((await ask.t.call([cmd("a", "ls")], caller()))[0].answer, "ask");
  const list = await tools({ runMode: "allowlist", allowlist: ["ls", "npm"] });
  assert.deepEqual((await list.t.call([cmd("a", "ls"), cmd("b", "cat x"), cmd("c", "npm test")], caller())).map((o) => o.answer), ["ok", "ask", "ok"]);
});

test("taint: a network command taints the session; then even an allowlisted network command asks; only the person clears it", async () => {
  const { t } = await tools({ runMode: "everything" });
  assert.equal((await t.call([cmd("a", "curl https://example.com")], caller()))[0].answer, "ok");
  assert.equal(t.session.tainted, true, "what came back from the network taints the session");
  assert.equal((await t.call([cmd("b", "npm install")], caller()))[0].answer, "ask", "after untrusted content the network waits for a yes");
  assert.equal(await t.taintBy("clear", "model"), "refuse");
  assert.equal(await t.taintBy("clear", "agent"), "refuse");
  assert.equal(t.session.tainted, true);
  assert.equal(await t.taintBy("clear", "person"), "clean");
  assert.equal(t.session.tainted, false);
});

test("over the IDE channel: an ask is sent as an event and the run waits for ai.consent", async () => {
  const { answer } = await import("../ide-bridge.mjs");
  let waiting;
  const events = [];
  const ai = { run: async (goal, { ask }) => { const yes = await ask([{ id: "c1", name: "run_command" }]); return { answer: [...yes].join(",") }; } };
  const ctx = { kernels, walled: true, space: {}, build: {}, ai, notify: (v) => events.push(v) };
  const running = answer(ctx, "ai.run", [{ goal: "x", stream: 7 }]);
  for (let i = 0; i < 200 && !events.length; i += 1) await new Promise((r) => setTimeout(r, 10)); // the IDE boundary's kernel opens first
  assert.deepEqual(events, [{ stream: 7, kind: "ask", calls: [{ id: "c1", name: "run_command" }] }]);
  assert.equal(await answer(ctx, "ai.consent", [{ stream: 7, ids: ["c1"] }]), true);
  assert.deepEqual(await running, { answer: "c1" });
  waiting = await answer(ctx, "ai.consent", [{ stream: 7, ids: [] }]);
  assert.equal(waiting, false, "nothing waits any more");
});

test("a toolchain verb that refuses on its error stream is answered with those words, not a bare status", async () => {
  const live = createVfs(); live.fs.mkdir("/workspace", { recursive: true });
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "verb-err" });
  const exec = async (line) => (line.includes("vectors")
    ? { status: 2, out: "", err: "prism-code: app1/app/.prism/build/app1.holo: no such file\n" }
    : { status: 1, out: '{"schema":"prism/report/1","ok":false,"diagnostics":[]}', err: "warning: the lock was re-read\n" });
  const t = agentTools({ kernels, branch, store, exec });
  const [vectors] = await t.call([{ id: "v", name: "prism.vectors", input: { holo: "app1/app/.prism/build/app1.holo" } }], caller());
  assert.equal(vectors.result.status, 2);
  assert.match(vectors.result.output, /app1\.holo: no such file/, "the refusal says why");
  const [check] = await t.call([{ id: "c", name: "prism.check", input: { dir: "app1" } }], caller());
  assert.equal(check.result.report.ok, false);
  assert.match(check.result.stderr, /the lock was re-read/, "beside a report, the error stream is given too");
});
