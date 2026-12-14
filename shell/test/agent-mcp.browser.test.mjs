// An external agent drives a holospace tab in Chromium, Firefox and WebKit (docs/CURSOR-PARITY.md 1.10): the bridge
// runs as the person's own process; the page opens the pinned kernels, an agent branch and its tools, connects to the
// bridge over a real WebSocket on loopback, pairs on the person's yes (here: the fingerprint the bridge printed), and
// answers MCP tools/call written to the bridge's stdin. A write lands on the branch, not the live tree.
import assert from "node:assert/strict";
import { execSync, spawn } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/agent-test.html") { response.setHeader("content-type", "text/html"); return response.end("<!doctype html><meta charset=\"utf-8\"><title>agent</title>"); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

for (const [i, name] of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",").entries()) {
  test(`${name}: an MCP client's tools/call reaches the tab over the bridge, signed both ways, and writes only the branch`, { timeout: 180_000 }, async () => {
    const port = 18400 + i + Math.floor(Math.random() * 500);
    const dir = await mkdtemp(join(tmpdir(), "hs-bridge-b-"));
    const child = spawn(process.execPath, [fileURLToPath(new URL("../mcp-bridge/bridge.mjs", import.meta.url)), "--port", String(port), "--origin", origin, "--key", join(dir, "key.json")], { stdio: ["pipe", "pipe", "pipe"] });
    let err = "";
    child.stderr.on("data", (d) => { err += d; });
    const browser = await playwright[name].launch();
    try {
      await new Promise((ok, no) => { const t = setTimeout(() => no(new Error(`bridge did not start: ${err}`)), 15000); const check = () => { if (err.includes("waiting for your holospace")) { clearTimeout(t); ok(); } }; child.stderr.on("data", check); check(); });
      const fp = /whole: ([0-9a-f]{64})/.exec(err)[1];
      const page = await browser.newPage();
      await page.goto(`${origin}/agent-test.html`);
      await page.evaluate(async ({ port, fp }) => {
        const { onDemandOf, openKernels } = await import("./kernel.mjs");
        const bytes = async (p) => new Uint8Array(await (await fetch(p)).arrayBuffer());
        const pinned = await (await fetch("kernels/kernel.json")).json();
        const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
        const { memoryBacking, openStore } = await import("./store.mjs");
        const { createVfs } = await import("./vfs.mjs");
        const { openBranch } = await import("./agent-branch.mjs");
        const { agentTools } = await import("./agent-tools.mjs");
        const { mcpTab } = await import("./agent-mcp.mjs");
        const { newKeyPair } = await import("./mcp-frame.mjs");
        // A Prism project, the person's: an agent writes only its LexLean modules (HK-71).
        const live = createVfs(); live.fs.mkdir("/workspace/app/src", { recursive: true }); live.fs.writeFile("/workspace/app/src/Hello.lex.tex", "hi\n");
        live.fs.writeFile("/workspace/prism.toml", "[app]\nname = \"hello\"\n"); live.fs.writeFile("/workspace/hello.txt", "hi\n");
        const store = openStore(memoryBacking(new Map()), kernels);
        const branch = await openBranch({ kernels, store, live, session: "browser-1" });
        const m = new Map();
        const tab = mcpTab({ kernels, tools: agentTools({ kernels, branch, store }), keys: await newKeyPair(), pairings: { get: async (k) => m.get(k), set: async (k, v) => { m.set(k, v); } }, approve: async (seen) => (seen === fp ? { allowed: "write" } : null) });
        const ws = new WebSocket(`ws://127.0.0.1:${port}`);
        await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
        tab.attach(ws);
        Object.assign(globalThis, { live, branch });
      }, { port, fp });
      const out = [];
      let pending = "";
      child.stdout.on("data", (d) => { pending += d; let k; while ((k = pending.indexOf("\n")) >= 0) { out.push(JSON.parse(pending.slice(0, k))); pending = pending.slice(k + 1); } });
      const call = (msg) => { child.stdin.write(`${JSON.stringify(msg)}\n`); return new Promise((ok) => { const t = setInterval(() => { const a = out.find((x) => x.id === msg.id); if (a) { clearInterval(t); ok(a); } }, 10); }); };
      await call({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {} } });
      const read = await call({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "read_file", arguments: { path: "app/src/Hello.lex.tex" } } });
      assert.equal(JSON.parse(read.result.content[0].text), "hi\n");
      const write = await call({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "write_file", arguments: { path: "app/src/Hello.lex.tex", content: "changed\n" } } });
      assert.equal(write.result.isError, false);
      // A file that is not a LexLean module: the tool ran, its answer is the source word's refusal, nothing is written.
      const code = await call({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "write_file", arguments: { path: "hello.txt", content: "changed\n" } } });
      assert.match(code.result.content[0].text, /agent\.source/);
      const files = await page.evaluate(() => { const d = new TextDecoder(); const at = "/workspace/app/src/Hello.lex.tex"; return [d.decode(globalThis.branch.vfs.fs.readFile(at)), d.decode(globalThis.live.fs.readFile(at)), d.decode(globalThis.branch.vfs.fs.readFile("/workspace/hello.txt"))]; });
      assert.deepEqual(files, ["changed\n", "hi\n", "hi\n"]);
    } finally { await browser.close(); child.kill(); }
  });
}
