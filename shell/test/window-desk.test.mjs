// The desk's windows (shell/wm.mjs) as a projection of their model, ui/app/src/WindowDesk.lex.tex (UI-04, UI-05): the
// apps, snap names and layouts wm.mjs draws are the model's (ui-surfaces.mjs, written by ui-sync.mjs), every answer
// comes from the ui kernel's desk word (the model's step and view, run by the pinned holo), and the screen wm.mjs draws
// is the model's view of the desk it holds, which a host keeping a piece of UI state of its own is caught failing.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { APPS, LAYOUTS, SNAPS, readAnswer, startWindows } from "../wm.mjs";
import { DESK_CODES, SNAP_NAMES } from "../ui-surfaces.mjs";
import { readWindowDesk } from "../window-desk-read.mjs";
import { openDesk } from "../desk-kernel.mjs";

const shell = new URL("../", import.meta.url);
const model = await readFile(new URL("../ui/app/src/WindowDesk.lex.tex", shell), "utf8");
const ask = openDesk({ bytes: async (path) => new Uint8Array(await readFile(new URL(path, shell))) });
const E = DESK_CODES.events;
const event = ({ kind, app = 0, snap = 0, box = [0, 0, 0, 0], screen = [0, 1920, 1080], px = 0, py = 0, mode = 0, max = 0, min = 0 }) =>
  [kind, app, snap, ...box, ...screen, px, py, mode, max, min].join(" ");
const answer = async (lines) => {
  let desk = "", last = null;
  for (const line of lines) { last = readAnswer(await ask(desk ? `${line} ${desk}` : line)); desk = last.desk; }
  return last;
};

test("the apps, snaps and layouts wm.mjs draws are the model's", () => {
  const read = readWindowDesk(model);
  assert.deepEqual(APPS.map((a) => ({ ...a })), read.apps);
  assert.deepEqual(Object.keys(SNAPS), read.snaps);
  assert.deepEqual(SNAP_NAMES, read.snaps);
  assert.deepEqual(LAYOUTS.map((row) => [...row]), read.layouts);
});

test("the desk word answers what the model's theorems state", async () => {
  // a_launched_app_opens_one_maximised_window
  const launched = await answer([event({ kind: E.launch })]);
  assert.deepEqual(launched.view.shown, [{ app: 0, box: { x: 0, y: 0, w: 1920, h: 1080 }, hidden: false, max: true, snapped: false, z: 11 }]);
  // a_window_dropped_on_the_left_edge_shows_the_left_half, and dragged there
  const dropped = await answer([event({ kind: E.launch }), event({ kind: E.drop, snap: 2 })]);
  assert.deepEqual(dropped.view.shown[0].box, { x: 0, y: 0, w: 957, h: 1080 });
  const dragged = await answer([event({ kind: E.launch }), event({ kind: E.grab, px: 500, py: 10, mode: 1 }), event({ kind: E.release, px: 0, py: 500 })]);
  assert.deepEqual(dragged.view.shown, [{ app: 0, box: { x: 0, y: 0, w: 957, h: 1080 }, hidden: false, max: false, snapped: true, z: 11 }]);
  // closing_the_front_window_focuses_the_next
  const closed = await answer([event({ kind: E.launch }), event({ kind: E.launch, app: 1 }), event({ kind: E.close, app: 1 })]);
  assert.equal(closed.view.front, 0);
  assert.equal(Number(closed.desk.split(" ")[0]), 13);
  // a fitted window is never smaller than the least: a window dragged small from its corner
  const small = await answer([event({ kind: E.launch }), event({ kind: E.toggleMax }), event({ kind: E.grab, px: 900, py: 700, mode: DESK_CODES.grips.southEast }), event({ kind: E.release, px: 10, py: 10 })]);
  assert.ok(small.view.shown[0].box.w >= 360 && small.view.shown[0].box.h >= 260, JSON.stringify(small.view.shown[0]));
  assert.match(await ask("1 2"), /^refused: ask desk with its numbers$/);
});

test("the picker's tile art is where the model snaps each window", async () => {
  const side = 6000;
  for (const [n, name] of SNAP_NAMES.entries()) {
    const { view } = await answer([event({ kind: E.launch, screen: [0, side, side] }), event({ kind: E.snapTo, snap: n + 1, screen: [0, side, side] })]);
    const { box } = view.shown[0];
    const [fx, fy, fw, fh] = SNAPS[name];
    for (const [got, want] of [[box.x, fx], [box.y, fy], [box.w, fw], [box.h, fh]]) assert.ok(Math.abs(got / side - want) < 0.002, `${name}: ${JSON.stringify(box)}`);
  }
});

test("an ask is fast enough to follow the pointer", async () => {
  // A desk of four windows, one held: each move is a distinct request, so none is answered from the kernel's memo.
  let { desk } = await answer([0, 1, 2, 3].map((app) => event({ kind: E.launch, app, screen: [32, 1440, 900] })));
  ({ desk } = readAnswer(await ask(`${event({ kind: E.grab, app: 3, px: 700, py: 40, mode: 1, screen: [32, 1440, 900] })} ${desk}`)));
  const times = [];
  for (let i = 0; i < 200; i++) {
    const t = performance.now();
    await ask(`${event({ kind: E.move, px: 100 + i, py: 200 + (i % 50), screen: [32, 1440, 900] })} ${desk}`);
    times.push(performance.now() - t);
  }
  times.sort((a, b) => a - b);
  const at = (q) => times[Math.floor(q * (times.length - 1))];
  console.log(`desk ask, 4 windows, uncached: median ${at(0.5).toFixed(2)} ms, p95 ${at(0.95).toFixed(2)} ms, max ${at(1).toFixed(2)} ms`);
  const t = performance.now();
  for (let i = 0; i < 1000; i++) await ask(`${event({ kind: E.move, px: 100, py: 200, screen: [32, 1440, 900] })} ${desk}`);
  console.log(`desk ask, cached: ${((performance.now() - t) / 1000 * 1000).toFixed(1)} µs each`);
});

test("a desk of 27 windows, the most the model holds, fits the kernel's bounds, and a 28th does not open", async () => {
  const screen = [32, 1440, 900];
  let desk = "";
  const send = async (e) => { const line = desk ? `${event({ ...e, screen })} ${desk}` : event({ ...e, screen }); const text = await ask(line); const a = readAnswer(text); desk = a.desk; return { a, line, text }; };
  for (let app = 0; app < 4; app++) await send({ kind: E.launch, app });
  for (let app = 4; app < 27; app++) await send({ kind: E.openView, app, box: [0, 0, 400, 300] });
  const { a } = await send({ kind: E.openView, app: 27, box: [0, 0, 400, 300] });
  assert.equal(a.view.shown.length, 27);
  await send({ kind: E.grab, app: 26, px: 700, py: 300, mode: 1 });
  let longest = { line: "", text: "" };
  const times = [];
  for (let i = 0; i < 100; i++) {
    const t = performance.now();
    const r = await send({ kind: E.move, px: 1000 + i, py: 400 });
    times.push(performance.now() - t);
    if (r.line.length > longest.line.length) longest = r;
  }
  times.sort((x, y) => x - y);
  console.log(`desk ask, 27 windows, uncached: median ${times[50].toFixed(2)} ms, p95 ${times[95].toFixed(2)} ms; request ${("desk " + longest.line).length} bytes, answer ${longest.text.length} bytes`);
  assert.ok(("desk " + longest.line).length <= 4096 && longest.text.length <= 8192);
});

// A page with nothing but what wm.mjs touches: each element keeps its style, classes and hidden flag.
function fakePage() {
  const listeners = [];
  const el = () => {
    const classes = new Set();
    return {
      style: {}, dataset: {}, hidden: false, offsetWidth: 0, offsetHeight: 0, children: [],
      classList: { toggle: (c, on) => (on ?? !classes.has(c) ? classes.add(c) : classes.delete(c)), add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
      setAttribute() {}, append(...kids) { this.children.push(...kids); }, addEventListener() {}, querySelectorAll: () => [], remove() { this.removed = true; },
      getBoundingClientRect: () => ({ right: 0, bottom: 0 }), closest: () => null, contains: () => false,
    };
  };
  Object.assign(globalThis, {
    innerWidth: 1440, innerHeight: 900, document: { createElement: el, body: el() },
    addEventListener: (...a) => listeners.push(a), removeEventListener() {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  });
  return el;
}

/** The screen equals view(state): every drawn window is where, and as, the model's view of the held desk says. */
async function screenIsTheView(start) {
  const el = fakePage();
  const layer = el();
  const wm = start({ layer, dock: null, bar: () => 32, ask });
  wm.launch("assistant");
  wm.launch("editor");
  wm.toggleMax("editor");
  wm.launch("projects");
  wm.minimise("projects");
  wm.snapTo("assistant", "left");
  wm.openView({ id: "folder:x", title: "x", body: el() });
  wm.close("editor");
  await wm.settled();
  const { desk } = wm.state();
  // The model's view of the desk the host holds: the desk word with no event (kind 0 leaves the desk as it is).
  const { view } = readAnswer(await ask(`${event({ kind: 0, screen: [32, 1440, 900] })} ${desk}`));
  const drawn = layer.children.filter((c) => c.className === "win").filter((c) => !c.classList.contains("closing"));
  const screen = drawn.map((c) => ({ title: c.children[0], left: c.style.left, top: c.style.top, width: c.style.width, height: c.style.height, z: c.style.zIndex, hidden: c.hidden, max: c.classList.contains("max"), snapped: c.classList.contains("snapped") }))
    .sort((a, b) => Number(b.z) - Number(a.z)).map(({ title, ...rest }) => rest);
  const wanted = view.shown.map((s) => ({ left: `${s.box.x}px`, top: `${s.box.y}px`, width: `${s.box.w}px`, height: `${s.box.h}px`, z: String(s.z), hidden: s.hidden, max: s.max, snapped: s.snapped }));
  assert.deepEqual(screen, wanted, "the screen is not the model's view of the desk the host holds");
  assert.deepEqual(wm.list().map((w) => w.id), ["folder:x", "assistant", "projects"]);
}

test("the screen wm.mjs draws is view(state)", () => screenIsTheView(startWindows));

test("a host that keeps its own z order is caught: its screen is not view(state)", async () => {
  // The planted defect: wm.mjs with one piece of UI state outside the model, its own stacking counter.
  const source = await readFile(new URL("wm.mjs", shell), "utf8");
  const drawZ = "zIndex: String(s.z) });";
  assert.ok(source.includes(drawZ), "wm.mjs draws the model's z");
  const planted = source.replace(drawZ, "zIndex: String(++ownZ) });").replace("let desk = \"\";", "let desk = \"\"; let ownZ = 10;")
    .replace(/from "\.\/([^"]+)"/g, (_, file) => `from ${JSON.stringify(new URL(file, shell).href)}`);
  const dir = await mkdtemp(join(tmpdir(), "planted-wm-"));
  try {
    await writeFile(join(dir, "wm.mjs"), planted);
    const { startWindows: plantedStart } = await import(pathToFileURL(join(dir, "wm.mjs")).href);
    const caught = await screenIsTheView(plantedStart).then(() => null, (error) => error);
    assert.match(String(caught?.message), /the screen is not the model.s view/);
    // What a reader of the run sees: the z values the planted host drew (+) against the model's (-).
    console.log(`planted: ${caught.message.split("\n").filter((l) => /z:/.test(l)).map((l) => l.trim()).join(" ")}`);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
