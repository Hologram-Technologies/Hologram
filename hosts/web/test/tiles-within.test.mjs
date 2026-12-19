// Tiles on a screen whose size is not a whole number of tiles: the last column and row are cut to it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { tilesWithin } from "../machine-display.mjs";

test("a tile past the screen's edge is cut to it, one beyond it dropped", () => {
  const tiles = [{ x: 64, y: 64, w: 64, h: 64, offset: 0 }, { x: 128, y: 0, w: 64, h: 64, offset: 9 }];
  assert.deepEqual(tilesWithin(tiles, 100, 70), [{ x: 64, y: 64, w: 64, h: 64, offset: 0, cw: 36, ch: 6 }]);
});
