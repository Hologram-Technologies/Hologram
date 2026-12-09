// The Messenger heading (window-frame-rooms.mjs): a page's list of conversations, ordered, counted and opened by
// their model (ui/app/src/QRooms.lex.tex), asked through the ui kernel's rooms word.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openRooms } from "../desk-kernel.mjs";
import { qRooms, readRooms } from "../window-frame-rooms.mjs";

const shell = new URL("../", import.meta.url);
const bytes = async (path) => new Uint8Array(await readFile(new URL(path, shell)));
const ask = openRooms({ bytes });
const list = (rooms) => readRooms({ hologramFrame: 1, type: "rooms", total: 0, rooms });
const room = (id, name, section, unread = 0, muted = false) => ({ id, name, section, unread, muted });

test("the list the Messenger page really sends is taken", () => {
  const got = readRooms({ hologramFrame: 1, type: "rooms", total: 0, rooms: [{ id: "n879781b60fd3", name: "general", section: 3, unread: 0, muted: false }, { id: "n51ce6ac0eb86", name: "Test B", section: 4, unread: 0, muted: false }] });
  assert.deepEqual(got.map((r) => [r.id, r.name, r.section]), [["n879781b60fd3", "general", 3], ["n51ce6ac0eb86", "Test B", 4]]);
});

test("a list with anything that does not fit is dropped whole", () => {
  assert.equal(list([room("a", "A", 5)]), null, "a fifth section");
  assert.equal(list([room("A b", "A", 1)]), null, "an id outside its letters");
  assert.equal(list([room("a", "x".repeat(81), 1)]), null, "a name too long");
  assert.equal(list([room("a", "A", 1), room("a", "B", 1)]), null, "an id twice");
  assert.equal(list([{ id: "a", name: "A", section: 1, unread: -1, muted: false }]), null);
  assert.equal(list(Array.from({ length: 51 }, (_, i) => room(`r${i}`, "R", 4))), null, "more than fifty");
  assert.equal(readRooms({ hologramFrame: 1, type: "widget", rooms: [] }), null);
});

test("rows are in the order of their sections, and a muted conversation is not counted", async () => {
  const heading = qRooms({ ask });
  await heading.notice(list([room("ana", "Ana", 4, 2), room("invite", "Join us", 1), room("team", "Team", 3, 7, true), room("bo", "Bo", 4, 1)]));
  const v = heading.view();
  assert.deepEqual(v.rows.map((r) => r.id), ["invite", "team", "ana", "bo"]);
  assert.deepEqual([v.total, v.open], [3, ""]);
});

test("the count on the heading stops at ninety-nine", async () => {
  const heading = qRooms({ ask });
  await heading.notice(list([room("a", "A", 4, 80), room("b", "B", 4, 80)]));
  assert.equal(heading.view().total, 99);
});

test("a row pressed is the one open, the page is told, and it stays open when the list comes again", async () => {
  const told = [];
  const heading = qRooms({ ask });
  await heading.notice(list([room("ana", "Ana", 4), room("bo", "Bo", 4)]), { to: (m) => told.push(m) });
  assert.equal(await heading.open("bo"), true);
  assert.deepEqual(told, [{ hologramFrame: 1, type: "open", id: "bo" }]);
  assert.equal(heading.view().open, "bo");
  await heading.notice(list([room("cy", "Cy", 2), room("ana", "Ana", 4), room("bo", "Bo", 4, 1)]), { to: (m) => told.push(m) });
  assert.deepEqual([heading.view().open, heading.view().rows.map((r) => r.id)], ["bo", ["cy", "ana", "bo"]]);
  assert.equal(await heading.open("nobody"), false);
  await heading.gone();
  assert.deepEqual(heading.view(), { total: 0, open: "", rows: [] });
});
