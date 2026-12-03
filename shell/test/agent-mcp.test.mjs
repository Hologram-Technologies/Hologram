// An external agent drives the tab over the bridge (docs/CURSOR-PARITY.md 1.10, 1.16): pairing by the person's yes,
// signed calls decided by the bridge and tool words, answers signed by the tab. The bridge's core and the tab's end are
// joined here by an in-memory socket; the agent speaks MCP's JSON-RPC to the bridge as Claude Code would.
import assert from "node:assert/strict";
import test from "node:test";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { mcpTab } from "../agent-mcp.mjs";
import { newKeyPair, nonce, sign } from "../mcp-frame.mjs";
import { bridgeCore } from "../mcp-bridge/bridge.mjs";
import { kernels } from "./helpers.mjs";

const dec = new TextDecoder();

function socketPair() {
  const a = new EventTarget(), b = new EventTarget();
  const end = (self, other) => Object.assign(self, { closed: false, send: (text) => queueMicrotask(() => other.dispatchEvent(Object.assign(new Event("message"), { data: text }))), close() { self.closed = true; } });
  return [end(a, b), end(b, a)];
}
const memory = () => { const m = new Map(); return { get: async (k) => m.get(k), set: async (k, v) => { m.set(k, v); }, m }; };

async function world({ approve = async () => ({ allowed: "write" }), exec = null } = {}) {
  const live = createVfs();
  live.fs.mkdir("/workspace/app", { recursive: true });
  live.fs.writeFile("/workspace/app/model.lex.tex", "% a model\n");
  // The person's manifest: a Prism project, where an agent writes LexLean modules and nothing else (HK-71).
  live.fs.writeFile("/workspace/prism.toml", "[app]\nname = \"app\"\n");
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "mcp-1" });
  const tools = agentTools({ kernels, branch, store, exec });
  const tab = mcpTab({ kernels, tools, keys: await newKeyPair(), pairings: memory(), approve });
  const bridgeKeys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const core = await bridgeCore({ keys: bridgeKeys });
  const [tabSide, bridgeSide] = socketPair();
  bridgeSide.addEventListener("message", (e) => core.onTabText(e.data));
  tab.attach(tabSide);
  await core.attachTab(bridgeSide);
  return { live, branch, tab, core, tabSide, bridgeSide, bridgeKeys };
}
const rpc = (core, id, method, params) => core.handleMcp({ jsonrpc: "2.0", id, method, params });

test("an MCP client lists the tools, reads, writes on the branch, and the live tree is untouched", async () => {
  const { core, live, branch } = await world();
  const init = await rpc(core, 1, "initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "claude-code" } });
  assert.equal(init.result.protocolVersion, "2025-11-25");
  const list = await rpc(core, 2, "tools/list", {});
  assert.ok(list.result.tools.some((t) => t.name === "prism.check") && list.result.tools.some((t) => t.name === "write_file"));
  const read = await rpc(core, 3, "tools/call", { name: "read_file", arguments: { path: "app/model.lex.tex" } });
  assert.equal(read.result.isError, false);
  assert.equal(JSON.parse(read.result.content[0].text), "% a model\n");
  const write = await rpc(core, 4, "tools/call", { name: "write_file", arguments: { path: "app/model.lex.tex", content: "% changed\n" } });
  assert.equal(write.result.isError, false);
  assert.ok(write.result._meta["holospace/label"].startsWith("blake3:"));
  assert.equal(dec.decode(branch.vfs.fs.readFile("/workspace/app/model.lex.tex")), "% changed\n");
  assert.equal(dec.decode(live.fs.readFile("/workspace/app/model.lex.tex")), "% a model\n");
});

test("a pairing the person refuses gives the bridge nothing; a read-only pairing cannot write or reach the network", async () => {
  const refused = await world({ approve: async () => null });
  const timed = await Promise.race([rpc(refused.core, 1, "tools/list", {}), new Promise((r) => setTimeout(() => r("no answer"), 300))]);
  assert.equal(timed, "no answer", "an unpaired bridge is never answered");
  const ro = await world({ approve: async () => ({ allowed: "read" }) });
  const w = await rpc(ro.core, 1, "tools/call", { name: "write_file", arguments: { path: "x", content: "y" } });
  assert.equal(w.result.isError, true);
  assert.match(w.result.content[0].text, /effectBeyondGrant/);
  const s = await rpc(ro.core, 2, "tools/call", { name: "prism.share", arguments: {} });
  assert.match(s.result.content[0].text, /effectBeyondGrant/);
  const unknown = await rpc(ro.core, 3, "tools/call", { name: "rm_rf", arguments: {} });
  assert.match(unknown.result.content[0].text, /effectBeyondGrant/, "an unknown tool is class 3");
});

test("a replayed, forged, stale or unpaired frame is refused by the bridge word before any tool", async () => {
  const { tabSide, bridgeSide, bridgeKeys, branch } = await world();
  await new Promise((r) => setTimeout(r, 20));
  const answers = [];
  bridgeSide.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.t === "result") answers.push(m.body); });
  const frame = async (body, keys = bridgeKeys) => ({ t: "call", body, sig: await sign(keys.privateKey, "call", body) });
  const body = { id: 100, tool: "write_file", args: { path: "a.txt", content: "x" }, nonce: nonce(), at: Date.now() };
  const good = await frame(body);
  tabSide.dispatchEvent(Object.assign(new Event("message"), { data: JSON.stringify(good) }));
  await new Promise((r) => setTimeout(r, 30));
  tabSide.dispatchEvent(Object.assign(new Event("message"), { data: JSON.stringify(good) })); // replay
  tabSide.dispatchEvent(Object.assign(new Event("message"), { data: JSON.stringify({ ...good, body: { ...body, args: { path: "b.txt", content: "x" } } }) })); // forged
  tabSide.dispatchEvent(Object.assign(new Event("message"), { data: JSON.stringify(await frame({ ...body, id: 101, nonce: nonce(), at: Date.now() - 120000 })) })); // stale
  const stranger = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  tabSide.dispatchEvent(Object.assign(new Event("message"), { data: JSON.stringify(await frame({ ...body, id: 102, nonce: nonce() }, stranger)) })); // another key
  tabSide.dispatchEvent(Object.assign(new Event("message"), { data: JSON.stringify(await frame({ ...body, id: 103, nonce: "short" })) })); // malformed nonce
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(answers[0].answer, "ok");
  assert.deepEqual(answers.slice(1).map((a) => a.answer), ["refused", "refused", "refused", "refused", "refused"]);
  assert.equal(branch.vfs.fs.exists("/workspace/b.txt"), false);
});

test("a revoked pairing is refused at its next call", async () => {
  const w = await world();
  assert.equal((await rpc(w.core, 1, "tools/call", { name: "list_files", arguments: {} })).result.isError, false);
  const fp = w.core.fingerprint;
  await w.tab.revoke(fp);
  const after = await rpc(w.core, 2, "tools/call", { name: "list_files", arguments: {} });
  assert.equal(after.result.isError, true);
});

test("prism verbs run as prism-code's own lines and come back as their --json reports", async () => {
  const lines = [];
  const exec = async (line) => { lines.push(line); return { status: 0, out: JSON.stringify({ schema: "prism/report/1", ok: true, command: line.split(" ")[0].replace(/'/g, "") }) }; };
  const { core } = await world({ exec });
  const check = await rpc(core, 1, "tools/call", { name: "prism.check", arguments: { dir: "app" } });
  assert.equal(JSON.parse(check.result.content[0].text).report.schema, "prism/report/1");
  await rpc(core, 2, "tools/call", { name: "prism.init", arguments: { dir: "my app; rm -rf /", name: "x" } });
  assert.deepEqual(lines, ["'check' 'app' '--json'", "'init' 'my app; rm -rf /' '--name' 'x'"], "every argument is one quoted word, never an operator");
});
