// The person's agent settings (docs/CURSOR-PARITY.md 1.12): no settings, no model; a model not granted is refused
// before any byte is sent; settings that cannot be read are none, never a default; the day's budget refuses past it.
import assert from "node:assert/strict";
import test from "node:test";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { SETTINGS_SCHEMA, dailyBudget, grantFor, readSettings, writeSettings } from "../agent-grants.mjs";
import { buildPack } from "../agent-context.mjs";
import { callModel } from "../agent-model.mjs";
import { kernels } from "./helpers.mjs";

const space = `blake3:${"ab".repeat(32)}`;
const settings = { schema: SETTINGS_SCHEMA, models: [{ model: "claude-opus-5-5", provider: "anthropic", secret: "anthropic", providerClass: "standard" }], privacy: "open", allowed: "write", budget: { perDay: 100000 }, mcp: [] };

test("settings round-trip; none, or unreadable, means no grant", async () => {
  const backing = new Map();
  const store = openStore(memoryBacking(backing), kernels);
  assert.equal(await readSettings(store, space), null);
  await writeSettings(store, space, settings);
  assert.deepEqual(await readSettings(store, space), settings);
  assert.equal(grantFor(await readSettings(store, space), "claude-opus-5-5").grant.model, "claude-opus-5-5");
  assert.equal(grantFor(await readSettings(store, space), "gpt-x"), null);
  await assert.rejects(writeSettings(store, space, { ...settings, allowed: "everything" }), (e) => e.code === "agent.settings");
  // A setting edited in storage to something that is not settings reads as none.
  const label = await store.getTag("holospace/agent", space.slice(7));
  const { label: bad } = await store.putBlob(new TextEncoder().encode("{\"schema\":\"holospace/agent-settings/1\",\"models\":\"all\"}"));
  await store.setTag("holospace/agent", space.slice(7), bad, { expect: label });
  assert.equal(await readSettings(store, space), null);
});

test("a model not granted, or past the day's budget, is refused before anything is sent", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  const vfs = createVfs(); vfs.fs.mkdir("/workspace", { recursive: true }); vfs.fs.writeFile("/workspace/a.js", "1\n");
  const pack = await buildPack({ kernels, fs: vfs.fs, items: [{ path: "a.js" }] });
  let sent = 0;
  const vault = { send: async () => { sent += 1; throw new Error("nothing should be sent"); } };
  const none = grantFor(null, "claude-opus-5-5");
  assert.equal(none, null);
  await assert.rejects(callModel({ kernels, vault, store, provider: { request: () => ({}) }, grant: null, pack, messages: [] }), (e) => e.code === "agent.model");
  let t = 0;
  const budget = dailyBudget({ budget: { perDay: 20000 } }, { now: () => t });
  const g = grantFor(settings, "claude-opus-5-5");
  budget.left = 5000;
  await assert.rejects(callModel({ kernels, vault, store, provider: g.provider, grant: g.grant, pack, messages: [], budget, maxTokens: 16000 }), (e) => e.answer === "refuse");
  t += 86400000;
  assert.equal(budget.left, 20000, "a new day starts full");
  assert.equal(sent, 0);
});

test("a project's .cursor/mcp.json: remote HTTPS servers carry over, local commands are named for the bridge", async () => {
  const { cursorMcpServers } = await import("../agent-grants.mjs");
  const out = cursorMcpServers(JSON.stringify({ mcpServers: {
    Docs: { url: "https://mcp.docs.example/mcp", headers: { Authorization: "Bearer ${env:DOCS}" } },
    plain: { url: "http://insecure.example/mcp" },
    git: { command: "npx", args: ["-y", "@modelcontextprotocol/server-git"] },
  } }));
  assert.deepEqual(out.remote, [{ name: "docs", url: "https://mcp.docs.example/mcp", headers: ["Authorization"] }]);
  assert.deepEqual(out.local, [{ name: "git", command: "npx -y @modelcontextprotocol/server-git" }]);
  assert.deepEqual(out.refused, ["plain: only HTTPS servers are reached from a browser"]);
  assert.deepEqual(cursorMcpServers("{nope").refused, ["mcp.json is not JSON"]);
});

test("HK-39 at load: the release's own toolchain opens; one an agent chose, or an unapproved other, is refused before anything loads", async () => {
  const { openHolospace, memoryBacking: mb } = await import("../holospace.mjs");
  const { readFile } = await import("node:fs/promises");
  const { fileURLToPath } = await import("node:url");
  const h = await openHolospace({ base: new URL("../", import.meta.url), fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: mb(), locks: null });
  let fetched = 0;
  const other = { label: `blake3:${"ab".repeat(32)}`, prismCode: "0.11.12", source: "https://example.invalid/", store: "kappa/", listing: "x.json" };
  for (const [opts, why] of [[{ pin: other, chooser: "agent", approval: "person" }, "an agent's choice"], [{ pin: other }, "unapproved"], [{ pin: other, approval: "workflow" }, "another release on the workflow's word"]]) {
    await assert.rejects(h.toolchain({ ...opts, fetchBytes: async () => { fetched += 1; return new Uint8Array(); } }).opened(), (e) => e.code === "toolchain.refused", why);
  }
  assert.equal(fetched, 0, "nothing was fetched for a refused toolchain");
});
