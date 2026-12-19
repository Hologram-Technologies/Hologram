// An outside agent on another of the person's devices (mcp-peer.mjs; HK-28 bridge with channel peer, HK-27 tool,
// HK-85 serve, HK-86 flow). The bridge's core and the tab's end are the real ones (agent-mcp.test.mjs joins them by a
// socket in memory); here the tab that holds the work and the tab beside the bridge are two ends of a link.
import assert from "node:assert/strict";
import test from "node:test";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { mcpTab } from "../agent-mcp.mjs";
import { newKeyPair } from "../mcp-frame.mjs";
import { bridgeCore } from "../mcp-bridge/bridge.mjs";
import { kappa, ready } from "../hash.mjs";
import { link } from "../link.mjs";
import { netKernel } from "../net-kernel.mjs";
import { reachMcp, shareMcp } from "../mcp-peer.mjs";
import { kernels } from "./helpers.mjs";

await ready;
const dec = new TextDecoder();
const net = netKernel(kernels);
const memory = () => { const m = new Map(); return { get: async (k) => m.get(k), set: async (k, v) => { m.set(k, v); } }; };

async function world({ channel = "peer", share = true, approve = async () => ({ allowed: "write" }) } = {}) {
  const live = createVfs();
  live.fs.mkdir("/workspace/app", { recursive: true });
  // A Prism project, the person's: an agent writes only its LexLean modules (HK-71).
  live.fs.writeFile("/workspace/app/prism.toml", "[app]\nname = \"app\"\n");
  live.fs.writeFile("/workspace/app/model.lex.tex", "% a model\n");
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "mcp-peer" });
  // Asked of the bridge word, as the tab asks it: recorded here to see the channel it was asked with.
  const asked = [];
  const watched = { ...kernels, bridge: { ...kernels.bridge, decide: (line) => { asked.push(line); return kernels.bridge.decide(line); } } };
  const tab = mcpTab({ kernels: watched, tools: agentTools({ kernels, branch, store }), keys: await newKeyPair(), pairings: memory(), approve, channel });
  const ends = [null, null];
  const pipe = (i) => ({ send(bytes) { const out = bytes.slice(); queueMicrotask(() => ends[1 - i]?.heard(out)); }, buffered: () => 0, drained: async () => {}, close() {} });
  const ports = new Map();
  const admit = async (bytes, label) => kappa(bytes) === label;
  const beside = link({ pipe: pipe(0), first: true, party: "device", net, object: async () => null, admit });
  const holder = link({ pipe: pipe(1), first: false, party: "device", net, object: async () => null, admit, ports, shared: async (request) => ({ within: ports.has(request.port) ? "yes" : "no", privacy: "open", secret: "no", mode: "write" }) });
  ends[0] = beside; ends[1] = holder;
  const stop = share ? shareMcp(ports, tab) : () => {};
  return { live, branch, beside, asked, stop };
}
const rpc = (core, id, method, params) => core.handleMcp({ jsonrpc: "2.0", id, method, params });
async function bridgeOn(socket) {
  const core = await bridgeCore({ keys: await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]) });
  socket.addEventListener("message", (e) => core.onTabText(e.data));
  await core.attachTab(socket);
  return core;
}

test("an MCP client beside one device drives the work held on another: list, read, write on the branch", async () => {
  const { beside, branch, live, asked } = await world();
  const core = await bridgeOn(await reachMcp(beside));
  const list = await rpc(core, 1, "tools/list", {});
  assert.ok(list.result.tools.some((t) => t.name === "write_file"));
  const read = await rpc(core, 2, "tools/call", { name: "read_file", arguments: { path: "app/model.lex.tex" } });
  assert.equal(JSON.parse(read.result.content[0].text), "% a model\n");
  const write = await rpc(core, 3, "tools/call", { name: "write_file", arguments: { path: "app/model.lex.tex", content: "% changed\n" } });
  assert.equal(write.result.isError, false);
  assert.equal(dec.decode(branch.vfs.fs.readFile("/workspace/app/model.lex.tex")), "% changed\n");
  assert.equal(dec.decode(live.fs.readFile("/workspace/app/model.lex.tex")), "% a model\n", "the live tree is untouched");
  // Every call was put to the bridge word as coming over a peer's channel, and admitted as that.
  assert.ok(asked.length >= 3 && asked.every((line) => line.split(" ")[5] === "peer"), asked.join(" | "));
});

test("an endpoint not shared is refused by the serve word; one that ended is too; a pairing refused gives nothing", async () => {
  const closed = await world({ share: false });
  await assert.rejects(reachMcp(closed.beside), { code: "net.serve" });
  const ended = await world();
  ended.stop();
  await assert.rejects(reachMcp(ended.beside), { code: "net.serve" });
  const unpaired = await world({ approve: async () => null });
  const core = await bridgeOn(await reachMcp(unpaired.beside));
  const timed = await Promise.race([rpc(core, 1, "tools/list", {}), new Promise((r) => setTimeout(() => r("no answer"), 300))]);
  assert.equal(timed, "no answer");
});

test("a channel the bridge word does not know is refused before any tool", async () => {
  const { beside, branch } = await world({ channel: "other" });
  const core = await bridgeOn(await reachMcp(beside));
  const write = await rpc(core, 1, "tools/call", { name: "write_file", arguments: { path: "app/model.lex.tex", content: "% no\n" } });
  assert.equal(write.result.isError, true);
  assert.equal(dec.decode(branch.vfs.fs.readFile("/workspace/app/model.lex.tex")), "% a model\n");
});
