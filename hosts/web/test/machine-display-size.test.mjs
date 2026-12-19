// The machine's screen drawn at the device's own pixels (machine-display.mjs): the canvas's size for its box.
import assert from "node:assert/strict";
import test from "node:test";
import { devicePixelsFor } from "../machine-display.mjs";

test("the canvas has the device pixels of the box it is shown in, the guest's shape kept, within the GPU's limit", () => {
  // A 1024x768 desktop in a 1008x714 CSS box on a 2x (retina) screen: 1904x1428, not 1024x768 stretched.
  assert.deepEqual(devicePixelsFor({ width: 1008, height: 714 }, 2, 1024, 768), [1904, 1428]);
  // The same on a 1x screen: smaller than the guest, drawn down, not cropped.
  assert.deepEqual(devicePixelsFor({ width: 1008, height: 714 }, 1, 1024, 768), [952, 714]);
  // A wide box keeps the guest's 4:3, limited by its height.
  assert.deepEqual(devicePixelsFor({ width: 3000, height: 600 }, 1, 1024, 768), [800, 600]);
  // A box not laid out yet: the guest's own size.
  assert.deepEqual(devicePixelsFor({ width: 0, height: 0 }, 2, 1024, 768), [1024, 768]);
  // An 8K-wide box on a 3x screen stays within the GPU's largest texture.
  assert.deepEqual(devicePixelsFor({ width: 7680, height: 4320 }, 3, 1024, 768, 8192), [8192, 6144]);
});
