// The desktop's windows (wm.mjs): where a window may be, and where a new one goes.
import assert from "node:assert/strict";
import test from "node:test";
import { APPS, appOf, fit, placeNew } from "../wm.mjs";

const area = { x: 8, y: 40, w: 1264, h: 600 };

test("a window stays between the top bar and the dock, and never gets smaller than the least", () => {
  assert.deepEqual(fit({ x: -500, y: -500, w: 800, h: 500 }, area), { x: 8, y: 40, w: 800, h: 500 });
  assert.deepEqual(fit({ x: 5000, y: 5000, w: 800, h: 500 }, area), { x: 8 + 1264 - 800, y: 40 + 600 - 500, w: 800, h: 500 });
  assert.deepEqual(fit({ x: 100, y: 100, w: 10, h: 10 }, area), { x: 100, y: 100, w: 360, h: 260 });
  assert.deepEqual(fit({ x: 0, y: 0, w: 9000, h: 9000 }, area), { x: 8, y: 40, w: 1264, h: 600 });
});

test("new windows open centred, each a little below and right of the last, inside the area", () => {
  const first = placeNew(0, area), second = placeNew(1, area);
  assert.equal(second.x - first.x, 28);
  assert.ok(second.y > first.y);
  for (const box of [first, second, placeNew(5, area)]) {
    assert.ok(box.x >= area.x && box.y >= area.y && box.x + box.w <= area.x + area.w && box.y + box.h <= area.y + area.h, JSON.stringify(box));
  }
});

test("every app opens a page of this site, and the desktop names them in the dock's order", () => {
  assert.deepEqual(APPS.map((a) => a.id), ["assistant", "editor", "projects", "console", "screen", "kernel"]);
  for (const app of APPS) assert.match(app.url, /^\.\/[a-z]+\.html(#new)?$/);
  // The machine's three windows are the machine's own pages; the kernel console is in the menu, not an icon.
  assert.deepEqual(["projects", "console", "screen"].map((id) => appOf(id).url), ["./files.html", "./linux.html", "./screen.html"]);
  assert.deepEqual(APPS.filter((a) => a.desk === false).map((a) => a.id), ["kernel"]);
  assert.equal(appOf("nope"), null);
});

test("a window dragged to an edge snaps: left, right, the top fills, corners are quarters", async () => {
  const { snapAt } = await import("../wm.mjs");
  const view = { top: 32, w: 1440, h: 900 };
  assert.equal(snapAt(2, 450, view), "left");
  assert.equal(snapAt(1438, 450, view), "right");
  assert.equal(snapAt(700, 34, view), "full");
  assert.equal(snapAt(2, 60, view), "top-left");
  assert.equal(snapAt(1438, 880, view), "bottom-right");
  assert.equal(snapAt(30, 34, view), "top-left");
  assert.equal(snapAt(700, 450, view), null);
});

test("snapped tiles fill the area exactly, with a small gap between neighbours", async () => {
  const { snapBox, LAYOUTS } = await import("../wm.mjs");
  const left = snapBox("left", area), right = snapBox("right", area);
  assert.equal(left.x, area.x);
  assert.equal(right.x + right.w, area.x + area.w);
  assert.equal(right.x - (left.x + left.w), 6);
  assert.deepEqual(snapBox("full", area), area);
  for (const layout of LAYOUTS) {
    const covered = layout.map((name) => snapBox(name, area)).reduce((sum, b) => sum + b.w * b.h, 0);
    assert.ok(covered > area.w * area.h * 0.97 && covered <= area.w * area.h, `${layout} covers the area`);
  }
});

test("windows are kept only where the desktop says, and a guest's are not kept", async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  globalThis.innerWidth = 1440; globalThis.innerHeight = 900;
  const listeners = [];
  globalThis.addEventListener = (...args) => listeners.push(args);
  const { startWindows } = await import("../wm.mjs");
  const fakeEl = () => ({ style: {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, setAttribute() {}, append() {}, addEventListener() {}, querySelectorAll: () => [], remove() {}, hidden: false, offsetWidth: 0, dataset: {} });
  globalThis.document = { createElement: fakeEl, body: { append() {} } };
  let account = null;
  const wm = startWindows({ layer: fakeEl(), dock: fakeEl(), key: () => account });
  wm.launch("assistant");
  assert.equal(store.size, 0, "a guest's desktop is not kept");
  account = "holo.windows:sha256:ab";
  wm.launch("editor");
  assert.deepEqual(JSON.parse(store.get(account)).map((w) => w.id).sort(), ["assistant", "editor"]);
});

test("a link of this site opens its app's window; anything else is not the desktop's to open", async () => {
  const { appForLink } = await import("../wm.mjs");
  const origin = "https://gethologram.ai";
  assert.equal(appForLink("./space.html#new", `${origin}/agents.html`), "editor");
  assert.equal(appForLink(`${origin}/space.html#new=abc`, origin), "editor");
  assert.equal(appForLink(`${origin}/space.html`, origin), "editor");
  assert.equal(appForLink(`${origin}/files.html`, origin), "projects");
  assert.equal(appForLink("./linux.html", origin), "console");
  assert.equal(appForLink("./screen.html", origin), "screen");
  assert.equal(appForLink("/agents.html", origin), "assistant");
  assert.equal(appForLink("./console.html", origin), "kernel");
  assert.equal(appForLink("https://github.com/x", origin), null);
  assert.equal(appForLink(`${origin}/`, origin), null);
});
