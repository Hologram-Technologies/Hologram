// The person's desktop (window-frame-home.mjs): three views and the widgets on each, decided by their model
// (ui/app/src/QHome.lex.tex), asked through the ui kernel's home word, and kept in the page's own storage.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openHome } from "../desk-kernel.mjs";
import { qHome, keptHome, readHome, homeText, HOME_LOCAL } from "../window-frame-home.mjs";

const shell = new URL("../", import.meta.url);
const bytes = async (path) => new Uint8Array(await readFile(new URL(path, shell)));
const ask = openHome({ bytes });
const key = (n) => `blake3:${String(n).padStart(64, "0")}`;
const widget = (n, name = "Music") => ({ key: key(n), name, page: "Browser" });
const local = () => { const map = new Map(); return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), map }; };
const keys = (home) => home.view().widgets.map((w) => w.key);

test("there are three views, and going to one shows the widgets placed there", async () => {
  const home = qHome({ ask });
  await home.place(widget(1));
  await home.place(widget(2, "Video"), 2);
  assert.deepEqual([home.view().now, keys(home)], [1, [key(1)]]);
  await home.go(2);
  assert.deepEqual([home.view().now, keys(home)], [2, [key(2)]]);
  await home.go(3);
  assert.deepEqual([home.view().now, keys(home)], [3, []]);
  await home.go(4);
  assert.deepEqual([home.view().now, home.counts.refused], [3, 1], "there is no fourth view");
});

test("a widget is on one view at a time, and one removed leaves the others", async () => {
  const home = qHome({ ask });
  await home.place(widget(1), 1);
  await home.place(widget(2), 1);
  await home.place(widget(1), 3);
  assert.deepEqual([home.where(key(1)), home.where(key(2)), keys(home)], [3, 1, [key(2)]]);
  await home.remove(key(2));
  assert.deepEqual([home.where(key(2)), home.where(key(1))], [0, 3]);
});

test("a view holds six widgets at most", async () => {
  const home = qHome({ ask });
  for (let n = 1; n <= 7; n += 1) await home.place(widget(n), 1);
  assert.equal(keys(home).length, 6);
  assert.equal(home.where(key(7)), 0);
});

test("the desktop is kept in the page's own storage, named as no stored format, and is there on the next visit", async () => {
  const mine = local(), home = qHome({ ask, kept: keptHome({ local: mine }) });
  await home.place(widget(1), 2);
  await home.go(2);
  assert.deepEqual([...mine.map.keys()], [HOME_LOCAL]);
  assert.deepEqual(JSON.parse(mine.map.get(HOME_LOCAL)), { now: 2, places: [{ key: key(1), name: "Music", page: "Browser", view: 2 }] });
  const next = qHome({ ask, kept: keptHome({ local: mine }) });
  await next.settled();
  assert.deepEqual([next.view().now, keys(next)], [2, [key(1)]]);
});

test("a kept desktop is read only in its own shape", () => {
  const got = readHome({ now: 9, places: [{ key: key(1), name: "x".repeat(90), page: "Browser", view: 2 }, { key: key(1), view: 3 }, { key: "music", view: 1 }, { key: key(2), view: 4 }] });
  assert.deepEqual([got.now, got.places.length, got.places[0].name.length, got.places[0].view], [1, 1, 40, 2]);
  assert.equal(homeText(readHome(null)), '{"now":1,"places":[]}');
  assert.equal(HOME_LOCAL, "holo.home.1");
});

test("where a widget sits and how large is kept with the desktop, and only as four whole numbers", async () => {
  const mine = local(), home = qHome({ ask, kept: keptHome({ local: mine }) });
  await home.place(widget(1), 1);
  assert.equal(home.shape(key(1), [40, 300, 320, 0]), true);
  assert.equal(home.shape(key(1), [40, 300, 320.5, 0]), false);
  assert.equal(home.shape(key(9), [0, 0, 300, 200]), false, "a widget not on the desktop");
  const next = qHome({ ask, kept: keptHome({ local: mine }) });
  await next.settled();
  assert.deepEqual(next.view().widgets.map((w) => w.at), [[40, 300, 320, 0]]);
  assert.equal(readHome({ now: 1, places: [{ key: key(1), view: 1, at: [1, 2, 3] }] }).places[0].at, undefined);
});
