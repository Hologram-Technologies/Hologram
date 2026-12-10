// The person's switches for a machine seen from their other devices (machine-share.mjs): what is offered when, control
// per device and kept, and a phone finding the machine among the person's devices.
import assert from "node:assert/strict";
import test from "node:test";
import { kappa, ready } from "../hash.mjs";
import { link } from "../link.mjs";
import { netKernel } from "../net-kernel.mjs";
import { machineSharing, openFromDevices } from "../machine-share.mjs";
import { kernels } from "./helpers.mjs";

await ready;
const net = netKernel(kernels);
const admit = async (bytes, label) => (await kernels.admission.decide(`${kappa(bytes) === label ? "matches" : "differs"} blake3 import none`)) === "accept";
const tick = (ms = 0) => new Promise((done) => setTimeout(done, ms));
const memory = () => { const m = new Map(); return { get: (k) => m.get(k) ?? null, set: (k, v) => m.set(k, v), m }; };

function bridge() {
  const calls = { input: [] };
  return {
    scenes: 0, calls,
    async watch() { return () => {}; },
    async look() { const b = new ArrayBuffer(52); new DataView(b).setUint32(0, 64, true); new DataView(b).setUint32(4, 64, true); return b; },
    async input(args) { calls.input.push(args); },
    async screen() {},
  };
}

/** A sync as device-sync.mjs gives one, for one holder `ports` and viewing devices by name. */
function syncTo(ports, { path = "direct" } = {}) {
  const holder = "holder-key";
  const linkFor = (device) => {
    const ends = [null, null];
    const pipe = (i) => ({ send(bytes) { const out = bytes.slice(); queueMicrotask(() => ends[1 - i]?.heard(out)); }, buffered: () => 0, drained: async () => {}, close() {} });
    // As device-sync.mjs: the machine word (HK-100) decides a machine's port, asked again for every message.
    const facts = (h) => ({ party: "device", proof: "valid", port: h.machine.port, offered: "yes", control: h.machine.control(device) });
    const allows = async (port) => { const h = ports.get(port); return Boolean(h) && (!h.machine || (await net.ask("machine", facts(h))) === "give"); };
    const may = (n) => () => { const h = ports.get(n); return Boolean(h?.machine) && net.known("machine", facts(h)) === "give"; };
    const shared = async (r) => ({ within: r.kind === "stream" && (await allows(r.port)) ? "yes" : "no", privacy: "open", secret: "no", mode: "write" });
    const view = { get: (n) => { const h = ports.get(n); return h ? (d) => h(d, h.machine ? { device, may: may(n) } : { device }) : undefined; }, has: (n) => ports.has(n), get size() { return ports.size; } };
    const a = link({ pipe: pipe(0), first: true, party: "device", net, object: async () => null, admit });
    const b = link({ pipe: pipe(1), first: false, party: "device", net, object: async () => null, admit, shared, ports: view });
    [ends[0], ends[1]] = [a, b];
    return a;
  };
  return (device) => {
    const a = linkFor(device);
    return { peers: () => [{ device: holder, path }], linkTo: (to) => (to === holder && path === "direct" ? a : null) };
  };
}

test("nothing is offered until the machine is shown here or the person shares it; shown alone ends with the showing", () => {
  const ports = new Map();
  const s = machineSharing({ ports, machine: bridge(), id: "ubuntu", keep: memory() });
  assert.equal(s.state().offered, false);
  assert.equal(ports.size, 0);
  s.shown(true);
  assert.deepEqual([...ports.keys()], ["machine.ubuntu"]);
  s.shown(false);
  assert.equal(ports.size, 0);
  s.share(true);
  assert.equal(s.state().offered, true);
  s.share(false);
  assert.equal(ports.size, 0);
});

test("control is per device, off by default, kept across visits, and removable", async () => {
  const keep = memory();
  const ports = new Map();
  let s = machineSharing({ ports, machine: bridge(), id: "ubuntu", keep });
  s.share(true);
  assert.equal(ports.has("machine.ubuntu.input"), false);
  s.control("phone-a", true);
  assert.equal(ports.get("machine.ubuntu.input").machine.control("phone-a"), "yes");
  assert.equal(ports.get("machine.ubuntu.input").machine.control("phone-b"), "no");
  s.stop();
  // A later visit: the same switches, read back.
  const again = new Map();
  s = machineSharing({ ports: again, machine: bridge(), id: "ubuntu", keep });
  assert.deepEqual(s.state(), { id: "ubuntu", offered: true, share: true, shown: false, control: ["phone-a"] });
  assert.equal(again.get("machine.ubuntu.input").machine.control("phone-a"), "yes");
  s.control("phone-a", false);
  assert.equal(again.has("machine.ubuntu.input"), false);
  assert.deepEqual(JSON.parse(keep.get("holo.machine-share/1/ubuntu")), { share: true, control: [] });
  assert.throws(() => s.control("", true), { code: "machine-share.device" });
});

test("control follows the device the link proved, never a name a device sends", async () => {
  const machine = bridge();
  const ports = new Map();
  const s = machineSharing({ ports, machine, id: "ubuntu", keep: memory() });
  s.share(true);
  s.control("phone-a", true);
  // phone-b says it is phone-a, in the events and every other field it can fill: it is still phone-b.
  const { machine: remote } = await openFromDevices(syncTo(ports)("phone-b"), "ubuntu", { within: 500 });
  await assert.rejects(remote.input({ events: [{ kind: "key", code: 30, down: true, device: "phone-a" }], device: "phone-a" }), { code: "net.serve" });
  await tick(20);
  assert.deepEqual(machine.calls.input, []);
});

test("a device removed from the Prism ID loses control in the same step, and a later key does not inherit it", () => {
  const keep = memory();
  const ports = new Map();
  const s = machineSharing({ ports, machine: bridge(), id: "ubuntu", keep });
  s.share(true);
  s.control("phone-a", true);
  s.forget("phone-a");
  assert.deepEqual(s.state().control, []);
  assert.equal(ports.has("machine.ubuntu.input"), false);
  assert.deepEqual(machineSharing({ ports: new Map(), machine: bridge(), id: "ubuntu", keep }).state().control, []);
});

test("a phone finds the machine among the person's devices, views it, and types only once given control", async () => {
  const machine = bridge();
  const ports = new Map();
  const s = machineSharing({ ports, machine, id: "ubuntu", keep: memory() });
  const syncFor = syncTo(ports);
  await assert.rejects(openFromDevices(syncFor("phone-a"), "ubuntu", { within: 500 }), { code: "machine-share.none" });
  s.share(true);
  const { device, id, machine: remote } = await openFromDevices(syncFor("phone-a"), ["alpine", "ubuntu"], { within: 500 });
  assert.equal(device, "holder-key");
  assert.equal(id, "ubuntu");
  assert.ok((await remote.look({ whole: true })).byteLength >= 52);
  const key = { events: [{ kind: "key", code: 30, down: true }] };
  await assert.rejects(remote.input(key), { code: "net.serve" });
  s.control("phone-a", true);
  await tick(2100);
  await remote.input(key);
  await tick(20);
  assert.equal(machine.calls.input.length, 1);
  await assert.rejects(openFromDevices(syncTo(ports, { path: "relay" })("phone-a"), "ubuntu"), { code: "machine-share.none" });
});

test("a phone keyboard's keys: text typed whole with Shift where a US keyboard needs it, keys by code, the rest left out", async () => {
  const { keyEventsOf } = await import("../machine-display.mjs");
  const said = (r) => r.events.map((e) => `${e.code}${e.down ? "v" : "^"}`).join(" ");
  const typed = keyEventsOf([{ text: "Hi!\n" }]);
  assert.equal(said(typed), "42v 35v 35^ 42^ 23v 23^ 42v 2v 2^ 42^ 28v 28^");
  assert.equal(said(keyEventsOf([{ code: "ArrowLeft", down: true }, { key: "Backspace", down: false }])), "105v 14^");
  assert.deepEqual(keyEventsOf([{ text: "é" }, { code: "NoSuchKey", down: true }, { key: "a" }]), { events: [], skipped: "é" });
});
