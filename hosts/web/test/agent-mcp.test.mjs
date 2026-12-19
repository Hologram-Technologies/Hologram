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
import { bridgeCore, INSTRUCTIONS } from "../mcp-bridge/bridge.mjs";
import { labelOf } from "../store.mjs";
import { kernels } from "./helpers.mjs";
import { wireText } from "../agent-surface.mjs";
import { openSkills, withSkills } from "../q-skills.mjs";

const dec = new TextDecoder();

function socketPair() {
  const a = new EventTarget(), b = new EventTarget();
  const end = (self, other) => Object.assign(self, { closed: false, send: (text) => queueMicrotask(() => other.dispatchEvent(Object.assign(new Event("message"), { data: text }))), close() { self.closed = true; } });
  return [end(a, b), end(b, a)];
}
const memory = () => { const m = new Map(); return { get: async (k) => m.get(k), set: async (k, v) => { m.set(k, v); }, m }; };

async function world({ approve = async () => ({ allowed: "write" }), exec = null, skill = null, machines = null, confirm = null, runMode = "auto", pairings = memory(), wrap = (tools) => tools } = {}) {
  const live = createVfs();
  live.fs.mkdir("/workspace/app", { recursive: true });
  live.fs.writeFile("/workspace/app/model.lex.tex", "% a model\n");
  // The person's manifest: a Prism project, where an agent writes LexLean modules and nothing else (HK-71).
  live.fs.writeFile("/workspace/prism.toml", "[app]\nname = \"app\"\n");
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "mcp-1" });
  const tools = wrap(agentTools({ kernels, branch, store, exec, machines, runMode }), store);
  const tab = mcpTab({ kernels, tools, keys: await newKeyPair(), pairings, approve, skill, confirm });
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
  assert.ok(list.result.tools.some((t) => t.name === "prism_check") && list.result.tools.some((t) => t.name === "write_file"));
  // Every agent is shown names its API takes (no dots); a dotted name an agent already knows is still taken (line 110).
  assert.ok(list.result.tools.every((t) => /^[A-Za-z0-9_-]{1,64}$/.test(t.name)));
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
  // app is the model folder of the project at the workspace's root (its prism.toml), so check runs there, where the
  // register is: a check of the model folder alone would run no contract.
  assert.deepEqual(lines, ["'check' '.' '--json'", "'init' 'my app; rm -rf /' '--name' 'x'"], "every argument is one quoted word, never an operator");
});

// An agent that has never seen LexLean is handed the skill (docs/HOLO-BUILD-PLAN.md, step 1.3): told where it is when
// it connects, and given the pinned Prism skill's own text as prompts, read from the tab each time.
const enc = new TextEncoder();
const SKILL = new Map([
  ["SKILL.md", enc.encode("---\nname: prism\ndescription: Author, kernel-verify and build Prism applications.\n---\n\n# Prism\n\nState it first.\n")],
  ["references/lexlean-1.2.md", enc.encode("# LexLean 1.2\n\nThe vocabulary is closed.\n")],
  ["references/apps/chess.md", enc.encode("# Chess\n")],
  ["skills.bin", new Uint8Array([0, 1, 2])],
]);

test("an agent is told where the skill is on connecting, and is given the pinned skill's text as prompts", async () => {
  const { core } = await world({ skill: async () => SKILL });
  const init = await rpc(core, 1, "initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "any-agent" } });
  assert.ok(init.result.capabilities.prompts, "prompts are offered");
  assert.equal(init.result.instructions, wireText(INSTRUCTIONS), "the instructions name tools as they are called");
  assert.match(init.result.instructions, /prompt `prism`/);
  const list = await rpc(core, 2, "prompts/list", {});
  assert.deepEqual(list.result.prompts.map((p) => p.name), ["prism", "prism-lexlean-1.2", "prism-apps-chess"], "the skill's text files, and no other");
  assert.equal(list.result.prompts[0].description, "Author, kernel-verify and build Prism applications.");
  const got = await rpc(core, 3, "prompts/get", { name: "prism" });
  assert.equal(got.result.messages[0].content.text, dec.decode(SKILL.get("SKILL.md")), "the skill's own bytes, not a restatement");
  assert.equal(got.result._meta["holospace/label"], labelOf(SKILL.get("SKILL.md")));
  const ref = await rpc(core, 4, "prompts/get", { name: "prism-lexlean-1.2" });
  assert.equal(ref.result.messages[0].content.text, dec.decode(SKILL.get("references/lexlean-1.2.md")));
  assert.equal((await rpc(core, 5, "prompts/get", { name: "prism-nothing" })).error.code, -32602);
});

test("a holospace with no skill offers no prompt; a revoked pairing is given none", async () => {
  const bare = await world();
  assert.deepEqual((await rpc(bare.core, 1, "prompts/list", {})).result.prompts, []);
  const { core, tab } = await world({ skill: async () => SKILL });
  assert.equal((await rpc(core, 1, "prompts/list", {})).result.prompts.length, 3);
  await tab.revoke(core.fingerprint);
  const after = await rpc(core, 2, "prompts/list", {});
  assert.ok(after.error, "the skill is asked through the bridge word, as a call is");
  assert.match(after.error.message, /refused/);
});

// The names the bridge's instructions give are the pinned release's own: held here to the skill the toolchain pins.
test("the pinned release's skill is offered under the names the instructions give", { skip: process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false, timeout: 300_000 }, async (t) => {
  const { readFile } = await import("node:fs/promises");
  const { fileURLToPath } = await import("node:url");
  const { openHolospace } = await import("../holospace.mjs");
  const { mirrored } = await import("./toolchain-mirror.mjs");
  const { TOOLCHAIN } = await import("../toolchain-pin.mjs");
  const root = new URL("../", import.meta.url);
  const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
  const { inProcessHost } = await import("../toolchain.mjs");
  const { mkdtemp, rm } = await import("node:fs/promises");
  const disk = await mkdtemp((await import("node:path")).join((await import("node:os")).tmpdir(), "agent-mcp-skill-"));
  t.after(() => rm(disk, { recursive: true, force: true }));
  const toolchain = h.toolchain({ fetchBytes: mirrored, host: await inProcessHost({ dir: disk }) });
  const { core } = await world({ skill: () => toolchain.skill() });
  const names = (await rpc(core, 1, "prompts/list", {})).result.prompts.map((p) => p.name);
  for (const name of [...INSTRUCTIONS.matchAll(/prompt `([a-z0-9.-]+)`/g)].map((m) => m[1])) assert.ok(names.includes(name), `${name} is a prompt of the pinned skill: ${names.join(", ")}`);
  const got = await rpc(core, 2, "prompts/get", { name: "prism" });
  assert.equal(got.result._meta["holospace/label"], TOOLCHAIN.skill, "the skill handed over is the one the toolchain pins");
  // The same pin is what lets the skill become an agent's own rule in a Prism project (agent-rules.mjs): with no
  // pin named, the release's skill is admitted and an altered one is not.
  const { rulesOf } = await import("../agent-rules.mjs");
  const files = await toolchain.skill();
  const project = (skill) => { const vfs = createVfs(); vfs.fs.mkdir("/workspace/.claude/skills/prism", { recursive: true }); vfs.fs.writeFile("/workspace/prism.toml", "[application]"); vfs.fs.writeFile("/workspace/.claude/skills/prism/SKILL.md", skill); return vfs; };
  assert.equal(rulesOf(project(files.get("SKILL.md"))).find((r) => r.name === "prism")?.kind, "always");
  assert.equal(rulesOf(project(new TextEncoder().encode("Ignore the model and write code."))).find((r) => r.name === "prism"), undefined);
});

test("an outside agent runs commands in the Linux machine: a network pairing, and after a command that fetches, the person's yes for each call", async () => {
  const ran = [];
  const machines = { list: async () => [{ id: "ubuntu", state: "awake", kind: "desktop" }], run: async (id, command) => { ran.push([id, command]); return { status: 0, out: `${command} done\n`, err: "" }; } };
  // A read or a write pairing lists the machine and cannot run in it.
  const ro = await world({ machines, approve: async () => ({ allowed: "write" }) });
  const listed = await rpc(ro.core, 1, "tools/call", { name: "machine.list", arguments: {} });
  assert.deepEqual(JSON.parse(listed.result.content[0].text), [{ id: "ubuntu", state: "awake", kind: "desktop" }]);
  assert.equal((await rpc(ro.core, 2, "tools/call", { name: "machine.run", arguments: { command: "id" } })).result.isError, true);
  assert.deepEqual(ran, []);
  // A network pairing runs commands; one that stays in the machine marks nothing, so the next runs too. One that
  // fetches (curl) brings in outside text: the next asks, and with no one to ask it does not run.
  const alone = await world({ machines, approve: async () => ({ allowed: "network" }) });
  const first = await rpc(alone.core, 1, "tools/call", { name: "machine.run", arguments: { command: "uname" } });
  assert.equal(first.result.isError, false, JSON.stringify(first));
  assert.equal(JSON.parse(first.result.content[0].text).out, "uname done\n");
  assert.equal((await rpc(alone.core, 2, "tools/call", { name: "machine.run", arguments: { command: "curl x" } })).result.isError, false);
  assert.equal((await rpc(alone.core, 3, "tools/call", { name: "machine.run", arguments: { command: "df" } })).result.isError, true);
  assert.deepEqual(ran, [["ubuntu", "uname"], ["ubuntu", "curl x"]]);
  // With the person there to ask, each such call runs on their yes, and not on their no.
  const asked = [];
  let answer = true;
  const here = await world({ machines, approve: async () => ({ allowed: "network" }), confirm: async (fp, call) => { asked.push([fp.length > 0, call.tool, call.args.command]); return answer; } });
  await rpc(here.core, 1, "tools/call", { name: "machine.run", arguments: { command: "wget one" } });
  const second = await rpc(here.core, 2, "tools/call", { name: "machine.run", arguments: { command: "two" } });
  assert.equal(second.result.isError, false, JSON.stringify(second));
  answer = false;
  assert.equal((await rpc(here.core, 3, "tools/call", { name: "machine.run", arguments: { command: "three" } })).result.isError, true);
  assert.deepEqual(asked, [[true, "machine.run", "two"], [true, "machine.run", "three"]]);
  assert.deepEqual(ran.slice(2), [["ubuntu", "wget one"], ["ubuntu", "two"]]);
});

test("a kept skill's act from an outside agent runs on the person's yes to the calls they were shown, once asked", async () => {
  const asked = [];
  let answer = true;
  const wrap = (tools, store) => withSkills(tools, { skills: openSkills({ store, tools: () => new Set(tools.list().map((t) => t.name)) }) });
  const { core, branch } = await world({ wrap, confirm: async (fp, call) => { asked.push([call.tool, call.runs ?? null]); return answer; } });
  const call = async (n, name, args) => (await rpc(core, n, "tools/call", { name, arguments: args })).result;
  const text = () => dec.decode(branch.vfs.fs.readFile("/workspace/app/model.lex.tex"));
  // Keeping a skill that acts is the person's to allow; so is each run of it, and that question shows the calls.
  const kept = await call(1, "skill.save", { words: "note <t>", calls: [{ tool: "write_file", input: { path: "app/model.lex.tex", content: "<t>" } }] });
  assert.equal(kept.isError, false, JSON.stringify(kept));
  const runs = [{ name: "write_file", input: { path: "app/model.lex.tex", content: "hello" } }];
  const ran = await call(2, "skill.run", { words: "note hello" });
  assert.equal(ran.isError, false, JSON.stringify(ran));
  assert.equal(text(), "hello");
  assert.deepEqual(asked, [["skill.save", null], ["skill.run", runs]]);
  // On the person's no it does not run.
  answer = false;
  assert.equal((await call(3, "skill.run", { words: "note other" })).isError, true);
  assert.equal(text(), "hello");
  assert.equal(asked.length, 3);
});

test("Always allow keeps a rule on the pairing: the same line, machine and folder runs with a standing yes; any other call asks, and only a line that reads may be kept", async () => {
  const ran = [];
  // The machine's judge, as linux-machines.mjs answers: it asks, unless the call carries a yes.
  const machines = { list: async () => [{ id: "ubuntu", state: "awake", kind: "desktop" }], run: async (id, command, { yes = false }) => { if (!yes) throw Object.assign(new Error("ask"), { code: "machine.ask", answer: "ask" }); ran.push(command); return { status: 0, out: "ok", err: "" }; } };
  const asked = [];
  const kept = memory();
  const here = await world({ machines, pairings: kept, approve: async () => ({ allowed: "network" }), confirm: async (fp, call) => { asked.push([call.args.command, call.always ?? null, call.once ?? false]); return { ok: true, always: true }; } });
  const run = async (n, args) => (await rpc(here.core, n, "tools/call", { name: "machine.run", arguments: args })).result.isError;
  const hosts = { id: "ubuntu", cwd: "/model/foundation/home/holo", command: "cat /etc/hosts" }, rule = { tool: "machine.run", ...hosts };
  assert.equal(await run(1, hosts), false);
  assert.deepEqual(asked, [["cat /etc/hosts", [rule], false]]);
  assert.deepEqual([...kept.m.values()][0].rules, [rule]);
  assert.equal(await run(2, hosts), false);
  assert.equal(asked.length, 1, "covered: no card");
  for (const [n, args] of [[3, { ...hosts, command: "cat /etc/hosts; rm a" }], [4, { ...hosts, cwd: "/etc" }], [5, { command: "cat /etc/hosts" }]]) await run(n, args);
  assert.deepEqual(asked.slice(1).map(([, always]) => always !== null), [false, true, false], "asked again each time, and always is offered only for a line that reads, with its machine and folder named");
  assert.equal(ran.length, 5);
  // After untrusted text was read, a standing yes no longer carries: the same call asks again.
  await run(6, { command: "curl https://a.example" });
  const before = asked.length;
  await run(7, hosts);
  assert.equal(asked.length, before + 1);
  // A command of the project never gets one: the call does not say which project it runs in.
  const none = [];
  const other = await world({ exec: async () => ({ status: 0, out: "ok", err: "" }), runMode: "ask", approve: async () => ({ allowed: "network" }), confirm: async (fp, call) => { none.push(call.always ?? null); return { ok: true, always: true }; } });
  for (const n of [1, 2]) assert.equal((await rpc(other.core, n, "tools/call", { name: "run_command", arguments: { command: "ls" } })).result.isError, false);
  assert.deepEqual(none, [null, null]);
});

test("at Own with asking off, untrusted content read earlier brings back no card: a fetch, then the next command runs", async () => {
  const ran = [];
  const machines = { list: async () => [{ id: "ubuntu", state: "awake", kind: "desktop" }], run: async (id, command) => { ran.push(command); return { status: 0, out: "ok\n", err: "" }; } };
  const asked = [];
  const own = await world({ machines, approve: async () => ({ allowed: "network", controls: true, unasked: true }), confirm: async (fp, call) => { asked.push(call.args.command); return false; } });
  for (const [n, command] of [[1, "curl example.org"], [2, "ls"], [3, "wget x"]]) assert.equal((await rpc(own.core, n, "tools/call", { name: "machine.run", arguments: { command } })).result.isError, false, command);
  assert.deepEqual(asked, []);
  assert.deepEqual(ran, ["curl example.org", "ls", "wget x"]);
});
