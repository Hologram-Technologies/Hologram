// The desktop's icons (desk.mjs): what a desktop holds, where icons sit, and moving, renaming and throwing away.
import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_ITEMS, TRASH, childrenOf, emptyTrash, freeCell, inside, layout, moveTo, newFolder, normalise, remove, rename, restore, sorted, uniqueName } from "../desk.mjs";
import { APPS } from "../wm.mjs";

const fresh = () => DEFAULT_ITEMS.map((i) => ({ ...i }));

test("a first desktop shows every app but Q (the orb in the corner), a folder to start with, and the Trash", () => {
  const on = childrenOf(fresh(), null);
  assert.deepEqual(on.filter((i) => i.kind === "app").map((i) => i.app), APPS.filter((a) => a.id !== "assistant" && a.desk !== false).map((a) => a.id));
  assert.ok(!normalise([{ id: "assistant", kind: "app", app: "assistant", name: "Q", parent: null }]).some((i) => i.app === "assistant"), "a kept Q icon is let go");
  assert.ok(on.some((i) => i.kind === "folder"));
  assert.equal(on.at(-1).id, TRASH);
  assert.ok(childrenOf(fresh(), "start").length >= 4);
});

test("icons fill the grid column by column from the top left, and keep a cell they were put in", () => {
  const items = fresh();
  const cells = layout(items, 4);
  assert.deepEqual(cells.get("editor"), [0, 0]);
  assert.deepEqual(cells.get("console"), [0, 2]);
  assert.deepEqual(cells.get("screen"), [0, 3]);
  assert.deepEqual(cells.get("start"), [1, 0]);
  assert.deepEqual(cells.get(TRASH), [1, 1]);
  const moved = moveTo(items, "editor", null, [5, 2]);
  assert.deepEqual(layout(moved, 4).get("editor"), [5, 2]);
  // Without a cell of its own, an icon fills the first free one (the desktop pins each to where it is shown).
  assert.deepEqual(layout(moved, 4).get("projects"), [0, 0]);
  // A cell taken goes to the next free one down the column.
  assert.deepEqual(freeCell(layout(items, 4), [0, 0], 4, "trash"), [1, 1]);
  assert.deepEqual(freeCell(layout(items, 4), [0, 0], 4, "editor"), [0, 0]);
});

test("an item goes into a folder, never a folder into itself, and names stay unique in each place", () => {
  let { items, id } = newFolder(fresh());
  assert.equal(items.find((i) => i.id === id).name, "New Folder");
  assert.equal(uniqueName(items, null, "New Folder"), "New Folder 2");
  items = moveTo(items, "start", id);
  assert.equal(items.find((i) => i.id === "start").parent, id);
  assert.equal(moveTo(items, id, "start"), items, "a folder can't go inside what it holds");
  assert.equal(moveTo(items, id, id), items);
  assert.equal(moveTo(items, TRASH, id), items, "the Trash stays on the desktop");
  assert.ok(inside(items, "about", id));
  items = rename(items, "projects", "  Helper  ");
  assert.equal(items.find((i) => i.id === "projects").name, "Helper");
  assert.equal(rename(items, "projects", "   "), items);
  assert.equal(rename(items, "editor", "helper").find((i) => i.id === "editor").name, "helper 2");
});

test("the Trash keeps where things came from, puts them back, and empties for good", () => {
  let items = moveTo(fresh(), "about", TRASH);
  items = moveTo(items, "start", TRASH);
  assert.equal(items.find((i) => i.id === "about").from, "start");
  // Its folder is in the Trash too, so it comes back to the desktop; the folder comes back to the desktop.
  assert.equal(restore(items, "about").find((i) => i.id === "about").parent, null);
  const back = restore(items, "start");
  assert.equal(back.find((i) => i.id === "start").parent, null);
  assert.equal(restore(back, "about").find((i) => i.id === "about").parent, "start");
  const emptied = emptyTrash(items);
  assert.ok(!emptied.some((i) => ["about", "start", "pricing"].includes(i.id)), "the folder and what it held are gone");
  assert.ok(emptied.some((i) => i.id === TRASH) && emptied.some((i) => i.id === "projects"));
  assert.ok(!remove(items, "start").some((i) => i.id === "pricing"));
  assert.equal(remove(items, TRASH), items);
});

test("a kept desktop is read safely: unknown kinds, loops and lost parents are mended", () => {
  const kept = normalise([
    { id: "a", kind: "folder", name: "A", parent: "b" },
    { id: "b", kind: "folder", name: "B", parent: "a" },
    { id: "x", kind: "script", name: "X", parent: null },
    { id: "c", kind: "app", app: "editor", name: "C\u0007", parent: "gone", cell: [1, -1] },
    { id: "trash", kind: "trash", name: "Bin", parent: "a" },
  ]);
  assert.ok(!kept.some((i) => i.id === "x"));
  const c = kept.find((i) => i.id === "c");
  assert.equal(c.parent, null);
  assert.equal(c.name, "C");
  assert.equal(c.cell, undefined);
  assert.deepEqual(kept.find((i) => i.id === TRASH), { id: TRASH, kind: "trash", name: "Trash", parent: null });
  assert.ok(!inside(kept, "a", "a") || kept.find((i) => i.id === "a").parent === null || kept.find((i) => i.id === "b").parent === null);
  assert.equal(normalise("nonsense").length, DEFAULT_ITEMS.length);
  assert.ok(normalise([]).some((i) => i.id === TRASH));
});

test("a folder's window lists folders first, then by name", () => {
  const list = sorted([{ name: "b", kind: "app" }, { name: "Z", kind: "folder" }, { name: "a10", kind: "app" }, { name: "a9", kind: "app" }]);
  assert.deepEqual(list.map((i) => i.name), ["Z", "a9", "a10", "b"]);
});

test("icons stay in their cells when another leaves the desktop", async () => {
  const { pin } = await import("../desk.mjs");
  const before = fresh();
  const after = pin(moveTo(before, "editor", "start"), layout(before, 4));
  assert.deepEqual(layout(after, 4).get("projects"), [0, 1]);
  assert.deepEqual(layout(after, 4).get(TRASH), [1, 1]);
});
