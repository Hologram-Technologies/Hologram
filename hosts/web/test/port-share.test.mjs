// A port on one device used from another (port-share.mjs over link.mjs; HK-85 serve, HK-86 flow). Two links over a
// pipe in memory with the real net kernel: the holder shares a port whose server is a function here, and the asker
// reaches it with the two functions a preview host takes. The page's side, in three browsers, is
// preview-remote.browser.test.mjs's.
import assert from "node:assert/strict";
import test from "node:test";
import { kappa, ready } from "../hash.mjs";
import { link } from "../link.mjs";
import { netKernel } from "../net-kernel.mjs";
import { httpName, remotePorts, sharePort, tcpName } from "../port-share.mjs";
import { kernels } from "./helpers.mjs";

await ready;
const enc = new TextEncoder();
const dec = new TextDecoder();
const net = netKernel(kernels);
const admit = async (bytes, label) => kappa(bytes) === label;

/** Two linked tabs: `holder` answers from `ports`, sharing with `party` what `within(request)` says. */
function pair({ party = "device", ports = new Map(), within = (request) => ports.has(request.port), mode = "write" } = {}) {
  const ends = [null, null];
  const pipe = (i) => ({ send(bytes) { const out = bytes.slice(); queueMicrotask(() => ends[1 - i]?.heard(out)); }, buffered: () => 0, drained: async () => {}, close() {} });
  const asker = link({ pipe: pipe(0), first: true, party: "device", net, object: async () => null, admit });
  const holder = link({ pipe: pipe(1), first: false, party, net, object: async () => null, admit, ports, shared: async (request) => ({ within: within(request) ? "yes" : "no", privacy: "open", secret: "no", mode }) });
  ends[0] = asker; ends[1] = holder;
  return { asker, holder, ports };
}

/** A server behind a port: what holospace.fetch would answer. */
const server = async (port, path, init) => {
  if (path === "/") return new Response("<h1>from the other device</h1>", { headers: { "content-type": "text/html" } });
  if (path === "/echo") return Response.json({ method: init.method, body: init.body ? dec.decode(init.body) : null, header: new Headers(init.headers).get("x-test"), port });
  if (path === "/stream") return new Response(new ReadableStream({ start(c) { c.enqueue(enc.encode("first;")); setTimeout(() => { c.enqueue(enc.encode("second")); c.close(); }, 300); } }), { headers: { "content-type": "text/plain" } });
  if (path === "/big") return new Response(new Uint8Array(500_000).fill(7));
  if (path === "/none") return new Response(null, { status: 204 });
  if (path === "/fails") throw new Error("the server is gone");
  return new Response(`no ${path}`, { status: 404 });
};

test("a request to a shared port is answered from the other device: a page, a POST, a status with no body, a large body", async () => {
  const { asker, ports } = pair();
  sharePort(ports, 5173, { fetchPort: server });
  const far = remotePorts(asker);
  const page = await far.fetchPort(5173, "/", {});
  assert.deepEqual([page.status, page.headers.get("content-type"), await page.text()], [200, "text/html", "<h1>from the other device</h1>"]);
  const echo = await far.fetchPort(5173, "/echo", { method: "POST", headers: [["x-test", "yes"]], body: enc.encode("posted") });
  assert.deepEqual(await echo.json(), { method: "POST", body: "posted", header: "yes", port: 5173 });
  const missing = await far.fetchPort(5173, "/nope", {});
  assert.deepEqual([missing.status, await missing.text()], [404, "no /nope"]);
  const none = await far.fetchPort(5173, "/none", {});
  assert.deepEqual([none.status, none.body], [204, null]);
  const big = new Uint8Array(await (await far.fetchPort(5173, "/big", {})).arrayBuffer());
  assert.deepEqual([big.length, big.every((b) => b === 7)], [500_000, true]);
  const failed = await far.fetchPort(5173, "/fails", {});
  assert.deepEqual([failed.status, await failed.text()], [502, "port 5173: the server is gone"]);
});

test("a response arrives as the server writes it: the first part before the end", async () => {
  const { asker, ports } = pair();
  sharePort(ports, 5173, { fetchPort: server });
  const response = await remotePorts(asker).fetchPort(5173, "/stream", {});
  const reader = response.body.getReader();
  const began = performance.now();
  const first = dec.decode((await reader.read()).value);
  const firstAt = performance.now() - began;
  let rest = "";
  for (;;) { const { done, value } = await reader.read(); if (done) break; rest += dec.decode(value); }
  assert.deepEqual([first, rest], ["first;", "second"]);
  assert.ok(firstAt < 250, `the first part came in ${firstAt.toFixed(0)} ms, before the end at 300`);
});

test("a port is reached only while it is shared: not before, not after, and not another port", async () => {
  const { asker, holder, ports } = pair();
  const refused = [];
  holder.on("refused", (event) => refused.push([event.code, event.answer, event.port]));
  const far = remotePorts(asker);
  const before = await far.fetchPort(5173, "/", {});
  assert.deepEqual([before.status, before.headers.get("x-holospace-link")], [503, "net.serve"]);
  const stop = sharePort(ports, 5173, { fetchPort: server });
  assert.equal((await far.fetchPort(5173, "/", {})).status, 200);
  assert.equal((await far.fetchPort(8080, "/", {})).status, 503, "another port of the same device");
  stop();
  assert.equal((await far.fetchPort(5173, "/", {})).status, 503, "the share has ended");
  assert.deepEqual(refused, [["net.serve", "refuse", httpName(5173)], ["net.serve", "refuse", httpName(8080)], ["net.serve", "refuse", httpName(5173)]]);
  assert.throws(() => sharePort(ports, 0, { fetchPort: server }), { code: "port.number" });
});

test("a guest is refused a port that takes writes, by the serve word; a port shared for reading is given", async () => {
  const writes = pair({ party: "guest", mode: "write" });
  sharePort(writes.ports, 5173, { fetchPort: server });
  assert.equal((await remotePorts(writes.asker).fetchPort(5173, "/", {})).status, 503);
  const reads = pair({ party: "guest", mode: "read" });
  sharePort(reads.ports, 5173, { fetchPort: server });
  assert.equal((await remotePorts(reads.asker).fetchPort(5173, "/", {})).status, 200);
});

test("a connection to a shared port carries bytes both ways, as a page's WebSocket needs, and closes when the server does", async () => {
  const { asker, ports } = pair();
  // What a server's socket would do: answer each chunk upper-cased, and end when told "bye".
  const connectPort = (port, to) => ({ write: (bytes) => { const text = dec.decode(bytes); if (text === "bye") to.end(); else to.data(enc.encode(text.toUpperCase())); }, end() {}, destroy() {} });
  sharePort(ports, 5180, { fetchPort: server, connectPort });
  assert.ok(ports.has(tcpName(5180)));
  const heard = [];
  let ended = null;
  const over = new Promise((done) => { ended = done; });
  const socket = remotePorts(asker).connectPort(5180, { data: (bytes) => heard.push(dec.decode(bytes)), end: () => ended("end"), close: () => ended("close") });
  socket.write(enc.encode("get / http/1.1"));   // written before the stream is open: kept and sent in order
  await new Promise((r) => setTimeout(r, 30));
  socket.write(enc.encode("upgrade"));
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(heard, ["GET / HTTP/1.1", "UPGRADE"]);
  socket.write(enc.encode("bye"));
  assert.equal(await over, "end");
  // A port with no connection shared closes at once.
  let closed = null;
  const shut = new Promise((done) => { closed = done; });
  remotePorts(asker).connectPort(9999, { data() {}, end: () => closed("end"), close: () => closed("close") });
  assert.equal(await shut, "close");
});

test("a request's bytes changed on the way never reach the server", async () => {
  const ends = [null, null];
  let meddle = false;
  const pipe = (i) => ({ send(bytes) { const out = bytes.slice(); if (i === 0 && meddle && out[0] === 5) { out[out.length - 1] ^= 1; meddle = false; } queueMicrotask(() => ends[1 - i]?.heard(out)); }, buffered: () => 0, drained: async () => {}, close() {} });
  const ports = new Map();
  const asked = [];
  sharePort(ports, 5173, { fetchPort: async (port, path, init) => { asked.push(path); return server(port, path, init); } });
  const asker = link({ pipe: pipe(0), first: true, party: "device", net, object: async () => null, admit });
  const holder = link({ pipe: pipe(1), first: false, party: "device", net, object: async () => null, admit, ports, shared: async () => ({ within: "yes", privacy: "open", secret: "no", mode: "write" }) });
  ends[0] = asker; ends[1] = holder;
  const refused = [];
  holder.on("refused", (event) => refused.push([event.code, event.facts?.body]));
  meddle = true;
  await assert.rejects(remotePorts(asker).fetchPort(5173, "/echo", { method: "POST", body: enc.encode("posted") }));
  assert.deepEqual(asked, [], "the server was not asked");
  assert.deepEqual(refused, [["net.flow", "differs"]]);
});
