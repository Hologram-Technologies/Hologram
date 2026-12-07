// freshness.mjs: the freshness rule, following the one VerdantUI publishes, and what a part may say of itself.
import assert from "node:assert/strict";
import test from "node:test";
import { HOLD_MAXIMUM, freshness, freshnessState, holdAfter, spanOf, standing } from "../freshness.mjs";

test("freshness falls with age, reads 512 at the source's span, and never reaches zero", () => {
  assert.deepEqual([0, 30, 60, 120, 180, 6000].map((age) => freshness(age, 60)), [1024, 768, 512, 288, 64, 64]);
  for (let age = 0; age < 400; age += 7) assert.ok(freshness(age, 60) >= freshness(age + 7, 60), `not rising at ${age}`);
  assert.deepEqual([freshness(1, 0), freshness(-1, 60), freshness(NaN, 60)], [0, 0, 0]);
  assert.deepEqual([1024, 768, 767, 512, 511, 64].map(freshnessState), ["fresh", "fresh", "current", "current", "stale", "stale"]);
  assert.deepEqual([spanOf({ live: true }), spanOf({}), spanOf(null)], [60000, 86400000, 86400000]);
});

test("a part says how its last asking ended and how old what it shows is; an unanswered source is never current", () => {
  const live = { live: true }, t = 1_000_000;
  assert.deepEqual(standing(null, t), { state: "unknown", text: "" });
  assert.deepEqual(standing({ answered: null }, t), { state: "unknown", text: "" });
  assert.equal(standing({ first: t - 10000, answered: t - 10000, changed: t - 10000, failed: null }, t, live).text, "Answered just now");
  assert.equal(standing({ first: t - 200000, answered: t - 10000, changed: t - 10000, failed: null }, t, live).text, "New just now");
  assert.equal(standing({ first: t - 400000, answered: t - 120000, changed: t - 300000, failed: null }, t, live).text, "Checked 2 min ago, unchanged");
  const lost = standing({ first: t - 900000, answered: t - 600000, changed: t - 600000, failed: t - 60000 }, t, live);
  assert.deepEqual([lost.state, lost.text], ["unknown", "Not reached 1 min ago; showing what answered 10 min ago"]);
  // An asking that failed before the answer shown says nothing against it.
  assert.equal(standing({ first: t - 900000, answered: t - 20000, changed: t - 20000, failed: t - 60000 }, t, live).state, "fresh");
  assert.equal(standing({ first: t - 7200000, answered: t - 7200000, changed: null, failed: null }, t, {}).text, "Answered 2 h ago");
  assert.equal(standing({ first: t - 7200000, answered: t - 7200000, changed: null, failed: null }, t, live).state, "stale");
});

test("a source that did not answer is left alone longer each time, never over a quarter of an hour, and says when it is asked again", () => {
  const mid = () => 0.5;
  assert.deepEqual([0, 1, 2, 3, 4, 5, 40].map((n) => holdAfter(n, 60000, mid)), [0, 60000, 120000, 240000, 480000, HOLD_MAXIMUM, HOLD_MAXIMUM]);
  assert.deepEqual([holdAfter(1, 60000, () => 0), holdAfter(1, 60000, () => 1), holdAfter(-1), holdAfter(2, 0)], [45000, 75000, 0, 0]);
  const t = 1_000_000, seen = { first: t - 900000, answered: t - 600000, changed: t - 600000, failed: t - 60000 };
  assert.equal(standing({ ...seen, due: t + 240000 }, t, { live: true }).text, "Not reached 1 min ago; showing what answered 10 min ago; asking again in 4 min");
  assert.equal(standing({ ...seen, due: t + 30000 }, t, { live: true }).text, "Not reached 1 min ago; showing what answered 10 min ago");
});
