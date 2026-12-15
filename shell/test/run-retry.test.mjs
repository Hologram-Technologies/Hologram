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

// The retry itself, run for real over a folder made here: a test that fails its first run and passes its second is a
// pass (and named as flaky); one that fails both times fails the run; and only the failed test is run again. This is
// the path a green run never takes, so nothing else exercises it.
test("a flaky test passes on its one retry; a broken one fails twice; only what failed runs again", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join, sep } = await import("node:path");
  const { runWithRetry } = await import("./run.mjs");
  const dir = mkdtempSync(join(tmpdir(), "run-retry-"));
  try {
    mkdirSync(join(dir, "test"));
    const mark = join(dir, "ran-once").split(sep).join("/"), count = join(dir, "count").split(sep).join("/");
    writeFileSync(join(dir, "test", "flaky.test.mjs"), `import test from "node:test"; import assert from "node:assert"; import fs from "node:fs";
test("webkit: flaky (it fails once) [a|b]", () => { const first = !fs.existsSync("${mark}"); fs.writeFileSync("${mark}", "x"); assert.equal(first, false); });
test("webkit: steady", () => { fs.appendFileSync("${count}", "s"); });\n`);
    writeFileSync(join(dir, "test", "other.test.mjs"), `import test from "node:test"; import fs from "node:fs";\ntest("webkit: elsewhere", () => { fs.appendFileSync("${count}", "o"); });\n`);
    const quiet = console.log; const said = []; console.log = (line) => said.push(String(line));
    let status;
    const note = join(dir, "flaky-note"); process.env.FLAKY_FILE = note;
    try { status = await runWithRetry(["--test"], ["flaky.test.mjs", "other.test.mjs"], dir + sep); } finally { console.log = quiet; delete process.env.FLAKY_FILE; }
    assert.equal(status, 0, "failed once, passed when run again");
    assert.ok(said.some((line) => line.includes("flaky test") && line.includes("webkit: flaky")), "named as flaky");
    assert.equal(readFileSync(note, "utf8"), "webkit: flaky (it fails once) [a|b]\n", "and noted, so that no pass of this run is kept");
    // The two files run beside each other, so which wrote first is no part of it: each wrote once.
    assert.equal([...readFileSync(count, "utf8")].sort().join(""), "os", "the steady test and the other file ran once, not again");

    writeFileSync(join(dir, "test", "broken.test.mjs"), `import test from "node:test"; import assert from "node:assert";\ntest("webkit: broken", () => { assert.equal(1, 2); });\n`);
    console.log = () => {};
    try { status = await runWithRetry(["--test"], ["broken.test.mjs"], dir + sep); } finally { console.log = quiet; }
    assert.notEqual(status, 0, "failed twice: the run fails");
    assert.ok(existsSync(mark));

    // A name built from a value is in no file as text (found by the session that stress-tested the IDE, on a flaky
    // "opens every one of the ${n} registered apps"). The retry must still run from the test files, and never from
    // no file: node --test given none would run everything under test/, this helper that throws among them.
    const once = join(dir, "built-once").split(sep).join("/");
    writeFileSync(join(dir, "test", "helper.mjs"), `throw new Error("a helper under test/ was run as a test");\n`);
    writeFileSync(join(dir, "test", "built.test.mjs"), `import test from "node:test"; import assert from "node:assert"; import fs from "node:fs";
const n = 27;
test(\`webkit: opens all \${n} apps\`, () => { const first = !fs.existsSync("${once}"); fs.writeFileSync("${once}", "x"); assert.equal(first, false); });\n`);
    console.log = () => {};
    try { status = await runWithRetry(["--test"], ["built.test.mjs"], dir + sep); } finally { console.log = quiet; }
    assert.equal(status, 0, "a test whose name is built from a value is found and passes on its retry");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
