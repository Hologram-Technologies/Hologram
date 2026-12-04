// Q's commands (q/commands.mjs): the same words always mean the same act on the desktop.
import assert from "node:assert/strict";
import test from "node:test";
import { plain, understand } from "../q/commands.mjs";

const act = (text, opts) => understand(text, opts);

test("words are read plainly: 'Hey Q, please' and punctuation fall away", () => {
  assert.equal(plain("Hey Q, could you please open the Code Editor?"), "open the code editor");
  assert.equal(plain("  OK so   um  show me the desktop please "), "show me the desktop");
});

test("apps open by the names people call them", () => {
  assert.deepEqual([act("open the code editor"), act("Launch the IDE"), act("start a new code editor")].map((a) => [a.do, a.app, a.url]), [["open", "editor", null], ["open", "editor", null], ["open", "editor", "./space.html#new"]]);
  assert.equal(act("open terminal").app, "console");
  assert.equal(act("bring up my projects").app, "projects");
  assert.equal(act("Terminal").app, "console");
  assert.equal(act("open the assistant").app, "assistant");
});

test("windows are arranged: snap, side by side, minimise, close, show the desktop", () => {
  assert.deepEqual(act("put the terminal on the left"), { do: "snap", app: "console", place: "left", say: "Done." });
  assert.equal(act("move it to the top right").place, "top-right");
  assert.equal(act("snap this to the right third").place, "right-third");
  assert.equal(act("put them side by side").do, "side-by-side");
  assert.equal(act("minimise the editor").do, "minimise");
  assert.equal(act("close this window").do, "close");
  assert.equal(act("close all windows").do, "close-all");
  assert.equal(act("show me the desktop").do, "desktop");
  assert.equal(act("maximize it").do, "maximise");
});

test("the wallpaper, folders and the screen", () => {
  assert.deepEqual(act("change the wallpaper to the ocean"), { do: "wallpaper", topic: "ocean", say: "Finding ocean." });
  assert.equal(act("set a background of snowy mountains").topic, "snowy mountains");
  assert.equal(act("change the wallpaper").topic, "");
  assert.deepEqual(act("new folder called work stuff"), { do: "new-folder", name: "Work Stuff", say: "Made Work Stuff." });
  assert.equal(act("empty the trash").do, "empty-trash");
  assert.equal(act("lock the screen").do, "lock");
  assert.equal(act("open work", { names: ["work", "trash"] }).do, "open-item");
  assert.equal(act("open the trash", { names: [] }).name, "trash");
});

test("the time and date are told from the clock", () => {
  const now = new Date(2026, 11, 4, 15, 42);
  assert.match(act("what time is it", { now }).say, /(^|\D)(3|15):42(\D|$)/);
  assert.match(act("what's the date today", { now }).say, /December/);
});

test("anything else is a question for the Assistant, as it was said; stop ends the conversation", () => {
  assert.deepEqual(act("Why is the sky blue?"), { do: "ask", text: "Why is the sky blue?", say: "On it." });
  assert.equal(act("write me a poem about the sea").do, "ask");
  assert.equal(act("thanks").do, "dismiss");
  assert.equal(act("never mind").do, "dismiss");
  assert.equal(act("").do, "none");
});

test("Q knows what is open and what this device is, and opens every desktop window", () => {
  assert.equal(act("what's open").do, "whats-open");
  assert.equal(act("which windows are open").do, "whats-open");
  assert.equal(act("how powerful is this computer").do, "device");
  assert.equal(act("contact sales").do, "enterprise");
  assert.equal(act("show me the boot log").do, "boot-log");
  assert.equal(act("about this computer").do, "system");
});

test("'Hey Q' wakes Q however it is written down, and only at the start", async () => {
  const { wake } = await import("../q/commands.mjs");
  assert.equal(wake("Hey Q, open the code editor."), "open the code editor.");
  assert.equal(wake("hey queue what time is it"), "what time is it");
  assert.equal(wake("Hey, Q."), "");
  assert.equal(wake("Okay Q show me the desktop"), "show me the desktop");
  assert.equal(wake("I said hey Q to him"), null);
  assert.equal(wake("Hey Quentin"), null);
  assert.equal(wake("open the editor"), null);
  assert.equal(act("hey queue open the terminal").app, "console");
});

test("the theme: dark, light, and back to the photo", () => {
  assert.deepEqual(act("switch to dark mode"), { do: "theme", theme: "dark", say: "Dark mode." });
  assert.equal(act("turn on light mode").theme, "light");
  assert.equal(act("go back to immersive").theme, "immersive");
  assert.equal(act("change the theme").do, "wallpaper");
});
