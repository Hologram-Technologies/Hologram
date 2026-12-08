// The desktop's windows (wm.mjs): where a window may be, where a new one goes and where it snaps, each as the desk's
// model answers it through the ui kernel's desk word; and what wm.mjs itself does: keep an account's windows, and open
// a link of this site in its app.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { APPS, LAYOUTS, appOf, readAnswer } from "../wm.mjs";
import { DESK_CODES, SNAP_NAMES } from "../ui-surfaces.mjs";
import { openDesk } from "../desk-kernel.mjs";

const shell = new URL("../", import.meta.url);
const ask = openDesk({ bytes: async (path) => new Uint8Array(await readFile(new URL(path, shell))) });
const E = DESK_CODES.events;
// The screen 1272 by 640 under a 32px bar: the area is { x: 4, y: 36, w: 1264, h: 600 }.
const screen = [32, 1272, 640];
const area = { x: 4, y: 36, w: 1264, h: 600 };
const event = ({ kind, app = 0, snap = 0, box = { x: 0, y: 0, w: 0, h: 0 }, px = 0, py = 0, mode = 0 }) =>
  [kind, app, snap, box.x, box.y, box.w, box.h, ...screen, px, py, mode, 0, 0].join(" ");
const answer = async (events) => {
  let desk = "", last = null;
  for (const e of events) { last = readAnswer(await ask(desk ? `${event(e)} ${desk}` : event(e))); desk = last.desk; }
  return last;
};
const boxOf = async (events, app = 0) => (await answer(events)).view.shown.find((s) => s.app === app).box;
const fitted = (box) => boxOf([{ kind: E.launch }, { kind: E.drop, snap: 0, box }]);
const snapped = (name) => boxOf([{ kind: E.launch }, { kind: E.snapTo, snap: SNAP_NAMES.indexOf(name) + 1 }]);

test("a window stays between the top bar and the screen's edge, and never gets smaller than the least", async () => {
  assert.deepEqual(await fitted({ x: 0, y: 0, w: 800, h: 500 }), { x: 4, y: 36, w: 800, h: 500 });
  assert.deepEqual(await fitted({ x: 5000, y: 5000, w: 800, h: 500 }), { x: 4 + 1264 - 800, y: 36 + 600 - 500, w: 800, h: 500 });
  assert.deepEqual(await fitted({ x: 100, y: 100, w: 10, h: 10 }), { x: 100, y: 100, w: 360, h: 260 });
  assert.deepEqual(await fitted({ x: 0, y: 0, w: 9000, h: 9000 }), area);
});

test("new windows open centred, each a little below and right of the last, inside the area", async () => {
  const open = [{ kind: E.launch, app: 0 }, { kind: E.launch, app: 1 }, { kind: E.toggleMax, app: 0 }, { kind: E.toggleMax, app: 1 }];
  const first = await boxOf(open, 0), second = await boxOf(open, 1);
  assert.equal(second.x - first.x, 28);
  assert.ok(second.y > first.y);
  for (const box of [first, second]) assert.ok(box.x >= area.x && box.y >= area.y && box.x + box.w <= area.x + area.w && box.y + box.h <= area.y + area.h, JSON.stringify(box));
});

test("every app opens a page of this site, and the desktop names them in the dock's order", () => {
  assert.deepEqual(APPS.map((a) => a.id), ["assistant", "editor", "projects", "console"]);
  for (const app of APPS) assert.match(app.url, /^\.\/[a-z]+\.html(#new)?$/);
  assert.equal(appOf("nope"), null);
});

test("a window dragged to an edge snaps: left, right, the top fills, corners are quarters", async () => {
  // The screen of 1440 by 900 the snaps were first measured on; the preview is the box the window would take.
  const big = [32, 1440, 900];
  const at = async (px, py) => {
    const e = (x) => ({ ...x, screen: big });
    const line = ({ kind, app = 0, px: x = 0, py: y = 0, mode = 0 }) => [kind, app, 0, 0, 0, 0, 0, ...big, x, y, mode, 0, 0].join(" ");
    let desk = "";
    let last;
    for (const x of [e({ kind: E.launch }), e({ kind: E.toggleMax }), e({ kind: E.grab, px: 700, py: 300, mode: 1 }), e({ kind: E.move, px, py })]) { last = readAnswer(await ask(desk ? `${line(x)} ${desk}` : line(x))); desk = last.desk; }
    return last.view.preview;
  };
  const snapIn = async (name) => { const s = SNAP_NAMES.indexOf(name) + 1; const line = (k, sn = 0) => [k, 0, sn, 0, 0, 0, 0, ...big, 0, 0, 0, 0, 0].join(" "); const a = readAnswer(await ask(line(E.launch))); return readAnswer(await ask(`${line(E.snapTo, s)} ${a.desk}`)).view.shown[0].box; };
  for (const [px, py, name] of [[2, 450, "left"], [1438, 450, "right"], [700, 34, "full"], [2, 60, "top-left"], [1438, 880, "bottom-right"], [30, 34, "top-left"]]) assert.deepEqual(await at(px, py), await snapIn(name), `${px},${py} snaps ${name}`);
  assert.equal(await at(700, 450), null);
});

test("snapped tiles fill the area exactly, with a small gap between neighbours", async () => {
  const left = await snapped("left"), right = await snapped("right");
  assert.equal(left.x, area.x);
  assert.equal(right.x + right.w, area.x + area.w);
  assert.equal(right.x - (left.x + left.w), 6);
  assert.deepEqual(await snapped("full"), area);
  for (const layout of LAYOUTS) {
    let covered = 0;
    for (const name of layout) { const b = await snapped(name); covered += b.w * b.h; }
    assert.ok(covered > area.w * area.h * 0.97 && covered <= area.w * area.h, `${layout} covers the area`);
  }
});

test("windows are kept only where the desktop says, and a guest's are not kept", async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  globalThis.innerWidth = 1440; globalThis.innerHeight = 900;
  globalThis.addEventListener = () => {};
  const { startWindows } = await import("../wm.mjs");
  const fakeEl = () => ({ style: {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, setAttribute() {}, append() {}, addEventListener() {}, querySelectorAll: () => [], remove() {}, hidden: false, offsetWidth: 0, dataset: {} });
  globalThis.document = { createElement: fakeEl, body: { append() {} } };
  let account = null;
  const wm = startWindows({ layer: fakeEl(), dock: fakeEl(), key: () => account, ask });
  await wm.launch("assistant");
  assert.equal(store.size, 0, "a guest's desktop is not kept");
  account = "holo.windows:sha256:ab";
  await wm.launch("editor");
  assert.deepEqual(JSON.parse(store.get(account)).map((w) => w.id).sort(), ["assistant", "editor"]);
});

test("a link of this site opens its app's window; anything else is not the desktop's to open", async () => {
  const { appForLink } = await import("../wm.mjs");
  const origin = "https://gethologram.ai";
  assert.equal(appForLink("./space.html#new", `${origin}/agents.html`), "editor");
  assert.equal(appForLink(`${origin}/space.html#new=abc`, origin), "editor");
  assert.equal(appForLink(`${origin}/space.html`, origin), "projects");
  assert.equal(appForLink("/agents.html", origin), "assistant");
  assert.equal(appForLink("./console.html", origin), "console");
  assert.equal(appForLink("https://github.com/x", origin), null);
  assert.equal(appForLink(`${origin}/`, origin), null);
});
