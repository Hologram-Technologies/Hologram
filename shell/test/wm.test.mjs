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
  assert.deepEqual(APPS.map((a) => a.id), ["assistant", "editor", "projects", "console"]);
  for (const app of APPS) assert.match(app.url, /^\.\/[a-z]+\.html(#new)?$/);
  assert.equal(appOf("nope"), null);
});
