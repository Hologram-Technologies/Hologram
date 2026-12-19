// The home page's film rule (page/film-rule.mjs): it never starts by itself for a person who asks for reduced motion,
// and never with sound in a new tab.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { filmLoud, filmStarts } from "../page/film-rule.mjs";

test("a person who asks for reduced motion is not played a film by itself", () => {
  assert.equal(filmStarts({ reducedMotion: true }), false);
  assert.equal(filmStarts({ reducedMotion: false }), true);
});

test("a film in a new tab starts without sound", () => {
  assert.equal(filmLoud({ loud: true, framed: true }), false);
  assert.equal(filmLoud({ loud: false, framed: false }), false);
  assert.equal(filmLoud({ loud: true, framed: false }), true);
});

test("the page asks the rule before it starts a film by itself", () => {
  const app = readFileSync(new URL("../page/app.mjs", import.meta.url), "utf8");
  const body = app.slice(app.indexOf("function matchFilm()"), app.indexOf("function matchFilmSoon()"));
  assert.match(body, /if \(!filmStarts\(\{ reducedMotion: reducedMotion\(\) \}\)\) return;/);
  assert.match(body, /filmLoud\(\{ loud:/);
});
