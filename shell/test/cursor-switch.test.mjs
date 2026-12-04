// The switch test, its first part (docs/HOLO-BUILD-PLAN.md, step 3.4; docs/CURSOR-CAPABILITY-MAP.md, Phase 3): a
// project as Cursor leaves it, opened here unchanged. Each piece of it is tested where it is read (agent-rules,
// agent-extend, agent-link, agent-grants, agent-context); here they are one project, through one real session, and
// what is asserted is what a person moving from Cursor would see: their rules, commands, skills, custom agents and
// MCP servers carried over; their hooks listed and never run; their .cursorignore kept; and no file of theirs changed.
//
// The rest of the switch is tested elsewhere: Cursor's keys, one by one, against the extension's manifest
// (ide-extension.test.mjs, "every key the manifest binds"); the network off (agent-local.browser.test.mjs, the Tab
// model; offline-programs.browser.test.mjs); the browser suite in three engines on CI's machines, and the home in
// Safari itself (safari.mac.test.mjs).
import assert from "node:assert/strict";
import test from "node:test";
import { createVfs } from "../vfs.mjs";
import { memoryBacking, openStore, labelOf } from "../store.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { anthropic } from "../agent-providers.mjs";
import { createMemo } from "../agent-memo.mjs";
import { agentSession } from "../agent-session.mjs";
import { checkSettings, readSettings, trustSetter, writeSettings } from "../agent-grants.mjs";
import { projectCommands } from "../agent-link.mjs";
import { answer } from "../ide-bridge.mjs";
import { kernels } from "./helpers.mjs";

const enc = new TextEncoder(), dec = new TextDecoder();
const SECRET = "tok-only-in-secrets-folder";
const MCP = { mcpServers: {
  Docs: { url: "https://mcp.docs.example/mcp?key=someone-elses#frag", headers: { Authorization: "Bearer ${env:DOCS}" } },
  git: { command: "npx", args: ["-y", "@modelcontextprotocol/server-git"] },
} };
/** A project as Cursor leaves it. */
const CURSOR_PROJECT = {
  "AGENTS.md": "Keep functions small and name them for what they return.\n",
  ".cursor/rules/style.mdc": "---\ndescription: house style\nalwaysApply: true\n---\nUse plain words in comments.\n",
  ".cursor/rules/tests.mdc": "---\ndescription: how tests are written\nglobs: \"src/**/*.test.js\"\nalwaysApply: false\n---\nOne assertion per idea.\n",
  ".cursor/commands/release.md": "Write the release notes for the changes since the last tag.\n",
  ".cursor/skills/release-notes/SKILL.md": "---\nname: release-notes\ndescription: Release notes from the changes since the last tag\n---\n\nMost important first; no internal names.\n",
  ".cursor/agents/reader.md": "---\ndescription: Explains the code; changes nothing\nreadonly: true\n---\n\nYou explain. You never propose an edit.\n",
  ".cursor/hooks.json": JSON.stringify({ version: 1, hooks: { afterFileEdit: [{ command: "prettier --write" }] } }),
  ".cursor/mcp.json": JSON.stringify(MCP),
  ".cursorignore": "secrets/\n",
  "src/app.js": "export const total = (xs) => xs.reduce((a, b) => a + b, 0);\n",
  "src/app.test.js": "import { total } from './app.js';\n",
  "secrets/token.txt": `${SECRET}\n`,
};
const EMPTY = { schema: "holospace/agent-settings/1", models: [], privacy: "private", allowed: "write", budget: { perDay: 200000 }, mcp: [], secrets: [] };

const sse = (events) => events.map((d) => `event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`).join("");
const start = { type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 0 } } };
const text = (t) => sse([start, { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: t } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 2 } }, { type: "message_stop" }]);

const filesNow = (live) => {
  const out = {};
  const walk = (dir) => { for (const name of live.fs.readdir(dir)) { const at = `${dir}/${name}`; if (live.fs.stat(at).isDirectory()) walk(at); else out[at.slice("/workspace/".length)] = dec.decode(live.fs.readFile(at)); } };
  walk("/workspace");
  return out;
};
async function opened(trust) {
  const store = openStore(memoryBacking(new Map()), kernels);
  const live = createVfs();
  for (const [path, body] of Object.entries(CURSOR_PROJECT)) { live.fs.mkdir(`/workspace/${path}`.replace(/\/[^/]+$/, ""), { recursive: true }); live.fs.writeFile(`/workspace/${path}`, body); }
  const branch = await openBranch({ kernels, store, live, session: "switch" });
  const bodies = [];
  const vault = createVault({ kernels, storage: memoryStorage(), fetch: async (url, init) => { bodies.push(dec.decode(new Uint8Array(await new Response(init.body).arrayBuffer()))); return new Response(text("Done.")); } });
  await vault.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test" });
  const ai = agentSession({ kernels, vault, store, live, branch, tools: agentTools({ kernels, branch, store }), memo: createMemo({ kernels }), session: "switch", model: { provider: anthropic, grant: { model: "m", secret: "anthropic", providerClass: "standard" } }, settings: { allowed: "write", trust } });
  return { ai, bodies, live, store };
}

test("a Cursor project opened unchanged: its rules, AGENTS.md and a rule matched by a file reach the agent; .cursorignore keeps its folder out; nothing of it is written", async () => {
  const k = await opened("granted");
  const before = filesNow(k.live);
  await k.ai.chat("What does total do?", { files: ["src/app.test.js"] });
  await k.ai.chat("And the token?", { files: ["secrets/token.txt"] }).catch(() => null);
  const [first, second = ""] = k.bodies;
  for (const said of ["Keep functions small", "Use plain words in comments.", "One assertion per idea.", "release-notes: Release notes from the changes since the last tag"]) assert.ok(first.includes(said), `the request carries: ${said}`);
  assert.ok(!first.includes("Most important first"), "a skill's text enters only when it is named");
  assert.ok(!first.includes("You never propose an edit"), "a custom agent enters only when it is named");
  assert.ok(!(first + second).includes(SECRET), "a file under .cursorignore never reaches the model");
  assert.ok(!(first + second).includes("someone-elses"), "nothing of mcp.json reaches the model");
  assert.deepEqual(filesNow(k.live), before, "opening and asking changed no file of the project");
});

test("its commands are the / menu's; its skills and agent are offered once trusted; its hook is listed and never run; its MCP servers are listed, a local one refused", async () => {
  const k = await opened("granted");
  const ws = { readDirectory: async (dir) => k.live.fs.readdir(`/workspace/${dir}`).map((name) => ({ name, dir: k.live.fs.stat(`/workspace/${dir}/${name}`).isDirectory() })), readFile: async (path) => k.live.fs.readFile(`/workspace/${path}`) };
  assert.deepEqual(await projectCommands(ws), [{ name: "/release", text: "Write the release notes for the changes since the last tag." }]);
  const ask = (ai) => answer({ kernels, walled: true, space: {}, build: {}, ai, notify: () => {} }, "ai.extensions", [{}]);
  const found = await ask(k.ai);
  assert.deepEqual(found.skills.map((s) => [s.name, s.state]), [["release-notes", "loaded"]]);
  assert.deepEqual(found.agents.map((a) => [a.name, a.state, a.readonly]), [["reader", "loaded", true]]);
  assert.deepEqual(found.hooks, [{ event: "afterFileEdit", does: "prettier --write", run: false }]);
  assert.deepEqual(found.servers, [{ name: "docs", state: "loaded", local: false }, { name: "git", state: "refused", local: true }]);
  // Not yet trusted: everything that would load is asked first; the hook and the local server stay refused.
  const not = await ask((await opened("not")).ai);
  assert.deepEqual([not.skills.map((s) => s.state), not.agents.map((a) => a.state), not.servers.map((s) => s.state)], [["asked"], ["asked"], ["asked", "refused"]]);
});

test("trusting the project carries its remote MCP server into the agent's settings, granted nothing: no header, query or fragment kept; the local one is not added", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  const id = labelOf(enc.encode("a Cursor project"));
  const files = new Map([[".cursor/mcp.json", enc.encode(JSON.stringify(MCP))]]);
  const space = { id, workspace: { readFile: async (path) => files.get(path) ?? Promise.reject(Object.assign(new Error("absent"), { code: "fs.absent" })) } };
  const setTrust = trustSetter({ store }, space);
  assert.equal(await setTrust(true), null, "a project with no settings has nowhere to keep it");
  await writeSettings(store, id, EMPTY);
  assert.equal(await setTrust(false), "not");
  assert.deepEqual((await readSettings(store, id)).mcp, [], "a no adds nothing");
  assert.equal(await setTrust(true), "granted");
  const kept = await readSettings(store, id);
  assert.deepEqual(kept.mcp, [{ name: "docs", url: "https://mcp.docs.example/mcp", grant: "", classes: {}, tools: [] }]);
  assert.ok(!JSON.stringify(kept).includes("someone-elses") && !JSON.stringify(kept).includes("Authorization"));
  assert.doesNotThrow(() => checkSettings(kept));
  // A server the person already has keeps their own settings for it.
  await writeSettings(store, id, { ...kept, mcp: [{ name: "docs", url: "https://mine.example/mcp", grant: "docs-key", classes: { search: "read" }, tools: [] }] });
  await setTrust(true);
  assert.deepEqual((await readSettings(store, id)).mcp, [{ name: "docs", url: "https://mine.example/mcp", grant: "docs-key", classes: { search: "read" }, tools: [] }]);
  // A project with no mcp.json is trusted as before.
  files.clear();
  assert.equal(await setTrust(true), "granted");
});
