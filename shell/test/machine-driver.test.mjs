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

test("a look names the screen; naming an earlier root sends nothing when quiet, else only the part that changed", async () => {
  const width = 200, height = 130; // a grid of 4 by 3 tiles, the last column and row cut short
  let pixels = new Uint8Array(width * height * 4).fill(7);
  const canvas = { width, height, toDataURL: () => "data:image/png;base64,V0hPTEU=" };
  const crops = [];
  const d = machineDriver(bridge(), { screen: () => canvas, read: () => pixels, crop: (_, rect) => { crops.push(rect); return "UEFSVA=="; } });
  const first = await d.look("ubuntu");
  assert.equal(first.png, "V0hPTEU=");
  assert.match(first.root, /^blake3:[0-9a-f]{64}$/);
  assert.deepEqual(await d.look("ubuntu", { since: first.root }), { width, height, tile: 64, root: first.root, since: first.root, same: true });
  pixels = pixels.slice(); pixels[(70 * width + 150) * 4] = 9; // one pixel in tile (2, 1)
  const moved = await d.look("ubuntu", { since: first.root });
  assert.notEqual(moved.root, first.root);
  assert.deepEqual([moved.png, moved.rect, moved.tiles], ["UEFSVA==", { x: 128, y: 64, w: 64, h: 64 }, 1]);
  pixels[(129 * width + 199) * 4] = 9; // the cut-short corner tile (3, 2)
  const edge = await d.look("ubuntu", { since: first.root });
  assert.deepEqual([edge.rect, edge.tiles], [{ x: 128, y: 64, w: 72, h: 66 }, 2]);
  assert.equal((await d.look("ubuntu", { since: "blake3:" + "0".repeat(64) })).png, "V0hPTEU=", "an unknown root gets the whole screen");
  pixels = new Uint8Array(width * height * 4).fill(7);
  assert.deepEqual((await d.look("ubuntu", { since: first.root })).same, true, "back to the first picture is the first root");
});

test("a watch answers the next root that is not the one given, or null when the time is up", async () => {
  const width = 128, height = 64;
  let pixels = new Uint8Array(width * height * 4).fill(1);
  const canvas = { width, height, toDataURL: () => "data:image/png;base64,QQ==" };
  const d = machineDriver(bridge(), { screen: () => canvas, read: () => pixels, crop: () => "UA==", every: 5 });
  const { root } = await d.look("ubuntu");
  const t = Date.now();
  assert.equal(await d.changed("ubuntu", root, 40), null);
  assert.ok(Date.now() - t >= 35, "it waited for the time given");
  const next = d.changed("ubuntu", root, 5000);
  setTimeout(() => { pixels = pixels.slice(); pixels[0] = 9; }, 20);
  const moved = await next;
  assert.match(moved, /^blake3:/);
  assert.notEqual(moved, root);
  assert.equal((await d.look("ubuntu", { since: root })).tiles, 1, "the change is then read as a look since the old root");
  const first = d.changed("ubuntu", moved, 5000), second = d.changed("ubuntu", moved, 30);
  assert.equal(await first, null, "a new watch of the same machine ends the one before");
  assert.equal(await second, null);
  assert.equal(await machineDriver(bridge()).changed("ubuntu", root, 50), null, "no screen, no watch");
});

test("the cluster's verbs are not the app's yet, and say so by name", async () => {
  const d = machineDriver(bridge());
  assert.equal(await d.record(), null);
  await assert.rejects(d.create({ kind: "node" }), (e) => e.code === "cluster.unsupported");
});
