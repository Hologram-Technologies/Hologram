// The run loop's boundary (docs/HOLO-BUILD-PLAN.md, step 1.11): between two turns of a real agent session, the
// person's stop ends the run with its branch as it is, and what they sent "now" reaches the model with the tools'
// results, in the very next request. The model is scripted; the session, its tools, branch and kernels are real.
import assert from "node:assert/strict";
import test from "node:test";
import { createVfs } from "../vfs.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { anthropic } from "../agent-providers.mjs";
import { createMemo } from "../agent-memo.mjs";
import { agentSession } from "../agent-session.mjs";
import { steering } from "../agent-steer.mjs";
import { kernels } from "./helpers.mjs";

const dec = new TextDecoder();
const sse = (events) => events.map((d) => `event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`).join("");
const start = { type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 0 } } };
const text = (t) => sse([start, { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: t } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 2 } }, { type: "message_stop" }]);
const call = (id, name, input) => sse([start, { type: "content_block_start", index: 0, content_block: { type: "tool_use", id, name } }, { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 2 } }, { type: "message_stop" }]);
const FIXED = "export const legal = () => true;\n";

/** A session whose model reads a file, then writes it, then says it is done; every request body is kept, as JSON. */
async function session(bodies, onRequest = () => {}) {
  const store = openStore(memoryBacking(new Map()), kernels);
  const live = createVfs();
  live.fs.mkdir("/workspace/src", { recursive: true });
  live.fs.writeFile("/workspace/src/legal.js", "export const legal = () => false;\n");
  const branch = await openBranch({ kernels, store, live, session: "steer" });
  const replies = [call("r1", "read_file", { path: "src/legal.js" }), call("w1", "write_file", { path: "src/legal.js", content: FIXED }), text("Fixed.")];
  const vault = createVault({ kernels, storage: memoryStorage(), fetch: async (url, init) => { bodies.push(JSON.parse(dec.decode(new Uint8Array(await new Response(init.body).arrayBuffer())))); await onRequest(bodies.length); return new Response(replies.shift() ?? text("done")); } });
  await vault.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test" });
  return { live, session: agentSession({ kernels, vault, store, live, branch, tools: agentTools({ kernels, branch, store }), memo: createMemo({ kernels }), session: "steer", model: { provider: anthropic, grant: { model: "m", secret: "anthropic", providerClass: "standard" } }, settings: { allowed: "write" } }) };
}
const decide = async ({ sender, run, kind }) => (sender !== "person" ? "refuse" : kind === "stop" ? "stop" : run === "idle" ? "start" : kind === "now" ? "interrupt" : "hold");

test("with no boundary given, a run is as it was", async () => {
  const bodies = [];
  const out = await (await session(bodies)).session.run("Fix legal().");
  assert.equal(out.answer, "Fixed.");
  assert.equal(bodies.length, 3);
});

test("stop ends the run between turns: the write the model would have asked for next is never made", async () => {
  const bodies = [];
  let stop = false;
  const s = await session(bodies);
  const out = await s.session.run("Fix legal().", { boundary: () => ({ stop, inject: [] }), onCalls: () => { stop = true; } });
  assert.deepEqual([out.answer, out.stopped, out.turns], [null, "person", 1]);
  assert.equal(bodies.length, 1, "no request after the stop");
  assert.deepEqual(out.calls.map((c) => c.name), ["read_file"]);
});

test("what the person sends now is in the next request to the model, after the tools' results, once", async () => {
  const bodies = [];
  let handed = ["Keep the function's name."];
  const s = await session(bodies);
  const out = await s.session.run("Fix legal().", { boundary: () => { const inject = handed; handed = []; return { stop: false, inject }; } });
  assert.equal(out.answer, "Fixed.");
  const first = bodies[0].messages.at(-1).content;
  assert.ok(JSON.stringify(first).includes("Keep the function's name."), "handed before the first turn, it joins the goal");
  const texts = (body) => body.messages.flatMap((m) => (Array.isArray(m.content) ? m.content : [])).filter((b) => b.type === "text" && b.text === "Keep the function's name.").length;
  assert.deepEqual(bodies.map(texts), [1, 1, 1], "said once, and kept in what follows");
});

test("through agent-steer.mjs: send now while the agent works lands with the first tool's result; the queued message runs after", async () => {
  const bodies = [];
  let steer = null;
  const sent = [];
  // While the model is answering the first request, the person sends one message now and queues another.
  const s = await session(bodies, async (n) => { if (n === 1) { sent.push((await steer.send({ text: "Also keep it pure.", kind: "now" })).outcome, (await steer.send({ text: "Then explain it." })).outcome); } });
  const done = [];
  steer = steering({ decide, run: (goal, { boundary }) => s.session.run(goal, { boundary }), onDone: (d) => done.push([d.text, d.result?.answer ?? null]) });
  assert.equal((await steer.send({ text: "Fix legal()." })).outcome, "start");
  await steer.idle();
  assert.deepEqual(sent, ["interrupt", "hold"]);
  const second = bodies[1].messages.at(-1).content;
  assert.equal(second[0].type, "tool_result", "the tool's result first");
  assert.deepEqual([second.at(-1).type, second.at(-1).text], ["text", "Also keep it pure."]);
  assert.deepEqual(done.map((d) => d[0]), ["Fix legal().", "Then explain it."]);
  assert.ok(JSON.stringify(bodies.at(-1).messages[0].content).includes("Then explain it."));
  assert.equal(bodies.at(-1).messages.length, 1, "a run of its own");
});
