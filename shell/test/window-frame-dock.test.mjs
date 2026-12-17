// The widgets the left column holds (window-frame-dock.mjs), decided by their model (ui/app/src/QDock.lex.tex) and
// asked here through the ui kernel's dock word as the page asks it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openDock } from "../desk-kernel.mjs";
import { qDock, readNotice, readWidgets, keptAnchors, DOCK_MOST, DOCK_KEPT } from "../window-frame-dock.mjs";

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
  assert.equal(dock.press(MUSIC, "erase"), false, "only the controls a widget has");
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

test("a search typed on a card is asked of the widget's page, what it found is listed, and a pick is said back", async () => {
  const dock = qDock({ ask });
  const heard = [];
  const to = (m) => heard.push(m);
  await dock.notice(says(MUSIC, "playing", { search: true, prev: true }), { page: "Browser", to });
  assert.equal(dock.press(MUSIC, "search", "   "), false, "no words, nothing asked");
  assert.equal(dock.press(MUSIC, "search", "  kanye  "), true);
  await dock.notice(says(MUSIC, "playing", { search: true, found: { text: "kanye", items: [{ id: "t1", title: "Runaway", by: "Kanye West", art: "https://elsewhere.test/a.png" }, { id: "", title: "no id" }, ...Array.from({ length: 9 }, (_, i) => ({ id: `x${i}`, title: `T${i}` }))] } }), { page: "Browser", to });
  const card = dock.cards()[0];
  assert.deepEqual([card.found.text, card.found.items.length, card.found.items[0]], ["kanye", 6, { id: "t1", title: "Runaway", by: "Kanye West", art: "" }]);
  await dock.notice(says(MUSIC, "playing", { search: true, at: 12 }), { page: "Browser", to });
  assert.equal(dock.cards()[0].found.items.length, 6, "a notice of the time leaves what was found");
  assert.equal(dock.press(MUSIC, "pick", "t1"), true);
  assert.equal(dock.press(MUSIC, "seek", 30.5), true);
  assert.equal(dock.press(MUSIC, "seek", "soon"), false);
  assert.equal(dock.press(MUSIC, "prev"), true);
  dock.forget(MUSIC);
  assert.equal(dock.cards()[0].found, null);
  assert.deepEqual(heard.map((m) => [m.do, m.text ?? m.id ?? m.at ?? null]), [["search", "kanye"], ["pick", "t1"], ["seek", 30.5], ["prev", null]]);
});

test("a widget may say where its picture is in its page, as four numbers and nothing else", () => {
  assert.deepEqual(says(VIDEO, "playing", { rect: [640.4, 236, 502, 282.6] }).rect, [640, 236, 502, 283]);
  assert.equal(says(VIDEO, "playing", { rect: [0, 0, 10, 10] }).rect, null, "too small to be a picture");
  assert.equal(says(VIDEO, "playing", { rect: [0, 0, "wide", 200] }).rect, null);
  assert.equal(says(VIDEO, "playing", { rect: [-5, 0, 400, 200] }).rect, null);
  assert.equal(says(VIDEO, "playing").rect, null);
});

test("the widgets a page offers are taken with a κ label and an address of this site's pages, and no other", () => {
  const got = readWidgets({ hologramFrame: 1, type: "widgets", items: [
    { key: MUSIC, name: "Music", plays: true, address: "/page/index.html?home&framed&widget=" + MUSIC },
    { key: VIDEO, name: "Video", plays: true, address: "https://elsewhere.test/page/x.html" },
    { key: WALLET, name: "Wallet", address: "/agents.html" },
    { key: MUSIC, name: "Again" }, { key: "weather", name: "Weather" },
  ] }, { origin: "https://h.test" });
  assert.deepEqual(got, [
    { key: MUSIC, name: "Music", plays: true, address: "/page/index.html?home&framed&widget=" + MUSIC },
    { key: VIDEO, name: "Video", plays: true, address: "" },
    { key: WALLET, name: "Wallet", plays: false, address: "" },
  ]);
  assert.equal(readWidgets({ hologramFrame: 1, type: "widget", items: [] }), null);
});

test("a widget not yet heard from is held in the column by its label, and kept", async () => {
  const mine = { list: [], read() { return this.list; }, write(l) { this.list = l; } };
  const dock = qDock({ ask, kept: mine });
  await dock.hold({ key: WALLET, name: "Wallet", page: "Browser" });
  await dock.hold({ key: "wallet", name: "No label" });
  assert.deepEqual(dock.cards().map((c) => [c.name, c.anchored, c.loaded]), [["Wallet", true, false]]);
  assert.deepEqual(mine.list, [{ key: WALLET, name: "Wallet", page: "Browser" }]);
});

test("a source that only sounds is counted, so one thing sounds at a time, and has no card", async () => {
  const dock = qDock({ ask });
  const told = [];
  await dock.notice(says(MUSIC, "playing"), { page: "Browser", to: (m) => told.push(["music", m.do]) });
  await dock.inView("");
  await dock.notice(says(VIDEO, "playing", { quiet: true, name: "Voice" }), { page: "IDE", to: (m) => told.push(["voice", m.do]) });
  assert.deepEqual(told, [["music", "pause"]], "the voice begins, the music is told to pause");
  assert.deepEqual(keys(dock), [], "and the voice has no card");
  await dock.notice(says(MUSIC, "paused"), { page: "Browser" });
  await dock.notice(says(MUSIC, "playing"), { page: "Browser", to: (m) => told.push(["music", m.do]) });
  assert.deepEqual(told, [["music", "pause"], ["voice", "pause"]], "the music begins again, the voice is told to pause");
});

test("of two copies of one widget, the one that last began to play is the one heard", async () => {
  const dock = qDock({ ask });
  const told = [], tab = { closed: false }, tile = { closed: false };
  await dock.notice(says(MUSIC, "playing", { title: "So What" }), { page: "Browser", from: tab, to: (m) => told.push(["tab", m.do]) });
  await dock.inView("");
  await dock.notice(says(MUSIC, "paused", { title: "Idle copy" }), { page: "Home", from: tile, to: (m) => told.push(["tile", m.do]) });
  assert.deepEqual(dock.cards().map((w) => [w.title, w.playing]), [["So What", true]], "the idle copy is not taken while the other plays");
  await dock.notice(says(MUSIC, "playing", { title: "Blue In Green" }), { page: "Home", from: tile, to: (m) => told.push(["tile", m.do]) });
  assert.deepEqual(told, [["tab", "pause"]]);
  await dock.notice(says(MUSIC, "paused", { title: "So What" }), { page: "Browser", from: tab });
  assert.deepEqual(dock.cards().map((w) => [w.title, w.playing]), [["Blue In Green", true]], "what the paused copy says is not taken");
  tile.closed = true;
  await dock.notice(says(MUSIC, "paused", { title: "So What" }), { page: "Browser", from: tab });
  assert.deepEqual(keys(dock), [], "a copy whose frame is gone is not waited on");
});

test("anchored widgets keep the order the person puts them in", async () => {
  const mine = { list: [], read() { return this.list; }, write(l) { this.list = l; } };
  const dock = qDock({ ask, kept: mine });
  await dock.hold({ key: MUSIC, name: "Music" }); await dock.hold({ key: VIDEO, name: "Video" }); await dock.hold({ key: WALLET, name: "Wallet" });
  assert.deepEqual(keys(dock), [MUSIC, VIDEO, WALLET]);
  assert.equal(dock.move(WALLET, MUSIC), true);
  assert.deepEqual(keys(dock), [WALLET, MUSIC, VIDEO]);
  dock.move(WALLET);
  assert.deepEqual(keys(dock), [MUSIC, VIDEO, WALLET]);
  dock.move(VIDEO, MUSIC);
  assert.deepEqual(mine.list.map((w) => w.key), [VIDEO, MUSIC, WALLET], "and the order is kept");
  const next = qDock({ ask, kept: mine });
  await next.settled();
  assert.deepEqual(keys(next), [VIDEO, MUSIC, WALLET]);
  await dock.unanchor(MUSIC);
  assert.deepEqual(keys(dock), [VIDEO, WALLET]);
});

test("a page with two widgets shows both itself while it is in view", async () => {
  const dock = qDock({ ask });
  await dock.notice(says(MUSIC, "paused"), { page: "Browser" });
  await dock.notice(says(VIDEO, "playing"), { page: "Browser" });
  await dock.inView("Browser");
  assert.deepEqual(keys(dock), []);
  await dock.inView("");
  assert.deepEqual(keys(dock), [VIDEO]);
});
