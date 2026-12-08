// The Machines and Clusters page's rows (machines-view.mjs), over the real fleet kernel and the stand-in driver the
// tools are tested with. Each test names the defect that would make it fail.
import { test } from "node:test";
import assert from "node:assert/strict";
import { kernels } from "./helpers.mjs";
import { fleetKernel } from "../fleet.mjs";
import { clusterOf, grow, join, withPool } from "../cluster.mjs";
import { machineTools } from "../agent-machines.mjs";
import { machinesView, outcomeLine } from "../machines-view.mjs";

const fleet = fleetKernel(kernels);
const image = "ab".repeat(32);

test("with no host that runs machines the page says so and shows nothing to act on", async () => {
  // Defect: a tab offering to form a cluster it cannot run.
  const view = machinesView({ machines: await machineTools({ fleet }).run("machine.list") });
  assert.equal(view.none, true);
  assert.match(view.message, /desktop app/);
  assert.deepEqual([view.machines, view.cluster], [[], null]);
});

test("machines with no cluster: the list, and no cluster section", () => {
  // Defect: an empty record drawn as a cluster.
  const view = machinesView({ machines: [{ id: "m1", state: "running", kind: "node", secret: "x" }], record: clusterOf({ owner: "ada", image }) });
  assert.deepEqual(view, { none: false, message: null, machines: [{ id: "m1", state: "running", kind: "node" }], cluster: null });
});

test("a cluster's rows are the record's: nodes by seat, each pool with its size and bounds, the cluster's own report", async () => {
  // Defects: a pool's size counted wrong; nodes out of order; a field the record does not have shown.
  let c = await join(fleet, clusterOf({ owner: "ada", image }), { id: "m1", owner: "ada", image, role: "server" });
  c = withPool(c, { name: "work", min: 0, max: 3, spot: true });
  c = await grow(fleet, c, { id: "m3", owner: "ada", image, pool: "work", seat: 3 }, { quota: "admit" });
  c = await grow(fleet, c, { id: "m2", owner: "ada", image, pool: "work" }, { quota: "admit" });
  const { cluster } = machinesView({ machines: [], record: c, reported: "node-1 Ready" });
  assert.deepEqual(cluster.nodes.map((n) => [n.seat, n.name, n.role, n.pool, n.machine]), [[1, "node-1", "server", "default", "m1"], [2, "node-2", "agent", "work", "m2"], [3, "node-3", "agent", "work", "m3"]]);
  assert.deepEqual(cluster.pools, [{ name: "default", kind: "standard", size: 1, min: 1, max: 32 }, { name: "work", kind: "spot", size: 2, min: 0, max: 3 }]);
  assert.equal(cluster.reported, "node-1 Ready");
  assert.equal(machinesView({ machines: [], record: c, reported: { error: "cluster.kubectl", message: "refused" } }).cluster.reported, "cluster.kubectl: refused");
});

test("an act's outcome is said in one line; a refusal carries the kernel's name for it", () => {
  // Defect: a refusal shown as success, or without the name that says why.
  assert.deepEqual(outcomeLine("cluster.add", { added: "node-2", seat: 2 }), { state: "good", text: "Added node-2 at seat 2" });
  const refused = outcomeLine("cluster.add", { error: "fleet.join", answer: "seat", message: "the fleet kernel's join word answered seat" });
  assert.equal(refused.state, "bad");
  assert.match(refused.text, /^cluster\.add refused, fleet\.join \(seat\): /);
});
