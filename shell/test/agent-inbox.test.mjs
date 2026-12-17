// The page's agent and the person's agent inbox (docs/CURSOR-PARITY.md 3.1, 3.9; agent-host.mjs, agent-inbox.mjs).
// The agent the space page gives the IDE works on a branch of a copy of a real holospace workspace, and a promote
// writes the accepted change to that workspace through its gated calls. Two linked devices, each with its own inbox
// over device sync: the laptop sends a task; the desktop lists it, runs it only when asked, under the capsule's grants
// narrowed by its own settings (a read-only capsule writes nothing; a model the capsule does not name is not called);
// the laptop lists the result and keeps it as a branch only when asked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { labelOf, memoryBacking, openStore } from "../store.mjs";
import { openHolospace } from "../holospace.mjs";
import { deviceSync } from "../device-sync.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { SETTINGS_SCHEMA } from "../agent-grants.mjs";
import { pageAgent, sessionOn } from "../agent-host.mjs";
import { agentInbox, underGrants } from "../agent-inbox.mjs";
import { ORIGIN, linkedPair, relayInMemory, sessionOf, until } from "./devices-kit.mjs";
import { kernels } from "./helpers.mjs";
import { netKernel } from "../net-kernel.mjs";

const net = netKernel(kernels);

const dec = new TextDecoder();
const enc = new TextEncoder();
const sse = (events) => events.map((d) => `event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`).join("");
const start = { type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 0 } } };
const text = (t) => sse([start, { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: t } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 2 } }]);
const call = (id, name, input) => sse([start, { type: "content_block_start", index: 0, content_block: { type: "tool_use", id, name } }, { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 2 } }]);
const admit = async (bytes, label) => (await kernels.admission.decide(`${labelOf(bytes) === label ? "matches" : "differs"} blake3 import none`)) === "accept";
const BUGGY = "export const legal = (board, at) => at >= 0 && at < 9;\n";
const FIXED = "export const legal = (board, at) => at >= 0 && at < 9 && board[at] === null;\n";
// A Prism project, the person's: an agent writes only its LexLean modules (HK-71).
const PROJECT = { "prism.toml": enc.encode("[app]\nname = \"legal\"\n"), "app/src/Legal.lex.tex": enc.encode(BUGGY) };
const SETTINGS = { schema: SETTINGS_SCHEMA, privacy: "open", allowed: "write", runMode: "auto", budget: { perDay: 1_000_000 }, mcp: [],
  models: [{ model: "m", provider: "anthropic", secret: "anthropic", providerClass: "standard" }, { model: "n", provider: "anthropic", secret: "anthropic", providerClass: "standard" }] };

/** A vault whose provider (a stand-in network) writes the fix and says so; `asked` keeps each model named. */
async function vaultFor(asked = []) {
  const replies = [call("w1", "write_file", { path: "app/src/Legal.lex.tex", content: FIXED }), text("Fixed.")];
  const vault = createVault({ kernels, storage: memoryStorage(), fetch: async (url, init) => { asked.push(JSON.parse(dec.decode(new Uint8Array(await new Response(init.body).arrayBuffer()))).model); return new Response(replies.shift() ?? text("done")); } });
  await vault.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test" });
  return vault;
}
async function holospaceWith(files) {
  const h = await openHolospace({ base: new URL("../", import.meta.url), fetchBytes: async (url) => new Uint8Array(readFileSync(new URL(url))), backing: memoryBacking(new Map()), locks: null });
  const p = await h.project({ files: { "prism.project": enc.encode(`# Written by prism-code init.\nid = "${"5e".repeat(32)}"\n`), ...files } });
  return { h, p };
}

test("the page's agent works on a copy of the workspace and a promote writes the accepted change to it", async () => {
  const { h, p } = await holospaceWith(PROJECT);
  const { ai } = await pageAgent({ kernels, store: h.store, workspace: p.workspace, vault: await vaultFor(), settings: async () => SETTINGS });
  const out = await ai.run("Fix legal().");
  assert.equal(out.answer, "Fixed.");
  assert.equal(dec.decode(await p.workspace.readFile("app/src/Legal.lex.tex")), BUGGY, "nothing reaches the workspace before the person accepts");
  await ai.branch.judged("", async () => ({ status: 0 })); // its check passed
  const promoted = await ai.branch.promote({ accept: true });
  assert.equal(promoted.answer, "apply");
  assert.equal(dec.decode(await p.workspace.readFile("app/src/Legal.lex.tex")), FIXED, "the accepted change is in the workspace");
});

test("a capsule's grants narrow the session that runs it: its class, and only the models it names", () => {
  const read = underGrants(SETTINGS, { allowed: "read", models: ["m"] });
  assert.deepEqual([read.allowed, read.models.map((m) => m.model)], ["read", ["m"]]);
  assert.deepEqual(underGrants(SETTINGS, { allowed: "network" }).allowed, "write", "never wider than this device's own");
});

test("3.1 through the inbox: listed, run only when asked under the capsule's grants, its result listed and kept when asked", async () => {
  const [laptopDevice, desktopDevice] = await linkedPair();
  const ids = [await sessionOf(laptopDevice), await sessionOf(desktopDevice)];
  const me = laptopDevice.prism;
  const relay = relayInMemory();
  const sides = [];
  for (const identity of ids) {
    const { h, p } = await holospaceWith(PROJECT);
    const sync = deviceSync({ net, identity, channel: relay.channel, store: h.store, admit, RTC: null, origin: ORIGIN });
    const asked = [];
    const vault = await vaultFor(asked);
    const { ai, live } = await pageAgent({ kernels, store: h.store, workspace: p.workspace, vault, settings: async () => SETTINGS });
    const inbox = agentInbox({ kernels, store: h.store, sync, identity, verify: identity.verify, origin: ORIGIN, me, settings: async () => SETTINGS,
      sessionFor: (branch, settings) => sessionOn({ kernels, vault, store: h.store, live, branch, settings, session: "inbox" }) });
    sides.push({ h, p, sync, ai, inbox, asked });
  }
  await sides[1].sync.start(); await sides[0].sync.start();
  const [laptop, desktop] = sides;

  const sent = await laptop.inbox.send({ live: laptop.ai.branch.vfs, task: "Fix legal(): a taken square must not be legal.", grants: { allowed: "write", models: ["n"] }, to: { kind: "device", account: me, device: desktopDevice.device.id } });
  assert.ok(await until(() => desktop.inbox.list().some((i) => i.kind === "task" && i.label === sent.label)), "the task is listed on the desktop");
  assert.equal(desktop.asked.length, 0, "nothing ran before the person asked");
  const ran = await desktop.inbox.run(sent.label);
  assert.equal(dec.decode(await desktop.h.store.getBlob(ran.result.files["app/src/Legal.lex.tex"])), FIXED);
  assert.deepEqual(desktop.asked, ["n", "n"], "only the model the capsule names was called");
  assert.equal(dec.decode(await desktop.p.workspace.readFile("app/src/Legal.lex.tex")), BUGGY, "the desktop's own workspace is untouched");

  assert.ok(await until(() => laptop.inbox.list().some((i) => i.kind === "result" && i.label === ran.label)), "the result is listed on the laptop");
  const kept = await laptop.inbox.keep(ran.label);
  assert.equal(dec.decode(kept.branch.vfs.fs.readFile("/workspace/app/src/Legal.lex.tex")), FIXED);
  assert.equal(dec.decode(await laptop.p.workspace.readFile("app/src/Legal.lex.tex")), BUGGY, "kept as a branch: the workspace changes only when the person promotes it");

  // A read-only capsule writes nothing on the device that runs it.
  const readOnly = await laptop.inbox.send({ live: laptop.ai.branch.vfs, task: "Fix legal().", grants: { allowed: "read", models: ["m"] }, to: { kind: "device", account: me, device: desktopDevice.device.id } });
  assert.ok(await until(() => desktop.inbox.list().some((i) => i.label === readOnly.label)));
  const looked = await desktop.inbox.run(readOnly.label);
  assert.equal(dec.decode(await desktop.h.store.getBlob(looked.result.files["app/src/Legal.lex.tex"])), BUGGY, "a read-only task changes no file");
  sides.forEach((s) => s.sync.stop());
});

test("3.3 from the CLI: agent.delegate sends the task through the tab's inbox, only when the caller's grant reaches network", async () => {
  const { withAgentRun } = await import("../agent-headless.mjs");
  const { answer } = await import("../ide-bridge.mjs");
  const { h, p } = await holospaceWith(PROJECT);
  const { ai } = await pageAgent({ kernels, store: h.store, workspace: p.workspace, vault: await vaultFor(), settings: async () => SETTINGS });
  const sent = [];
  const inbox = { me: "id", send: async (o) => { sent.push(o); return { label: `blake3:${"a".repeat(64)}`, capsule: { base: `blake3:${"b".repeat(64)}` } }; }, list: () => [{ kind: "task", label: "x" }] };
  const tools = withAgentRun(ai.tools, ai, { kernels, inbox });
  assert.ok(tools.mcpList().some((t) => t.name === "agent.delegate"));
  const caller = (allowed) => ({ granted: true, live: true, signed: true, bound: true, scope: "all", allowed, consent: new Set(["d1"]) });
  const [refused] = await tools.call([{ id: "d1", name: "agent.delegate", input: { task: "fix it" } }], caller("write"));
  assert.notEqual(refused.answer, "ok", "a write grant does not reach the person's other devices");
  const [ok] = await tools.call([{ id: "d1", name: "agent.delegate", input: { task: "fix it", allowed: "read" } }], caller("network"));
  assert.deepEqual([ok.answer, ok.result.capsule, sent.length, sent[0].task, sent[0].grants.allowed, sent[0].live === ai.branch.vfs], ["ok", `blake3:${"a".repeat(64)}`, 1, "fix it", "read", true]);
  // The IDE's calls reach the same inbox; with none (no Prism ID here) they are refused.
  const space = { workspace: p.workspace, storage: {} };
  assert.deepEqual(await answer({ kernels, walled: true, space, build: {}, ai: { ...ai, inbox } }, "ai.inbox", [{}]), [{ kind: "task", label: "x" }]);
  assert.deepEqual(await answer({ kernels, walled: true, space, build: {}, ai: { ...ai, inbox } }, "ai.delegate", [{ task: "again" }]), { label: `blake3:${"a".repeat(64)}` });
  await assert.rejects(answer({ kernels, walled: true, space, build: {}, ai }, "ai.inbox", [{}]), (e) => e.code === "ide.refused" && /no Prism ID/.test(e.message));
});
