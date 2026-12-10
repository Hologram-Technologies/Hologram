// The app's machine bridge as the agent's driver (machine-driver.mjs), over a stand-in for window.hologramMachine.
import assert from "node:assert/strict";
import test from "node:test";
import { machineDriver } from "../machine-driver.mjs";

function bridge() {
  const ran = [];
  return { ran, list: async () => ({ backend: "whp", available: true, machines: [{ id: "ubuntu", base: "blake3:aa", snapshot: null }, { id: "alpine", base: "blake3:bb" }] }),
    state: async ({ id }) => { if (id === "alpine") throw new Error("not held"); return "awake"; },
    run: async (body) => { ran.push(body); return { stdout: "hi\n", stderr: "warn\n", code: 3 }; } };
}

test("no bridge, no driver", () => {
  assert.equal(machineDriver(null), null);
  assert.equal(machineDriver({}), null);
});

test("the machines are the app's records, each with the state the engine gives now", async () => {
  const d = machineDriver(bridge());
  assert.deepEqual(await d.list(), [{ id: "ubuntu", state: "awake", kind: "desktop" }, { id: "alpine", state: "absent", kind: "desktop" }]);
});

test("a command goes to the bridge as the app takes it, and comes back as the tools read it", async () => {
  const b = bridge();
  const d = machineDriver(b);
  assert.deepEqual(await d.run("ubuntu", "ls", { cwd: "/tmp", timeoutMs: 5000 }), { status: 3, out: "hi\n", err: "warn\n" });
  assert.deepEqual(b.ran, [{ id: "ubuntu", command: "ls", cwd: "/tmp", timeout_ms: 5000 }]);
});

test("the screen is the page's canvas as a PNG; with none on the page there is none", async () => {
  assert.equal(await machineDriver(bridge()).look("ubuntu"), null);
  const canvas = { width: 4, height: 2, toDataURL: (type) => `data:${type};base64,QUJD` };
  assert.deepEqual(await machineDriver(bridge(), { screen: () => canvas }).look("ubuntu"), { png: "QUJD", width: 4, height: 2 });
});

test("the cluster's verbs are not the app's yet, and say so by name", async () => {
  const d = machineDriver(bridge());
  assert.equal(await d.record(), null);
  await assert.rejects(d.create({ kind: "node" }), (e) => e.code === "cluster.unsupported");
});
