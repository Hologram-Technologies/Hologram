// The agent's machine and cluster tools (agent-machines.mjs), over a driver written here: a caller with a network
// grant forms a cluster, applies a Deployment and reads its Pods; with a read or a write grant every changing call
// is refused by the tool word, by name; the fleet kernel's refusals come back by name and make nothing. The driver
// here is a stand-in: it runs no machine. The same calls over real machines are in docs/COMPUTE-KUBERNETES-PHASE-B.md.
import assert from "node:assert/strict";
import test from "node:test";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { MACHINE_TOOLS, machineTools } from "../agent-machines.mjs";
import { fleetKernel } from "../fleet.mjs";

import { kernels } from "./helpers.mjs";
const fleet = fleetKernel(kernels);

const IMAGE = "cd".repeat(32);
const TOKEN = "t".repeat(32);
/** A driver that records what it was asked and runs nothing. */
function driver({ owner = "ada", image = IMAGE, fail = null } = {}) {
  const state = { machines: new Map(), record: null, ran: [], n: 0 };
  return {
    state,
    list: async () => [...state.machines.values()].map((m) => ({ ...m, secret: "never shown" })),
    create: async ({ kind, seat, size }) => { const id = `m${++state.n}`; state.machines.set(id, { id, state: "awake", kind, seat, size }); return { id, owner, image }; },
    run: async (id, command, { stdin } = {}) => { state.ran.push({ id, command, stdin }); return fail?.(command) ?? { status: 0, out: `ran ${command.replaceAll(TOKEN, "<token>")}\n` }; },
    remove: async (id) => state.machines.delete(id),
    node: async () => ({ owner: "ada", image: IMAGE }),
    record: async () => state.record,
    keep: async (r) => { state.record = r; },
    token: async () => TOKEN,
  };
}
async function tools(machines) {
  const live = createVfs(); live.fs.mkdir("/workspace", { recursive: true });
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "mc" });
  return agentTools({ kernels, branch, store, machines });
}
// The person said yes to call "c".
const caller = (allowed, consent = ["c"]) => ({ granted: true, live: true, signed: true, bound: true, scope: "all", allowed, consent: new Set(consent) });
const one = async (t, name, input, allowed = "network", consent) => (await t.call([{ id: "c", name, input }], caller(allowed, consent)))[0];
const web = (extra = {}) => ({ apiVersion: "apps/v1", kind: "Deployment", metadata: { name: "web" }, spec: { replicas: 2, selector: { matchLabels: { app: "web" } }, template: { metadata: { labels: { app: "web" } }, spec: { containers: [{ name: "web", image: "busybox", ...extra }] } } } });

test("with a network grant: a cluster is formed, a Deployment applied, its Pods read", async () => {
  const d = driver();
  const t = await tools(d);
  const made = await one(t, "cluster.create", { nodes: 3 });
  assert.equal(made.answer, "ok", JSON.stringify(made));
  assert.deepEqual(made.result.nodes.map((n) => [n.seat, n.role, n.name, n.address]), [[1, "server", "node-1", "10.0.3.1"], [2, "agent", "node-2", "10.0.3.2"], [3, "agent", "node-3", "10.0.3.3"]]);
  assert.deepEqual(d.state.ran.map((r) => [r.id, r.command]), [["m1", `holo-node 1 server ${TOKEN}`], ["m2", `holo-node 2 agent 1 ${TOKEN}`], ["m3", `holo-node 3 agent 1 ${TOKEN}`]]);
  assert.ok(!JSON.stringify(made).includes(TOKEN) && !JSON.stringify(d.state.record).includes(TOKEN), "the token is in no result and not in the record");

  // The session has now reached a network, so the next changing call waits for the person's yes.
  assert.equal((await one(t, "cluster.apply", { manifest: web() }, "network", [])).answer, "ask");
  assert.equal(d.state.ran.length, 3);
  const applied = await one(t, "cluster.apply", { manifest: web() });
  assert.equal(applied.answer, "ok", JSON.stringify(applied));
  assert.deepEqual([d.state.ran.at(-1).id, d.state.ran.at(-1).command, JSON.parse(d.state.ran.at(-1).stdin).kind], ["m1", "kubectl apply -f -", "Deployment"]);

  const pods = await one(t, "cluster.pods", { namespace: "default" }, "read");
  assert.equal(pods.answer, "ok");
  assert.equal(d.state.ran.at(-1).command, "kubectl get pods -n default -o wide");
  assert.equal((await one(t, "cluster.status", {}, "read")).result.nodes.length, 3);
  assert.deepEqual((await one(t, "machine.list", {}, "read")).result, [1, 2, 3].map((n) => ({ id: `m${n}`, state: "awake", kind: "node" })));

  // A lost node is removed and replaced: the seat is free again and the new machine takes it.
  assert.deepEqual((await one(t, "cluster.remove", { seat: 2 })).result, { removed: "node-2", seat: 2 });
  assert.ok(!d.state.machines.has("m2") && d.state.ran.some((r) => r.command === "kubectl delete node node-2 --ignore-not-found"));
  assert.deepEqual((await one(t, "cluster.add", {})).result, { added: "node-2", seat: 2 });
  assert.equal(d.state.ran.at(-1).command, `holo-node 2 agent 1 ${TOKEN}`);
  assert.equal((await one(t, "cluster.remove", { seat: 1 })).result.error, "cluster.server");
  assert.equal((await one(t, "cluster.create", { nodes: 1 })).result.error, "cluster.exists");
});

test("with a read or a write grant every changing call is refused by name, and nothing is made", async () => {
  const changing = Object.entries(MACHINE_TOOLS).filter(([, row]) => row.effect !== "read").map(([name]) => name);
  // Control (machine.type, key, point) is refused by any class, with or without the person's yes: its own test is below.
  assert.deepEqual(changing.sort(), ["cluster.add", "cluster.apply", "cluster.create", "cluster.remove", "machine.key", "machine.point", "machine.run", "machine.type"]);
  for (const allowed of ["read", "write"]) {
    const d = driver();
    const t = await tools(d);
    for (const name of changing) {
      const out = await one(t, name, name === "machine.run" ? { command: "id" } : { nodes: 3, seat: 1, manifest: web() }, allowed);
      assert.equal(out.answer, "effectBeyondGrant", `${name} with ${allowed}: ${JSON.stringify(out)}`);
      assert.equal(out.result, undefined);
    }
    assert.equal(d.state.machines.size, 0);
    assert.deepEqual(d.state.ran, []);
    // Reading is allowed, and says there is nothing yet.
    assert.equal((await one(t, "machine.list", {}, allowed)).answer, "ok");
    assert.equal((await one(t, "cluster.status", {}, allowed)).result.error, "cluster.none");
  }
});

test("the fleet kernel's refusals come back by name", async () => {
  // A machine that is another person's, or not from the node image, never becomes a node.
  for (const [opts, answer] of [[{ owner: "eve" }, "owner"], [{ image: "ef".repeat(32) }, "image"]]) {
    const d = driver(opts);
    const made = await one(await tools(d), "cluster.create", { nodes: 2 });
    assert.deepEqual([made.result.error, made.result.answer], ["fleet.join", answer]);
    assert.deepEqual(d.state.ran, [], "nothing was run in a machine that may not join");
    assert.equal(d.state.record, null);
  }
  const d = driver();
  const t = await tools(d);
  assert.equal((await one(t, "cluster.create", { nodes: 1 })).answer, "ok");
  const before = d.state.ran.length;
  for (const [extra, answer] of [[{ securityContext: { privileged: true } }, "privileged"], [{ securityContext: { capabilities: { add: ["NET_ADMIN"] } } }, "capabilities"], [{ ports: [{ containerPort: 80, hostPort: 80 }] }, "host"]]) {
    const out = await one(t, "cluster.apply", { manifest: web(extra) });
    assert.deepEqual([out.result.error, out.result.answer], ["fleet.workload", answer]);
  }
  const hostPath = web({ volumeMounts: [{ name: "disk", mountPath: "/host" }] });
  hostPath.spec.template.spec.volumes = [{ name: "disk", hostPath: { path: "/" } }];
  assert.equal((await one(t, "cluster.apply", { manifest: hostPath })).result.answer, "host");
  // A List is judged whole: one refused container and nothing is applied.
  assert.equal((await one(t, "cluster.apply", { manifest: { kind: "List", items: [web(), web({ securityContext: { privileged: true } })] } })).result.answer, "privileged");
  for (const [manifest, error] of [[{ kind: "Secret" }, "cluster.kind"], [{ kind: "ClusterRoleBinding" }, "cluster.kind"], [{ kind: "List", items: [] }, "cluster.manifest"], [{ kind: "Pod", spec: {} }, "cluster.manifest"], [{ kind: "Deployment" }, "cluster.manifest"]]) {
    assert.equal((await one(t, "cluster.apply", { manifest })).result.error, error, JSON.stringify(manifest));
  }
  assert.equal((await one(t, "cluster.pods", { namespace: "x; reboot" }, "read")).result.error, "cluster.namespace");
  assert.equal(d.state.ran.length, before, "nothing refused reached a machine");
  assert.equal((await one(t, "cluster.apply", { manifest: { kind: "List", items: [{ kind: "ConfigMap", metadata: { name: "c" } }, web()] } })).answer, "ok");
});

test("a full cluster, a node that does not start, and a host with no machines", async () => {
  const d = driver();
  const t = await tools(d);
  assert.equal((await one(t, "cluster.create", { nodes: 32 })).result.nodes.length, 32);
  assert.deepEqual([(await one(t, "cluster.add", {})).result.error, (await one(t, "cluster.add", {})).result.answer], ["fleet.join", "seat"]);
  assert.equal(d.state.machines.size, 32);
  assert.equal((await one(await tools(driver()), "cluster.create", { nodes: 33 })).result.error, "cluster.nodes");

  const bad = driver({ fail: (command) => (command.includes(" agent ") ? { status: 1, out: "no route to the server" } : null) });
  const out = await one(await tools(bad), "cluster.create", { nodes: 2 });
  assert.deepEqual([out.result.error, out.result.seat], ["cluster.node", 2]);

  // Where the host runs no machine the tools are not offered, and a call to one is no tool at all.
  const none = await tools(null);
  assert.ok(!none.list().some((x) => x.name.startsWith("cluster.") || x.name.startsWith("machine.")));
  assert.notEqual((await one(none, "cluster.create", { nodes: 1 })).answer, "ok");
  const some = await tools(driver());
  assert.deepEqual(some.list().map((x) => x.name).filter((n) => MACHINE_TOOLS[n]).sort(), Object.keys(MACHINE_TOOLS).sort());
});

test("a node's size is the kernel's choice from the device: the least when the device tells nothing, never more than small", async () => {
  // Defects: a caller choosing processors or memory; a device that reports nothing given a large machine.
  const silent = driver();
  await machineTools({ fleet, machines: silent }).run("cluster.create", { nodes: 1 });
  assert.deepEqual([...silent.state.machines.values()][0].size, { name: "tiny", processors: 1, memoryMiB: 1024 });
  const big = { ...driver(), device: async () => ({ memoryGiB: 64, processors: 16, pressure: false }) };
  await machineTools({ fleet, machines: big }).run("cluster.create", { nodes: 2 });
  assert.deepEqual([...big.state.machines.values()].map((m) => m.size.name), ["small", "small"], "a node is never more than small");
  const pressed = { ...driver(), device: async () => ({ memoryGiB: 64, processors: 16, pressure: true }) };
  await machineTools({ fleet, machines: pressed }).run("cluster.create", { nodes: 1 });
  assert.equal([...pressed.state.machines.values()][0].size.name, "tiny");
});

// A command in a machine, and its screen (machine.run, machine.look): the same tool word decides them.
test("a command in the machine: a network grant runs it; a read or a write grant is refused by the tool word; the record has its κ", async () => {
  const d = driver({ fail: (command) => ({ status: 0, out: command === "big" ? "x".repeat(64 * 1024 + 10) : "hello\n", err: "" }) });
  d.state.machines.set("ubuntu", { id: "ubuntu", state: "awake", kind: "desktop" });
  for (const allowed of ["read", "write"]) {
    const no = await one(await tools(d), "machine.run", { command: "id" }, allowed);
    assert.equal(no.answer, "effectBeyondGrant", allowed);
  }
  assert.equal(d.state.ran.length, 0);
  const t = await tools(d);
  const ran = await one(t, "machine.run", { command: "echo hello" });
  assert.equal(ran.answer, "ok", JSON.stringify(ran));
  assert.deepEqual([d.state.ran[0].id, d.state.ran[0].command], ["ubuntu", "echo hello"]);
  assert.deepEqual([ran.result.id, ran.result.status, ran.result.out, ran.result.untrusted], ["ubuntu", 0, "hello\n", true]);
  assert.match(ran.result.kappa, /^blake3:[0-9a-f]{64}$/);
  // A command that stays in the machine marks nothing: the next runs with no yes. One that fetches brings in outside
  // text, and then the next waits for the person's yes.
  assert.equal((await one(t, "machine.run", { command: "echo hello" }, "network", [])).answer, "ok");
  await one(t, "machine.run", { command: "curl example.org" });
  assert.equal((await one(t, "machine.run", { command: "echo hello" }, "network", [])).answer, "ask");
  // The same command with the same output has the same name; another command, another. Long output is cut from the front, named whole.
  const again = await one(t, "machine.run", { command: "echo hello" });
  const other = await one(t, "machine.run", { command: "echo  hello" });
  assert.equal(again.result.kappa, ran.result.kappa);
  assert.notEqual(other.result.kappa, ran.result.kappa);
  const big = await one(t, "machine.run", { command: "big" });
  assert.equal(big.result.out.length, 64 * 1024);
  assert.deepEqual(big.result.cut, { out: 10, err: 0 });
});

test("which machine: the one named, else the only one awake; none or two is said, and nothing runs", async () => {
  const d = driver();
  const t = await tools(d);
  assert.equal((await one(t, "machine.run", { command: "id" })).result.error, "machine.which");
  d.state.machines.set("ubuntu", { id: "ubuntu", state: "awake", kind: "desktop" });
  d.state.machines.set("alpine", { id: "alpine", state: "asleep", kind: "desktop" });
  assert.equal((await one(t, "machine.run", { command: "id" })).result.id, "ubuntu");
  d.state.machines.get("alpine").state = "awake";
  const t2 = await tools(d);
  assert.equal((await one(t2, "machine.run", { command: "id" })).result.error, "machine.which");
  assert.equal((await one(await tools(d), "machine.run", { id: "alpine", command: "id" })).result.id, "alpine");
  assert.equal((await one(await tools(d), "machine.run", { id: "alpine", command: "  " })).result.error, "machine.command");
});

test("the screen: a read grant sees it, with its κ; where the page shows none it is said", async () => {
  const d = driver();
  d.state.machines.set("ubuntu", { id: "ubuntu", state: "awake", kind: "desktop" });
  assert.equal((await one(await tools(d), "machine.look", {}, "read")).result.error, "machine.unseen");
  d.look = async (id) => ({ png: "iVBORw0KGgo=", width: 1920, height: 1080, of: id });
  const seen = await one(await tools(d), "machine.look", {}, "read");
  assert.equal(seen.answer, "ok");
  assert.deepEqual([seen.result.id, seen.result.width, seen.result.height, seen.result.png, seen.result.untrusted], ["ubuntu", 1920, 1080, "iVBORw0KGgo=", true]);
  assert.match(seen.result.kappa, /^blake3:[0-9a-f]{64}$/);
});

// Control: typing, keys and pointing in a machine (class 4). Given at pairing on its own, never by a class; each call
// is the exec word's too, so a session that read what it cannot trust asks first, "without asking" or not.
async function controlTools(d, session = { tainted: false, offline: false }) {
  const live = createVfs(); live.fs.mkdir("/workspace", { recursive: true });
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "mc" });
  return agentTools({ kernels, branch, store, machines: d, session, runMode: "ask" });
}
function controlled() {
  const d = driver();
  d.state.machines.set("ubuntu", { id: "ubuntu", state: "awake", kind: "desktop" });
  d.state.done = [];
  d.look = async () => ({ png: "iVBORw0KGgo=", width: 800, height: 600 });
  d.type = async (id, text) => { d.state.done.push(["type", id, text]); return true; };
  d.key = async (id, codes) => { d.state.done.push(["key", id, codes]); return true; };
  d.point = async (id, p) => { d.state.done.push(["point", id, p]); return true; };
  return d;
}
const by = (extra, consent = []) => ({ granted: true, live: true, signed: true, bound: true, scope: "all", allowed: "network", consent: new Set(consent), ...extra });

test("control is refused unless the grant gives it on its own, whatever its class, and nothing is typed", async () => {
  const d = controlled();
  const t = await controlTools(d);
  for (const name of ["machine.type", "machine.key", "machine.point"]) {
    const [out] = await t.call([{ id: "c", name, input: { text: "ls", keys: "Enter", to: { x: 1, y: 1 } } }], by({}, ["c"]));
    assert.equal(out.answer, "effectBeyondGrant", name);
  }
  assert.deepEqual(d.state.done, []);
});

test("with control given: the person's run mode asks each call; \"without asking\" runs it, tainted or not; in another mode a tainted session asks", async () => {
  const d = controlled();
  const t = await controlTools(d);
  assert.equal((await t.call([{ id: "c", name: "machine.type", input: { text: "ls" } }], by({ controls: true })))[0].answer, "ask");
  assert.equal((await t.call([{ id: "c", name: "machine.type", input: { text: "ls" } }], by({ controls: true }, ["c"])))[0].answer, "ok");
  assert.equal((await t.call([{ id: "d", name: "machine.key", input: { keys: "ControlLeft+KeyC" } }], by({ controls: true, mode: "everything" })))[0].answer, "ok");
  assert.deepEqual(d.state.done, [["type", "ubuntu", "ls"], ["key", "ubuntu", [29, 46]]]);
  const tainted = await controlTools(controlled(), { tainted: true, offline: false });
  // Own with asking off (mode everything, from the pairing): the owner's choice is no card, untrusted content or not.
  assert.equal((await tainted.call([{ id: "e", name: "machine.type", input: { text: "ls" } }], by({ controls: true, mode: "everything" })))[0].answer, "ok");
  assert.equal((await tainted.call([{ id: "f", name: "machine.type", input: { text: "ls" } }], by({ controls: true, mode: "auto" })))[0].answer, "ask");
});

test("a place is in the last look's picture: no look, no pointing; outside it is refused; inside it is the screen's axis", async () => {
  const d = controlled();
  const t = await controlTools(d);
  const go = async (input) => (await t.call([{ id: "p", name: "machine.point", input }], by({ controls: true, mode: "everything" })))[0];
  assert.equal((await go({ to: { x: 10, y: 10 } })).result.error, "machine.look");
  assert.equal((await t.call([{ id: "l", name: "machine.look", input: {} }], by({})))[0].answer, "ok");
  assert.equal((await go({ to: { x: 800, y: 10 } })).result.error, "machine.place");
  assert.equal((await go({ action: "drag", to: { x: 10, y: 10 } })).result.error, "machine.place");
  assert.equal((await go({ to: { x: 799, y: 0 } })).answer, "ok");
  assert.deepEqual(d.state.done.at(-1), ["point", "ubuntu", { to: { x: 32767, y: 0 }, from: null, button: "left", action: "click" }]);
  assert.equal((await t.call([{ id: "k", name: "machine.key", input: { keys: "Nope+KeyC" } }], by({ controls: true, mode: "everything" })))[0].result.error, "machine.keys");
});

test("a look since an earlier root: same when nothing changed, else the changed rectangle with its place", async () => {
  const d = driver();
  d.state.machines.set("ubuntu", { id: "ubuntu", state: "awake", kind: "desktop" });
  const asked = [];
  d.look = async (id, o = {}) => { asked.push(o); return o.since === "r1" ? { width: 800, height: 600, root: "r1", same: true } : o.since === "r0" ? { png: "QUJD", width: 800, height: 600, root: "r2", since: "r0", rect: { x: 0, y: 64, w: 448, h: 128 }, tiles: 8 } : { png: "QUJD", width: 800, height: 600, root: o.since ? "r9" : "r1" }; };
  const t = await tools(d);
  const whole = await one(t, "machine.look", {}, "read");
  assert.deepEqual([whole.result.root, whole.result.png], ["r1", "QUJD"]);
  const same = await one(t, "machine.look", { since: "r1" }, "read");
  assert.deepEqual(same.result, { id: "ubuntu", width: 800, height: 600, root: "r1", same: true });
  // A root this session never gave is not passed on: answered as a first look.
  assert.deepEqual(asked, [{}, { since: "r1" }]);
  const unknown = await one(t, "machine.look", { since: "r0" }, "read");
  assert.equal(unknown.result.root, "r1");
  assert.deepEqual(asked.at(-1), {});
});

test("the person's yes to a call reaches the machine's own judge with that call only; a look carries the screen's structure", async () => {
  const d = controlled();
  const said = [];
  d.type = async (id, text, o) => { said.push(["type", o?.yes === true]); return true; };
  d.look = async () => ({ png: "iVBORw0KGgo=", width: 800, height: 600, screen: { width: 1600, height: 1200 }, tree: { kappa: "blake3:t", nodes: [{ ref: "n1", role: "push button", name: "Apply", x: 200, y: 100, w: 80, h: 40, focused: true }] } });
  const t = await controlTools(d);
  const call = async (id, consent) => (await t.call([{ id, name: "machine.type", input: { text: "hi" } }], by({ controls: true }, consent)))[0];
  const asked = await call("a", []);
  assert.equal(asked.answer, "ask");
  const yes = await call("b", ["b"]);
  assert.equal(yes.answer, "ok");
  assert.deepEqual(said, [["type", true]]);
  const look = (await t.call([{ id: "l", name: "machine.look", input: {} }], by({})))[0];
  assert.deepEqual(look.result.tree, { kappa: "blake3:t", nodes: [{ ref: "n1", role: "push button", name: "Apply", x: 100, y: 50, w: 40, h: 20, focused: true }] });
  assert.equal(look.result.untrusted, true);
});

test("a click may name a thing by the ref its look gave, with that tree's κ; with neither ref nor place it is refused", async () => {
  const d = controlled();
  const t = await controlTools(d);
  const point = async (id, input) => (await t.call([{ id, name: "machine.point", input }], by({ controls: true }, [id])))[0];
  const byRef = await point("p1", { ref: "12", tree: "blake3:t" });
  assert.equal(byRef.answer, "ok");
  assert.deepEqual(byRef.result, { id: "ubuntu", done: "click", ref: "12" });
  assert.deepEqual(d.state.done.at(-1), ["point", "ubuntu", { ref: "12", tree: "blake3:t", button: "left", action: "click", yes: true }]);
  assert.equal((await point("p2", {})).result.error, "machine.look");
  assert.equal((await point("p3", { ref: "1", action: "drag" })).result.error, "machine.place");
});

test("a look whose structure is unchanged carries only that structure's κ", async () => {
  const d = controlled();
  d.look = async () => ({ png: "iVBORw0KGgo=", width: 800, height: 600, tree: { kappa: "blake3:t", same: true } });
  const t = await controlTools(d);
  const look = (await t.call([{ id: "l", name: "machine.look", input: {} }], by({})))[0];
  assert.deepEqual(look.result.tree, { kappa: "blake3:t", same: true });
});

test("a watch with no since waits on the last look's root for that machine; a root no look gave is refused", async () => {
  const d = driver();
  d.state.machines.set("ubuntu", { id: "ubuntu", state: "awake", kind: "desktop" });
  let root = "r1";
  d.look = async () => ({ width: 800, height: 600, root, same: true });
  const waited = [];
  d.changed = async (id, since) => { waited.push([id, since]); return false; };
  const t = await tools(d);
  assert.equal((await one(t, "machine.watch", {}, "read")).result.error, "machine.since", "no look yet: nothing to wait on");
  assert.equal((await one(t, "machine.look", {}, "read")).answer, "ok");
  const w = await one(t, "machine.watch", { timeout_ms: 100 }, "read");
  assert.deepEqual(w.result, { id: "ubuntu", root: "r1", same: true });
  assert.deepEqual(waited, [["ubuntu", "r1"]]);
  assert.equal((await one(t, "machine.watch", { since: "forged" }, "read")).result.error, "machine.since");
});

test("after the first look only what changed is sent; full: true sends the whole screen again", async () => {
  const d = driver();
  d.state.machines.set("ubuntu", { id: "ubuntu", state: "awake", kind: "desktop" });
  const asked = [];
  d.look = async (id, o = {}) => { asked.push(o); return o.since ? { width: 800, height: 600, root: "r1", same: true } : { png: "QUJD", width: 800, height: 600, root: "r1" }; };
  const t = await tools(d);
  assert.ok((await one(t, "machine.look", {}, "read")).result.png, "the first look is whole");
  assert.equal((await one(t, "machine.look", {}, "read")).result.same, true, "the next is only what changed");
  assert.ok((await one(t, "machine.look", { full: true }, "read")).result.png);
  assert.deepEqual(asked, [{}, { since: "r1" }, {}]);
});
