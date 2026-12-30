// Launch faults of 30 Dec 2026: the lobby Host check, notifications/initialized without a token,
// promote leaving diff stale, Q calling a type-check a proof, and Get the app on Linux.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { openBranch } from "../agent-branch.mjs";
import { qNext } from "../agent-q.mjs";
import { appLink, RELEASE_PAGE } from "../get-app.mjs";
import { openCore, answerMessage } from "../mcp-core.mjs";
import { mcpHandler } from "../mcp-bridge/hologram-mcp.mjs";
import { kernels } from "./helpers.mjs";

const coreBytes = new Uint8Array(await readFile(new URL("../mcp-bridge/hologram-core.wasm", import.meta.url)));
const meta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientInfo": { name: "launch", version: "1" }, "io.modelcontextprotocol/clientCapabilities": {} };

test("MCP 2026-07-28 at the public host is answered when that host is allowed, and refused when it is not", async () => {
  const core = await openCore(coreBytes);
  const list = { jsonrpc: "2.0", id: 1, method: "tools/list", params: { _meta: meta } };
  const discover = { jsonrpc: "2.0", id: 2, method: "server/discover", params: { _meta: meta } };
  const lobby = { key: new Uint8Array(32) };
  // Defect: the lobby told the core host gethologram.ai and gave no allow list, so both calls answered Forbidden: invalid Host.
  const denied = await answerMessage(core, list, { host: "gethologram.ai", state: { key: new Uint8Array(32) }, effects: { 1: async () => new Uint8Array([0]) } });
  assert.equal(denied.error?.message, "Forbidden: invalid Host");
  const listed = await answerMessage(core, list, { host: "gethologram.ai", allow: ["gethologram.ai"], state: lobby, effects: { 1: async () => new Uint8Array([0]) } });
  assert.equal(listed.error, undefined, JSON.stringify(listed));
  assert.ok(Array.isArray(listed.result.tools));
  const found = await answerMessage(core, discover, { host: "gethologram.ai", allow: ["gethologram.ai"], state: lobby, effects: { 1: async () => new Uint8Array([0]) } });
  assert.equal(found.error, undefined, JSON.stringify(found));
  const foreign = await answerMessage(core, list, { host: "evil.example", allow: ["gethologram.ai"], state: { key: new Uint8Array(32) }, effects: { 1: async () => new Uint8Array([0]) } });
  assert.equal(foreign.error?.message, "Forbidden: invalid Host");
});

test("notifications/initialized without a token is accepted and grants nothing", async () => {
  const asked = [];
  const page = { mcp: async (m) => { asked.push(m); return m.id === undefined ? null : { jsonrpc: "2.0", id: m.id, result: { tools: [] } }; } };
  const pool = { of: async () => page, lobby: async () => page, exists: async () => true };
  const server = createServer(mcpHandler({ pool, base: "http://127.0.0.1/mcp" }));
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  try {
    const url = `http://127.0.0.1:${server.address().port}/mcp`;
    const initialized = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) });
    assert.equal(initialized.status, 202, await initialized.text());
    assert.equal(asked.at(-1)?.method, "notifications/initialized");
    const write = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "write_file", arguments: { path: "x", content: "y" } } }) });
    assert.equal(write.status, 401);
  } finally {
    server.closeAllConnections();
    await new Promise((ok) => server.close(ok));
  }
});

test("promote moves the branch base, so diff is empty and a second promote is not a conflict", async () => {
  const live = createVfs();
  live.fs.mkdir("/workspace/app/src", { recursive: true });
  live.fs.writeFile("/workspace/prism.toml", "[application]\nname = \"kept\"\n");
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "launch" });
  await branch.write("app/src/Note.lex.tex", "\\begin{lexlean}{Note}\n\\end{lexlean}\n");
  assert.ok(branch.diff().some((c) => c.path === "app/src/Note.lex.tex" && c.change === "added"));
  await branch.judged("", async () => ({ status: 0, out: "{\"ok\":true}", err: "" }));
  const first = await branch.promote({ grant: true });
  assert.equal(first.answer, "apply", JSON.stringify(first));
  // Defect: promote wrote the live tree and left the base as it was, so diff still listed the added path.
  assert.deepEqual(branch.diff(), []);
  const second = await branch.promote({ grant: true });
  assert.equal(second.answer, "apply", JSON.stringify(second));
});

test("Q does not call a LexLean type-check a proof, and an unsettled theorem is undecided", () => {
  const typed = qNext("lexlean_check", { project: "app1" }, { answer: "ok", result: { status: 0 } });
  assert.match(typed, /not a proof/);
  assert.doesNotMatch(typed, /satisfied/);
  const unsettled = qNext("prism_check", { dir: "app1" }, { answer: "ok", result: { status: 1, report: { ok: false, diagnostics: [{ code: "proof.rejected", message: "not proved: no proof found (unsupported: this form of goal)" }] } } });
  assert.match(unsettled, /Undecided/);
});

test("Get the app gives Linux its AppImage, and the release page when the system is unknown", () => {
  const linux = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  assert.match(appLink({ platform: "Linux", arch: "x86", ua: linux }).href, /Hologram-linux-x86_64\.AppImage$/);
  assert.match(appLink({ platform: "Linux x86_64", ua: linux }).href, /Hologram-linux-x86_64\.AppImage$/);
  assert.equal(appLink({}).href, RELEASE_PAGE);
});
