// The tab's WebSocket client (ws-client.mjs, node/ws-wire.mjs) against servers in the in-tab runtime, over a
// container's network: one written for the tests (http's upgrade, crypto's SHA-1), and, with INSTALL_WITNESS=1, the
// `ws` package itself from the registry (what Vite and most dev servers carry). Messages both ways, binary, a burst,
// ping, the closing handshake; an answer that is not an upgrade, or whose accept key is wrong, refused.
import assert from "node:assert/strict";
import test from "node:test";
import { spawnNode } from "../node-host.mjs";
import { createNetwork } from "../network.mjs";
import { decisionTable } from "../resolve.mjs";
import { createVfs } from "../vfs.mjs";
import { openWebSocket } from "../ws-client.mjs";
import { encodeFrame, frameReader, OP } from "../node/ws-wire.mjs";
import { kernels } from "./helpers.mjs";
import { WS_SERVER } from "./fixtures-ws-server.mjs";

const table = await decisionTable((line) => kernels.resolve.decide(line), (line) => kernels.format.decide(line));

/** A container with `files`, running `argv`; gives { network, stop, output }. */
async function serve(files, argv, ready) {
  const vfs = createVfs();
  const network = createNetwork();
  vfs.fs.mkdir("/w", { recursive: true });
  for (const [path, body] of Object.entries(files)) { vfs.fs.mkdir(`/w/${path}`.replace(/\/[^/]+$/, ""), { recursive: true }); vfs.fs.writeFile(`/w/${path}`, body); }
  let output = "";
  let up;
  const started = new Promise((resolve) => { up = resolve; });
  const p = await spawnNode({ vfs, argv, cwd: "/w", root: "/w", table, network, onOutput: (_fd, text) => { output += text; if (ready.test(output)) up(); } });
  await Promise.race([started, p.exit.then((code) => { throw new Error(`the server ended with ${code}: ${output}`); })]);
  return { network, stop: () => p.kill(), output: () => output, vfs };
}
const connector = (network, port) => (h) => {
  const peer = network.connect(port, { data: h.data, end: h.end, close: h.close });
  if (!peer) { queueMicrotask(() => h.refused("ECONNREFUSED")); return { write() {}, end() {}, destroy() {} }; }
  return { write: (b) => peer.data(b), end: () => peer.end(), destroy: () => peer.close() };
};
/** Opens a socket; gives { socket, events, next(n) } where events collects what happens. */
function open(network, port, path = "/hmr", protocols = ["vite-hmr"]) {
  const events = [];
  let wake = null;
  const push = (e) => { events.push(e); wake?.(); };
  const socket = openWebSocket({ connect: connector(network, port), host: `localhost:${port}`, path, protocols, on: {
    open: (protocol) => push(["open", protocol]), message: (data) => push(["message", typeof data === "string" ? data : [...data]]),
    close: (code, reason, clean) => push(["close", code, reason, clean]), error: (message) => push(["error", message]),
  } });
  const until = async (n) => { while (events.length < n) await new Promise((r) => { wake = r; setTimeout(r, 50); }); return events.slice(0, n); };
  return { socket, events, until };
}

test("the frame codec: lengths of 7, 16 and 64 bits, masked and not, read back across any split", () => {
  for (const size of [0, 5, 125, 126, 300, 65535, 65536, 70000]) {
    const payload = Uint8Array.from({ length: size }, (_, i) => i % 251);
    for (const mask of [true, false]) {
      const bytes = encodeFrame(OP.binary, payload, { mask });
      const got = [];
      const reader = frameReader((f) => got.push(f));
      for (let i = 0; i < bytes.length; i += 977) reader.feed(bytes.slice(i, i + 977));
      assert.equal(got.length, 1);
      assert.deepEqual([got[0].fin, got[0].opcode, got[0].payload.length], [true, OP.binary, size]);
      assert.deepEqual(got[0].payload, payload);
    }
  }
});

test("a WebSocket to a server in the runtime: hello, text, binary, a burst, the closing handshake", async () => {
  const server = await serve({ "server.js": WS_SERVER }, ["server.js", "5180"], /ws server up/);
  try {
    const ws = open(server.network, 5180);
    assert.deepEqual(await ws.until(2), [["open", "vite-hmr"], ["message", "hello /hmr"]]);
    ws.socket.send("quiet");
    ws.socket.send(new Uint8Array([1, 2, 3]));
    ws.socket.send("push");
    assert.deepEqual((await ws.until(7)).slice(2), [["message", "QUIET"], ["message", [3, 2, 1]], ["message", "update 1"], ["message", "update 2"], ["message", "update 3"]]);
    ws.socket.close(1000, "done");
    assert.deepEqual((await ws.until(8))[7], ["close", 1000, "", true]);
  } finally { server.stop(); }
});

test("an answer that is not a WebSocket upgrade is refused, and nothing is opened", async () => {
  const server = await serve({ "server.js": `require("http").createServer((q, s) => s.end("no")).listen(5181, () => console.log("up"));` }, ["server.js"], /up/);
  try {
    const ws = open(server.network, 5181);
    const [error, close] = await ws.until(2);
    assert.equal(error[0], "error");
    assert.match(error[1], /answered 200 OK, not 101/);
    assert.deepEqual(close, ["close", 1006, "", false]);
    const refused = open(server.network, 5999);
    assert.match((await refused.until(1))[0][1], /refused the connection \(ECONNREFUSED\)/);
  } finally { server.stop(); }
});

test("the ws package itself, from the registry (INSTALL_WITNESS=1)", { skip: !process.env.INSTALL_WITNESS && "set INSTALL_WITNESS=1 to install ws from the registry" }, async () => {
  const { install } = await import("../install.mjs");
  const { semverResolver } = await import("../semver.mjs");
  const vfs0 = createVfs();
  vfs0.fs.mkdir("/w", { recursive: true });
  vfs0.fs.writeFile("/w/package.json", JSON.stringify({ name: "w", version: "1.0.0", dependencies: { ws: "8.18.3" } }));
  await install({ fs: vfs0.fs, cwd: "/w", semver: semverResolver((l) => kernels.semver.decide(l)), decide: (l) => kernels.install.decide(l), tree: (l) => kernels.tree.decide(l) });
  const files = {};
  const walk = (dir) => { for (const name of vfs0.fs.readdir(dir)) { const p = `${dir}/${name}`; if (vfs0.fs.stat(p).isDirectory()) walk(p); else files[p.slice(3)] = vfs0.fs.readFile(p, "utf8"); } };
  walk("/w/node_modules");
  files["server.js"] = `
const { WebSocketServer } = require("ws");
const http = require("http");
const server = http.createServer((q, s) => s.end("http"));
const wss = new WebSocketServer({ server, handleProtocols: (set) => (set.has("vite-hmr") ? "vite-hmr" : false) });
wss.on("connection", (socket, req) => {
  socket.send("hello " + req.url);
  socket.on("message", (data, binary) => {
    if (!binary && String(data) === "push") { for (const n of [1, 2, 3]) socket.send("update " + n); return; }
    socket.send(binary ? Buffer.from([...data].reverse()) : String(data).toUpperCase(), { binary });
  });
});
server.listen(5182, () => console.log("ws package up"));`;
  const server = await serve(files, ["server.js"], /ws package up/);
  try {
    const ws = open(server.network, 5182);
    assert.deepEqual(await ws.until(2), [["open", "vite-hmr"], ["message", "hello /hmr"]]);
    ws.socket.send("quiet");
    ws.socket.send(new Uint8Array([1, 2, 3]));
    ws.socket.send("push");
    assert.deepEqual((await ws.until(7)).slice(2), [["message", "QUIET"], ["message", [3, 2, 1]], ["message", "update 1"], ["message", "update 2"], ["message", "update 3"]]);
    ws.socket.close(1000, "done");
    // ws answers a close with the code and the reason it was given (RFC 6455 lets it), as Node's ws does.
    assert.deepEqual((await ws.until(8))[7], ["close", 1000, "done", true]);
  } finally { server.stop(); }
});

test("https and tls load (ws requires them at its top) and refuse every call; crypto's sha1 is Node's", async () => {
  const { createHash } = await import("node:crypto");
  const program = `
const https = require("https"), tls = require("tls"), crypto = require("crypto");
const codes = [];
for (const call of [() => https.get("https://example.com"), () => https.request({}), () => https.createServer(), () => tls.connect(443, "example.com"), () => tls.createServer(), () => tls.createSecureContext()]) {
  try { call(); codes.push("ran"); } catch (error) { codes.push(error.code); }
}
console.log(JSON.stringify({ codes, agent: https.globalAgent.defaultPort, socket: typeof tls.TLSSocket, sha1: crypto.createHash("sha1").update("abc").digest("hex"), hashes: crypto.getHashes().includes("sha1") }));`;
  const server = await serve({ "main.js": `${program}\nconsole.log("done");` }, ["main.js"], /done/);
  const out = JSON.parse(server.output().split("\n")[0]);
  assert.deepEqual(out, { codes: Array(6).fill("ERR_NOT_PROVIDED"), agent: 443, socket: "function", sha1: createHash("sha1").update("abc").digest("hex"), hashes: true });
});
