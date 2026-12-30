// Launch faults of 30 Dec 2026: the lobby Host check, notifications/initialized without a token,
// promote leaving diff stale, Q calling a type-check a proof, and Get the app on Linux.
import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { filesOf, openBranch, standingOf, treeLabelOf } from "../agent-branch.mjs";
import { qNext } from "../agent-q.mjs";
import { appLink, RELEASE_PAGE } from "../get-app.mjs";
import { openCore, answerMessage } from "../mcp-core.mjs";
import { mcpHandler } from "../mcp-bridge/hologram-mcp.mjs";
import { openAgentTab } from "../agent-tab.mjs";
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

const judged = (branch) => branch.judged("", async () => ({ status: 0, out: "{\"ok\":true}", err: "" }));
async function opened(session, save) {
  const live = createVfs();
  live.fs.mkdir("/workspace/app/src", { recursive: true });
  live.fs.writeFile("/workspace/prism.toml", "[application]\nname = \"kept\"\n");
  live.fs.writeFile("/workspace/app/src/Note.lex.tex", "old\n");
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session, save });
  return { live, store, branch, opened: branch.base };
}

test("promote moves the branch base, so diff is empty and a second promote is not a conflict", async () => {
  const { branch } = await opened("launch");
  await branch.write("app/src/Note.lex.tex", "\\begin{lexlean}{Note}\n\\end{lexlean}\n");
  assert.ok(branch.diff().some((c) => c.path === "app/src/Note.lex.tex" && c.change === "modified"));
  await judged(branch);
  const first = await branch.promote({ grant: true });
  assert.equal(first.answer, "apply", JSON.stringify(first));
  // Defect: promote wrote the live tree and left the base as it was, so diff still listed the added path.
  assert.deepEqual(branch.diff(), []);
  const second = await branch.promote({ grant: true });
  assert.equal(second.answer, "apply", JSON.stringify(second));
});

test("promote of a deleted file moves the base, and a later read of base is the new label", async () => {
  const { live, store, branch, opened: before } = await opened("launch-del");
  await branch.remove("app/src/Note.lex.tex");
  await judged(branch);
  const done = await branch.promote({ grant: true });
  assert.equal(done.answer, "apply", JSON.stringify(done));
  assert.equal(live.fs.exists("/workspace/app/src/Note.lex.tex"), false);
  assert.deepEqual(branch.diff(), []);
  // Defect: `base: base.label` was a snapshot at open, so a reader after promote still saw the old label.
  assert.notEqual(branch.base, before);
  assert.equal(branch.base, treeLabelOf(filesOf(live, "/workspace")).label);
  const point = await branch.checkpoint("after delete");
  const record = JSON.parse(new TextDecoder().decode(await store.getBlob(point.label)));
  assert.equal(record.base, branch.base);
});

test("promote with only part of the changes leaves the rest on the branch", async () => {
  // Files in no Prism project carry no claim, so `only` may keep one path and leave the other.
  const live = createVfs();
  live.fs.mkdir("/workspace", { recursive: true });
  live.fs.writeFile("/workspace/one.txt", "one\n");
  live.fs.writeFile("/workspace/two.txt", "two\n");
  const branch = await openBranch({ kernels, store: openStore(memoryBacking(new Map()), kernels), live, session: "launch-only" });
  branch.vfs.fs.writeFile("/workspace/one.txt", "one kept\n");
  branch.vfs.fs.writeFile("/workspace/two.txt", "two later\n");
  const part = await branch.promote({ grant: true, only: ["one.txt"] });
  assert.equal(part.answer, "apply", JSON.stringify(part));
  assert.equal(new TextDecoder().decode(live.fs.readFile("/workspace/one.txt")), "one kept\n");
  assert.equal(new TextDecoder().decode(live.fs.readFile("/workspace/two.txt")), "two\n");
  assert.deepEqual(branch.diff().map((c) => c.path), ["two.txt"]);
  const rest = await branch.promote({ grant: true });
  assert.equal(rest.answer, "apply", JSON.stringify(rest));
  assert.deepEqual(branch.diff(), []);
  assert.equal(new TextDecoder().decode(live.fs.readFile("/workspace/two.txt")), "two later\n");
});

test("a person's edit between two promotes is still a conflict, including an edit during keep", async () => {
  const { live, branch } = await opened("launch-edit");
  await branch.write("app/src/Note.lex.tex", "first\n");
  await judged(branch);
  assert.equal((await branch.promote({ grant: true })).answer, "apply");
  live.fs.writeFile("/workspace/app/src/Note.lex.tex", "person\n");
  await branch.write("app/src/Note.lex.tex", "second\n");
  await judged(branch);
  const clash = await branch.promote({ grant: true });
  assert.equal(clash.answer, "conflict", JSON.stringify(clash));
  assert.equal(new TextDecoder().decode(live.fs.readFile("/workspace/app/src/Note.lex.tex")), "person\n");

  let gap = false;
  const hold = {};
  Object.assign(hold, await opened("launch-gap", async () => {
    if (gap) hold.live.fs.writeFile("/workspace/person.txt", "during keep\n");
  }));
  await hold.branch.write("app/src/Note.lex.tex", "promoted\n");
  await judged(hold.branch);
  gap = true;
  assert.equal((await hold.branch.promote({ grant: true })).answer, "apply");
  // Defect: the new base was read from the live tree after keep, so the person's file became the base.
  assert.equal(hold.live.fs.exists("/workspace/person.txt"), true);
  await hold.branch.write("app/src/Note.lex.tex", "again\n");
  await judged(hold.branch);
  const after = await hold.branch.promote({ grant: true });
  assert.equal(after.answer, "conflict", JSON.stringify(after));
});

test("undo after promote puts the base back, and another promote is not a conflict", async () => {
  const { live, branch } = await opened("launch-undo");
  await branch.write("app/src/Note.lex.tex", "promoted\n");
  await judged(branch);
  const done = await branch.promote({ grant: true });
  assert.equal(done.answer, "apply");
  const undone = await branch.undoPromote(done.undo, { as: standingOf(filesOf(live, "/workspace")) });
  assert.equal(undone.answer, "apply", JSON.stringify(undone));
  assert.equal(new TextDecoder().decode(live.fs.readFile("/workspace/app/src/Note.lex.tex")), "old\n");
  await judged(branch);
  const again = await branch.promote({ grant: true });
  assert.equal(again.answer, "apply", JSON.stringify(again));
  assert.equal(new TextDecoder().decode(live.fs.readFile("/workspace/app/src/Note.lex.tex")), "promoted\n");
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

const post = (port, body, headers = {}) => new Promise((resolve, reject) => {
  const req = request({ host: "127.0.0.1", port, path: "/mcp", method: "POST", headers: { "content-type": "application/json", host: `127.0.0.1:${port}`, ...headers } }, (res) => {
    let text = "";
    res.on("data", (c) => { text += c; });
    res.on("end", () => resolve({ status: res.statusCode, body: text ? JSON.parse(text) : null }));
  });
  req.on("error", reject);
  req.end(JSON.stringify(body));
});

test("openAgentTab allows the page's own host, and the bridge refuses a forged Host and a forged Origin", { timeout: 300_000 }, async () => {
  const had = globalThis.location;
  globalThis.location = { host: "gethologram.ai" };
  const fetchBytes = async (url) => new Uint8Array(await readFile(fileURLToPath(url)));
  const keep = (() => { const m = new Map(); return { get: async (k) => m.get(k), set: async (k, v) => void m.set(k, v) }; })();
  const open = { base: new URL("../", import.meta.url), fetchBytes, backing: memoryBacking() };
  try {
    // Defect: allow was taken from a caller-supplied host, so a forged name would have been admitted.
    const tab = await openAgentTab({ open, keep, fetch: async () => assert.fail("no network"), host: "evil.example" });
    const listed = await tab.mcp({ jsonrpc: "2.0", id: 1, method: "tools/list", params: { _meta: meta } });
    assert.equal(listed.error, undefined, JSON.stringify(listed));
    assert.ok(Array.isArray(listed.result.tools));
    const page = { mcp: (m) => tab.mcp(m) };
    const pool = { of: async () => page, lobby: async () => page, exists: async () => true };
    const server = createServer(mcpHandler({ pool, base: "https://gethologram.ai/mcp", hosts: ["gethologram.ai"] }));
    await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
    try {
      const port = server.address().port;
      const list = { jsonrpc: "2.0", id: 2, method: "tools/list", params: { _meta: meta } };
      const ok = await post(port, list, { host: "gethologram.ai" });
      assert.equal(ok.status, 200, JSON.stringify(ok.body));
      const forgedHost = await post(port, list, { host: "evil.example" });
      assert.equal(forgedHost.status, 403, JSON.stringify(forgedHost.body));
      assert.match(JSON.stringify(forgedHost.body), /invalid Host/);
      const forgedOrigin = await post(port, list, { host: "gethologram.ai", origin: "https://evil.example" });
      assert.equal(forgedOrigin.status, 403, JSON.stringify(forgedOrigin.body));
    } finally {
      server.closeAllConnections();
      await new Promise((ok) => server.close(ok));
    }
  } finally {
    if (had === undefined) delete globalThis.location;
    else globalThis.location = had;
  }
});
