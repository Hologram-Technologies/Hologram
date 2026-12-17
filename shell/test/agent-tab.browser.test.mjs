// An agent's own Hologram in a browser tab (agent.html, agent-tab.mjs; docs/AGENTS-MCP.md 8e), in Chromium, Firefox and
// WebKit: the agent drives the browser and calls `hologram.mcp(message)`. Its Prism ID and its holospaces are the
// browser's: after a reload they are still there. MCP 2026-07-28 is answered by the UOR core in the page. Nothing
// leaves the browser. Each test names the defect that would make it fail.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? `${execSync("npm root -g", { encoding: "utf8" }).trim()}/playwright/index.mjs`;
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".holo": "application/octet-stream" };
const server = createServer(async (request, response) => {
  try {
    const path = resolve(root, "." + new URL(request.url, "http://localhost").pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

const META = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientInfo": { name: "gate", version: "1" }, "io.modelcontextprotocol/clientCapabilities": {} };
/** One call as an agent driving the page makes it: older revisions through initialize, 2026-07-28 through the core. */
const mcp = (page, method, params = {}, { core = false } = {}) => page.evaluate(async ({ method, params, meta }) => {
  await hologram.ready;
  return hologram.mcp({ jsonrpc: "2.0", id: 1, method, params: meta ? { ...params, _meta: meta } : params });
}, { method, params, meta: core ? META : null });
const tool = async (page, name, args, options) => { const r = await mcp(page, "tools/call", { name, arguments: args }, options); const text = r.result?.content?.[0]?.text ?? JSON.stringify(r.error); let json = null; try { json = JSON.parse(text); } catch { /* words */ } return { r, text, json }; };

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: Q is an agent's point of contact: greets it, makes its Prism ID with no human, guides each step, and says what a wrong call takes`, { timeout: 240_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await (await browser.newContext()).newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.goto(`${origin}/agent.html`);
      await page.waitForFunction(() => document.getElementById("state").textContent.startsWith("Ready"), null, { timeout: 120_000 });
      const init = await mcp(page, "initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "q" } });
      assert.match(init.result.instructions, /I'm Q/);
      const welcome = (await mcp(page, "resources/read", { uri: "hologram://welcome" })).result.contents[0].text;
      assert.match(welcome, /prism_check/);
      assert.doesNotMatch(welcome, /\bprism\.check\b/, "the welcome names tools as they are called");
      const listed = (await mcp(page, "tools/list")).result.tools;
      assert.equal(listed[0].name, "q", "Q is the first tool an agent sees");
      // Defect: a dotted name in what an agent reads, where it must call the underscored one.
      assert.ok(!listed.some((t) => /\bprism\.(init|check|build|register)\b/.test(t.description)), "descriptions name tools as they are called");
      // The first call: Q makes the Prism ID, with no person and no passkey, and greets.
      const hello = (await tool(page, "q", {})).json;
      assert.match(hello.prism, /^sha256:[0-9a-f]{64}$/);
      assert.match(hello.q, /^Hello, I'm Q/);
      assert.match(hello.q, /made your Prism ID/);
      assert.equal((await tool(page, "account", { action: "status" })).json.prism, hello.prism);
      assert.match((await tool(page, "q", {})).json.q, /^Hello again, I'm Q/);
      assert.match((await tool(page, "q", { ask: "how do I register a theorem?" })).json.q, /prism_register/);
      // Defect: a wrong argument passed on to fail as something else (cd: undefined). Q names what the tool takes.
      const wrong = (await tool(page, "lexlean_check", { dir: "app1" })).json;
      assert.equal(wrong.error, "tool.arguments");
      assert.match(wrong.message, /lexlean_check takes \{project: string/);
      assert.match(wrong.message, /does not take dir, use only \{project, files, all\}; it needs project/);
      // Q's next step, after each step.
      const made = (await tool(page, "prism_init", { dir: "app1", name: "app1" })).json;
      assert.match(made.q, /write your model in app1\/app\/src\/App\.lex\.tex/);
      assert.match((await tool(page, "q", {})).json.q, /Your Prism projects here: app1/);
      const check = (await tool(page, "lexlean_check", { project: "app1" })).json;
      assert.match(check.q ?? "", /prism_check/, JSON.stringify(check).slice(0, 400));
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  test(`${name}: an agent opens its Hologram in a tab, makes its Prism ID and a holospace, and finds both after a reload`, { timeout: 240_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const context = await browser.newContext();
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.goto(`${origin}/agent.html`);
      await page.waitForFunction(() => document.getElementById("state").textContent.startsWith("Ready") || document.getElementById("state").textContent.startsWith("Hologram could not"), null, { timeout: 120_000 });
      assert.match(await page.textContent("#state"), /^Ready in \d+ ms/, errors.join("\n"));
      const init = await mcp(page, "initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "gate" } });
      assert.equal(init.result.protocolVersion, "2025-11-25");
      const listed = (await mcp(page, "tools/list")).result.tools.map((t) => t.name);
      for (const t of ["account", "space", "promote", "agent_run", "prism_check", "write_file"]) assert.ok(listed.includes(t), t);
      // The account: no person, no passkey; the account word decides (HK-94).
      const made = (await tool(page, "account", { action: "create" })).json;
      assert.equal(made.kind, "agent");
      const status = (await tool(page, "account", { action: "status" })).json;
      assert.equal(status.kept, "the browser this Hologram runs in");
      // Defect: an agent told its account is gone while it is kept. Deleting is refused by name, and nothing changes.
      const deleted = (await tool(page, "account", { action: "delete" })).json;
      assert.equal(deleted.error, "account.delete-unavailable", JSON.stringify(deleted));
      assert.equal(deleted.message, "Nothing was deleted. Hologram cannot delete an agent's files or ID yet.");
      assert.deepEqual((await tool(page, "account", { action: "status" })).json, status, "the account is as it was");
      // A holospace of its own, a LexLean module written on its branch and kept.
      assert.equal((await tool(page, "space", { action: "new", name: "notes" })).json.open, "notes");
      assert.equal((await tool(page, "write_file", { path: "prism.toml", content: "x" })).json.error, "agent.source", "Q's rule: an agent writes LexLean only, in a Prism project");
      assert.equal((await tool(page, "promote", {})).r.result.isError, false);
      // Defect: an account or a holospace that does not outlive the page.
      await page.reload();
      await page.waitForFunction(() => document.getElementById("state").textContent.startsWith("Ready"), null, { timeout: 120_000 });
      assert.equal((await tool(page, "account", { action: "status" })).json.prism, made.prism, "the browser kept the account");
      assert.deepEqual((await tool(page, "space", { action: "list" })).json.spaces, ["home", "notes"]);
      // MCP 2026-07-28, answered by the UOR core in the page: discovery, and the core's own refusal of an unknown tool.
      const discover = await mcp(page, "server/discover", {}, { core: true });
      assert.equal(discover.result._meta["io.modelcontextprotocol/serverInfo"].name, "hologram");
      assert.equal((await mcp(page, "tools/call", { name: "nope", arguments: {} }, { core: true })).error.code, -32602);
      assert.equal((await tool(page, "list_files", { dir: "" }, { core: true })).r.result.isError, undefined);
      // The console, as an agent that types and clicks uses it: a message in the box, Send, the answer on the page.
      await page.fill("#message", JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "account", arguments: { action: "status" } } }));
      await page.click("#send");
      await page.waitForFunction(() => document.getElementById("answer").textContent.includes('"jsonrpc"'), null, { timeout: 30_000 });
      assert.match(await page.textContent("#answer"), new RegExp(made.prism.replace("sha256:", "")));
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
