import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cellFor, dots } from "../welcome.mjs";

const px = (...cells) => Uint8ClampedArray.from(cells.flatMap(([r, g, b]) => [r, g, b, 255]));

test("a dark cell draws nothing; a bright one draws a larger dot than a dim one, in the picture's colour", () => {
  const out = dots(px([0, 0, 0], [40, 40, 40], [255, 255, 255], [0, 0, 0]), 2, 2);
  assert.deepEqual(out.map(([x, y]) => [x, y]), [[1, 0], [0, 1]]);
  assert.ok(out[1][2] > out[0][2]);
  assert.equal(out[1][2], 1);
  assert.deepEqual(out[1].slice(3), [255, 255, 255]);
});

test("the reveal sweeps from the lower left: nothing at 0, the lower left first, every cell by 1", () => {
  const white = px(...Array(16).fill([255, 255, 255]));
  assert.equal(dots(white, 4, 4, 0).length, 0);
  const early = dots(white, 4, 4, 0.2);
  assert.ok(early.length > 0 && early.length < 16);
  assert.ok(early.some(([x, y]) => x === 0 && y === 3));
  assert.ok(!early.some(([x, y]) => x === 3 && y === 0));
  assert.equal(dots(white, 4, 4, 1).length, 16);
  assert.ok(dots(white, 4, 4, 1).every((d) => d[2] === 1));
});

test("the dot grid stays between 7 and 12 pixels a cell", () => {
  assert.equal(cellFor(390), 7);
  assert.equal(cellFor(1440), 10);
  assert.equal(cellFor(3840), 12);
});

test("the page takes no script or style from outside itself, and its one link enters the app's frame", () => {
  const html = readFileSync(new URL("../welcome.html", import.meta.url), "utf8");
  assert.match(html, /script-src 'self'; style-src 'self'/);
  assert.match(html, /require-trusted-types-for 'script'/);
  assert.doesNotMatch(html, /https?:\/\//);
  assert.match(html, /<a class="enter" id="enter" href="\.\/agents\.html\?frame">/);
  assert.match(html, /<p>Self-verifying agentic operating system\.<\/p>/);
});
