// The cluster record (cluster.mjs): a machine becomes a node only on the fleet kernel's yes, a lost node's seat is
// free for its replacement, and the command a node is started with holds nothing a shell would read as anything else.
import assert from "node:assert/strict";
import test from "node:test";
import { kernels } from "./helpers.mjs";
import { fleetKernel } from "../fleet.mjs";
import { attach, clusterOf, detach, freeSeat, grow, join, leave, maySleep, newToken, nodeCommand, poolOf, poolSize, reimage, replace, serverOf, shrink, stale, volumeManifest, volumeOf, withPool, withVolume } from "../cluster.mjs";

const fleet = fleetKernel(kernels);
const image = "cd".repeat(32);
const machine = (id, role, extra = {}) => ({ id, owner: "ada", image, role, ...extra });
const refused = (answer) => (e) => e.code === "fleet.join" && e.answer === answer;

test("a cluster forms server first, each node at the lowest free seat", async () => {
  let c = clusterOf({ owner: "ada", image });
  assert.equal(serverOf(c), null);
  await assert.rejects(join(fleet, c, machine("m2", "agent")), refused("role"));
  c = await join(fleet, c, machine("m1", "server"));
  c = await join(fleet, c, machine("m2", "agent"));
  c = await join(fleet, c, machine("m3", "agent"));
  assert.deepEqual(c.nodes, [
    { id: "m1", seat: 1, role: "server", name: "node-1", address: "10.0.3.1", pool: "default", image },
    { id: "m2", seat: 2, role: "agent", name: "node-2", address: "10.0.3.2", pool: "default", image },
    { id: "m3", seat: 3, role: "agent", name: "node-3", address: "10.0.3.3", pool: "default", image },
  ]);
  assert.equal(serverOf(c).id, "m1");
  assert.equal(freeSeat(c), 4);
  assert.ok(Object.isFrozen(c) && Object.isFrozen(c.nodes));
});

test("the kernel's refusals are the cluster's, by name, and the record is unchanged", async () => {
  let c = await join(fleet, clusterOf({ owner: "ada", image }), machine("m1", "server"));
  const before = JSON.stringify(c);
  await assert.rejects(join(fleet, c, machine("x", "agent", { owner: "eve" })), refused("owner"));
  await assert.rejects(join(fleet, c, machine("x", "agent", { image: "ef".repeat(32) })), refused("image"));
  await assert.rejects(join(fleet, c, machine("x", "agent", { seat: 1 })), refused("seat"));
  await assert.rejects(join(fleet, c, machine("x", "agent", { seat: 33 })), refused("seat"));
  await assert.rejects(join(fleet, c, machine("x", "server")), refused("role"));
  await assert.rejects(join(fleet, c, machine("x", "agent", { seat: "2" })), refused("invalid"));
  await assert.rejects(join(fleet, c, machine("m1", "agent")), (e) => e.code === "cluster.machine");
  await assert.rejects(join(fleet, c, { owner: "ada", image, role: "agent" }), (e) => e.code === "cluster.machine");
  assert.equal(JSON.stringify(c), before);
  // A kernel that cannot be asked is a refusal.
  await assert.rejects(join(fleetKernel({}), c, machine("x", "agent")), refused("invalid"));
});

test("a full link refuses one more, by the kernel", async () => {
  let c = await join(fleet, clusterOf({ owner: "ada", image }), machine("m1", "server"));
  for (let i = 2; i <= 32; i++) c = await join(fleet, c, machine(`m${i}`, "agent"));
  assert.equal(c.nodes.length, 32);
  assert.equal(freeSeat(c), null);
  await assert.rejects(join(fleet, c, machine("m33", "agent")), refused("seat"));
});

test("a lost node leaves, and its replacement takes the seat", async () => {
  let c = await join(fleet, clusterOf({ owner: "ada", image }), machine("m1", "server"));
  c = await join(fleet, c, machine("m2", "agent"));
  c = await join(fleet, c, machine("m3", "agent"));
  assert.throws(() => leave(c, 1), (e) => e.code === "cluster.server");
  assert.throws(() => leave(c, 9), (e) => e.code === "cluster.node");
  c = leave(c, 2);
  assert.deepEqual(c.nodes.map((n) => n.seat), [1, 3]);
  c = await join(fleet, c, machine("m4", "agent"));
  assert.deepEqual(c.nodes.map((n) => [n.id, n.seat]), [["m1", 1], ["m3", 3], ["m4", 2]]);
  c = leave(leave(c, 2), 3);
  assert.deepEqual(leave(c, 1).nodes, []);
});

test("a node's command is the node image's own, and the token is letters and digits only", async () => {
  let c = await join(fleet, clusterOf({ owner: "ada", image }), machine("m1", "server", { seat: 5 }));
  c = await join(fleet, c, machine("m2", "agent"));
  const token = newToken();
  assert.match(token, /^[0-9a-f]{48}$/);
  assert.notEqual(token, newToken());
  assert.deepEqual(nodeCommand(c, 5, token), { link: { seat: 5 }, volume: null, command: `holo-node 5 server ${token}` });
  assert.deepEqual(nodeCommand(c, 1, token), { link: { seat: 1 }, volume: null, command: `holo-node 1 agent 5 ${token}` });
  // A node of a named pool is started with the pool's name, which the node image makes its label.
  const p = await grow(fleet, withPool(c, { name: "work", min: 0, max: 3 }), { id: "m3", owner: "ada", image, pool: "work" }, { quota: "admit" });
  assert.equal(nodeCommand(p, 2, token).command, `holo-node 2 agent 5 ${token} work`);
  for (const bad of ["", "short", "a".repeat(23), "a".repeat(129), `${"a".repeat(24)}; rm -rf /`, `${"a".repeat(24)} x`, "$(id)".padEnd(30, "a"), null, undefined, 7]) {
    assert.throws(() => nodeCommand(c, 1, bad), (e) => e.code === "cluster.token", String(bad));
  }
  assert.throws(() => nodeCommand(c, 9, token), (e) => e.code === "cluster.node");
  assert.ok(!JSON.stringify(c).includes(token));
});

test("a pool grows and shrinks by one, only on the scale word's yes", async () => {
  const scaled = (answer) => (e) => e.code === "fleet.scale" && e.answer === answer;
  let c = await join(fleet, clusterOf({ owner: "ada", image }), machine("m1", "server"));
  assert.deepEqual(poolOf(c), { name: "default", min: 1, max: 32, spot: false });
  c = withPool(c, { name: "work", min: 0, max: 2 });
  c = withPool(c, { name: "burst", min: 0, max: 3, spot: true });
  // Grow: within the bounds and the budgets.
  await assert.rejects(grow(fleet, c, machine("w1", "agent", { pool: "work" }), { quota: "memory" }), scaled("quota"));
  await assert.rejects(grow(fleet, c, machine("w1", "agent", { pool: "work" })), scaled("quota"), "no quota answer is no room");
  c = await grow(fleet, c, machine("w1", "agent", { pool: "work" }), { quota: "admit" });
  c = await grow(fleet, c, machine("w2", "agent", { pool: "work" }), { quota: "admit" });
  await assert.rejects(grow(fleet, c, machine("w3", "agent", { pool: "work" }), { quota: "admit" }), scaled("bound"));
  await assert.rejects(grow(fleet, c, machine("x", "agent", { pool: "nope" }), { quota: "admit" }), (e) => e.code === "cluster.pool");
  await assert.rejects(grow(fleet, c, machine("x", "agent", { pool: "work", owner: "eve" }), { quota: "admit" }), scaled("bound"));
  c = await grow(fleet, c, machine("b1", "agent", { pool: "burst" }), { quota: "admit" });
  await assert.rejects(grow(fleet, c, machine("b2", "agent", { pool: "burst", owner: "eve" }), { quota: "admit" }), (e) => e.code === "fleet.join" && e.answer === "owner");
  assert.deepEqual([poolSize(c), poolSize(c, "work"), poolSize(c, "burst")], [1, 2, 1]);
  assert.deepEqual(c.nodes.map((n) => [n.seat, n.role, n.pool]), [[1, "server", "default"], [2, "agent", "work"], [3, "agent", "work"], [4, "agent", "burst"]]);
  // Shrink: only a named node that is idle; never the server; a spot node also under memory pressure.
  await assert.rejects(shrink(fleet, c, 2, { workloads: 3 }), scaled("busy"));
  await assert.rejects(shrink(fleet, c, 2), scaled("busy"), "workloads not read is busy");
  await assert.rejects(shrink(fleet, c, 2, { workloads: 3, pressure: true }), scaled("busy"), "a standard node is not taken back");
  await assert.rejects(shrink(fleet, c, 4, { workloads: 3 }), scaled("busy"));
  await assert.rejects(shrink(fleet, c, 1, { workloads: 0 }), scaled("bound"), "the default pool keeps its one node");
  await assert.rejects(shrink(fleet, c, 9, { workloads: 0 }), scaled("bound"));
  const before = JSON.stringify(c);
  c = await shrink(fleet, c, 4, { workloads: 3, pressure: true });
  assert.equal(poolSize(c, "burst"), 0);
  c = await shrink(fleet, c, 3, { workloads: 0 });
  assert.deepEqual(c.nodes.map((n) => n.seat), [1, 2]);
  assert.notEqual(JSON.stringify(c), before);
  // The server of a larger default pool is still never scaled away.
  let d = await join(fleet, clusterOf({ owner: "ada", image }), machine("m1", "server"));
  d = await grow(fleet, d, machine("m2", "agent"), { quota: "admit" });
  await assert.rejects(shrink(fleet, d, 1, { workloads: 0 }), scaled("server"));
  // Bounds a pool's nodes already break, and a kind changed after the fact, are refused.
  assert.throws(() => withPool(c, { name: "work", min: 0, max: 0 }), (e) => e.code === "cluster.pool");
  assert.throws(() => withPool(c, { name: "work", min: 0, max: 2, spot: true }), (e) => e.code === "cluster.pool");
  assert.throws(() => withPool(c, { name: "default", min: 0, max: 4 }), (e) => e.code === "cluster.pool");
  for (const bad of [{ name: "Work", min: 0, max: 1 }, { name: "w", min: 2, max: 1 }, { name: "w", min: 0, max: 33 }, { name: "w", min: -1, max: 1 }, { name: "w", min: 0, max: 1.5 }, { name: "w", min: 0, max: 1, spot: "yes" }]) {
    assert.throws(() => withPool(c, bad), (e) => e.code === "cluster.pool", JSON.stringify(bad));
  }
  await assert.rejects(join(fleet, clusterOf({ owner: "ada", image }), machine("s", "server", { pool: "work" })), (e) => e.code === "cluster.pool");
});

test("a cluster names its person and its node image", () => {
  assert.throws(() => clusterOf({ owner: "", image }), (e) => e.code === "cluster.owner");
  assert.throws(() => clusterOf({ owner: "ada", image: "latest" }), (e) => e.code === "cluster.image");
  assert.throws(() => freeSeat({}), (e) => e.code === "cluster.record");
});

test("a spot node's running state is never kept; a standard node's and a lone machine's are, while storage has room", async () => {
  // Defects: a spot node slept and woken as if it had never been taken back; another person's machine kept; a state kept past the budget.
  let c = await join(fleet, clusterOf({ owner: "ada", image }), machine("m1", "server"));
  c = withPool(c, { name: "spare", min: 0, max: 2, spot: true });
  c = await grow(fleet, c, { id: "m2", owner: "ada", image, pool: "spare" }, { quota: "admit" });
  assert.equal(await maySleep(fleet, c, { id: "m1", owner: "ada" }, { quota: "admit" }), true);
  assert.equal(await maySleep(fleet, c, { id: "m9", owner: "ada" }, { quota: "admit" }), true, "a machine that is no node");
  assert.equal(await maySleep(fleet, null, { id: "m9", owner: "ada" }, { owner: "ada", quota: "admit" }), true, "with no cluster at all");
  const refused = async (run, answer) => assert.rejects(run, (e) => e.code === "fleet.sleep" && e.answer === answer, answer);
  await refused(() => maySleep(fleet, c, { id: "m2", owner: "ada" }, { quota: "admit" }), "spot");
  await refused(() => maySleep(fleet, c, { id: "m2", owner: "ada" }, {}), "spot");
  await refused(() => maySleep(fleet, c, { id: "m1", owner: "eve" }, { quota: "admit" }), "owner");
  await refused(() => maySleep(fleet, c, { id: "m1", owner: "ada" }, { quota: "storage" }), "quota");
  await refused(() => maySleep(fleet, c, { id: "m1", owner: "ada" }, {}), "quota");
});

test("a volume is held by one node of its cluster at a time, only on the attach word's yes, and follows its node's seat free", async () => {
  // Defects: a volume given to two machines; one given to a machine outside the cluster; a lost node keeping it.
  const no = (answer) => (e) => e.code === "fleet.attach" && e.answer === answer;
  let c = await join(fleet, clusterOf({ owner: "ada", image }), machine("m1", "server"));
  c = await join(fleet, c, machine("m2", "agent"));
  c = await join(fleet, c, machine("m3", "agent"));
  assert.throws(() => withVolume(c, { name: "Data", sizeMiB: 256 }), (e) => e.code === "cluster.volume");
  assert.throws(() => withVolume(c, { name: "data", sizeMiB: 8 }), (e) => e.code === "cluster.volume");
  c = withVolume(c, { name: "data", sizeMiB: 256 });
  assert.throws(() => withVolume(c, { name: "data", sizeMiB: 256 }), (e) => e.code === "cluster.volume");
  assert.deepEqual(c.volumes, [{ name: "data", sizeMiB: 256, seat: null }]);
  assert.equal(nodeCommand(c, 2, "a".repeat(48)).volume, null);

  await assert.rejects(attach(fleet, c, "data", { id: "m9", owner: "ada" }), no("cluster"));
  await assert.rejects(attach(fleet, c, "data", { id: "m2", owner: "eve" }), no("owner"));
  await assert.rejects(attach(fleet, c, "none", { id: "m2", owner: "ada" }), (e) => e.code === "cluster.volume");
  c = await attach(fleet, c, "data", { id: "m2", owner: "ada" });
  assert.equal(volumeOf(c, "data").seat, 2);
  await assert.rejects(attach(fleet, c, "data", { id: "m3", owner: "ada" }), no("held"));
  assert.deepEqual(nodeCommand(c, 2, "a".repeat(48)), { link: { seat: 2 }, volume: "data", command: `holo-node 2 agent 1 ${"a".repeat(48)} - data` });
  assert.equal(nodeCommand(c, 3, "a".repeat(48)).command, `holo-node 3 agent 1 ${"a".repeat(48)}`);

  // The node is lost: the volume is free, and another node may have it.
  c = leave(c, 2);
  assert.equal(volumeOf(c, "data").seat, null);
  c = await attach(fleet, c, "data", { id: "m3", owner: "ada" });
  assert.equal(volumeOf(c, "data").seat, 3);
  c = withVolume(c, { name: "more", sizeMiB: 64 });
  await assert.rejects(attach(fleet, c, "more", { id: "m3", owner: "ada" }), (e) => e.code === "cluster.volume");
  assert.equal(volumeOf(detach(c, "data"), "data").seat, null);

  // The server's volume, and a pool's node with one.
  c = await attach(fleet, c, "more", { id: "m1", owner: "ada" });
  assert.equal(nodeCommand(c, 1, "a".repeat(48)).command, `holo-node 1 server ${"a".repeat(48)} more`);
  const claim = volumeManifest(c, "data");
  assert.equal(claim.kind, "PersistentVolume");
  assert.equal(claim.spec.local.path, "/mnt/holo-volume/data");
  assert.deepEqual(claim.spec.nodeAffinity.required.nodeSelectorTerms[0].matchExpressions[0], { key: "hologram.volume/data", operator: "In", values: ["held"] });
  assert.equal(claim.spec.capacity.storage, "256Mi");
});

test("an upgrade names a new image, lists the nodes still from the old one agents first, and replaces each in its seat on the join word's yes", async () => {
  // Defects: the server replaced before its agents; a replacement from an image the cluster does not name; a node losing its seat, pool or volume.
  const next = "ef".repeat(32);
  let c = await join(fleet, clusterOf({ owner: "ada", image }), machine("m1", "server"));
  c = withPool(c, { name: "work", min: 0, max: 3 });
  c = await join(fleet, c, machine("m2", "agent", { pool: "work" }));
  c = await join(fleet, c, machine("m3", "agent"));
  c = await attach(fleet, withVolume(c, { name: "state", sizeMiB: 512 }), "state", { id: "m1", owner: "ada" });
  assert.deepEqual(stale(c), []);
  assert.throws(() => reimage(c, "new"), (e) => e.code === "cluster.image");
  c = reimage(c, next);
  assert.deepEqual(stale(c).map((n) => n.name), ["node-2", "node-3", "node-1"]);

  // A machine from the old image may not replace a node; one from the new image may.
  await assert.rejects(replace(fleet, c, 2, { id: "n2", owner: "ada", image }), refused("image"));
  await assert.rejects(replace(fleet, c, 2, { id: "n2", owner: "eve", image: next }), refused("owner"));
  await assert.rejects(replace(fleet, c, 2, { id: "m3", owner: "ada", image: next }), (e) => e.code === "cluster.machine");
  await assert.rejects(replace(fleet, c, 9, { id: "n9", owner: "ada", image: next }), (e) => e.code === "cluster.node");
  c = await replace(fleet, c, 2, { id: "n2", owner: "ada", image: next });
  assert.deepEqual(c.nodes.find((n) => n.seat === 2), { id: "n2", seat: 2, role: "agent", name: "node-2", address: "10.0.3.2", pool: "work", image: next });
  c = await replace(fleet, c, 3, { id: "n3", owner: "ada", image: next });
  assert.deepEqual(stale(c).map((n) => n.name), ["node-1"]);
  // The server is replaced in place: same seat and address, and it keeps the volume its state is on.
  c = await replace(fleet, c, 1, { id: "n1", owner: "ada", image: next });
  assert.equal(serverOf(c).id, "n1");
  assert.equal(volumeOf(c, "state").seat, 1);
  assert.equal(nodeCommand(c, 1, "a".repeat(48)).command, `holo-node 1 server ${"a".repeat(48)} state`);
  assert.deepEqual(stale(c), []);
  assert.equal(c.nodes.length, 3);
});
