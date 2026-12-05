// The lock screen's clock (lockscreen.mjs): the time and the date, as a computer's lock screen shows them.
import assert from "node:assert/strict";
import test from "node:test";
import { clockText } from "../lockscreen.mjs";

test("the lock screen shows the time in hours and minutes, and the weekday, day and month", () => {
  const { time, date } = clockText(new Date(2026, 11, 4, 21, 57), "en-GB");
  assert.equal(time, "21:57");
  assert.match(date, /Friday/);
  assert.match(date, /4/);
  assert.match(date, /December/);
});
