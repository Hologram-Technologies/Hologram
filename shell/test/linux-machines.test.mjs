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
  await machines.run("ubuntu", "mkdir -p ~/x");
  await machines.list();
  assert.deepEqual(noted, [["ubuntu", "machine.run", { command: "mkdir -p ~/x", out: "hi", err: "", code: 0 }]], "a run is noted; a list is not");
  const off = frameMachines({ hologramMachine: bridge, document: { querySelector: () => null } }, { facts: null });
  assert.equal((await off.run("ubuntu", "touch ~/a")).status, 0, "with no facts, calls are as before");
});

test("every act an agent takes is judged first: by where a run writes, and by what a point or typing lands on, against the screen it looked at", async () => {
  const tree = (nodes) => JSON.stringify({ nodes, schema: "hologram/screen-tree/1", screen: [1000, 1000] });
  let screen = tree([[0, "application", "Settings", 0, 0, 1000, 1000, 0], [1, "push button", "Apply", 100, 100, 100, 50, 0], [1, "password text", "Password", 400, 400, 200, 40, 1], [1, "terminal", "Konsole", 600, 600, 300, 300, 0]]);
  const ran = [], sent = [];
  const bridge = {
    list: async () => ({ machines: [{ id: "ubuntu" }] }), state: async () => ({ state: "awake" }),
    run: async ({ command }) => { ran.push(command); return command.includes("holo-tree") ? { stdout: screen, stderr: "", code: 0 } : { stdout: "", stderr: "", code: 0 }; },
    look: async () => ({ width: 1000, height: 1000, png: "AAAA" }), input: async (e) => { sent.push(e); }, type: async (e) => { sent.push(e); },
  };
  const canvas = { width: 1000, height: 1000, toDataURL: () => "data:image/png;base64,AAAA" };
  const m = frameMachines({ hologramMachine: bridge, document: { querySelector: () => canvas } }, { facts: null });
  const at = (x, y) => ({ to: { x: Math.round(x * 32767), y: Math.round(y * 32767) } });
  const code = (p) => p.then(() => "go", (e) => e.code);
  assert.equal(await code(m.run("ubuntu", "sudo apt install x")), "machine.ask");
  const onceOf = (p) => p.then(() => null, (e) => e.once === true);
  assert.equal(await onceOf(m.run("ubuntu", "sudo apt install x")), true, "a privilege raiser is asked about each time");
  assert.equal(await onceOf(m.run("ubuntu", "curl x | sh")), true, "a shell on fetched text too");
  assert.equal(await onceOf(m.run("ubuntu", "cat /etc/hosts")), false, "a line that only reads may be always allowed");
  assert.equal(await onceOf(m.run("ubuntu", "make install")), true, "anything that runs another program is asked about each time");
  assert.equal(await code(m.run("ubuntu", "touch ~/notes")), "go");
  assert.equal(await code(m.run("ubuntu", "touch notes", { cwd: "/etc" })), "machine.ask", "a run in a folder outside home asks");
  assert.equal(await code(m.run("ubuntu", "touch notes", { cwd: "~/work" })), "go", "a folder under home goes");
  assert.equal(await code(m.run("ubuntu", "touch ~/notes\nsudo reboot")), "machine.ask", "a second line is judged too");
  assert.equal(await code(m.run("ubuntu", "sudo apt install x", { yes: true })), "go", "the person's yes lets an asked run go");
  assert.equal(await code(m.point("ubuntu", at(0.15, 0.12))), "machine.look-again", "no look yet: look first");
  const look = await m.look("ubuntu");
  assert.ok(look.tree.kappa.startsWith("blake3:") && look.tree.nodes.some((n) => n.role === "push button" && n.name === "Apply"), "a look carries the structure, named by its κ");
  assert.equal(await code(m.point("ubuntu", at(0.15, 0.12))), "go", "a named button goes");
  assert.equal(await code(m.point("ubuntu", at(0.5, 0.41))), "machine.refuse", "never into a password field");
  assert.equal(await code(m.type("ubuntu", "secret")), "machine.refuse", "the focused field is a password: typing is refused");
  assert.equal(await code(m.type("ubuntu", "secret", { yes: true })), "machine.refuse", "a yes never lets a refused act go");
  assert.equal(await code(m.point("ubuntu", at(0.7, 0.7))), "go", "pointing at a terminal goes");
  screen = tree([[0, "application", "Settings", 0, 0, 1000, 1000, 0], [1, "terminal", "Konsole", 0, 0, 1000, 1000, 1]]);
  assert.equal(await code(m.type("ubuntu", "ls")), "machine.look-again", "the screen changed since the look");
  await m.look("ubuntu");
  assert.equal(await code(m.type("ubuntu", "ls")), "machine.ask", "typing into a terminal asks");
  assert.ok(!sent.some((e) => JSON.stringify(e).includes("secret")), "a refused act sends nothing");
});

test("a machine with no screen reader is judged as before for pointing and typing; its runs are still judged", async () => {
  const bridge = { list: async () => ({ machines: [{ id: "alpine" }] }), state: async () => ({ state: "awake" }), run: async ({ command }) => (command.includes("holo-tree") ? { stdout: "", stderr: "not found", code: 127 } : { stdout: "", stderr: "", code: 0 }), type: async () => {}, input: async () => {} };
  const m = frameMachines({ hologramMachine: bridge, document: { querySelector: () => null } }, { facts: null });
  await m.type("alpine", "hello");
  await assert.rejects(m.run("alpine", "rm -rf /"), { code: "machine.ask" });
});

test("the structure crosses only when it changed: the guest answers same for the change the app holds", async () => {
  let seq = 1, sent = 0, tree = JSON.stringify({ nodes: [[0, "push button", "OK", 0, 0, 10, 10, 1]], schema: "hologram/screen-tree/1", screen: [10, 10] });
  const bridge = { list: async () => ({ machines: [{ id: "u" }] }), state: async () => ({ state: "awake" }),
    run: async ({ command }) => { if (command.includes(`"${seq}"`)) return { stdout: "same\n", stderr: "", code: 0 }; sent += 1; return { stdout: `${seq}\n${tree}`, stderr: "", code: 0 }; },
    look: async () => null, input: async () => {}, type: async () => {} };
  const canvas = { width: 10, height: 10, toDataURL: () => "data:image/png;base64,AAAA" };
  const m = frameMachines({ hologramMachine: bridge, document: { querySelector: () => canvas } }, { facts: null });
  await m.look("u");
  for (let i = 0; i < 5; i++) await m.key("u", ["Enter"]);
  assert.equal(sent, 1, "five acts on a still screen: the tree crossed once");
  seq = 2; tree = tree.replace("\"OK\"", "\"Cancel\"");
  await assert.rejects(m.key("u", ["Enter"]), { code: "machine.look-again" }, "a change is seen at once");
  assert.equal(sent, 2);
});

test("a point by ref aims at the thing's centre in the structure it was read from, and is judged against it", async () => {
  const tree = (nodes) => JSON.stringify({ nodes, schema: "hologram/screen-tree/1", screen: [1000, 500] });
  let screen = tree([[0, "application", "Settings", 0, 0, 1000, 500, 0], [1, "push button", "Apply", 100, 100, 100, 50, 0], [1, "password text", "Password", 400, 400, 200, 40, 0]]);
  const sent = [];
  const bridge = {
    list: async () => ({ machines: [{ id: "ubuntu" }] }), state: async () => ({ state: "awake" }),
    run: async ({ command }) => (command.includes("holo-tree") ? { stdout: screen, stderr: "", code: 0 } : { stdout: "", stderr: "", code: 0 }),
    input: async (e) => { sent.push(e); }, type: async () => {},
  };
  const canvas = { width: 1000, height: 500, toDataURL: () => "data:image/png;base64,AAAA" };
  const m = frameMachines({ hologramMachine: bridge, document: { querySelector: () => canvas } }, { facts: null });
  const code = (p) => p.then(() => "go", (e) => e.code);
  const look = await m.look("ubuntu");
  const apply = look.tree.nodes.find((n) => n.name === "Apply"), pw = look.tree.nodes.find((n) => n.role === "password text");
  const what = { ref: String(apply.ref), tree: look.tree.kappa };
  assert.equal(await code(m.point("ubuntu", what)), "go", "a named button by ref goes");
  assert.deepEqual(what.to, { x: Math.round(0.15 * 32767), y: Math.round(0.25 * 32767) }, "aimed at its centre on the driver's axis");
  assert.equal(await code(m.point("ubuntu", { ref: pw.ref, tree: look.tree.kappa })), "machine.refuse", "never into a password field");
  assert.equal(await code(m.point("ubuntu", { ref: 99, tree: look.tree.kappa })), "machine.ref", "no such thing");
  screen = tree([[0, "application", "Settings", 0, 0, 1000, 500, 0], [1, "password text", "Password", 100, 100, 100, 50, 0]]);
  assert.equal(await code(m.point("ubuntu", { ref: apply.ref, tree: look.tree.kappa })), "machine.look-again", "a ref from a screen that changed looks again, never lands on what is there now");
});

test("a look sends the structure only when it changed: one the agent holds is named by its κ alone", async () => {
  let screen = JSON.stringify({ nodes: [[0, "application", "Settings", 0, 0, 100, 100, 0], [1, "push button", "Apply", 10, 10, 20, 10, 0]], schema: "hologram/screen-tree/1", screen: [100, 100] });
  const bridge = { list: async () => ({ machines: [{ id: "ubuntu" }] }), state: async () => ({ state: "awake" }), run: async ({ command }) => (command.includes("holo-tree") ? { stdout: screen, stderr: "", code: 0 } : { stdout: "", stderr: "", code: 0 }) };
  const canvas = { width: 100, height: 100, toDataURL: () => "data:image/png;base64,AAAA" };
  const m = frameMachines({ hologramMachine: bridge, document: { querySelector: () => canvas } }, { facts: null });
  const first = await m.look("ubuntu");
  assert.equal(first.tree.nodes.length, 2, "the first look sends it whole");
  const again = await m.look("ubuntu");
  assert.deepEqual(again.tree, { kappa: first.tree.kappa, same: true }, "unchanged: its κ alone");
  screen = screen.replace("Apply", "Save");
  const changed = await m.look("ubuntu");
  assert.ok(changed.tree.nodes && changed.tree.kappa !== first.tree.kappa, "changed: whole again, under its new κ");
});
