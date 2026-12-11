// The bridge on the page that shows Linux (linux-bridge.mjs): an outside agent paired there has the machine's tools
// and no other, each decided by the tool word; and the person's side of it (linux-agent.mjs), over stand-ins.
import assert from "node:assert/strict";
import test from "node:test";
import { bridgeCore } from "../mcp-bridge/bridge.mjs";
import { linuxBridge, machineOnly } from "../linux-bridge.mjs";
import { kernels } from "./helpers.mjs";

/** The app's machine bridge, standing in: one machine awake, and what was run in it. */
function app() {
  const ran = [];
  return { ran, list: async () => ({ machines: [{ id: "ubuntu" }] }), state: async () => "awake", run: async (body) => { ran.push(body.command); return { stdout: "ok\n", stderr: "", code: 0 }; } };
}
/** A WebSocket whose other end is the bridge program's core, in this process. */
async function wired() {
  const page = new EventTarget(), far = new EventTarget();
  const end = (self, other) => Object.assign(self, { send: (text) => queueMicrotask(() => other.dispatchEvent(Object.assign(new Event("message"), { data: text }))), close() { self.dispatchEvent(new Event("close")); } });
  end(page, far); end(far, page);
  const core = await bridgeCore({ keys: await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]) });
  far.addEventListener("message", (e) => core.onTabText(e.data));
  return { core, socket: () => { queueMicrotask(() => { page.dispatchEvent(new Event("open")); core.attachTab(far); }); return page; } };
}
const rpc = (core, id, method, params) => core.handleMcp({ jsonrpc: "2.0", id, method, params });

test("only the machine's rows are listed, and any other call is refused without being run", async () => {
  const called = [];
  const tools = machineOnly({ list: () => [{ name: "read_file" }, { name: "machine.list" }, { name: "cluster.create" }], call: async (calls) => { called.push(...calls.map((c) => c.name)); return calls.map((c) => ({ id: c.id, name: c.name, answer: "ok" })); } });
  assert.deepEqual(tools.list().map((t) => t.name), ["machine.list"]);
  const out = await tools.call([{ id: "1", name: "write_file" }, { id: "2", name: "machine.list" }, { id: "3", name: "cluster.create" }], {});
  assert.deepEqual(out.map((r) => [r.id, r.answer]), [["1", "refuse"], ["2", "ok"], ["3", "refuse"]]);
  assert.deepEqual(called, ["machine.list"]);
});

test("where the app's machine is not, there is no bridge", async () => {
  assert.equal(await linuxBridge({ kernels, machine: null }), null);
});

test("a paired agent sees the machine with a read grant; a command runs only with a network grant and the person's yes to that command", async () => {
  for (const [allowed, yes, runs] of [["read", true, false], ["network", null, false], ["network", false, false], ["network", true, true]]) {
    const machine = app(), w = await wired();
    const link = await linuxBridge({ kernels, machine, socket: w.socket });
    await link.connect(7358, { approve: async () => ({ allowed }), ...(yes === null ? {} : { confirm: async () => yes }) });
    await rpc(w.core, 1, "initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "claude-code" } });
    const list = await rpc(w.core, 2, "tools/list", {});
    assert.deepEqual(list.result.tools.map((t) => t.name).sort(), ["machine_key", "machine_list", "machine_look", "machine_point", "machine_run", "machine_type", "machine_watch"]);
    const seen = await rpc(w.core, 3, "tools/call", { name: "machine.list", arguments: {} });
    assert.deepEqual(JSON.parse(seen.result.content[0].text), [{ id: "ubuntu", state: "awake", kind: "desktop" }]);
    const ran = await rpc(w.core, 4, "tools/call", { name: "machine.run", arguments: { command: "uname -a" } });
    assert.equal(ran.result.isError, !runs, `${allowed} ${yes}`);
    assert.deepEqual(machine.ran, runs ? ["uname -a"] : []);
    assert.equal((await rpc(w.core, 5, "tools/call", { name: "write_file", arguments: { path: "a", content: "b" } })).result.isError, true);
    assert.equal(link.state().at, "paired");
    link.close();
  }
});
