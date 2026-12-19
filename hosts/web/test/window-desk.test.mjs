// The desk's window rules (hosts/web/wm.mjs) held to their model, model/foundation/interface/app/src/WindowDesk.lex.tex (UI-04): the snap names in
// the model's order, its apps and its numbers, and each concrete answer a theorem there states, which Lean's kernel
// proved of the model, given here by wm.mjs.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { APPS, SNAPS, fit, snapAt, snapBox } from "../wm.mjs";

const model = await readFile(new URL("../../../model/foundation/interface/app/src/WindowDesk.lex.tex", import.meta.url), "utf8");
const constant = (name) => {
  const found = model.match(new RegExp(`name: ${name}, parameters: \\[\\], result: Nat, body: (\\d+),`));
  assert.ok(found, `the model defines ${name}`);
  return Number(found[1]);
};
const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/^-/, "");
const AREA = { x: 0, y: 0, w: 1920, h: 1080 };
const SCREEN = { top: 0, w: 1920, h: 1080 };

test("the model numbers the snaps in wm.mjs's order", () => {
  const codes = [...model.matchAll(/name: snap([A-Z]\w*), parameters: \[\], result: Nat, body: (\d+),/g)]
    .filter(([, name]) => name !== "None" && name !== "Last")
    .map(([, name, code]) => [kebab(name), Number(code)]);
  assert.deepEqual(codes.map(([name]) => name), Object.keys(SNAPS));
  assert.deepEqual(codes.map(([, code]) => code), Object.keys(SNAPS).map((_, i) => i + 1));
  assert.equal(constant("snapLast"), Object.keys(SNAPS).length);
});

test("the model's apps are wm.mjs's apps", () => {
  const apps = [...model.matchAll(/record App \{id := "([^"]*)", title := "([^"]*)", url := "([^"]*)", icon := "([^"]*)"\}/g)]
    .map(([, id, title, url, icon]) => ({ id, title, url, icon }));
  assert.deepEqual(apps, APPS.map(({ id, title, url, icon }) => ({ id, title, url, icon })));
});

test("wm.mjs gives each answer the model's theorems state", () => {
  assert.deepEqual(snapBox("left", AREA), { x: 0, y: 0, w: 957, h: 1080 });
  assert.deepEqual(snapBox("right", AREA), { x: 963, y: 0, w: 957, h: 1080 });
  assert.equal(snapAt(0, 0, SCREEN, constant("edgeReach"), constant("cornerReach")), "top-left");
  assert.equal(snapAt(1000, 5, SCREEN), "full");
  assert.equal(snapAt(1000, 500, SCREEN), null);
  const least = { w: constant("leastW"), h: constant("leastH") };
  for (const box of [{ x: -50, y: 9000, w: 10, h: 10 }, { x: 5, y: 5, w: 5000, h: 5000 }, { x: 100, y: 100, w: 361, h: 259 }]) {
    const fitted = fit(box, AREA);
    assert.ok(fitted.w >= least.w && fitted.h >= least.h, JSON.stringify(fitted));
  }
});
