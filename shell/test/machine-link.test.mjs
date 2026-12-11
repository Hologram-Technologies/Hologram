// A machine seen from another device (machine-link.mjs): the app's display calls carried over the link (link.mjs),
// two links over a pipe in memory, each with the net kernel built from its proved words. The far end draws with the
// same nativeDisplay the app's own page uses, and gets the same screen.
import assert from "node:assert/strict";
import test from "node:test";
import { kappa, ready } from "../hash.mjs";
import { link } from "../link.mjs";
import { netKernel } from "../net-kernel.mjs";
import { nativeDisplay } from "../machine-native-display.mjs";
import { MACHINE_LINK_LIMITS, checkedEvents, machinePort, messages, packed, remoteMachine, shareMachine, unpacked } from "../machine-link.mjs";
import { kernels } from "./helpers.mjs";

await ready;
const net = netKernel(kernels);
const admit = async (bytes, label) => (await kernels.admission.decide(`${kappa(bytes) === label ? "matches" : "differs"} blake3 import none`)) === "accept";
const tick = (ms = 0) => new Promise((done) => setTimeout(done, ms));

function pipes() {
  const ends = [null, null];
  const make = (i) => ({
    send(bytes) { const out = bytes.slice(); queueMicrotask(() => ends[1 - i]?.heard(out)); },
    buffered: () => 0,
    drained: async () => {},
    close() {},
  });
  return { a: make(0), b: make(1), join: (a, b) => { ends[0] = a; ends[1] = b; } };
}

/** The viewer's link `a` (device `device`) and the holder's link `b`, which answers streams to the ports in `ports`
 * as device-sync.mjs does: a machine's port is given only when the machine word (HK-100) says "give" for the facts
 * the port and the device make, that answer is asked again for every message (`may`), and a stream's handler is told
 * which device opened it. */
function pair(ports, { mode = "write", within = () => true, device = "phone-a" } = {}) {
  const p = pipes();
  const facts = (h) => ({ party: "device", proof: "valid", port: h.machine.port, offered: "yes", control: h.machine.control(device) });
  const allows = async (port) => { const h = ports.get(port); return Boolean(h) && (!h.machine || (await net.ask("machine", facts(h))) === "give"); };
  const may = (port) => () => { const h = ports.get(port); return Boolean(h?.machine) && net.known("machine", facts(h)) === "give"; };
  const shared = async (request) => ({ within: within(request) && (request.kind !== "stream" || (await allows(request.port))) ? "yes" : "no", privacy: "open", secret: "no", mode });
  const view = { get: (name) => { const h = ports.get(name); return h ? (duplex) => h(duplex, h.machine ? { device, may: may(name) } : { device }) : undefined; }, has: (name) => ports.has(name), get size() { return ports.size; } };
  const a = link({ pipe: p.a, first: true, party: "device", net, object: async () => null, admit });
  const b = link({ pipe: p.b, first: false, party: "device", net, object: async () => null, admit, shared, ports: view });
  p.join(a, b);
  return { a, b };
}

/** A look as machine.rs writes it (see machine-native-display.test.mjs). */
function look({ width, height, frames = 1, tiles = [] }) {
  const pixels = tiles.reduce((n, t) => n + t.w * t.h * 4, 0);
  const buffer = new ArrayBuffer(52 + tiles.length * 16 + pixels);
  const view = new DataView(buffer);
  [width, height, 2, tiles.length, 1, 10, 20, 3, 4].forEach((n, i) => view.setUint32(i * 4, n, true));
  view.setBigUint64(36, BigInt(frames), true);
  view.setBigUint64(44, 7n, true);
  let at = 52 + tiles.length * 16;
  tiles.forEach((t, i) => {
    [t.x, t.y, t.w, t.h].forEach((n, j) => view.setUint32(52 + i * 16 + j * 4, n, true));
    const px = new Uint8Array(buffer, at, t.w * t.h * 4);
    if (t.noise) crypto.getRandomValues(px); else px.fill(t.fill);
    at += t.w * t.h * 4;
  });
  return buffer;
}

/** The app's bridge for one machine: pushes what `push(buffer)` is given to the current watch; records the rest. */
function bridge({ scenes = 0, first = null } = {}) {
  const calls = { watch: [], input: [], screen: [], look: [], unwatched: 0 };
  let listener = null;
  return {
    scenes,
    calls,
    push(buffer) { listener?.(buffer); },
    async watch(args, fn) {
      calls.watch.push(args);
      listener = fn;
      if (first) queueMicrotask(() => fn(first));
      return () => { calls.unwatched += 1; if (listener === fn) listener = null; };
    },
    async look(args) { calls.look.push(args); if (this.refuseNext) { this.refuseNext = false; throw Object.assign(new Error("no"), { code: "machine.busy" }); } return first ?? look({ width: 64, height: 64 }); },
    async input(args) { calls.input.push(args); },
    async screen(args) { calls.screen.push(args); },
  };
}

test("a machine's port is named by the machine; a name that is not one is refused", () => {
  assert.equal(machinePort("ubuntu"), "machine.ubuntu");
  assert.throws(() => machinePort("Ubuntu"), { code: "machine-link.id" });
  assert.throws(() => machinePort("a.b"), { code: "machine-link.id" });
});

test("messages are put back together whole across any cut of the chunks", () => {
  const got = [];
  const take = messages((kind, payload) => got.push([kind, [...payload]]));
  const one = Uint8Array.from([0, 0, 0, 3, 17, 1, 2, 0, 0, 0, 1, 2]);
  for (const byte of one) take(Uint8Array.of(byte));
  assert.deepEqual(got, [[17, [1, 2]], [2, []]]);
  assert.throws(() => messages(() => {}, { largest: 10 })(Uint8Array.from([0, 0, 1, 0])), { code: "machine-link.size" });
});

test("only the four kinds of input the display sends pass, with numbers in range", () => {
  const ok = [{ kind: "key", code: 30, down: true }, { kind: "move", x: 100, y: 200 }, { kind: "wheel", dx: 0, dy: -120 }, { kind: "button", code: 272, down: false, extra: 1 }];
  assert.deepEqual(checkedEvents(ok)[3], { kind: "button", code: 272, down: false });
  assert.throws(() => checkedEvents([{ kind: "run", command: "rm -rf /" }]), { code: "machine-link.input" });
  assert.throws(() => checkedEvents([{ kind: "move", x: -1, y: 0 }]), { code: "machine-link.input" });
  assert.throws(() => checkedEvents(new Array(MACHINE_LINK_LIMITS.events + 1).fill(ok[0])), { code: "machine-link.input" });
});

test("a push is packed only when that saves more than a fifth, and comes back as it was", async () => {
  const flat = new Uint8Array(65536).fill(9);
  const p = await packed(flat);
  assert.equal(p.packing, 1);
  assert.ok(p.bytes.byteLength < 2000);
  assert.deepEqual(await unpacked(p.packing, p.bytes), flat);
  const noise = crypto.getRandomValues(new Uint8Array(65536));
  assert.equal((await packed(noise)).packing, 0);
  await assert.rejects(unpacked(7, noise), { code: "machine-link.packing" });
});

test("the far device draws the same screen through nativeDisplay, watching, looking, typing and sizing", async () => {
  const first = look({ width: 128, height: 64, frames: 1, tiles: [{ x: 0, y: 0, w: 128, h: 64, fill: 3 }] });
  const machine = bridge({ first });
  const ports = new Map();
  const shared = shareMachine(ports, machine, "ubuntu");
  shared.control("phone-a", true);
  const { a } = pair(ports);
  const remote = await remoteMachine(a, "ubuntu");
  assert.equal(remote.scenes, 0);

  const here = nativeDisplay(remote, "ubuntu");
  // The first picture comes once the machine word has answered for the view (its first ask opens the net kernel).
  let frame = null;
  for (let waited = 0; !frame && waited < 5000; waited += 20) { await tick(20); frame = await here.frame(); }
  assert.deepEqual([frame.width, frame.height], [128, 64]);
  assert.ok(new Uint8Array(frame.pixels).every((b) => b === 3));
  assert.deepEqual(machine.calls.watch, [{ id: "ubuntu" }]);

  // A changed tile, pushed by the app, arrives as it was.
  machine.push(look({ width: 128, height: 64, frames: 2, tiles: [{ x: 64, y: 0, w: 64, h: 64, noise: true }] }));
  await tick(20);
  const next = await here.frame();
  assert.equal(next.tiles.length, 1);
  assert.equal(next.frames, 2);

  // Typing and pointing go through as the app's events; the screen's size goes to the machine in whole eights.
  await here.send([[0, 1, 30, 1], [0, 1, 30, 0]]);
  await remote.screen({ width: 1083, height: 2403 });
  await tick(20);
  assert.deepEqual(machine.calls.input[0].events, [{ kind: "key", code: 30, down: true }, { kind: "key", code: 30, down: false }]);
  assert.deepEqual(machine.calls.screen, [{ id: "ubuntu", width: 1080, height: 2160 }]);

  // A look asked for, and one refused, keep their answers apart.
  assert.equal((await remote.look({ whole: true })).byteLength, first.byteLength);
  machine.refuseNext = true;
  await assert.rejects(remote.look({ whole: true }), { code: "machine.busy" });

  // Ending the share ends the app's watch.
  here.stop();
  shared.stop();
  await tick(20);
  assert.ok(machine.calls.unwatched >= 1);
  assert.equal(ports.size, 0);
});

test("a scene watch is asked of the app only where it can give scenes; a push of a watch left behind is dropped", async () => {
  const machine = bridge({ scenes: 1 });
  const ports = new Map();
  shareMachine(ports, machine, "ubuntu");
  const remote = await remoteMachine(pair(ports).a, "ubuntu");
  assert.equal(remote.scenes, 1);
  const heard = [];
  const off = await remote.watch({ id: "ubuntu", scene: 1 }, (bytes) => heard.push(["old", bytes.byteLength]));
  await tick(20);
  assert.deepEqual(machine.calls.watch.at(-1), { id: "ubuntu", scene: 1 });
  off();
  await remote.watch({ id: "ubuntu", scene: 1 }, (bytes) => heard.push(["new", bytes.byteLength]));
  await tick(20);
  machine.push(new Uint8Array(100).buffer);
  await tick(20);
  assert.deepEqual(heard, [["new", 100]]);
});

test("viewing never implies control: input is refused until the person turns control on, and stops when turned off", async () => {
  const machine = bridge();
  const ports = new Map();
  const shared = shareMachine(ports, machine, "ubuntu");
  assert.deepEqual(shared.controllers, []);
  const remote = await remoteMachine(pair(ports).a, "ubuntu");
  const other = await remoteMachine(pair(ports, { device: "phone-b" }).a, "ubuntu");
  const key = { id: "ubuntu", events: [{ kind: "key", code: 30, down: true }] };
  await assert.rejects(remote.input(key), { code: "net.serve" });
  // An input message sent on the view's own port is refused there too.
  assert.deepEqual(machine.calls.input, []);
  // Turned on for one device: that device may type, another of the person's devices still may not.
  shared.control("phone-a", true);
  await tick(2100);
  await remote.input(key);
  await assert.rejects(other.input(key), { code: "net.serve" });
  await tick(20);
  assert.equal(machine.calls.input.length, 1);
  assert.throws(() => shared.control(undefined, true), { code: "machine-link.device" });
  shared.control("phone-a", false);
  await tick(20);
  await remote.input(key).catch(() => {});
  await tick(20);
  assert.equal(machine.calls.input.length, 1);
  // The view goes on.
  assert.ok((await remote.look({ whole: true })).byteLength > 0);
});

test("no message over the link turns control on: only the holder's own control(true) does", async () => {
  const machine = bridge();
  const ports = new Map();
  const shared = shareMachine(ports, machine, "ubuntu");
  const { a } = pair(ports);
  const view = await a.open("machine.ubuntu");
  view.ondata = () => {};
  // Every kind of message, each with a payload that would say "control" if anything read it so.
  const said = new TextEncoder().encode(JSON.stringify({ control: true, on: true, events: [{ kind: "key", code: 30, down: true }] }));
  for (let kind = 0; kind < 256; kind++) {
    const m = new Uint8Array(5 + said.length);
    new DataView(m.buffer).setUint32(0, 1 + said.length);
    m[4] = kind;
    m.set(said, 5);
    await view.write(m);
  }
  await tick(50);
  assert.deepEqual(shared.controllers, []);
  assert.equal(ports.has("machine.ubuntu.input"), false);
  assert.deepEqual(machine.calls.input, []);
  await assert.rejects(a.open("machine.ubuntu.input"), { code: "net.serve" });
});

test("a machine that is not shared, or not shared with this party, is refused by the serve word", async () => {
  const machine = bridge();
  await assert.rejects(remoteMachine(pair(new Map()).a, "ubuntu"), { code: "net.serve" });
  const ports = new Map();
  shareMachine(ports, machine, "ubuntu");
  await assert.rejects(remoteMachine(pair(ports, { within: () => false }).a, "ubuntu"), { code: "net.serve" });
});
