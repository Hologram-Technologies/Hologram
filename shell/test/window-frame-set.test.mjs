// The switches of Settings (window-frame-set.mjs), decided by their model (ui/app/src/QSet.lex.tex) through the ui kernel's set word.
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { openSet } from "../desk-kernel.mjs";
import { qSet, readSet, SWITCHES, SET_KEPT } from "../window-frame-set.mjs";

const shell = new URL("../", import.meta.url);
const bytes = async (path) => new Uint8Array(await readFile(new URL(path, shell)));
const real = openSet({ bytes });
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };

test("the switches first stand with every guard on, by the real model", async () => {
  const s = qSet({ ask: real });
  await s.settled();
  assert.deepEqual(s.view(), { reduceMotion: false, askBeforeQWrites: true, askBeforeEveryCommand: true, agentsReadLinuxScreen: false, sizeFromDevice: true, deviceBiometrics: true });
  assert.equal(s.counts.refused, 0);
  assert.equal(await real("0 0 0 0 1 1 0 1 1"), "0 1 1 0 1 1");
  assert.equal(await real("1 7 1 0 1 1 0 1 1"), "refused: ask set with its numbers");
});

test("a press changes that switch alone, is kept, and a second press puts it back", async () => {
  const store = memory();
  const s = qSet({ ask: real, store });
  assert.equal(await s.flip("reduceMotion", { byPerson: true }), true);
  assert.equal(s.on("reduceMotion"), true);
  assert.deepEqual(JSON.parse(store.m.get(SET_KEPT)), [1, 1, 1, 0, 1, 1]);
  const again = qSet({ ask: real, store });
  await again.settled();
  assert.equal(again.on("reduceMotion"), true);
  await s.flip("reduceMotion", { byPerson: true });
  assert.deepEqual(JSON.parse(store.m.get(SET_KEPT)), [0, 1, 1, 0, 1, 1]);
});

test("a name that is no switch asks nothing, and set back is as at first", async () => {
  const s = qSet({ ask: real });
  await s.settled();
  const asked = s.counts.asked;
  assert.equal(await s.flip("nothing", { byPerson: true }), false);
  assert.equal(s.counts.asked, asked);
  await s.flip("agentsReadLinuxScreen", { byPerson: true }); await s.flip("deviceBiometrics", { byPerson: true });
  assert.equal(await s.reset({ byPerson: true }), true);
  assert.equal(s.on("agentsReadLinuxScreen"), false);
  assert.equal(s.on("deviceBiometrics"), true);
});

test("kept text that is not six switches is not believed", () => {
  for (const bad of ["", "nope", "[1,1]", "[0,1,1,0,1,2]", "{\"a\":1}"]) assert.deepEqual(readSet(bad), [0, 1, 1, 0, 1, 1]);
  assert.deepEqual(readSet("[1,0,0,1,0,0]"), [1, 0, 0, 1, 0, 0]);
  assert.equal(SWITCHES.length, 6);
});

test("an answer that is not the model's is not taken", async () => {
  const s = qSet({ ask: async () => "refused: ask set with its numbers" });
  assert.equal(await s.flip("reduceMotion", { byPerson: true }), false);
  assert.equal(s.on("reduceMotion"), false);
});

test("a press no person made changes nothing, by the real model", async () => {
  const s = qSet({ ask: real });
  await s.settled();
  assert.equal(await s.flip("askBeforeEveryCommand"), false);
  assert.equal(await s.reset(), false);
  assert.equal(s.on("askBeforeEveryCommand"), true);
  assert.equal(await real("1 3 0 0 1 1 0 1 1"), "refused: ask set with its numbers");
});

test("where the app keeps them, what it holds is believed and each change is handed to it", async () => {
  const held = { now: [1, 1, 0, 0, 1, 1], sets: 0 };
  const native = { get: async () => held.now, set: async (b) => { held.now = b; held.sets += 1; return b; } };
  const s = qSet({ ask: real, native });
  await s.settled();
  assert.equal(s.on("reduceMotion"), true);
  assert.equal(s.on("askBeforeEveryCommand"), false);
  assert.equal(held.sets, 0);
  await s.flip("askBeforeEveryCommand", { byPerson: true });
  assert.deepEqual(held.now, [1, 1, 1, 0, 1, 1]);
  assert.equal(held.sets, 1);
  const odd = qSet({ ask: real, native: { get: async () => [1, 1, 5], set: async () => [] } });
  await odd.settled();
  assert.equal(odd.on("askBeforeEveryCommand"), true);
});

test("a change the app does not keep does not stand", async () => {
  const native = { get: async () => [0, 1, 1, 0, 1, 1], set: async () => { throw Object.assign(new Error("the change was not allowed"), { code: "settings.refused" }); } };
  const s = qSet({ ask: real, native });
  await s.settled();
  assert.equal(await s.flip("askBeforeQWrites", { byPerson: true }), false);
  assert.equal(s.on("askBeforeQWrites"), true);
  assert.equal(s.counts.refused, 1);
});
