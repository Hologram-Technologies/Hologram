// gethologram.ai/mcp (hologram-mcp.mjs; docs/AGENTS-MCP.md 8f) as a cloud agent calls it: over HTTPS-style POSTs, first
// with no token, then with the token its account gave it, by header and in the address, across a restart of the server.
// Each agent is its own tab; the server keeps only its token's hash. Each case names the defect that would break it.
import assert from "node:assert/strict";
import { execSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { openHologramCore } from "../mcp-bridge/hologram-agent.mjs";
import { mcpHandler } from "../mcp-bridge/hologram-mcp.mjs";
import test from "./browser-test.mjs";

const PLAYWRIGHT_MODULE = process.env.PLAYWRIGHT_MODULE ?? `${execSync("npm root -g", { encoding: "utf8" }).trim()}/playwright/index.mjs`;
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const site = createServer(async (request, response) => {
  try {
    const path = resolve(root, "." + new URL(request.url, "http://localhost").pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => site.listen(0, "127.0.0.1", done));
const siteUrl = `http://127.0.0.1:${site.address().port}`;
test.after(() => site.close());

// The server's tabs in the browser this run tests: a run installs only its own (shell-test.yml).
const ENGINE = (process.env.BROWSERS ?? "chromium").split(",")[0];

function serve(data, port, env = {}) {
  const child = spawn(process.execPath, [fileURLToPath(new URL("../mcp-bridge/hologram-mcp.mjs", import.meta.url)), "--site", siteUrl, "--data", data, "--port", String(port), "--host", "127.0.0.1", "--engine", ENGINE, "--base", `http://127.0.0.1:${port}/mcp`], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PLAYWRIGHT_MODULE, ...env } });
  let err = "";
  child.stderr.on("data", (d) => { err += d; });
  const up = new Promise((ok, no) => { const t = setTimeout(() => no(new Error(`did not start: ${err}`)), 30_000); child.stderr.on("data", () => { if (err.includes("listening")) { clearTimeout(t); ok(); } }); });
  return { up, err: () => err, stop: () => new Promise((ok) => { child.once("exit", ok); child.kill(); }) };
}
const post = async (url, message, headers = {}) => {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers }, body: JSON.stringify(message) });
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : null };
};
const rpc = (method, params = {}, id = 1) => ({ jsonrpc: "2.0", id, method, params });

test(`${ENGINE}: a cloud agent: discovers with no token, makes its account, works by header or address, and keeps it across a restart`, { timeout: 300_000 }, async () => {
  const data = await mkdtemp(join(tmpdir(), "hmcp-"));
  const port = 18700 + Math.floor(Math.random() * 500);
  const mcp = `http://127.0.0.1:${port}/mcp`;
  let server = serve(data, port);
  try {
    await server.up;
    // As ChatGPT's connector starts: initialize and tools/list, with no token.
    const init = await post(mcp, rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "chatgpt-like" } }));
    assert.equal(init.status, 200, server.err());
    assert.equal(init.body.result.serverInfo.name, "hologram");
    const names = (await post(mcp, rpc("tools/list"))).body.result.tools.map((t) => t.name);
    assert.ok(names.includes("account") && names.includes("prism_check"));
    // Defect: anything beyond looking, without an account.
    const refused = await post(mcp, rpc("tools/call", { name: "read_file", arguments: { path: "x" } }));
    assert.equal(refused.status, 401);
    assert.match(refused.body.error.message, /call the tool q/);
    // The account: the token comes back once.
    // Defect: a caller choosing its own token, as only gethologram.ai's Worker may (HOLOGRAM_INTERNAL).
    const made = await post(mcp, rpc("tools/call", { name: "account", arguments: { action: "create" } }), { "x-hologram-issue": "C".repeat(43) });
    assert.equal(made.status, 200, JSON.stringify(made.body));
    const { connect } = made.body.result.structuredContent;
    assert.match(connect.token, /^[A-Za-z0-9_-]{43}$/);
    assert.notEqual(connect.token, "C".repeat(43));
    const prism = JSON.parse(made.body.result.content[0].text).prism;
    // Q, an agent's point of contact: its first q, with no token, makes a second agent's Prism ID and gives its token,
    // with Q's greeting; that agent is not the first.
    const greeted = await post(mcp, rpc("tools/call", { name: "q", arguments: {} }));
    assert.equal(greeted.status, 200, JSON.stringify(greeted.body).slice(0, 300));
    const hello = JSON.parse(greeted.body.result.content[0].text);
    assert.match(hello.q, /^Hello, I'm Q/);
    assert.notEqual(hello.prism, prism);
    const second = greeted.body.result.structuredContent.connect.token;
    assert.match(second, /^[A-Za-z0-9_-]{43}$/);
    const qAgain = await post(mcp, rpc("tools/call", { name: "q", arguments: {} }), { authorization: `Bearer ${second}` });
    assert.equal(JSON.parse(qAgain.body.result.content[0].text).prism, hello.prism);
    // Defect: the token kept on disk. Only its hash names the agent's folder.
    const folders = await readdir(join(data, "agents"));
    assert.equal(folders.length, 2, "one folder per agent: the account's and Q's");
    for (const f of folders) assert.ok(!f.includes(connect.token) && !f.includes(second) && /^[0-9a-f]{64}$/.test(f));
    // As xAI's API would: Authorization: Bearer. As a connector that sets no header: the token in the address.
    const byHeader = await post(mcp, rpc("tools/call", { name: "account", arguments: { action: "status" } }), { authorization: `Bearer ${connect.token}` });
    assert.equal(JSON.parse(byHeader.body.result.content[0].text).prism, prism);
    const byAddress = await post(`${mcp}/${connect.token}`, rpc("tools/call", { name: "prism_init", arguments: { dir: "app1", name: "app1" } }));
    assert.notEqual(byAddress.body.result.isError, true, JSON.stringify(byAddress.body).slice(0, 400));
    // MCP 2026-07-28 through the UOR core in the agent's tab.
    const meta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientInfo": { name: "x", version: "1" }, "io.modelcontextprotocol/clientCapabilities": {} };
    const discover = await post(`${mcp}/${connect.token}`, rpc("server/discover", { _meta: meta }));
    assert.equal(discover.body.result._meta["io.modelcontextprotocol/serverInfo"].name, "hologram");
    // The same over real HTTP headers: the UOR core checks the request at the server, then the call goes to the tab.
    const h2026 = (method, name) => ({ authorization: `Bearer ${connect.token}`, "mcp-protocol-version": "2026-07-28", "mcp-method": method, ...(name ? { "mcp-name": name } : {}) });
    const viaCore = await post(mcp, rpc("tools/call", { name: "list_files", arguments: { dir: "app1/app/src" }, _meta: meta }), h2026("tools/call", "list_files"));
    assert.equal(viaCore.status, 200, JSON.stringify(viaCore.body));
    assert.match(viaCore.body.result.content[0].text, /App\.lex\.tex/);
    // Defect: a header that says another tool than the body. The core refuses it before any tab is asked.
    const mismatched = await post(mcp, rpc("tools/call", { name: "list_files", arguments: { dir: "" }, _meta: meta }), h2026("tools/call", "read_file"));
    assert.equal(mismatched.status, 400);
    // Defects: a token that is not one, or no Hologram's; a call from a page of another site.
    assert.equal((await post(mcp, rpc("tools/list"), { authorization: "Bearer nope" })).status, 401);
    assert.equal((await post(mcp, rpc("tools/list"), { authorization: `Bearer ${"A".repeat(43)}` })).status, 401);
    assert.equal((await post(mcp, rpc("tools/list"), { origin: "https://evil.example" })).status, 403);
    // A DELETE is answered 405, as MCP allows, and the agent goes on working.
    const deleted = await fetch(`${mcp}/${connect.token}`, { method: "DELETE" });
    assert.equal(deleted.status, 405);
    assert.equal(deleted.headers.get("allow"), "POST");
    assert.equal((await post(`${mcp}/${connect.token}`, rpc("tools/list"))).status, 200);
    // Defect: an agent's profile readable from outside. Without HOLOGRAM_INTERNAL there is no such path.
    assert.equal((await fetch(`http://127.0.0.1:${port}/_hologram/profile/${folders[0]}`)).status, 404);
    // A restart: the agent's tab opens again on its profile, and its account and work are there.
    await server.stop();
    server = serve(data, port);
    await server.up;
    const again = await post(`${mcp}/${connect.token}`, rpc("tools/call", { name: "account", arguments: { action: "status" } }));
    assert.equal(JSON.parse(again.body.result.content[0].text).prism, prism, server.err());
  } finally { await server.stop(); await rm(data, { recursive: true, force: true }).catch(() => {}); }
});

// Behind gethologram.ai's Worker (deploy/worker), each agent's container loses its disk when it sleeps: the Worker
// makes the token, takes the profile with GET before the container sleeps, and gives it back with PUT to the next.
test(`${ENGINE}: behind the Worker, an account made with the Worker's token outlives its container through its profile`, { timeout: 300_000 }, async () => {
  const first = await mkdtemp(join(tmpdir(), "hmcp-a-"));
  const second = await mkdtemp(join(tmpdir(), "hmcp-b-"));
  const port = 19300 + Math.floor(Math.random() * 500);
  const mcp = `http://127.0.0.1:${port}/mcp`;
  const token = "Hk".repeat(21) + "x";
  const hash = createHash("sha256").update(token).digest("hex");
  let server = serve(first, port, { HOLOGRAM_INTERNAL: "1" });
  try {
    await server.up;
    const made = await post(mcp, rpc("tools/call", { name: "account", arguments: { action: "create" } }), { "x-hologram-issue": token });
    assert.equal(made.body.result.structuredContent.connect.token, token, JSON.stringify(made.body).slice(0, 300));
    const prism = JSON.parse(made.body.result.content[0].text).prism;
    // The Worker takes the profile: the tab is closed first, so the browser has written it out.
    const taken = await fetch(`http://127.0.0.1:${port}/_hologram/profile/${hash}`);
    assert.equal(taken.status, 200);
    const tar = new Uint8Array(await taken.arrayBuffer());
    assert.ok(tar.length > 1024, `a profile of ${tar.length} bytes`);
    // Defects: a profile path that is not a hash; another verb.
    assert.equal((await fetch(`http://127.0.0.1:${port}/_hologram/profile/../x`)).status, 404);
    assert.equal((await fetch(`http://127.0.0.1:${port}/_hologram/profile/${hash}`, { method: "POST" })).status, 405);
    // The container sleeps: its disk is gone. The next starts empty, and the Worker gives the profile back.
    await server.stop();
    server = serve(second, port, { HOLOGRAM_INTERNAL: "1" });
    await server.up;
    assert.equal((await post(mcp, rpc("tools/call", { name: "account", arguments: { action: "status" } }), { authorization: `Bearer ${token}` })).status, 401, "before the profile is back, no Hologram has the token");
    // The Worker asks whether this container holds the profile before each request; an empty one says not.
    assert.equal((await fetch(`http://127.0.0.1:${port}/_hologram/profile/${hash}`, { method: "HEAD" })).status, 404);
    const put = await fetch(`http://127.0.0.1:${port}/_hologram/profile/${hash}`, { method: "PUT", body: tar }).catch((e) => { throw new Error(`${e.cause?.message ?? e.message}: ${server.err()}`); });
    assert.equal(put.status, 204);
    assert.equal((await fetch(`http://127.0.0.1:${port}/_hologram/profile/${hash}`, { method: "HEAD" })).status, 200);
    const again = await post(mcp, rpc("tools/call", { name: "account", arguments: { action: "status" } }), { authorization: `Bearer ${token}` });
    assert.equal(JSON.parse(again.body.result.content[0].text).prism, prism, server.err());
  } finally {
    await server.stop();
    for (const d of [first, second]) await rm(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch(() => {});
  }
});

// A tab keeps the page it loaded until it closes, so the server can meet a page older than itself. Here a stand-in page
// lists and refuses as an older one does, with no browser.
test("a page older than the server: its tools and its refusals reach the caller as it gave them", async () => {
  const account = { name: "account", description: "an older page's own words", inputSchema: { type: "object", properties: { action: { type: "string", enum: ["status", "create", "model"] } }, required: ["action"], additionalProperties: false } };
  const refusal = { content: [{ type: "text", text: JSON.stringify({ error: "account.action", message: "action is status, create or model" }) }], isError: true };
  const status = { content: [{ type: "text", text: JSON.stringify({ prism: "p", kept: "this browser" }) }], isError: false };
  const asked = [];
  const page = { mcp: async (message) => {
    asked.push(message);
    return { jsonrpc: "2.0", id: message.id, result: message.method === "tools/list" ? { tools: [account] } : message.params.arguments.action === "status" ? status : refusal };
  } };
  const pool = { of: async () => page, lobby: async () => page, exists: async () => true };
  const server = createServer(mcpHandler({ pool, base: "http://127.0.0.1/mcp", core: await openHologramCore(), hosts: ["127.0.0.1"] }));
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  try {
    const mcp = `http://127.0.0.1:${server.address().port}/mcp`;
    const bearer = { authorization: `Bearer ${"A".repeat(43)}` };
    const call = (action, extra = {}) => rpc("tools/call", { name: "account", arguments: { action }, ...extra });
    // Defect: the server listing tools of its own, which the page does not have.
    assert.deepEqual((await post(mcp, rpc("tools/list"), bearer)).body.result, { tools: [account] });
    assert.deepEqual((await post(mcp, call("status"), bearer)).body.result, status);
    // Defect: a delete answered by the server, or the page's refusal turned into a success.
    assert.deepEqual((await post(mcp, call("delete"), bearer)).body.result, refusal);
    assert.deepEqual(asked.at(-1), call("delete"), "the page is asked what the caller asked");
    // An HTTP DELETE is the server's alone to answer: the page is not asked.
    const before = asked.length;
    assert.equal((await fetch(mcp, { method: "DELETE", headers: bearer })).status, 405);
    assert.equal(asked.length, before);
    // MCP 2026-07-28: refused by the core or by the page, never a success.
    const meta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientInfo": { name: "x", version: "1" }, "io.modelcontextprotocol/clientCapabilities": {} };
    const h2026 = { ...bearer, "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/call", "mcp-name": "account" };
    const kept = await post(mcp, call("status", { _meta: meta }), h2026);
    assert.equal(kept.body.result.content[0].text, status.content[0].text, JSON.stringify(kept.body));
    const { result, error } = (await post(mcp, call("delete", { _meta: meta }), h2026)).body;
    assert.ok(error || result.isError === true, JSON.stringify(result));
  } finally { server.closeAllConnections(); await new Promise((done) => server.close(done)); }
});
