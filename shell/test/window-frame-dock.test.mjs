// The widgets the left column holds (window-frame-dock.mjs), decided by their model (ui/app/src/QDock.lex.tex) and
// asked here through the ui kernel's dock word as the page asks it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openDock } from "../desk-kernel.mjs";
import { qDock, readNotice, keptAnchors, DOCK_MOST, DOCK_KEPT } from "../window-frame-dock.mjs";

const shell = new URL("../", import.meta.url);
const bytes = async (path) => new Uint8Array(await readFile(new URL(path, shell)));
const ask = openDock({ bytes });
const key = (n) => `blake3:${String(n).padStart(64, "0")}`;
const MUSIC = key(1), VIDEO = key(2), WALLET = key(3);
const says = (k, state, more = {}) => readNotice({ hologramFrame: 1, type: "widget", key: k, name: "Music", state, ...more }, { origin: "https://h.test" });
const kept = (start = []) => { const map = new Map([[DOCK_KEPT, JSON.stringify(start)]]); return { store: { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) }, list: () => JSON.parse(map.get(DOCK_KEPT)) }; };
const keys = (dock) => dock.cards().map((w) => w.key);

test("a widget that plays is held by the column while the person is somewhere else, and let go when it stops", async () => {
  const dock = qDock({ ask });
  await dock.notice(says(MUSIC, "playing", { title: "Babydoll", by: "Jamie Miller" }), { page: "Browser" });
  await dock.inView("");
  assert.deepEqual(dock.cards().map((w) => [w.key, w.title, w.by, w.playing, w.anchored]), [[MUSIC, "Babydoll", "Jamie Miller", true, false]]);
  await dock.notice(says(MUSIC, "paused"), { page: "Browser" });
  assert.deepEqual(keys(dock), [], "it was never anchored, so stopped it is gone");
});

test("the widget whose page is in view is the page's own to show", async () => {
  const dock = qDock({ ask });
  await dock.notice(says(MUSIC, "playing"), { page: "Browser" });
  await dock.inView("Browser");
  assert.deepEqual(keys(dock), []);
  await dock.inView("");
  assert.deepEqual(keys(dock), [MUSIC]);
  const other = qDock({ ask });
  await other.inView("Browser");
  await other.notice(says(VIDEO, "playing"), { page: "Browser" });
  assert.deepEqual(keys(other), [], "one first heard from on the page in view is not held either");
});

test("only one plays: when another starts, the one before leaves unless it is anchored", async () => {
  const dock = qDock({ ask });
  const told = [];
  await dock.notice(says(MUSIC, "playing"), { page: "Browser", to: (m) => told.push(m) });
  await dock.notice(says(VIDEO, "playing"), { page: "Browser" });
  assert.deepEqual(dock.cards().map((w) => [w.key, w.playing]), [[VIDEO, true]]);
  assert.deepEqual(told, [{ hologramFrame: 1, type: "widget", key: MUSIC, do: "pause" }], "the one before is told to pause");
  await dock.anchor(VIDEO);
  await dock.notice(says(MUSIC, "playing"), { page: "Browser" });
  assert.deepEqual(dock.cards().map((w) => [w.key, w.playing, w.anchored]).sort(), [[MUSIC, true, false], [VIDEO, false, true]].sort());
  assert.equal(dock.cards().filter((w) => w.playing).length, 1);
});

test("an anchored widget is kept on the device by its label and is there on the next visit", async () => {
  const mine = kept();
  const dock = qDock({ ask, kept: keptAnchors(mine.store) });
  await dock.notice(says(WALLET, "paused"), { page: "Browser" });
  assert.deepEqual(keys(dock), [], "one that neither plays nor is anchored is not held");
  await dock.notice(says(MUSIC, "playing"), { page: "Browser" });
  await dock.anchor(MUSIC);
  assert.deepEqual(mine.list(), [{ key: MUSIC, name: "Music", page: "Browser" }]);
  const next = qDock({ ask, kept: keptAnchors(mine.store) });
  await next.settled();
  assert.deepEqual(next.cards().map((w) => [w.key, w.anchored, w.playing]), [[MUSIC, true, false]]);
  await next.unanchor(MUSIC);
  assert.deepEqual([keys(next), mine.list()], [[], []]);
});

test("three are anchored at most, and a page that goes leaves its anchored widget stopped", async () => {
  const dock = qDock({ ask });
  for (const n of [1, 2, 3, 4]) { await dock.notice(says(key(n), "paused"), { page: "Browser" }); await dock.anchor(key(n)); }
  assert.deepEqual(keys(dock), [key(1), key(2), key(3)]);
  await dock.notice(says(key(2), "playing"), { page: "Browser" });
  await dock.notice(says(key(2), "gone"), { page: "Browser" });
  assert.deepEqual(dock.cards().map((w) => [w.key, w.playing]), [[key(1), false], [key(2), false], [key(3), false]]);
});

test("a control pressed in the column is said to the widget's own page, and to no other", async () => {
  const dock = qDock({ ask });
  const heard = [];
  await dock.notice(says(MUSIC, "playing", { next: true }), { page: "Browser", to: (m) => heard.push(m) });
  assert.equal(dock.press(MUSIC, "pause"), true);
  assert.equal(dock.press(MUSIC, "erase"), false, "only play, pause and next");
  assert.equal(dock.press(VIDEO, "play"), false, "a widget not heard from has no page to tell");
  assert.deepEqual(heard, [{ hologramFrame: 1, type: "widget", key: MUSIC, do: "pause" }]);
});

test("a notice is taken only in its own shape: a κ label, a known state, texts cut, a picture of this site or its own bytes", () => {
  assert.equal(says("music", "playing"), null, "a name is not a label");
  assert.equal(says(MUSIC, "exploding"), null);
  assert.equal(readNotice({ hologramFrame: 1, type: "chats", key: MUSIC, state: "playing" }), null);
  const n = says(MUSIC, "playing", { title: "x".repeat(500), art: "https://elsewhere.test/a.png", at: -4, length: "long" });
  assert.deepEqual([n.title.length, n.art, n.at, n.length], [120, "", 0, 0]);
  assert.equal(says(MUSIC, "playing", { art: "/page/art.webp" }).art, "https://h.test/page/art.webp");
  assert.equal(says(MUSIC, "playing", { art: "data:image/png;base64,AAAA" }).art, "data:image/png;base64,AAAA");
  assert.equal(says(MUSIC, "playing", { art: "data:text/html;base64,AAAA" }).art, "");
});

test("a session numbers eight widgets, and a ninth takes the place of one the column no longer holds", async () => {
  const dock = qDock({ ask });
  for (let n = 1; n <= DOCK_MOST; n += 1) await dock.notice(says(key(n), "playing"), { page: "Browser" });
  await dock.notice(says(key(9), "playing"), { page: "Browser" });
  assert.deepEqual(keys(dock), [key(9)]);
  assert.equal(dock.counts.refused, 0);
});
