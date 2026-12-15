// Device sync over the link (device-sync.mjs with link.mjs; HK-83 peer, HK-84 carry, HK-85 serve, HK-86 flow). Two
// devices of one real Prism ID, the real kernels, a relay in memory and a stand-in for WebRTC whose two ends are joined
// in memory (a page's own WebRTC is devices.browser.test.mjs's). What is held here: a device asks for what it lacks and
// gets it verified, directly or over the relay; a STUN server is named only after the same network did not open; and
// with no kernel, with the relay off, or over a local holospace, nothing opens and nothing is sent.
import assert from "node:assert/strict";
import test from "node:test";
import { labelOf, memoryBacking, openStore } from "../store.mjs";
import { SIGNAL, deviceSync, signSignal } from "../device-sync.mjs";
import { netKernel } from "../net-kernel.mjs";
import { createVfs } from "../vfs.mjs";
import { treeLabelOf, filesOf } from "../agent-branch.mjs";
import { signObject } from "../agent-capsule.mjs";
import { OPEN_SCHEMA, projectLinks } from "../open-elsewhere.mjs";
import { stranger } from "./devices-kit.mjs";
import { ORIGIN, linkedPair, relayInMemory, sessionOf, until } from "./devices-kit.mjs";
import { kernels } from "./helpers.mjs";

const net = netKernel(kernels);
const admit = async (bytes, label) => (await kernels.admission.decide(`${labelOf(bytes) === label ? "matches" : "differs"} blake3 import none`)) === "accept";
const [first, second] = await linkedPair();
const ids = [await sessionOf(first), await sessionOf(second)];
const random = (n) => { const out = new Uint8Array(n); for (let at = 0; at < n; at += 65536) crypto.getRandomValues(out.subarray(at, Math.min(n, at + 65536))); return out; };

/**
 * A stand-in for RTCPeerConnection: two connections whose descriptions name each other are joined in memory, when
 * `route(config)` says each has a route. `made` collects every configuration a connection was constructed with.
 */
function loop({ route = () => true, made = [] } = {}) {
  const all = new Map();
  let count = 0;
  return class Loop {
    constructor(config) { this.id = String(++count); this.config = config; made.push(config); all.set(this.id, this); this.channels = new Map(); this.iceGatheringState = "complete"; this.signalingState = "stable"; this.connectionState = "new"; this.localDescription = null; this.remote = null; this.joined = false; }
    createDataChannel(label, { id }) {
      const pc = this;
      const channel = { label, readyState: "connecting", bufferedAmount: 0, bufferedAmountLowThreshold: 0, binaryType: "blob", addEventListener() {}, removeEventListener() {},
        send(data) { if (this.readyState !== "open") throw new Error("not open"); const other = pc.remote?.channels.get(id); const copy = typeof data === "string" ? data : data.slice().buffer; queueMicrotask(() => other?.onmessage?.({ data: copy })); },
        close() { this.readyState = "closed"; } };
      this.channels.set(id, channel);
      return channel;
    }
    async createOffer() { return { type: "offer", sdp: `loop ${this.id}` }; }
    async createAnswer() { return { type: "answer", sdp: `loop ${this.id}` }; }
    async setLocalDescription(d) { this.localDescription = d; if (d.type === "offer") this.signalingState = "have-local-offer"; this.join(); }
    async setRemoteDescription(d) { this.remote = all.get(d.sdp.split(" ")[1]) ?? null; if (d.type === "answer") this.signalingState = "stable"; this.join(); }
    join() {
      const other = this.remote;
      if (this.joined || !this.localDescription || !other?.localDescription || other.remote !== this || !route(this.config) || !route(other.config)) return;
      this.joined = other.joined = true;
      for (const pc of [this, other]) { pc.connectionState = "connected"; for (const channel of pc.channels.values()) { channel.readyState = "open"; queueMicrotask(() => channel.onopen?.()); } }
    }
    addEventListener() {}
    close() { this.connectionState = "closed"; for (const channel of this.channels.values()) channel.close(); }
  };
}

function devices(options = {}, each = [{}, {}]) {
  const relay = relayInMemory();
  const sent = [];
  // Everything either device puts on the relay, as the relay sees it.
  const channel = async (listen) => { const ch = await relay.channel(listen); return { ...ch, send: async (value) => { sent.push(value); return ch.send(value); } }; };
  const stores = [openStore(memoryBacking(), kernels), openStore(memoryBacking(), kernels)];
  const sync = ids.map((identity, i) => deviceSync({ net, identity, channel, store: stores[i], admit, origin: ORIGIN, wait: 400, ...options, ...each[i] }));
  return { sync, stores, sent, stop: () => sync.forEach((s) => s.stop()) };
}
const direct = (sync) => until(() => sync.every((s) => s.peers().some((p) => p.path === "direct")));

test("a device asks for an object it lacks and gets it over the direct path, verified frame by frame; the relay carries no part of it", async () => {
  const { sync, stores, sent, stop } = devices({ RTC: loop() });
  await sync[0].start(); await sync[1].start();
  assert.ok(await direct(sync), "a direct path opened");
  const bytes = random(700_000);
  const { label } = await stores[1].putBlob(bytes);
  const before = sent.length;
  const got = await sync[0].want(label);
  assert.equal(got.via, "direct");
  assert.deepEqual(got.bytes, bytes);
  assert.deepEqual(await stores[0].getBlob(label), bytes);
  assert.equal(sent.length, before, "nothing went to the relay once the path was open");
  assert.ok(sync[0].linkTo(sync[0].peers()[0].device).stats.frames >= Math.ceil(bytes.length / 60_000));
  // Asked again, it is here already.
  assert.equal((await sync[0].want(label)).via, "held");
  stop();
});

test("what is never sent is not given when asked for either: the serve word refuses it on the link and over the relay", async () => {
  const hidden = new TextEncoder().encode("this browser's settings");
  const label = labelOf(hidden);
  const { sync, stores, stop } = devices({ RTC: loop() }, [{}, { skip: async (l) => l === label }]);
  await stores[1].putBlob(hidden);
  const refused = [];
  sync[1].on("refused", (event) => refused.push(event));
  await sync[0].start(); await sync[1].start();
  assert.ok(await direct(sync));
  await assert.rejects(sync[0].want(label), { code: "sync.unreachable" });
  assert.deepEqual(refused.map((r) => [r.code, r.via, r.answer]), [["net.serve", "link", "refuse"], ["net.serve", "relay", "refuse"]]);
  assert.equal(await stores[0].getBlob(label), null);
  stop();
});

test("with no direct path, an object asked for comes over the relay and is kept only as its label", async () => {
  const { sync, stores, stop } = devices({ RTC: null });
  await sync[0].start(); await sync[1].start();
  assert.ok(await until(() => sync.every((s) => s.peers().some((p) => p.path === "relay"))));
  const bytes = random(120_000);
  const { label } = await stores[1].putBlob(bytes);
  const got = await sync[0].want(label);
  assert.equal(got.via, "relay");
  assert.deepEqual(got.bytes, bytes);
  await assert.rejects(sync[0].want(labelOf(new TextEncoder().encode("held by no one"))), { code: "sync.unreachable" });
  stop();
});

test("a STUN server is named only after the same network did not open, and never when the setting names none", async () => {
  // Two devices on different networks: a connection has a route only when it was given a STUN server.
  const stun = [{ urls: "stun:stun.example:3478" }];
  const route = (config) => config.iceServers.length > 0;
  let made = [];
  let d = devices({ RTC: loop({ route, made }), stun, local: 150, direct: 3000 });
  await d.sync[0].start(); await d.sync[1].start();
  assert.ok(await direct(d.sync), "the second try, with the STUN server, opened");
  const servers = made.map((config) => config.iceServers.length);
  assert.deepEqual(servers.slice(0, 2), [0, 0], "the first try of each device named no server");
  assert.ok(servers.slice(2).every((n) => n === 1) && servers.length === 4, `then one try each with it: ${servers}`);
  d.stop();
  // The same two networks with no STUN server in the setting: none is ever named, and the relay carries it.
  made = [];
  d = devices({ RTC: loop({ route, made }), stun: [], local: 150, direct: 500 });
  await d.sync[0].start(); await d.sync[1].start();
  assert.ok(await until(() => d.sync.every((s) => s.peers().some((p) => p.path === "relay"))));
  assert.ok(made.length >= 2 && made.every((config) => config.iceServers.length === 0));
  d.stop();
});

test("with no kernel to ask, no session opens and nothing is sent", async () => {
  const made = [];
  const { sync, stores, sent, stop } = devices({ RTC: loop({ made }), net: undefined });
  const refused = [];
  for (const one of sync) one.on("refused", (event) => refused.push(event));
  await sync[0].start(); await sync[1].start();
  await new Promise((r) => setTimeout(r, 300));
  assert.deepEqual([sync[0].peers(), sync[1].peers(), made], [[], [], []]);
  assert.deepEqual(refused[0], { code: "net.peer", via: "signal", answer: "invalid" });
  const { label } = await stores[0].putBlob(random(1000));
  const before = sent.length;
  assert.deepEqual(await sync[0].share(label), { label, direct: [], relay: false });
  assert.equal(sent.length, before);
  await assert.rejects(sync[1].want(label), { code: "sync.unreachable" });
  stop();
});

test("with the relay turned off and no direct path, nothing goes anywhere", async () => {
  const { sync, stores, sent, stop } = devices({ RTC: null, relay: false });
  await sync[0].start(); await sync[1].start();
  await new Promise((r) => setTimeout(r, 200));
  assert.ok(sync.every((s) => s.peers().every((p) => p.path === "off")));
  const { label } = await stores[0].putBlob(random(1000));
  const before = sent.length;
  assert.deepEqual(await sync[0].share(label), { label, direct: [], relay: false });
  await assert.rejects(sync[1].want(label), { code: "sync.unreachable" });
  assert.equal(sent.length, before, "no object part and no request reached the relay");
  stop();
});

test("a local holospace opens no session and sends nothing", async () => {
  const made = [];
  const { sync, stores, sent, stop } = devices({ RTC: loop({ made }), privacy: "local" });
  const refused = [];
  for (const one of sync) one.on("refused", (event) => refused.push(event));
  await sync[0].start(); await sync[1].start();
  await new Promise((r) => setTimeout(r, 300));
  assert.deepEqual([sync[0].peers(), made], [[], []]);
  assert.equal(refused[0].answer, "refuse");
  const { label } = await stores[0].putBlob(random(1000));
  const before = sent.length;
  assert.deepEqual(await sync[0].share(label), { label, direct: [], relay: false });
  assert.equal(sent.length, before);
  stop();
});

// Open on another device (open-elsewhere.mjs): one signed object is pushed; the list and each file come when asked for.
test("a project offered on one device opens on the other by its label, each file fetched when it is first read", async () => {
  const { sync, stores, sent, stop } = devices({ RTC: loop() });
  await sync[0].start(); await sync[1].start();
  assert.ok(await direct(sync));
  const live = createVfs();
  live.fs.mkdir("/workspace/app/src", { recursive: true });
  const enc = new TextEncoder();
  for (let i = 0; i < 40; i++) live.fs.writeFile(`/workspace/app/src/Module${i}.lex.tex`, enc.encode(`module ${i};`.repeat(50)));
  live.fs.writeFile("/workspace/prism.toml", enc.encode("[application] name = 'demo'"));
  const links = sync.map((s, i) => projectLinks({ identity: ids[i], verify: ids[i].verify, origin: ORIGIN, store: stores[i], sync: s }));
  const started = performance.now();
  const offered = await links[0].offer({ live, name: "demo" });
  assert.equal(offered.files, 41);
  assert.equal(offered.tree, treeLabelOf(filesOf(live, "/workspace")).label);
  assert.ok(await until(() => links[1].list().length === 1), "the other device heard the offer");
  const before = sent.length;
  const project = await links[1].open(links[1].list()[0].label);
  assert.equal(project.name, "demo");
  assert.equal(project.paths.length, 41);
  const first = await project.read("prism.toml");
  console.log(`# open on another device (in memory, both ends in one process): offer to first file ${(performance.now() - started).toFixed(0)} ms`);
  assert.deepEqual(first, live.fs.readFile("/workspace/prism.toml"));
  assert.equal(project.fetched(), 1, "one file was fetched, not forty-one");
  assert.equal(await stores[1].getBlob(treeLabelOf(filesOf(live, "/workspace")).listing["app/src/Module7.lex.tex"]), null, "a file not read is not here yet");
  // The whole project, for working offline: the same tree, by its label.
  const copy = createVfs();
  assert.equal(await project.into(copy), 41);
  assert.equal(treeLabelOf(filesOf(copy, "/workspace")).label, offered.tree);
  assert.equal(sent.length, before, "after the offer, nothing more went to the relay");
  await assert.rejects(project.read("not/in/the/project"), { code: "open.path" });
  stop();
});

test("an offer another person signed, or one a device of mine did not sign as itself, is not listed", async () => {
  const { sync, stores, stop } = devices({ RTC: null });
  await sync[0].start(); await sync[1].start();
  const links = projectLinks({ identity: ids[1], verify: ids[1].verify, origin: ORIGIN, store: stores[1], sync: sync[1] });
  const tree = labelOf(new TextEncoder().encode("{}"));
  const value = (from) => ({ schema: OPEN_SCHEMA, name: "theirs", tree, files: 0, bytes: 0, from, at: Date.now() });
  const other = await sessionOf(await stranger());
  const keep = async (signed) => (await stores[1].putBlob(new TextEncoder().encode(JSON.stringify(signed)))).label;
  assert.equal(await links.take(await keep(await signObject(other, value(other.account().key)))), null);
  assert.equal(await links.take(await keep(await signObject(ids[0], value(other.account().key)))), null);
  const unsigned = await signObject(ids[0], value(ids[0].account().key));
  assert.equal(await links.take(await keep({ ...unsigned, signature: "" })), null);
  assert.equal((await links.take(await keep(unsigned))).name, "theirs");
  await assert.rejects(links.open(labelOf(new TextEncoder().encode("nothing"))), { code: "open.missing" });
  stop();
});

// One module makes connections (holo-build-verdant-networking-prompt.md, non-negotiable 5): the page's policy does not
// govern WebRTC, so the carry word's answer and this are the control. Any other shell module that names the
// constructor would open a path the kernel was not asked about.
test("only device-sync.mjs constructs an RTCPeerConnection", async () => {
  const { readdir, readFile } = await import("node:fs/promises");
  const root = new URL("../", import.meta.url);
  const sources = (await readdir(root)).filter((name) => name.endsWith(".mjs") && !name.endsWith(".bundle.mjs"));
  assert.ok(sources.includes("device-sync.mjs") && sources.length > 50, "the shell's own modules were read");
  const named = [];
  for (const name of sources) if (/RTCPeerConnection/.test(await readFile(new URL(name, root), "utf8"))) named.push(name);
  assert.deepEqual(named, ["device-sync.mjs"]);
  const text = await readFile(new URL("device-sync.mjs", root), "utf8");
  assert.equal(text.match(/new RTC\(/g)?.length, 1, "one place constructs it");
  assert.match(text, /new RTC\(\{ iceServers: wide \? \[\.\.\.ice, \.\.\.stun\] : \[\.\.\.ice\] \}\)/, "with servers only as the carry word's answers allowed");
});

// The interface's calls (ide-bridge.mjs; the IDE's "Open on Another Device" and "Open from Another Device"): the same
// library, reached as the IDE reaches it. A device is named "direct" or "relayed", never by a port or an address.
test("through the IDE's calls: a project is offered on one device and opened on the other in a folder of its own", async () => {
  const { answer } = await import("../ide-bridge.mjs");
  const { sync, stores, stop } = devices({ RTC: loop() });
  await sync[0].start(); await sync[1].start();
  assert.ok(await direct(sync));
  const enc = new TextEncoder();
  const vfs = [createVfs(), createVfs()];
  vfs[0].fs.mkdir("/workspace/app/src", { recursive: true });
  vfs[0].fs.writeFile("/workspace/app/src/App.lex.tex", enc.encode("the model"));
  vfs[0].fs.writeFile("/workspace/prism.toml", enc.encode("the manifest"));
  vfs[1].fs.mkdir("/workspace", { recursive: true });
  const ai = sync.map((s, i) => ({ branch: { vfs: vfs[i] }, projects: projectLinks({ identity: ids[i], verify: ids[i].verify, origin: ORIGIN, store: stores[i], sync: s }), devices: () => s.peers() }));
  const ask = (i, call, args) => answer({ kernels, walled: true, space: { workspace: null, storage: {} }, build: {}, ai: ai[i] }, call, [args]);
  const seen = await ask(0, "ai.devices", {});
  assert.deepEqual(seen.map((d) => [d.path, d.name.length]), [["direct", 6]]);
  const offered = await ask(0, "ai.openElsewhere", { name: "My Project!" });
  assert.deepEqual([offered.files, offered.direct, offered.relayed], [2, 1, false]);
  assert.ok(await until(async () => (await ask(1, "ai.projects", {})).length === 1));
  const [offer] = await ask(1, "ai.projects", {});
  assert.deepEqual([offer.name, offer.files, offer.label], ["My Project!", 2, offered.label]);
  const opened = await ask(1, "ai.openProject", { label: offer.label });
  assert.deepEqual([opened.folder, opened.files, opened.fetched], ["My-Project-", 2, 2]);
  assert.deepEqual(vfs[1].fs.readFile("/workspace/My-Project-/app/src/App.lex.tex"), enc.encode("the model"));
  assert.equal(treeLabelOf(filesOf(vfs[1], "/workspace/My-Project-")).label, opened.tree);
  // Never over a folder that is there; and with no Prism ID here, refused in words.
  await assert.rejects(ask(1, "ai.openProject", { label: offer.label }), (e) => e.code === "ide.refused" && /already here/.test(e.message));
  await assert.rejects(answer({ kernels, walled: true, space: { workspace: null, storage: {} }, build: {}, ai: { branch: { vfs: vfs[0] } } }, "ai.openElsewhere", [{}]), (e) => e.code === "ide.refused" && /no Prism ID/.test(e.message));
  stop();
});

// The Cursor-shaped window's hooks (agreed with the session that owns the IDE's layout): Share and Stop Sharing as
// commands, a remote item's "direct" / "relayed", and opening a project put to the source word as the person's write.
test("through the IDE's calls: share state for the status item, and a project holding a derived file is refused by the source word", async () => {
  const { answer } = await import("../ide-bridge.mjs");
  const { sync, stores, stop } = devices({ RTC: loop() });
  await sync[0].start(); await sync[1].start();
  assert.ok(await direct(sync));
  const enc = new TextEncoder();
  const vfs = [createVfs(), createVfs()];
  vfs[0].fs.mkdir("/workspace/.prism/build", { recursive: true });
  vfs[0].fs.writeFile("/workspace/prism.toml", enc.encode("the manifest"));
  vfs[0].fs.writeFile("/workspace/.prism/build/app.holo", enc.encode("a build"));
  vfs[1].fs.mkdir("/workspace", { recursive: true });
  let shared = null;
  const shares = { start: async (name) => { shared = { link: "https://example.test/space.html#share=x", name }; return { link: shared.link, expires: 1 }; }, state: () => (shared ? { link: shared.link, guests: [{ name: "abcdef", path: "relayed" }] } : null), update: async () => ({ tree: "t", files: 2 }), stop: () => { const had = shared !== null; shared = null; return had; } };
  const ai = sync.map((s, i) => ({ branch: { vfs: vfs[i] }, shares, projects: projectLinks({ identity: ids[i], verify: ids[i].verify, origin: ORIGIN, store: stores[i], sync: s }), devices: () => s.peers() }));
  const ask = (i, call, args) => answer({ kernels, walled: true, space: { workspace: null, storage: {} }, build: {}, ai: ai[i] }, call, [args]);
  // The status item's words.
  assert.deepEqual(await ask(0, "ai.network", {}), { devices: [{ name: sync[0].peers()[0].device.slice(7, 13), path: "direct" }], share: null });
  assert.deepEqual(await ask(0, "ai.share", { name: "demo" }), { link: "https://example.test/space.html#share=x", expires: 1 });
  assert.deepEqual((await ask(0, "ai.network", {})).share.guests, [{ name: "abcdef", path: "relayed" }]);
  assert.deepEqual(await ask(0, "ai.shareStop", {}), { stopped: true });
  assert.deepEqual(await ask(0, "ai.shareStop", {}), { stopped: false });
  // A project that carries a derived file: the source word refuses the person's write of it, and nothing is written.
  await ask(0, "ai.openElsewhere", { name: "built" });
  assert.ok(await until(async () => (await ask(1, "ai.projects", {})).length === 1));
  const [offer] = await ask(1, "ai.projects", {});
  await assert.rejects(ask(1, "ai.openProject", { label: offer.label }), (e) => e.code === "ide.refused" && /source word answered refuse for a derived file/.test(e.message));
  assert.equal(vfs[1].fs.exists("/workspace/built"), false);
  stop();
});

// Step 2c's handoff (devices.mjs): a window's model state moves from one of the person's devices to another and back,
// the same by κ at each end; the relay carries the small signed note, never the state once a direct path is open.
test("a window moves to the person's other device and back with its state equal by κ, over the direct path and over the relay", async () => {
  const { windowLinks, stateLabel } = await import("../devices.mjs");
  for (const RTC of [loop(), null]) {
    const { sync, stores, stop } = devices({ RTC });
    await sync[0].start(); await sync[1].start();
    assert.ok(await until(() => sync.every((s) => s.peers().some((p) => p.path === (RTC ? "direct" : "relay")))));
    const links = sync.map((s, i) => windowLinks({ identity: ids[i], verify: ids[i].verify, origin: ORIGIN, store: stores[i], sync: s }));
    const [desktop, phone] = ids.map((id) => id.account().key);
    const state = { file: "/workspace/app/src/Main.lex.tex", cursor: { line: 42, column: 7 }, scroll: 1280, open: ["Main.lex.tex", "prism.toml"], note: "é ✓ 漢" };
    const away = await links[0].send({ app: "editor", title: "Main.lex.tex", state, to: phone });
    assert.equal(away.state, stateLabel(state));
    assert.ok(await until(() => links[1].list().length === 1), "the phone heard of the window");
    assert.equal(links[0].list().length, 0, "the device a window left does not list it");
    const there = await links[1].open(links[1].list()[0].label);
    assert.equal(there.via, RTC ? "direct" : "relay");
    assert.deepEqual([there.app, there.title, there.label], ["editor", "Main.lex.tex", away.state]);
    assert.deepEqual(there.state, state);
    // Worked on there, then sent back: what returns is the state the phone sent, by its κ, and nothing else.
    const changed = { ...there.state, cursor: { line: 43, column: 1 } };
    const back = await links[1].send({ app: there.app, title: there.title, state: changed, to: desktop });
    assert.ok(await until(() => links[0].list().length === 1), "the desktop heard of it coming back");
    const home = await links[0].open(links[0].list()[0].label);
    assert.equal(home.label, back.state);
    assert.equal(stateLabel(home.state), stateLabel(changed));
    assert.notEqual(home.label, away.state);
    stop();
  }
});

test("a window sent to another device is not listed or opened here, and what is not a window, or not an app's, is refused by name", async () => {
  const { windowLinks } = await import("../devices.mjs");
  const { sync, stores, stop } = devices({ RTC: loop() });
  await sync[0].start(); await sync[1].start();
  assert.ok(await direct(sync));
  const links = sync.map((s, i) => windowLinks({ identity: ids[i], verify: ids[i].verify, origin: ORIGIN, store: stores[i], sync: s }));
  const enc = new TextEncoder();
  // Sent to a device that is not this one: the phone does not list it, and cannot open it.
  const elsewhere = await links[0].send({ app: "editor", state: { a: 1 }, to: "not-this-device" });
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(links[1].list().length, 0);
  await assert.rejects(links[1].open(elsewhere.label), { code: "window.missing" });
  await assert.rejects(links[1].open(labelOf(enc.encode("not a window"))), { code: "window.missing" });
  await assert.rejects(links[0].send({ app: "Not An App", state: {} }), { code: "window.app" });
  stop();
});

// The relay keeps what it carried and hands it to whoever starts listening, as the frame's bus does (createRelayBus
// subscribe): `late` is how long after the start that comes (ms), null for a relay that keeps nothing.
function keepingRelay(late) {
  const listeners = new Set(), kept = [];
  return {
    channel: async (listen) => {
      const me = { listen }, before = late === null ? [] : kept.slice();
      listeners.add(me);
      if (before.length) setTimeout(() => { if (listeners.has(me)) for (const m of before) if (m.by !== me) me.listen(JSON.parse(m.text)); }, late);
      return {
        send: async (value) => { const text = JSON.stringify(value); kept.push({ by: me, text }); for (const l of listeners) if (l !== me) setTimeout(() => l.listen(JSON.parse(text))); },
        seal: async (value) => JSON.stringify(value),
        open: async (text) => JSON.parse(text),
        stop: () => listeners.delete(me),
      };
    },
  };
}
// The device whose key sorts first offers; the other answers.
const [offers, answers] = [...ids].sort((x, y) => (x.account().key < y.account().key ? -1 : 1));
const started = async (identity, relay, RTC) => {
  const sync = deviceSync({ net, identity, channel: relay.channel, store: openStore(memoryBacking(), kernels), admit, RTC, direct: 1500, origin: ORIGIN });
  await sync.start();
  return sync;
};
const isDirect = (sync) => sync.peers().some((p) => p.path === "direct");
const holds = async (syncs, ms = 700) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 5))) if (!syncs.every(isDirect)) return false; return true; };

for (const [who, again] of [["offers", 0], ["answers", 1]]) for (const late of [null, 0, 60, 300]) {
  test(`the device that ${who} starts again five times and the direct path holds, what the relay kept coming ${late === null ? "never" : `${late} ms after`}`, async () => {
    const relay = keepingRelay(late), RTC = loop(), who = [offers, answers];
    const syncs = [await started(offers, relay, RTC), await started(answers, relay, RTC)];
    try {
      assert.ok(await until(() => syncs.every(isDirect)), "joined");
      for (let i = 0; i < 5; i++) {
        syncs[again].stop();
        syncs[again] = await started(who[again], relay, RTC);
        assert.ok(await until(() => isDirect(syncs[again])), "joined again");
      }
      assert.ok(await holds(syncs), "no offer of a session that is over closed the path");
    } finally { for (const s of syncs) s.stop(); }
  });
}

test("an offer made before the newest one taken from that device is left, so after a clock steps back its offers wait, at most twice the age a signal may have", async () => {
  const relay = keepingRelay(null), answered = [];
  const sync = await started(answers, relay, loop());
  const other = await relay.channel((value) => { if (value.kind === SIGNAL) { const s = JSON.parse(value.signal); if (s.type === "answer") answered.push(s.session); } });
  const offer = async (name, at) => { const session = name.repeat(32); await other.send(await signSignal(offers, { type: "offer", from: offers.account().key, to: answers.account().key, session, at, sdp: "loop 0" })); return session; };
  try {
    const now = Date.now();
    // The furthest apart two signals can be and both be fresh: one made as far ahead as is taken, one as far behind.
    const ahead = await offer("a", now + 110_000);
    assert.ok(await until(() => answered.includes(ahead)), "the clock was ahead: taken");
    const behind = await offer("b", now - 110_000);
    const same = await offer("c", now + 110_000);
    assert.ok(await until(() => answered.includes(same)), "made at the same moment as the newest: taken");
    const newer = await offer("d", now + 110_001);
    assert.ok(await until(() => answered.includes(newer)), "once its clock has passed the newest: taken");
    assert.ok(!answered.includes(behind), "the clock stepped back: left");
  } finally { sync.stop(); other.stop(); }
});

test("two pages of one device: the other device is joined to one of them, and stays joined when it starts again", async () => {
  const relay = keepingRelay(60), RTC = loop();
  const pages = [await started(offers, relay, RTC), await started(offers, relay, RTC)];
  let sync = await started(answers, relay, RTC);
  try {
    assert.ok(await until(() => isDirect(sync) && pages.some(isDirect)), "joined");
    sync.stop();
    sync = await started(answers, relay, RTC);
    assert.ok(await until(() => isDirect(sync) && pages.some(isDirect)), "joined again");
    await new Promise((r) => setTimeout(r, 200)); // both pages' offers are answered; the later one is the path
    assert.ok(await holds([sync]), "the path holds");
    assert.ok(pages.some(isDirect));
  } finally { for (const s of [...pages, sync]) s.stop(); }
});
