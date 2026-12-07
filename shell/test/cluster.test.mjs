// The cluster record (cluster.mjs): a machine becomes a node only on the fleet kernel's yes, a lost node's seat is
// free for its replacement, and the command a node is started with holds nothing a shell would read as anything else.
import assert from "node:assert/strict";
import test from "node:test";
import { kernels } from "./helpers.mjs";
import { fleetKernel } from "../fleet.mjs";
import { clusterOf, freeSeat, join, leave, newToken, nodeCommand, serverOf } from "../cluster.mjs";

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
    { id: "m1", seat: 1, role: "server", name: "node-1", address: "10.0.3.1" },
    { id: "m2", seat: 2, role: "agent", name: "node-2", address: "10.0.3.2" },
    { id: "m3", seat: 3, role: "agent", name: "node-3", address: "10.0.3.3" },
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
  assert.deepEqual(nodeCommand(c, 5, token), { link: { seat: 5 }, command: `holo-node 5 server ${token}` });
  assert.deepEqual(nodeCommand(c, 1, token), { link: { seat: 1 }, command: `holo-node 1 agent 5 ${token}` });
  for (const bad of ["", "short", "a".repeat(23), "a".repeat(129), `${"a".repeat(24)}; rm -rf /`, `${"a".repeat(24)} x`, "$(id)".padEnd(30, "a"), null, undefined, 7]) {
    assert.throws(() => nodeCommand(c, 1, bad), (e) => e.code === "cluster.token", String(bad));
  }
  assert.throws(() => nodeCommand(c, 9, token), (e) => e.code === "cluster.node");
  assert.ok(!JSON.stringify(c).includes(token));
});

test("a cluster names its person and its node image", () => {
  assert.throws(() => clusterOf({ owner: "", image }), (e) => e.code === "cluster.owner");
  assert.throws(() => clusterOf({ owner: "ada", image: "latest" }), (e) => e.code === "cluster.image");
  assert.throws(() => freeSeat({}), (e) => e.code === "cluster.record");
});
