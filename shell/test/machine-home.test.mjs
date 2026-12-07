// The site's Linux machine as the home page makes it (machine-home.mjs), held to the two words that decide it
// (HK-1011 engine, HK-1012 visit), with the real pinned net kernel and a machine that only records what was done to it.
// That the kernel agrees with each word's rule table on every request is kernels.test.mjs's; here it is the page's
// side: it asks the words with this browser's labels, acts on each answer as it is, and does nothing a word did not
// answer. A refusal is the kernel's own text, and nothing is fetched after one.
//
// Which devices are given a machine unasked, or its graphical desktop, is the profile word's to say (the Compute
// work's); it is not here, and nothing here stands in for it: a visit opens on the machine asleep.
//
// Planted defects, each seen to fail its test (docs/LINUX-MACHINE.md records the runs):
//   MACHINE_PLANT=fallback   a refused engine is given the machine anyway      -> "a browser with no engine …"
//   MACHINE_PLANT=unasked    asleep, unasked, is treated as awake              -> "a visit opens on the machine asleep …"
//   MACHINE_PLANT=hidden     a hidden tab's machine is left running            -> "the machine is paused …"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { REFUSALS, deviceLabels, lines, startHomeMachine } from "../machine-home.mjs";
import { everyRequest, json, kernels, line } from "./helpers.mjs";

const text = (path) => readFile(new URL(path, import.meta.url), "utf8");
const PLANT = process.env.MACHINE_PLANT ?? "";
// The kernel as the page asks it; a planted defect changes an answer on its way to the page, as a page that ignored the word would.
const ask = async (word, request) => {
  const answer = await kernels[word].decide(request);
  if (PLANT === "fallback" && word === "engine" && answer === "machine.engine") return "tab";
  if (PLANT === "unasked" && word === "visit" && answer === "asleep" && request.endsWith(" yes no")) return "awake";
  if (PLANT === "hidden" && word === "visit" && answer === "asleep" && / no (no|yes)$/.test(request)) return "awake";
  return answer;
};
const DESK = { wasm: "yes", worker: "yes", unpack: "yes", visible: "yes" };
const PINS = { shell: { id: "alpine", machine: `blake3:${"a".repeat(64)}` }, desktop: { id: "alpine-desktop", machine: `blake3:${"b".repeat(64)}` } };

/** A home machine over the real kernel, a browser with `device`'s labels, and a machine that records what is done to it. */
function home(device = DESK) {
  const did = { fetched: [], started: 0, paused: 0, unpaused: 0, stopped: 0 };
  const now = { ...device };
  const doc = new EventTarget();
  const fake = {
    resumeMs: 1, hotBytes: 1, ready: Promise.resolve({ answered: true }),
    pause: async () => { did.paused += 1; return true; }, unpause: async () => { did.unpaused += 1; return true; },
    terminal: () => ({ write() {}, resize() {}, close() {} }), run: async (command) => `ran ${command}`,
    shared: { list: async () => [], read: async () => undefined, write: async () => true, remove: async () => true },
    runStatus: async () => ({}), lazyStatus: async () => ({}), stop: () => { did.stopped += 1; },
  };
  const load = async () => ({
    fetchAcross: () => null,
    fetchMachine: async (name) => { did.fetched.push(name); return { record: {}, fetchMs: 1 }; },
    startMachine: async () => { did.started += 1; return fake; },
  });
  const machine = startHomeMachine({ ask, labels: () => ({ ...now }), load, pins: async () => PINS, document: doc, base: new URL("http://site.invalid/") });
  const settled = async () => { for (let i = 0; i < 50; i += 1) await new Promise((done) => setTimeout(done, 2)); };
  const show = async (visible) => { now.visible = visible ? "yes" : "no"; doc.dispatchEvent(new Event("visibilitychange")); await settled(); };
  return { machine, did, settled, show };
}
const refusal = async (work) => { try { await work(); } catch (error) { return error; } return assert.fail("was not refused"); };

test("the browser's labels are what it reports, and each word's line is its spec's fields in order", async () => {
  const env = (extra = {}) => ({ navigator: {}, WebAssembly, Worker: function Worker() {}, DecompressionStream: function D() {}, document: { visibilityState: "visible" }, ...extra });
  assert.deepEqual(deviceLabels(env()), DESK);
  assert.equal(deviceLabels(env({ document: { visibilityState: "hidden" } })).visible, "no");
  assert.equal(deviceLabels(env({ Worker: undefined })).worker, "no");
  assert.equal(deviceLabels(env({ DecompressionStream: undefined })).unpack, "no");
  assert.equal(deviceLabels(env({ WebAssembly: undefined })).wasm, "no");
  // No label of a device's size is read: there is no word here to ask with one, and no table in its place.
  const own = await text("../machine-home.mjs");
  for (const fact of ["deviceMemory", "hardwareConcurrency", "matchMedia", "saveData", "userAgent", ".vendor"]) assert.ok(!own.includes(fact), `machine-home.mjs does not read ${fact}`);
  // Each line is the spec's own field order, on every request: the page cannot put a label in another's place.
  const engine = await json("./specs/engine.json");
  for (const request of everyRequest(engine)) assert.equal(lines.engine(request), line(engine, request));
  const visit = await json("./specs/visit.json");
  for (const request of everyRequest(visit)) assert.equal(lines.visit(request, request.engine === "tab" ? "tab" : "machine.engine", request.asked === "yes"), line(visit, request));
  // The sentences are for exactly the refusals the kernel registers, by the names it answers.
  const registered = (await Promise.all(["engine", "visit"].map((w) => json(`./specs/${w}.json`)))).flatMap((s) => (s.failures ?? []).map((f) => f.answer));
  assert.deepEqual(Object.keys(REFUSALS).sort(), registered.sort());
});

test("a visit opens on the machine asleep: nothing of it is fetched or started until the person opens it", async () => {
  const { machine, did, settled } = home();
  await settled();
  assert.deepEqual(machine.state.decisions.map(({ word, line: l, answer }) => [word, l, answer]), [["engine", "yes yes yes", "tab"], ["visit", "tab yes no", "asleep"]]);
  assert.equal(machine.state.phase, "asleep");
  assert.deepEqual([did.fetched, did.started], [[], 0], "nothing is downloaded unasked");
  // Opened (a command run in it, as its console and its files do): the visit word is asked again, and it runs.
  assert.equal(await machine.run("uname -a"), "ran uname -a");
  assert.deepEqual(machine.state.decisions.map(({ word, line: l, answer }) => [word, l, answer]).slice(2, 3), [["visit", "tab yes yes", "awake"]]);
  assert.equal(machine.state.phase, "awake");
  assert.deepEqual(did.fetched, [PINS.shell.machine], "the pinned shell machine, by its label, once");
  assert.equal(await machine.run("true"), "ran true");
  assert.equal(did.started, 1, "asked for again, it is the same machine");
});

test("a browser with no engine is refused by name, and nothing is fetched or started in its place", async () => {
  for (const missing of ["wasm", "worker", "unpack"]) {
    const { machine, did, settled } = home({ ...DESK, [missing]: "no" });
    const error = await refusal(() => machine.ready);
    await settled();
    assert.equal(error.code, "machine.engine");
    assert.deepEqual(machine.state.refusal, { code: "machine.engine", message: REFUSALS["machine.engine"] });
    assert.equal(machine.state.phase, "refused");
    assert.deepEqual(machine.state.decisions.map((d) => d.word), ["engine"], "the visit word is not asked of a browser with no engine");
    // Opened (its console, its desktop), it is the same refusal, and still nothing is fetched.
    assert.equal((await refusal(() => machine.terminal(() => {}))).code, "machine.engine");
    assert.equal((await refusal(() => machine.desktop())).code, "machine.engine");
    assert.deepEqual([did.fetched, did.started], [[], 0]);
  }
});

test("the machine is paused while the tab is hidden and runs again when it is shown; opened in a hidden tab it waits", async () => {
  const { machine, did, show } = home();
  await machine.wake();
  await show(false);
  assert.equal(machine.state.phase, "paused");
  assert.equal(did.paused, 1);
  const unpausedBefore = did.unpaused;
  await show(true);
  assert.equal(machine.state.phase, "awake");
  assert.equal(did.unpaused, unpausedBefore + 1);
  const hidden = home({ ...DESK, visible: "no" });
  hidden.machine.wake().catch(() => {});
  await hidden.settled();
  assert.equal(hidden.machine.state.phase, "asleep");
  assert.equal(hidden.did.started, 0);
  await hidden.show(true);
  await hidden.machine.ready;
  assert.equal(hidden.did.started, 1);
});

test("the graphical desktop's machine is named by its pinned label where there is an engine, and naming it fetches nothing", async () => {
  const { machine, did, settled } = home();
  assert.equal(await machine.desktop(), PINS.desktop.machine);
  await settled();
  assert.deepEqual([did.fetched, did.started], [[], 0]);
});

test("the default machine is pinned from the released catalog, and the home page loads the machine apart from its first paint", async () => {
  const pinned = JSON.parse(await text("../machine/default.json"));
  const sources = JSON.parse(await text("../machine/sources.json"));
  assert.equal(pinned.catalog, sources.release.catalog, "a new release is pinned again in machine/default.json");
  for (const form of ["shell", "desktop"]) assert.match(pinned[form].machine, /^blake3:[0-9a-f]{64}$/);
  const homeSource = await text("../home.mjs");
  assert.match(homeSource, /import\("\.\/machine-home\.mjs"\)/, "home.mjs starts the machine");
  // Nothing home.mjs loads before its first paint reaches the machine's modules: they are imported when asked for.
  const statics = [...homeSource.matchAll(/^import\s[^;]*?from\s+"(\.\/[^"]+)"/gm)].map((m) => m[1]);
  for (const name of statics) assert.doesNotMatch(name, /machine/, `${name} is not imported with the page`);
  const own = await text("../machine-home.mjs");
  assert.deepEqual([...own.matchAll(/^import\s[^;]*?from\s+"(\.\/[^"]+)"/gm)].map((m) => m[1]), ["./trusted-types.mjs"], "machine-home.mjs itself loads only the worker's address policy; the emulator's modules come when a machine is started");
});
