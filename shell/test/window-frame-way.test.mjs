// The ways between the front page and the window frame (window-frame-way.mjs): who is taken to the frame, who is not,
// and that the old desktop, which holds the account's own controls, can always be reached from it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { asksOld, FRAME, handOver, keepName, OLD_DESKTOP, wayIn } from "../window-frame-way.mjs";
import { SURFACES } from "../ui-surfaces.mjs";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const site = () => false, app = () => true, there = () => true, away = () => false;

test("on the website someone already in is taken to the frame, and anyone else sees the front page", () => {
  assert.equal(wayIn(null, { search: "" }, { app: site, there }), FRAME);
  assert.equal(wayIn(null, { search: "" }, { app: site, there: away }), null);
});

test("an address that names something goes where it went before", () => {
  assert.equal(wayIn("./space.html#x", { search: "" }, { app: site, there }), "./space.html#x");
});

test("inside the app nobody is taken to the frame", () => {
  assert.equal(wayIn(null, { search: "" }, { app, there }), null);
});

test("the old desktop asked for by name is shown, never turned back to the frame", () => {
  const place = new URL(OLD_DESKTOP, "https://gethologram.ai/");
  assert.equal(asksOld(place), true);
  assert.equal(wayIn(null, place, { app: site, there }), null);
});

test("the frame's column has the old desktop, opened in the same tab so the person is still in", async () => {
  const row = SURFACES.FrameColumnSurface.find((e) => e.text === "Old desktop");
  assert.equal(row?.action, "old-desktop");
  assert.ok((await read("window-frame.mjs")).includes('"old-desktop": () => location.assign(OLD_DESKTOP)'));
});

test("the page the entry opens holds the account's own controls", async () => {
  const page = await read("index.html");
  for (const id of ["me-add", "me-kit", "lock-btn"]) assert.ok(page.includes(`id="${id}"`), id);
  assert.match(page, /Link for your guardian/);
});

test("the website's press that came in is not handed to the app, which would cancel the way to the frame", () => {
  const asked = [];
  handOver({ enter: (x) => asked.push(x) }, true);
  assert.deepEqual(asked, []);
});

test("a guest's typed name is kept trimmed and cut, and an empty one is not kept", () => {
  const kept = new Map(), store = { setItem: (k, v) => kept.set(k, v) };
  keepName("   ", store); assert.equal(kept.size, 0);
  keepName("  Ada   Lovelace " + "x".repeat(60), store);
  assert.equal(kept.get("holo.callme"), `Ada Lovelace ${"x".repeat(60)}`.slice(0, 40));
});
