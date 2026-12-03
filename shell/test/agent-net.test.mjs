// The agent's network tools (agent-net.mjs; HK-27 tool, HK-83 peer): three words an agent asks. The two that would
// reach another device leave a proposal and do nothing else; only the person's accept runs the act.
import assert from "node:assert/strict";
import test from "node:test";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { withNetTools } from "../agent-net.mjs";
import { netKernel } from "../net-kernel.mjs";
import { kernels } from "./helpers.mjs";

const net = netKernel(kernels);
async function world(options = {}) {
  const live = createVfs();
  live.fs.mkdir("/workspace", { recursive: true });
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "net-tools" });
  const done = [];
  const tools = withNetTools(agentTools({ kernels, branch, store }), {
    kernels, net, devices: () => [{ device: `sha256:${"ab".repeat(32)}`, path: "direct" }, { device: `sha256:${"cd".repeat(32)}`, path: "relay" }],
    acts: { preview: async (port) => { done.push(["preview", port]); return { port }; }, share: async (name) => { done.push(["share", name]); return { name }; } }, ...options,
  });
  return { tools, done };
}
const caller = (allowed, consent = []) => ({ granted: true, live: true, signed: true, bound: true, scope: "all", allowed, consent: new Set(consent) });

test("the three tools are listed with the others, and net.devices names each device only as direct or relayed", async () => {
  const { tools } = await world();
  const names = tools.mcpList().map((t) => t.name);
  for (const name of ["net.devices", "net.preview", "net.share", "read_file"]) assert.ok(names.includes(name), name);
  const [out] = await tools.call([{ id: "1", name: "net.devices", input: {} }], caller("read"));
  assert.deepEqual(out.result.devices, [{ name: "abab", path: "direct" }, { name: "cdcd", path: "relayed" }].map((d) => ({ ...d, name: d.name + d.name.slice(0, 2) })));
});

test("an agent's net.preview and net.share do nothing but leave a proposal; the person's accept runs the act", async () => {
  const { tools, done } = await world();
  const outs = await tools.call([{ id: "p", name: "net.preview", input: { port: 5173 } }, { id: "s", name: "net.share", input: { name: "demo" } }], caller("network"));
  assert.deepEqual(outs.map((o) => o.answer), ["ask", "ask"]);
  assert.deepEqual(done, [], "nothing was shared");
  assert.deepEqual(tools.proposals.list().map((p) => [p.kind, p.port ?? p.name]), [["preview", 5173], ["share", "demo"]]);
  assert.deepEqual(await tools.proposals.accept(outs[0].result.proposal), { port: 5173 });
  assert.deepEqual(done, [["preview", 5173]]);
  tools.proposals.dismiss(outs[1].result.proposal);
  assert.deepEqual(tools.proposals.list(), []);
  await assert.rejects(tools.proposals.accept(outs[1].result.proposal), { code: "net.proposal" });
  assert.deepEqual(done, [["preview", 5173]], "a dismissed proposal is never run");
});

test("the tool word refuses a caller whose grant does not reach the network, and a port that is not one", async () => {
  const { tools, done } = await world();
  const [write] = await tools.call([{ id: "p", name: "net.preview", input: { port: 5173 } }], caller("write"));
  assert.notEqual(write.answer, "ask");
  assert.notEqual(write.answer, "ok");
  const [bad] = await tools.call([{ id: "q", name: "net.preview", input: { port: 0 } }], caller("network"));
  assert.equal(bad.answer, "refuse");
  assert.deepEqual([done, tools.proposals.list()], [[], []]);
});

test("over a local holospace an agent's proposal is refused by the peer word, and so is the person's accept", async () => {
  const { tools, done } = await world({ privacy: "local" });
  const [out] = await tools.call([{ id: "s", name: "net.share", input: {} }], caller("network"));
  assert.equal(out.answer, "refuse");
  // And with the person's Run for that call: still refused, by the same word.
  const [again] = await tools.call([{ id: "s", name: "net.share", input: {} }], caller("network", ["s"]));
  assert.equal(again.answer, "refuse");
  assert.deepEqual([done, tools.proposals.list()], [[], []]);
});

// The IDE's approval card: a tool that answers ask is called again with the person's consent for that call's id.
test("inside a turn, the person's Run for the call is the accept: the act runs once, and Skip leaves nothing done", async () => {
  const { tools, done } = await world();
  const call = { id: "c1", name: "net.share", input: { name: "demo" } };
  const [asked] = await tools.call([call], caller("network"));
  assert.equal(asked.answer, "ask");
  assert.deepEqual(done, []);
  const [ran] = await tools.call([call], caller("network", ["c1"]));
  assert.deepEqual([ran.answer, ran.result], ["ok", { name: "demo" }]);
  assert.deepEqual(done, [["share", "demo"]]);
  assert.deepEqual(tools.proposals.list(), [], "the proposal it left is gone once the person ran it");
  // Consent for one call is not consent for another.
  const [other] = await tools.call([{ id: "c2", name: "net.preview", input: { port: 8080 } }], caller("network", ["c1"]));
  assert.equal(other.answer, "ask");
  assert.deepEqual(done, [["share", "demo"]]);
});
