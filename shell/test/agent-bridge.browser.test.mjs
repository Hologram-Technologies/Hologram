// An outside agent joins a holospace from the AI settings (docs/HOLO-BUILD-PLAN.md, step 1.3a), in Chromium, Firefox
// and WebKit, under the shell page's own policy: the person names the port of the bridge they run, the page connects
// to this machine alone, the bridge's fingerprint is shown in full, and nothing is paired until the person presses.
// Read only cannot write; "edit its branch" writes the branch and never the person's files; a refusal pairs nothing;
// a pairing ends with its connection, so connecting again asks again. The bridge is the real program, as a process.
import assert from "node:assert/strict";
import { execSync, spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
// space.html's own directives for scripts, workers, Trusted Types, and the loopback sockets it already admits.
const POLICY = "default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://127.0.0.1:*; worker-src 'self' blob:; require-trusted-types-for 'script'; trusted-types holospace";
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/bridge-test.html") { response.setHeader("content-type", "text/html"); response.setHeader("content-security-policy", POLICY); return response.end("<!doctype html><meta charset=\"utf-8\"><title>bridge</title><div id=\"root\"></div>"); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

/** The page as space.mjs joins it: the kernels, an agent's branch and tools, the bridge link, the AI settings panel. */
const open = (page) => page.evaluate(async () => {
  const { onDemandOf, openKernels } = await import("./kernel.mjs");
  const { memoryBacking, openStore } = await import("./store.mjs");
  const { scriptURL } = await import("./trusted-types.mjs");
  const { createVfs } = await import("./vfs.mjs");
  const { openBranch } = await import("./agent-branch.mjs");
  const { agentTools } = await import("./agent-tools.mjs");
  const { agentPanel, secretsOf, bridgeLink } = await import("./agent-panel.mjs");
  const bytes = async (p) => new Uint8Array(await (await fetch(p)).arrayBuffer());
  const pinned = await (await fetch("kernels/kernel.json")).json();
  const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
  const store = openStore(memoryBacking(new Map()), kernels);
  const live = createVfs(); live.fs.mkdir("/workspace", { recursive: true }); live.fs.writeFile("/workspace/hello.txt", "hi\n");
  // A Prism project, the person's: an agent writes only its LexLean modules (HK-71).
  live.fs.mkdir("/workspace/app", { recursive: true }); live.fs.writeFile("/workspace/app/prism.toml", "[app]\nname = \"app\"\n"); live.fs.writeFile("/workspace/app/model.lex.tex", "% a model\n");
  const branch = await openBranch({ kernels, store, live, session: "bridge-ui" });
  const tools = agentTools({ kernels, branch, store });
  const enc = new TextEncoder();
  const skill = async () => new Map([["SKILL.md", enc.encode("---\nname: prism\ndescription: The skill.\n---\n\n# Prism\n")]]);
  let offered = null; // no agent until the editor has opened, as in the page
  const bridge = bridgeLink({ kernels, tools: () => offered, skill });
  const secrets = secretsOf(new Worker(scriptURL("./secret-worker.mjs"), { type: "module" }));
  await agentPanel({ root: document.getElementById("root"), secrets, store, space: `blake3:${"ef".repeat(32)}`, bridge });
  Object.assign(globalThis, { live, branch, bridge, offer: () => { offered = tools; } });
});

for (const [i, name] of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",").entries()) {
  test(`${name}: an outside agent is paired from the AI settings only on the person's press, with the class they chose`, { timeout: 240_000 }, async () => {
    const port = 18900 + i * 3 + Math.floor(Math.random() * 400);
    const dir = await mkdtemp(join(tmpdir(), "hs-bridge-ui-"));
    const child = spawn(process.execPath, [fileURLToPath(new URL("../mcp-bridge/bridge.mjs", import.meta.url)), "--port", String(port), "--origin", origin, "--key", join(dir, "key.json")], { stdio: ["pipe", "pipe", "pipe"] });
    let err = "";
    child.stderr.on("data", (d) => { err += d; });
    const out = [];
    let pending = "";
    child.stdout.on("data", (d) => { pending += d; let k; while ((k = pending.indexOf("\n")) >= 0) { out.push(JSON.parse(pending.slice(0, k))); pending = pending.slice(k + 1); } });
    const send = (msg) => { child.stdin.write(`${JSON.stringify(msg)}\n`); };
    const answered = (id, within = 20_000) => new Promise((ok) => { const began = Date.now(); const t = setInterval(() => { const a = out.find((x) => x.id === id); if (a || Date.now() - began > within) { clearInterval(t); ok(a ?? null); } }, 10); });
    const call = (msg, within) => { send(msg); return answered(msg.id, within); };
    const browser = await playwright[name].launch();
    try {
      await new Promise((ok, no) => { const t = setTimeout(() => no(new Error(`bridge did not start: ${err}`)), 15000); const check = () => { if (err.includes("waiting for your holospace")) { clearTimeout(t); ok(); } }; child.stderr.on("data", check); check(); });
      const fp = /whole: ([0-9a-f]{64})/.exec(err)[1];
      const page = await browser.newPage();
      const violations = [];
      page.on("console", (m) => { if (/trusted|content security policy|refused to/i.test(m.text()) && !/unknown directive/i.test(m.text())) violations.push(m.text()); });
      await page.goto(`${origin}/bridge-test.html`);
      await open(page);
      const status = () => page.textContent("#agent-bridge-status");
      const says = (re) => page.waitForFunction((source) => new RegExp(source).test(document.getElementById("agent-bridge-status").textContent), re.source, { timeout: 20_000 });
      assert.equal(await status(), "Not connected.");

      // No agent yet (the editor has not opened): nothing is connected, and the person is told why.
      await page.fill("#agent-bridge-port", String(port));
      await page.click("#agent-bridge-connect");
      await says(/open the editor first/);
      await page.evaluate(() => globalThis.offer());
      // A port nothing listens on: said, and nothing paired.
      await page.fill("#agent-bridge-port", String(port + 1));
      await page.click("#agent-bridge-connect");
      await says(/Nothing answers on this machine's port/);

      // The bridge the person runs: its fingerprint in full, and nothing paired until they press.
      await page.fill("#agent-bridge-port", String(port));
      await page.click("#agent-bridge-connect");
      await page.waitForSelector("#agent-bridge-fingerprint");
      assert.equal((await page.textContent("#agent-bridge-fingerprint")).replace(/\s+/g, ""), fp, "the fingerprint the bridge printed, whole");
      assert.equal(await status(), "Waiting for your answer.");
      await call({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {} } });
      send({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
      assert.equal(await answered(2, 700), null, "no tool is listed before the person has answered");

      // Read only: it reads, it is handed the skill, it cannot write.
      await page.click("#agent-bridge-read");
      await says(/Paired with .*read only/);
      assert.ok((await answered(2)).result.tools.some((t) => t.name === "read_file"), "the call that waited is answered once paired");
      const read = await call({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "read_file", arguments: { path: "hello.txt" } } });
      assert.equal(JSON.parse(read.result.content[0].text), "hi\n");
      const skill = await call({ jsonrpc: "2.0", id: 4, method: "prompts/get", params: { name: "prism" } });
      assert.match(skill.result.messages[0].content.text, /# Prism/);
      const refusedWrite = await call({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "write_file", arguments: { path: "hello.txt", content: "no\n" } } });
      assert.equal(refusedWrite.result.isError, true, "a read-only pairing does not write");

      // A pairing ends with its connection: connecting again asks again. This time, to edit its branch.
      await page.click("#agent-bridge-disconnect");
      await says(/^Not connected\.$/);
      await page.click("#agent-bridge-connect");
      await page.waitForSelector("#agent-bridge-fingerprint");
      await page.click("#agent-bridge-write");
      await says(/Paired with .*edit its own branch/);
      const write = await call({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "write_file", arguments: { path: "app/model.lex.tex", content: "% changed\n" } } });
      assert.equal(write.result.isError, false, JSON.stringify(write));
      const files = await page.evaluate(() => { const d = new TextDecoder(); return [d.decode(globalThis.branch.vfs.fs.readFile("/workspace/app/model.lex.tex")), d.decode(globalThis.live.fs.readFile("/workspace/app/model.lex.tex"))]; });
      assert.deepEqual(files, ["% changed\n", "% a model\n"], "the branch has the change; the person's file does not");
      // Anything but a LexLean module is refused to the agent, whatever its pairing (HK-71).
      const other = await call({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "write_file", arguments: { path: "hello.txt", content: "no\n" } } });
      assert.equal(other.result.isError, true, JSON.stringify(other));

      // A refusal pairs nothing, and the bridge is told.
      await page.click("#agent-bridge-disconnect");
      await says(/^Not connected\.$/);
      await page.click("#agent-bridge-connect");
      await page.waitForSelector("#agent-bridge-fingerprint");
      await page.click("#agent-bridge-refuse");
      await says(/^Not paired/);
      // The bridge's own word arrives on its stderr a moment after the page's status changes.
      for (let waited = 0; waited < 5000 && !/the holospace refused the bridge/.test(err); waited += 25) await new Promise((r) => setTimeout(r, 25));
      assert.match(err, /the holospace refused the bridge/);
      assert.equal(await page.isVisible("#agent-bridge-pair"), false);
      assert.deepEqual(violations, [], "nothing the page's policy refuses was asked for");
    } finally { await browser.close(); child.kill(); await rm(dir, { recursive: true, force: true }).catch(() => {}); }
  });
}
