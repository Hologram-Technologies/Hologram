// Every call the bridge program sends to the tab is answered (mcp-bridge/bridge.mjs): by the tab, or by the bridge
// when the tab is silent past the call's time or its connection ends first. A message from the tab may come in pieces,
// and one too long closes the connection with a word in the log. Then a screen too large for one message is sent smaller.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import { bridgeCore, MESSAGE_MAX, wsAccept } from "../mcp-bridge/bridge.mjs";
import { b64, nonce, rawPublic, sign } from "../mcp-frame.mjs";
import { LOOK_MAX, machineDriver } from "../machine-driver.mjs";

const keyPair = () => crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
const rpc = (core, id, method, params) => core.handleMcp({ jsonrpc: "2.0", id, method, params });

/** A tab paired with the bridge's core by hand: what the bridge sends it is kept in `sent`. */
async function pairTab(core, origin = "") {
  const keys = await keyPair(), sent = [];
  // The bridge asks for the tools before it names one; this tab answers that at once, and nothing else by itself.
  const tools = ["machine.list", "machine.look", "machine.run"].map((name) => ({ name, description: name, inputSchema: { type: "object" } }));
  const socket = { send: (text) => {
    const f = JSON.parse(text); sent.push(f);
    if (f.t === "list") queueMicrotask(async () => { const body = { id: f.body.id, tools }; await core.onTabText(JSON.stringify({ t: "tools", body, sig: await sign(keys.privateKey, "tools", body) })); });
  } };
  if (!(await core.attachTab(socket, origin))) return { socket, sent, refused: true };
  const body = { tab: b64(await rawPublic(keys.publicKey)), bridge: core.fingerprint, nonce: nonce(crypto), at: Date.now() };
  await core.onTabText(JSON.stringify({ t: "hello", body, sig: await sign(keys.privateKey, "hello", body) }));
  const answer = async (frame, result) => {
    const reply = { id: frame.body.id, answer: "ok", result, label: null };
    await core.onTabText(JSON.stringify({ t: "result", body: reply, sig: await sign(keys.privateKey, "result", reply) }));
  };
  return { socket, sent, answer };
}
const sentCall = async (tab) => { for (let i = 0; i < 100 && !tab.sent.some((f) => f.t === "call"); i += 1) await new Promise((r) => setTimeout(r, 5)); return tab.sent.find((f) => f.t === "call"); };
const text = (answer) => JSON.stringify(answer.result);

test("a call the tab never answers is answered by the bridge with an error once its time has passed", async () => {
  const core = await bridgeCore({ keys: await keyPair(), answerMs: 50 });
  await pairTab(core);
  const answer = await rpc(core, 1, "tools/call", { name: "machine.look", arguments: {} });
  assert.equal(answer.result.isError, true);
  assert.match(text(answer), /did not answer within/);
});

test("a call gives the tab its own time and half a minute more, not the bridge's default", async () => {
  const core = await bridgeCore({ keys: await keyPair(), answerMs: 20 });
  const tab = await pairTab(core);
  const asked = rpc(core, 1, "tools/call", { name: "machine.run", arguments: { command: "sleep 1", timeout_ms: 1000 } });
  const frame = await sentCall(tab);
  await new Promise((r) => setTimeout(r, 80)); // past answerMs, well inside 1 s and 30 s
  await tab.answer(frame, { status: 0 });
  assert.notEqual((await asked).result.isError, true);
});

test("when the tab's connection ends, what was sent to it is answered with that at once", async () => {
  const core = await bridgeCore({ keys: await keyPair() });
  const tab = await pairTab(core);
  const asked = rpc(core, 1, "tools/call", { name: "machine.look", arguments: {} });
  await sentCall(tab);
  core.detach(tab.socket);
  const answer = await asked;
  assert.equal(answer.result.isError, true);
  assert.match(text(answer), /connection ended before it answered/);
});

test("an older connection closing late does not end the tab paired since", async () => {
  const core = await bridgeCore({ keys: await keyPair() });
  const old = await pairTab(core);
  const now = await pairTab(core);
  core.detach(old.socket);
  const asked = rpc(core, 1, "tools/call", { name: "machine.list", arguments: {} });
  const frame = await sentCall(now);
  assert.ok(frame, "the call went to the tab paired since");
  await now.answer(frame, [{ id: "ubuntu" }]);
  assert.notEqual((await asked).result.isError, true);
});

test("while a tab is paired, one from another origin is refused and its text unheard; the paired one goes on", async () => {
  const core = await bridgeCore({ keys: await keyPair() });
  const app = await pairTab(core, "http://hologram.localhost");
  const other = await pairTab(core, "http://127.0.0.1:4821");
  assert.equal(other.refused, true);
  assert.equal(other.sent.at(-1).t, "busy");
  const asked = rpc(core, 1, "tools/call", { name: "machine.list", arguments: {} });
  const frame = await sentCall(app);
  assert.ok(frame, "the call went to the paired tab");
  await app.answer(frame, [{ id: "ubuntu" }]);
  assert.notEqual((await asked).result.isError, true);
  core.detach(app.socket);
  assert.notEqual((await pairTab(core, "http://127.0.0.1:4821")).refused, true, "once it has gone, another may pair");
});

test("the tab's tool list is asked once per pairing, and again only for a name it does not hold", async () => {
  const core = await bridgeCore({ keys: await keyPair() });
  const tab = await pairTab(core);
  const lists = () => tab.sent.filter((f) => f.t === "list").length;
  await rpc(core, 1, "tools/list", {});
  await rpc(core, 2, "tools/list", {});
  assert.equal(lists(), 1);
  const asked = rpc(core, 3, "tools/call", { name: "machine_list", arguments: {} });
  await tab.answer(await sentCall(tab), []);
  await asked;
  assert.equal(lists(), 1, "a name it holds is not looked up again");
  const unknown = rpc(core, 4, "tools/call", { name: "tab_list", arguments: {} });
  for (let i = 0; i < 100 && lists() < 2; i += 1) await new Promise((r) => setTimeout(r, 5));
  assert.equal(lists(), 2, "an unknown name is looked up once in a fresh list");
  for (let i = 0; i < 100 && tab.sent.filter((f) => f.t === "call").length < 2; i += 1) await new Promise((r) => setTimeout(r, 5));
  await tab.answer(tab.sent.filter((f) => f.t === "call").at(-1), []);
  await unknown;
});

/** A client's frame: masked, as a browser sends it. */
function frame(op, payload, fin = true) {
  const data = Buffer.from(payload), mask = Buffer.from([1, 2, 3, 4]);
  const head = data.length < 126 ? Buffer.from([(fin ? 0x80 : 0) | op, 0x80 | data.length]) : Buffer.from([(fin ? 0x80 : 0) | op, 0x80 | 126, data.length >> 8, data.length & 255]);
  const body = Buffer.from(data.map((b, i) => b ^ mask[i % 4]));
  return Buffer.concat([head, mask, body]);
}
function socketStub() {
  const s = new EventEmitter();
  Object.assign(s, { written: [], destroyed: false, write(b) { s.written.push(b); }, end() {}, destroy() { s.destroyed = true; } });
  return s;
}

test("a message that comes in pieces is read whole, once", () => {
  const socket = socketStub(), got = [];
  wsAccept({ headers: { "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==" } }, socket, (t) => got.push(t), () => {});
  const whole = JSON.stringify({ t: "result", body: { png: "A".repeat(300) } });
  const all = Buffer.concat([frame(1, whole.slice(0, 100), false), frame(0, whole.slice(100, 200), false), frame(0, whole.slice(200))]);
  socket.emit("data", all.subarray(0, 50)); // and the bytes themselves arrive in any cuts
  socket.emit("data", all.subarray(50));
  assert.deepEqual(got, [whole]);
});

test("a message longer than the bridge takes closes the connection, says so, and ends what waited on it", () => {
  const socket = socketStub(), logged = [];
  let closed = 0;
  wsAccept({ headers: { "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==" } }, socket, () => assert.fail("nothing is read"), () => { closed += 1; }, (t) => logged.push(t));
  const head = Buffer.alloc(14); head[0] = 0x81; head[1] = 0x80 | 127; head.writeBigUInt64BE(BigInt(MESSAGE_MAX + 1), 2);
  socket.emit("data", head);
  assert.equal(socket.destroyed, true);
  assert.equal(closed, 1);
  assert.match(logged.join("\n"), /over \d+ bytes/);
});

test("a screen larger than a look gives is drawn smaller, and the look says the screen's own size", async () => {
  const drawn = [];
  const small = { width: 0, height: 0, getContext: () => ({ drawImage: (...a) => drawn.push(a.slice(1)) }), toDataURL: (type) => `data:${type};base64,U01BTEw=` };
  const canvas = { width: 3200, height: 1800, ownerDocument: { createElement: () => small }, toDataURL: () => assert.fail("the whole screen is not encoded") };
  const bridge = { list: async () => ({ machines: [] }), run: async () => ({}) };
  const seen = await machineDriver(bridge, { screen: () => canvas }).look("ubuntu");
  assert.deepEqual(seen, { png: "U01BTEw=", width: LOOK_MAX, height: 900, screen: { width: 3200, height: 1800 } });
  assert.deepEqual(drawn, [[0, 0, LOOK_MAX, 900]]);
});
