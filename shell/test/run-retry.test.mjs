// The browser kind's one retry (test/run.mjs): which tests a run reported failed, read from node --test's TAP. A test
// to do or skipped is no failure; a nested test is its parent's; a whole file that failed is named by its path.
import assert from "node:assert/strict";
import test from "node:test";
import { failedTests } from "./run.mjs";

test("the top-level failures of a run, by name; a file that failed whole, by its path", () => {
  const tap = [
    "ok 1 - firefox: a test that passed",
    "not ok 2 - webkit: opens every one of the 27 registered apps as the registry says",
    "not ok 3 - webkit: a test still to do # TODO not yet",
    "not ok 4 - webkit: one skipped # SKIP no JSPI",
    "  not ok 1 - a nested test, its parent's",
    "not ok 5 - test\\\\compat.test.mjs",
    "not ok 6 - test/csp.browser.test.mjs",
  ].join("\n");
  assert.deepEqual(failedTests(tap), [
    { name: "webkit: opens every one of the 27 registered apps as the registry says", stem: "opens every one of the 27 registered apps as the registry sa", file: null },
    { name: "test\\\\compat.test.mjs", stem: "test\\\\compat.test.mjs", file: "test/compat.test.mjs" },
    { name: "test/csp.browser.test.mjs", stem: "test/csp.browser.test.mjs", file: "test/csp.browser.test.mjs" },
  ]);
  assert.deepEqual(failedTests("ok 1 - all good\r\nok 2 - still good\r\n"), []);
});
