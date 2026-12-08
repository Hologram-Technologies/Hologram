// The bridge as the person runs it: a process speaking MCP over stdio, with a real WebSocket on loopback that the tab
// connects to. Checks the origin rule (another site's page is refused) and one call end to end.
import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { request } from "node:http";
import { randomBytes } from "node:crypto";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { mcpTab } from "../agent-mcp.mjs";
import { newKeyPair } from "../mcp-frame.mjs";
import { kernels } from "./helpers.mjs";

const PORT = 17358 + Math.floor(Math.random() * 1000);
const bridgePath = fileURLToPath(new URL("../mcp-bridge/bridge.mjs", import.meta.url));

/** A WebSocket client end over node:http, with the Origin a browser page would send. */
function connect(origin) {
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port: PORT, headers: { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": randomBytes(16).toString("base64"), Origin: origin } });
    // `head` is what came after the 101's headers in the same read: the bridge sends its key at once, so on a loaded
    // machine the key's frame often arrives with the handshake, and a client that drops `head` never pairs.
    req.on("upgrade", (_, socket, head) => {
      const target = new EventTarget();
      socket.on("error", () => {});
      let buf = Buffer.alloc(0);
      const take = (chunk) => {
        buf = Buffer.concat([buf, chunk]);
        while (buf.length >= 2) {
          let len = buf[1] & 0x7f, at = 2;
          if (len === 126) { len = buf.readUInt16BE(2); at = 4; } else if (len === 127) { len = Number(buf.readBigUInt64BE(2)); at = 10; }
          if (buf.length < at + len) break;
          const text = buf.subarray(at, at + len).toString("utf8"); buf = buf.subarray(at + len);
          target.dispatchEvent(Object.assign(new Event("message"), { data: text }));
        }
      };
      socket.on("data", take);
      // Read once the caller has had the socket and attached its listener, as a browser's WebSocket would deliver it.
      if (head?.length) setTimeout(() => take(head), 0);
      resolve(Object.assign(target, {
        send(text) {
          const data = Buffer.from(text, "utf8"), mask = randomBytes(4);
          const head = data.length < 126 ? Buffer.from([0x81, 0x80 | data.length]) : (() => { const h = Buffer.alloc(4); h[0] = 0x81; h[1] = 0x80 | 126; h.writeUInt16BE(data.length, 2); return h; })();
          for (let i = 0; i < data.length; i += 1) data[i] ^= mask[i % 4];
          socket.write(Buffer.concat([head, mask, data]));
        },
        close() { socket.end(); },
      }));
    });
    req.on("response", (res) => resolve({ refused: res.statusCode }));
    req.on("error", (e) => reject(e));
    req.on("socket", (s) => s.on("error", () => {}));
    req.end();
  });
}

test("the bridge process: another site's page is refused; the person's holospace answers a tools/call over stdio", async () => {
  const dir = await mkdtemp(join(tmpdir(), "hs-bridge-"));
  const child = spawn(process.execPath, [bridgePath, "--port", String(PORT), "--origin", "https://hologram-technologies.github.io", "--key", join(dir, "key.json")], { stdio: ["pipe", "pipe", "pipe"] });
  let err = "";
  child.stderr.on("data", (d) => { err += d; });
  try {
    await new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error(`bridge did not start: ${err}`)), 15000); const check = () => { if (err.includes("waiting for your holospace")) { clearTimeout(t); resolve(); } }; child.stderr.on("data", check); check(); });
    const evil = await connect("https://evil.example").catch((e) => ({ error: e }));
    assert.ok(evil.refused === 403 || evil.error, "another origin is refused");

    const live = createVfs();
    live.fs.mkdir("/workspace", { recursive: true });
    live.fs.writeFile("/workspace/hello.txt", "hi\n");
    const store = openStore(memoryBacking(new Map()), kernels);
    const branch = await openBranch({ kernels, store, live, session: "proc-1" });
    const tab = mcpTab({ kernels, tools: agentTools({ kernels, branch, store }), keys: await newKeyPair(), pairings: (() => { const m = new Map(); return { get: async (k) => m.get(k), set: async (k, v) => { m.set(k, v); } }; })(), approve: async (fp) => (err.includes(fp) ? { allowed: "write" } : null) });
    const socket = await connect("https://hologram-technologies.github.io");
    tab.attach(socket);

    const out = [];
    let pending = "";
    child.stdout.on("data", (d) => { pending += d; let i; while ((i = pending.indexOf("\n")) >= 0) { out.push(JSON.parse(pending.slice(0, i))); pending = pending.slice(i + 1); } });
    const call = (msg) => { child.stdin.write(`${JSON.stringify(msg)}\n`); return new Promise((resolve) => { const t = setInterval(() => { const a = out.find((m) => m.id === msg.id); if (a) { clearInterval(t); resolve(a); } }, 10); }); };
    assert.equal((await call({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {} } })).result.serverInfo.name, "holospace-mcp-bridge");
    const read = await call({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "read_file", arguments: { path: "hello.txt" } } });
    assert.equal(read.result.isError, false);
    assert.equal(JSON.parse(read.result.content[0].text), "hi\n");
    socket.close();
  } finally { child.kill(); }
});

test("the bridge process with no --origin admits the published site at gethologram.ai and at github.io, the app's own page, and nothing else", async () => {
  const dir = await mkdtemp(join(tmpdir(), "hs-bridge-"));
  const port = PORT + 1000;
  const child = spawn(process.execPath, [bridgePath, "--port", String(port), "--key", join(dir, "key.json")], { stdio: ["pipe", "pipe", "pipe"] });
  let err = "";
  child.stderr.on("data", (d) => { err += d; });
  const status = (origin) => new Promise((resolve) => {
    const req = request({ host: "127.0.0.1", port, headers: { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": randomBytes(16).toString("base64"), Origin: origin } });
    req.on("upgrade", (res, socket) => { socket.destroy(); resolve(res.statusCode); });
    req.on("response", (res) => resolve(res.statusCode));
    req.on("error", () => resolve("refused"));
    req.end();
  });
  try {
    await new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error(`bridge did not start: ${err}`)), 15000); const check = () => { if (err.includes("waiting for your holospace")) { clearTimeout(t); resolve(); } }; child.stderr.on("data", check); check(); });
    assert.equal(await status("https://gethologram.ai"), 101);
    assert.equal(await status("https://hologram-technologies.github.io"), 101);
    assert.equal(await status("http://hologram.localhost"), 101, "the app's page on Windows");
    assert.equal(await status("hologram://localhost"), 101, "the app's page on macOS and Linux");
    assert.notEqual(await status("http://hologram.localhost:8080"), 101, "a page another program serves on a port is not the app's");
    assert.notEqual(await status("http://localhost"), 101, "a local page is admitted only when the person names it");
    assert.notEqual(await status("https://evil.example"), 101);
    assert.notEqual(await status("https://www.gethologram.ai"), 101, "www redirects to the apex, so no page runs there");
  } finally { child.kill(); }
});
