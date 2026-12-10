// How a window is divided (kappa-layout.mjs): the model's regions fill the window, a sound change moves a split, an
// unsound one changes nothing, the layout has a name, and undo is the layout before.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { REFUSED, layoutOf, layoutRead } from "../kappa-layout.mjs";
import { openLayout } from "../desk-kernel.mjs";

const bytes = (path) => readFile(new URL(`../${path}`, import.meta.url)).then((b) => new Uint8Array(b));
const area = (r) => (r.right - r.left) * (r.bottom - r.top);
const SPLITS = [{ region: 0, down: false, share: 20 }, { region: 1, down: false, share: 60 }, { region: 2, down: true, share: 50 }];

test("the regions the model gives fill the window and do not overlap, at every size tried", async () => {
  const layout = layoutOf(openLayout({ bytes }), SPLITS);
  for (const [w, h] of [[1920, 1080], [1281, 719], [375, 812], [40, 40], [16384, 16384]]) {
    const { regions, taken } = await layout.view(w, h);
    assert.equal(taken, true);
    assert.equal(regions.length, 4);
    assert.equal(regions.reduce((sum, r) => sum + area(r), 0), w * h, `${w}x${h}`);
    for (const r of regions) assert.ok(r.left < r.right && r.top < r.bottom && r.right <= w && r.bottom <= h, `no region is empty at ${w}x${h}`);
    for (let i = 0; i < regions.length; i += 1) for (let j = i + 1; j < regions.length; j += 1) {
      const a = regions[i], b = regions[j];
      assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top , `${i} and ${j} at ${w}x${h}`);
    }
  }
});

test("a window too small for its splits is refused: no region is ever empty", async () => {
  const layout = layoutOf(openLayout({ bytes }), SPLITS);
  await assert.rejects(layout.view(1, 1), { code: "layout.refused" });
});

test("a sound change moves the split, an unsound one changes nothing, and undo is the layout before", async () => {
  const layout = layoutOf(openLayout({ bytes }), SPLITS);
  const first = await layout.view(1000, 600);
  const moved = await layout.share(1000, 600, 0, 35);
  assert.equal(moved.taken, true);
  assert.equal(moved.regions[0].right, 350);
  assert.notEqual(moved.kappa, first.kappa);
  for (const [split, share] of [[0, 95], [0, 5], [7, 40]]) {
    const kept = await layout.share(1000, 600, split, share);
    assert.equal(kept.taken, false);
    assert.equal(kept.kappa, moved.kappa);
    assert.deepEqual(kept.regions, moved.regions);
  }
  layout.back();
  assert.equal((await layout.view(1000, 600)).kappa, first.kappa);
});

test("a layout that is not sound is refused by name", async () => {
  const ask = openLayout({ bytes });
  assert.equal(await ask("1000 600 0 0 0 2 0 30"), REFUSED);
  await assert.rejects(layoutOf(ask, [{ region: 3, down: false, share: 50 }]).view(1000, 600), (e) => e.code === "layout.refused");
  assert.throws(() => layoutRead("0 1 0 0"), (e) => e.code === "layout.answer");
});
