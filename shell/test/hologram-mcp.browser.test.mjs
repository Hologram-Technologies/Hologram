// gethologram.ai/mcp (hologram-mcp.mjs; docs/AGENTS-MCP.md 8f) as a cloud agent calls it: over HTTPS-style POSTs, first
// with no token, then with the token its account gave it, by header and in the address, across a restart of the server.
// Each agent is its own tab; the server keeps only its token's hash. Each case names the defect that would break it.
import assert from "node:assert/strict";
import { execSync, spawn } from "node:child_process";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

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

function serve(data, port) {
  const child = spawn(process.execPath, [fileURLToPath(new URL("../mcp-bridge/hologram-mcp.mjs", import.meta.url)), "--site", siteUrl, "--data", data, "--port", String(port), "--host", "127.0.0.1", "--engine", ENGINE, "--base", `http://127.0.0.1:${port}/mcp`], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PLAYWRIGHT_MODULE } });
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
    assert.match(refused.body.error.message, /account/);
    // The account: the token comes back once.
    const made = await post(mcp, rpc("tools/call", { name: "account", arguments: { action: "create" } }));
    assert.equal(made.status, 200, JSON.stringify(made.body));
    const { connect } = made.body.result.structuredContent;
    assert.match(connect.token, /^[A-Za-z0-9_-]{43}$/);
    const prism = JSON.parse(made.body.result.content[0].text).prism;
    // Defect: the token kept on disk. Only its hash names the agent's folder.
    const folders = await readdir(join(data, "agents"));
    assert.equal(folders.length, 1);
    assert.ok(!folders[0].includes(connect.token) && /^[0-9a-f]{64}$/.test(folders[0]));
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
    // A restart: the agent's tab opens again on its profile, and its account and work are there.
    await server.stop();
    server = serve(data, port);
    await server.up;
    const again = await post(`${mcp}/${connect.token}`, rpc("tools/call", { name: "account", arguments: { action: "status" } }));
    assert.equal(JSON.parse(again.body.result.content[0].text).prism, prism, server.err());
  } finally { await server.stop(); await rm(data, { recursive: true, force: true }).catch(() => {}); }
});
