import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STYLES, cellFor, edge, grown, held, light, lit, mark, size, styleOf } from "../welcome.mjs";

const lights = Array.from({ length: 256 }, (_, l) => l);

test("light: black is 0, white is 255, green weighs most", () => {
  assert.equal(light(0, 0, 0), 0);
  assert.equal(light(255, 255, 255), 255);
  assert.equal(light(100, 150, 200), (54 * 100 + 183 * 150 + 19 * 200) >> 8);
  assert.ok(light(0, 255, 0) > light(255, 0, 0) && light(255, 0, 0) > light(0, 0, 255));
});

test("mark: always one of the ten, black gets none, white the heaviest, and a brighter cell never a fainter mark", () => {
  for (const l of lights) assert.ok(mark(l) >= 0 && mark(l) <= 9 && Number.isInteger(mark(l)));
  assert.equal(mark(0), 0);
  assert.equal(mark(255), 9);
  for (const l of lights.slice(1)) assert.ok(mark(l) >= mark(l - 1));
});

test("size: 0 to 4, black 0, white 4, and brighter is never smaller", () => {
  for (const l of lights) assert.ok(size(l) >= 0 && size(l) <= 4 && Number.isInteger(size(l)));
  assert.equal(size(0), 0);
  assert.equal(size(255), 4);
  for (const l of lights.slice(1)) assert.ok(size(l) >= size(l - 1));
});

test("grain: black is never lit, white always is, and a cell lit at one light stays lit at every brighter one", () => {
  for (let y = 0; y < 4; y += 1) for (let x = 0; x < 4; x += 1) {
    assert.equal(lit(0, x, y), false);
    assert.equal(lit(255, x, y), true);
    for (const l of lights.slice(1)) if (lit(l - 1, x, y)) assert.equal(lit(l, x, y), true);
  }
  // Mid grey lights about half the pattern.
  let on = 0;
  for (let y = 0; y < 4; y += 1) for (let x = 0; x < 4; x += 1) on += lit(128, x, y);
  assert.ok(on >= 7 && on <= 9);
});

test("the stand-ins answer as the glyph model does at its cuts", () => {
  assert.deepEqual([0, 25, 26, 51, 229, 230, 255].map(mark), [0, 0, 1, 2, 8, 9, 9]);
  assert.deepEqual([0, 50, 51, 102, 153, 203, 204, 255].map(size), [0, 0, 1, 2, 3, 3, 4, 4]);
  assert.equal(edge(0, 0), 8);
  assert.equal(edge(0, 3), 248);
  assert.equal(edge(4, 7), 248);
  assert.equal(lit(8, 0, 0), false);
  assert.equal(lit(9, 0, 0), true);
});

test("held: the kept light is never 12 or more from the true one", () => {
  for (const before of [0, 40, 128, 250]) for (const l of lights) assert.ok(Math.abs(held(before, l) - l) < 12);
  assert.equal(held(100, 111), 100);
  assert.equal(held(100, 112), 112);
  assert.equal(held(100, 89), 100);
  assert.equal(held(100, 88), 88);
  for (const l of lights) assert.equal(held(l, l), l);
});

test("the reveal sweeps from the lower left: nothing at 0, the lower left first, every cell full by 1", () => {
  assert.equal(grown(0, 3, 4, 4, 0), 0);
  assert.ok(grown(0, 3, 4, 4, 0.2) > 0);
  assert.equal(grown(3, 0, 4, 4, 0.2), 0);
  for (let y = 0; y < 4; y += 1) for (let x = 0; x < 4; x += 1) assert.equal(grown(x, y, 4, 4, 1), 1);
});

test("five versions, chosen by the address; an unknown one is dots; the grid stays within its bounds", () => {
  assert.deepEqual(STYLES, ["dots", "characters", "grain", "lines", "diamonds"]);
  assert.equal(styleOf("?style=grain"), "grain");
  assert.equal(styleOf("?style=nonsense"), "dots");
  assert.equal(styleOf(""), "dots");
  for (const style of STYLES) for (const w of [320, 1440, 5120]) assert.ok(cellFor(w, style) >= 4 && cellFor(w, style) <= 14);
});

test("the page takes no script or style from outside itself, offers every version, and its button enters the frame", () => {
  const html = readFileSync(new URL("../welcome.html", import.meta.url), "utf8");
  assert.match(html, /script-src 'self'; style-src 'self'/);
  assert.match(html, /require-trusted-types-for 'script'/);
  assert.doesNotMatch(html, /https?:\/\//);
  assert.match(html, /<a class="enter" id="enter" href="\.\/agents\.html\?frame">/);
  assert.match(html, /<p>Self-verifying agentic operating system\.<\/p>/);
  for (const style of STYLES) assert.match(html, new RegExp(`<a data-style="${style}" href="\\?style=${style}">`));
});
