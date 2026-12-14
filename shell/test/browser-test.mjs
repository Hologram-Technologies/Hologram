// `test` for the browser test files: node:test's, with a default limit for a test that sets none of its own.
//
// The browser kind runs with no --test-timeout (run.mjs), because node --test holds each whole file to it too, and a
// browser file runs far longer than any one test in it. So a browser test that hung used to run on, silent, until
// its job's step limit cut the whole run off with the last passing test as the only clue (webkit, 2026-12-13: "a
// site that carries only the files library.json lists…" passed, then 26 silent minutes). Held here, per test, a hang
// is a failure that names its test within TEST_TIMEOUT_MS, and runWithRetry runs it once more by name. A test that
// sets its own timeout keeps it. The slowest passing test with none of its own took 5.2 minutes (December 2026).
import nodeTest from "node:test";
import { TEST_TIMEOUT_MS } from "./run.mjs";

/** A test's options with `timeout` TEST_TIMEOUT_MS when it gives none of its own. */
export const withLimit = (options = {}) => ({ ...options, timeout: options.timeout ?? TEST_TIMEOUT_MS });

/** node:test's `test`, held to withLimit's timeout. */
export default function test(name, options, fn) {
  if (typeof options === "function") [options, fn] = [{}, options];
  return nodeTest(name, withLimit(options), fn);
}

test.after = nodeTest.after;
test.before = nodeTest.before;
test.beforeEach = nodeTest.beforeEach;
test.afterEach = nodeTest.afterEach;
test.skip = (name, options, fn) => nodeTest.skip(name, options, fn);
test.todo = (name, options, fn) => nodeTest.todo(name, options, fn);
