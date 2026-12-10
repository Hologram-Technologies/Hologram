// The app's Linux machines as Q's tools in the frame (linux-machines.mjs), over stand-ins for the pages.
import assert from "node:assert/strict";
import test from "node:test";
import { frameMachines, linuxScreen } from "../linux-machines.mjs";

const canvas = { width: 4, height: 2, toDataURL: (type) => `data:${type};base64,QUJD` };
const doc = (found) => ({ querySelector: (q) => (q === "canvas.linux-screen" ? found : null), querySelectorAll: () => [] });
const bridge = { list: async () => ({ machines: [{ id: "ubuntu" }] }), state: async () => "awake", run: async () => ({ stdout: "", stderr: "", code: 0 }) };

test("the screen is the Linux tab's canvas: in this page, else in a tab of the frame, else none", () => {
  assert.equal(linuxScreen({ document: doc(canvas) }), canvas);
  const frame = { document: { querySelectorAll: () => [{ contentDocument: doc(null) }, { contentDocument: doc(canvas) }] } };
  const page = { document: doc(null), parent: frame };
  assert.equal(linuxScreen(page), canvas);
  const alone = { document: doc(null) }; alone.parent = alone;
  assert.equal(linuxScreen(alone), null);
  const shut = { document: doc(null), parent: { get document() { throw new Error("another origin"); } } };
  assert.equal(linuxScreen(shut), null);
});

test("no machine bridge, no machines; with it, Q's driver looks at the Linux tab", async () => {
  const alone = { document: doc(null) }; alone.parent = alone;
  assert.equal(frameMachines(alone), null);
  const frame = { document: { querySelectorAll: () => [{ contentDocument: doc(canvas) }] } };
  const page = { document: doc(null), parent: frame, hologramMachine: bridge };
  const d = frameMachines(page);
  assert.deepEqual(await d.look("ubuntu"), { png: "QUJD", width: 4, height: 2 });
  assert.deepEqual(await d.list(), [{ id: "ubuntu", state: "awake", kind: "desktop" }]);
  const fromFrame = frameMachines({ document: doc(null), parent: { ...frame, hologramMachine: bridge } });
  assert.notEqual(fromFrame, null);
});

test("the bridge is looked up at each call: one the app defines after the session is made is used", async () => {
  const frame = { document: { querySelectorAll: () => [] } };
  const page = { document: doc(null), parent: frame, __TAURI_INTERNALS__: {} };
  const d = frameMachines(page);
  assert.notEqual(d, null);
  await assert.rejects(d.list(), (e) => e.code === "machines.none");
  page.hologramMachine = bridge;
  assert.deepEqual(await d.list(), [{ id: "ubuntu", state: "awake", kind: "desktop" }]);
  assert.equal(await d.look("ubuntu"), null);
});

test("every call a driver may give reaches Q; one this app's driver lacks is refused by name", async () => {
  const page = { document: doc(canvas), hologramMachine: bridge };
  const d = frameMachines(page);
  for (const name of ["changed", "type", "key", "point"]) assert.equal(typeof d[name], "function", name);
  await assert.rejects(d.type("ubuntu", "hi"), (e) => e.code === "machines.unsupported" && /type/.test(e.message));
});

test("what Q sees and does through the frame's machines is noted as facts: looks by root, commands, typing, keys, pointer", async () => {
  const noted = [];
  const bridge = { list: async () => ({ machines: [{ id: "ubuntu" }] }), state: async () => ({ state: "awake" }), run: async () => ({ stdout: "hi", stderr: "", code: 0 }) };
  const machines = frameMachines({ hologramMachine: bridge, document: { querySelector: () => null } }, { facts: { note: async (...a) => { noted.push(a); } } });
  await machines.run("ubuntu", "echo hi");
  await machines.list();
  assert.deepEqual(noted, [["ubuntu", "machine.run", { command: "echo hi", out: "hi", err: "", code: 0 }]], "a run is noted; a list is not");
  const off = frameMachines({ hologramMachine: bridge, document: { querySelector: () => null } }, { facts: null });
  assert.equal((await off.run("ubuntu", "true")).status, 0, "with no facts, calls are as before");
});
