// The Linux view alone (linux-view.mjs): whose machine it uses, which words it takes from the frame, what it tells it.
import assert from "node:assert/strict";
import test from "node:test";
import { BLANK, SAYS, asked, blankDetail, counted, groundOf, machineOf, stateSaid } from "../linux-view.mjs";

const here = "http://hologram.localhost";

test("the machine is the page's own, else that of a page of this origin framing it, and never another origin's", () => {
  const own = { name: "own" }, parents = { name: "parent's" };
  const top = { hologramMachine: own, location: { origin: here } }; top.parent = top;
  assert.equal(machineOf(top), own);
  const frame = { hologramMachine: parents, location: { origin: here } }; frame.parent = frame;
  assert.equal(machineOf({ parent: frame, location: { origin: here } }), parents);
  assert.equal(machineOf({ parent: { location: { origin: here } }, location: { origin: here } }), null, "the frame has none: a browser");
  assert.equal(machineOf({ parent: { hologramMachine: parents, location: { origin: "https://elsewhere.example" } }, location: { origin: here } }), null);
  const closed = { get location() { throw new Error("cross-origin"); }, hologramMachine: parents };
  assert.equal(machineOf({ parent: closed, location: { origin: here } }), null, "a page that may not be read is not asked");
  const alone = { location: { origin: here } }; alone.parent = alone;
  assert.equal(machineOf(alone), null);
});

test("only the framing page's own words are taken, and only the four it may say", () => {
  const parent = {}, at = { parent, origin: here };
  const from = (data, source = parent, origin = here) => asked({ data, source, origin }, at);
  assert.deepEqual(from({ hologramFrame: 1, type: SAYS.image, image: "ubuntu" }), { act: "image", image: "ubuntu" });
  assert.deepEqual(from({ hologramFrame: 1, type: SAYS.image, image: "alpine" }), { act: "image", image: "alpine" });
  assert.deepEqual(from({ hologramFrame: 1, type: SAYS.wake }), { act: "wake" });
  assert.deepEqual(from({ hologramFrame: 1, type: SAYS.sleep }), { act: "sleep" });
  assert.deepEqual(from({ hologramFrame: 1, type: SAYS.agent }), { act: "agent" });
  for (const image of ["windows", "constructor", "__proto__", "", 7, null, undefined]) assert.equal(from({ hologramFrame: 1, type: SAYS.image, image }), null, String(image));
  assert.equal(from({ hologramFrame: 1, type: SAYS.state }), null, "its own word back is not an ask");
  assert.equal(from({ hologramFrame: 1, type: "linux.run", command: "id" }), null, "no word runs a command");
  assert.equal(from({ hologramFrame: 2, type: SAYS.wake }), null);
  assert.equal(from({ type: SAYS.wake }), null);
  assert.equal(from(null), null);
  assert.equal(from({ hologramFrame: 1, type: SAYS.wake }, {}), null, "another window");
  assert.equal(from({ hologramFrame: 1, type: SAYS.wake }, parent, "https://elsewhere.example"), null, "another origin");
  assert.equal(asked({ data: { hologramFrame: 1, type: SAYS.wake }, source: null, origin: here }, { parent: null, origin: here }), null, "not framed: nobody to take words from");
});

test("the frame is told facts only, and a long reason is cut", () => {
  const said = stateSaid({ machine: {}, linux: { state: { image: "ubuntu", phase: "refused", reason: "x".repeat(900) } }, agent: { state: () => ({ at: "paired", bridge: "secret-ish", allowed: "network" }) } });
  assert.deepEqual(Object.keys(said).sort(), ["agent", "hologramFrame", "image", "machine", "phase", "reason", "type"], "with nothing counted, nothing more is said");
  assert.equal(said.type, SAYS.state);
  assert.equal(said.machine, true);
  assert.equal(said.reason.length, 300);
  assert.equal(said.agent, "paired");
  assert.equal(stateSaid({ machine: null, linux: { state: { image: "alpine", phase: "idle", reason: "" } }, agent: { state: () => ({ at: "off" }) } }).machine, false);
});

test("the ground is six hex digits or it is not taken", () => {
  assert.equal(groundOf("?framed&theme=dark&ground=1A1b1c"), "#1a1b1c");
  for (const bad of ["", "?ground=red", "?ground=12345", "?ground=1234567", "?ground=12345g", "?ground=url(x)"]) assert.equal(groundOf(bad), null, bad);
});

test("the machine is counted as it sends the screen, and every other call is its own", async () => {
  const heard = [];
  const real = { name: "m", watch: async (ask, hear) => { hear("a"); hear("b"); return () => "off"; }, look: async ({ whole }) => (whole ? "whole" : "part"), input: async function () { return this.name; }, run: async () => { throw new Error("no"); } };
  // Frozen, as the app's machine is: every call must still be reachable.
  const { machine, seen } = counted(Object.freeze(real));
  const off = await machine.watch({ id: "ubuntu" }, (buffer) => heard.push(buffer));
  assert.deepEqual(heard, ["a", "b"]);
  assert.equal(off(), "off");
  assert.equal(await machine.look({ whole: true }), "whole");
  assert.equal(await machine.input(), "m", "other calls keep the machine as their this");
  assert.deepEqual(seen, { pushed: 2, looked: 1, failed: 0, error: "" });
  const broken = counted({ look: async () => { throw new Error("x".repeat(500)); }, watch: () => { throw new Error("no watch"); } });
  await assert.rejects(broken.machine.look({}), /x/);
  assert.throws(() => broken.machine.watch({}, () => {}), /no watch/);
  assert.equal(broken.seen.failed, 2);
  assert.equal(broken.seen.error, "no watch");
  assert.equal(counted(null).machine, null);
  const said = stateSaid({ machine: {}, linux: { state: { image: "ubuntu", phase: "linux", reason: "" } }, agent: { state: () => ({ at: "off" }) }, seen: { pushed: 3, looked: 1, failed: 0, error: "" }, error: "y".repeat(400) });
  assert.deepEqual([said.pushed, said.looked, said.failed, said.error.length], [3, 1, 0, 200]);
});

test("a blank screen is said in one plain sentence; what arrived and what went wrong is the detail behind it", () => {
  assert.equal(BLANK, "Linux is running, but its screen has not arrived yet.");
  const detail = blankDetail({ backend: "webgpu", askedLate: 1, requests: 300, failures: 2, drawError: "lost device", lookError: "" }, { pushed: 0, looked: 1, error: "" });
  assert.match(detail, /^Drawing by webgpu; pictures pushed 0, asked for 1, asked late 1, draws tried 300, failed 2\. lost device$/);
  assert.match(blankDetail({ backend: null }, { pushed: 0, looked: 0, error: "" }, "x".repeat(400)), /by nothing/);
  assert.ok(blankDetail({ backend: null }, { pushed: 0, looked: 0, error: "" }, "x".repeat(400)).length < 400);
});
