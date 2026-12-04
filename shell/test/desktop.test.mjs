// The homepage's top bar (desktop.mjs): what its calendar and application search compute.
import assert from "node:assert/strict";
import test from "node:test";
import { matches, monthGrid } from "../desktop.mjs";

test("a month is six weeks from Monday, with the neighbouring months' days marked", () => {
  const december = monthGrid(2026, 11);
  assert.equal(december.length, 42);
  assert.equal(december[0].date.getDay(), 1, "starts on a Monday");
  // 1 December 2026 is a Tuesday, so one day of November leads.
  assert.deepEqual([december[0].date.getDate(), december[0].other], [30, true]);
  assert.deepEqual([december[1].date.getDate(), december[1].other], [1, false]);
  assert.equal(december.filter((d) => !d.other).length, 31);
  // A month that starts on Monday has no leading days.
  assert.equal(monthGrid(2026, 5)[0].date.getDate(), 1);
});

test("the application search keeps an entry when every word of the query is in it", () => {
  const editor = "Code Editor Models, files and diffs editor code ide project files";
  assert.ok(matches(editor, "edit"));
  assert.ok(matches(editor, "code  FILES"));
  assert.ok(matches(editor, ""));
  assert.ok(!matches(editor, "terminal"));
  assert.ok(!matches(editor, "code terminal"));
});
