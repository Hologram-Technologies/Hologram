// The frame's keys and what Home shows at a size, against the real models (QKeys.lex.tex, QFit.lex.tex).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openKeys, openFit } from "../desk-kernel.mjs";
import { qKeys, keyNumber, modsOf, written, appleOf, COMMAND } from "../window-frame-keys.mjs";

const shell = new URL("../", import.meta.url);
const bytes = async (path) => new Uint8Array(await readFile(new URL(path, shell)));
const press = (code, held = {}) => ({ code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...held });

test("on Windows the main key is Control", async () => {
  const k = qKeys({ ask: openKeys({ bytes }), apple: false });
  await k.settled();
  assert.equal(k.rows().length, 23);
  assert.equal(k.does(press("Slash", { ctrlKey: true })).command, COMMAND.keys);
  assert.equal(k.label(COMMAND.keys), "Ctrl+/");
  assert.equal(k.does(press("KeyK", { ctrlKey: true })).command, COMMAND.search);
  assert.equal(k.does(press("KeyK", { metaKey: true })), null);
  assert.deepEqual([k.does(press("Digit3", { ctrlKey: true })).command, k.does(press("Digit3", { ctrlKey: true })).argument], [COMMAND.tab, 3]);
  assert.equal(k.does(press("ArrowLeft", { altKey: true })).command, COMMAND.back);
  assert.equal(k.does(press("Tab", { ctrlKey: true, shiftKey: true })).command, COMMAND.prevTab);
  assert.equal(k.label(COMMAND.search), "Ctrl+K");
  assert.equal(k.label(COMMAND.back), "Alt+Left");
  assert.equal(k.label(COMMAND.tab, 2), "Ctrl+2");
});

test("on Apple the main key is Command, and Option with an arrow is the text's", async () => {
  const k = qKeys({ ask: openKeys({ bytes }), apple: true });
  await k.settled();
  assert.equal(k.does(press("KeyK", { metaKey: true })).command, COMMAND.search);
  assert.equal(k.does(press("KeyK", { ctrlKey: true })), null);
  assert.equal(k.does(press("ArrowLeft", { altKey: true })), null);
  assert.equal(k.does(press("BracketLeft", { metaKey: true })).command, COMMAND.back);
  assert.equal(k.does(press("KeyH", { metaKey: true, shiftKey: true })).command, COMMAND.home);
  assert.equal(k.label(COMMAND.search), "⌘K");
  assert.equal(k.label(COMMAND.home), "⇧⌘H");
});

test("typing, and the keys of copying, pasting, undoing and finding, are never taken", async () => {
  for (const apple of [false, true]) {
    const k = qKeys({ ask: openKeys({ bytes }), apple });
    await k.settled();
    const main = apple ? { metaKey: true } : { ctrlKey: true };
    for (const code of ["KeyK", "KeyB", "Digit1", "Tab", "Comma"]) { assert.equal(k.does(press(code)), null); assert.equal(k.does(press(code, { shiftKey: true })), null); }
    for (const code of ["KeyC", "KeyV", "KeyX", "KeyA", "KeyZ", "KeyF"]) assert.equal(k.does(press(code, main)), null);
    assert.equal(k.does(press("F5", main)), null);
  }
});

test("before the model has answered, and when it refuses, no key is a command", async () => {
  const slow = qKeys({ ask: () => new Promise(() => {}), apple: false });
  assert.equal(slow.does(press("KeyK", { ctrlKey: true })), null);
  const odd = qKeys({ ask: async () => "refused: ask keys with its number", apple: false });
  await odd.settled();
  assert.equal(odd.does(press("KeyK", { ctrlKey: true })), null);
  assert.equal(odd.label(COMMAND.search), "");
});

test("a press is read into the model's two numbers", () => {
  assert.equal(keyNumber(press("KeyK")), 75);
  assert.equal(keyNumber(press("Digit9")), 57);
  assert.equal(keyNumber(press("Digit0")), 0);
  assert.equal(keyNumber({ key: "," }), 44);
  assert.equal(keyNumber({ key: "k" }), 75);
  assert.equal(keyNumber({ code: "KeyQ", key: "k" }), 81);
  assert.equal(modsOf(press("KeyK", { ctrlKey: true, shiftKey: true })), 5);
  assert.equal(written(8, 36, false), "Alt+Home");
  assert.equal(appleOf({ platform: "MacIntel", ua: "" }), true);
  assert.equal(appleOf({ platform: "Win32", ua: "" }), false);
});

test("what Home shows at a size is the model's answer", async () => {
  const fit = openFit({ bytes });
  assert.equal(String(await fit("1172 1227")), "609 144 55 1");
  assert.equal(String(await fit("520 1227")), "313 89 34 1");
  assert.equal(String(await fit("450 1227")), "219 0 34 1");
  assert.equal(String(await fit("340 1227")), "216 0 34 0");
  assert.equal(String(await fit("260 1227")), "164 0 0 0");
  assert.equal(String(await fit("1172 400")), "580 110 42 1");
  assert.equal(String(await fit("600 560")), "373 123 47 1");
  assert.equal(String(await fit("800")), "refused: ask fit with its numbers");
  // Nothing overlaps at any height from the smallest a window is given to a tall screen's.
  for (let h = 300; h <= 2200; h += 7) {
    const [middle, dial, greet, buttons] = String(await fit(`${h} 1227`)).split(" ").map(Number);
    const above = (dial ? dial + 21 : 0) + greet + 21 + 140;
    // The greeting's line is to the dial as 55 is to 144, within a pixel, at every size.
    if (dial && greet) assert.ok(Math.abs(dial * 55 - greet * 144) < 144, `proportion at ${h}`);
    assert.ok(above <= middle, `above at ${h}`);
    assert.ok(middle + (buttons ? 192 : 90) <= h, `below at ${h}`);
  }
});
