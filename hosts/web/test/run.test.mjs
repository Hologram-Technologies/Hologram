// Which test files are run is decided by their names (test/run.mjs): held here. Every test file is in exactly one of
// the Node tests, the browser tests, or the few held out by name with a reason; package.json's scripts call the
// runner and hold no list; and the files run today are the ones the old lists named, with the one they forgot.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { HELD_OUT, TEST_TIMEOUT_MS, onlyOf, partOf, testFiles } from "./run.mjs";
import { withLimit } from "./browser-test.mjs";

const here = new URL("./", import.meta.url);
const all = readdirSync(here).filter((name) => name.endsWith(".test.mjs")).sort();
const scripts = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).scripts;

test("every test file is run as a Node test or as a browser test, or is held out by name with a reason", () => {
  const { node, browser, heldOut } = testFiles();
  assert.deepEqual([...node, ...browser, ...heldOut].sort(), all, "each file once, none left over");
  assert.equal(new Set([...node, ...browser, ...heldOut]).size, all.length);
  assert.ok(browser.includes("browser.test.mjs") && browser.every((name) => name === "browser.test.mjs" || name.endsWith(".browser.test.mjs")));
  assert.ok(node.every((name) => !name.endsWith(".browser.test.mjs") && name !== "browser.test.mjs"));
  // This file is one of them: a new test file is run because it is there.
  assert.ok(node.includes("run.test.mjs"));
  for (const [name, why] of Object.entries(HELD_OUT)) {
    assert.ok(all.includes(name), `${name} is held out and is not there: remove its line`);
    assert.ok(typeof why === "string" && why.length > 20, `${name} is held out with no reason`);
  }
});

test("package.json's scripts call the runner and name no test file", () => {
  assert.equal(scripts.test, "node test/run.mjs node");
  assert.equal(scripts["test:browser"], "node frame/build.mjs && node bundle.mjs && node self.mjs && node precache.mjs && node test/run.mjs browser");
  for (const [name, line] of Object.entries(scripts)) assert.ok(!/test\/[\w.-]+\.test\.mjs/.test(line), `${name} names a test file`);
});

test("every browser test file takes its test from browser-test.mjs, so a hang fails by name within the limit", () => {
  for (const name of testFiles().browser) {
    const text = readFileSync(new URL(name, here), "utf8");
    assert.ok(text.includes('import test from "./browser-test.mjs";'), `${name} takes test from browser-test.mjs`);
    assert.ok(!/from "node:test"/.test(text), `${name} takes nothing from node:test directly`);
  }
});

test("a browser test with no timeout of its own is held to TEST_TIMEOUT_MS; one with its own keeps it", () => {
  assert.equal(withLimit().timeout, TEST_TIMEOUT_MS);
  assert.deepEqual(withLimit({ skip: "why" }), { skip: "why", timeout: TEST_TIMEOUT_MS });
  assert.equal(withLimit({ timeout: 1_200_000 }).timeout, 1_200_000);
});

// A stand-in for Playwright whose browser, like a real one, holds the process open and leaves its page waiting until
// it is closed. Without the close, the file below never ends and its second test never reports.
test("a timed-out browser test's browser is closed, and the file goes on to its next test and ends", () => {
  const dir = mkdtempSync(join(tmpdir(), "timed-out-"));
  try {
    const stand = join(dir, "playwright.mjs"), file = join(dir, "hung.test.mjs");
    writeFileSync(stand, `const type = { async launch() {
  let refuse; const held = setInterval(() => {}, 1000), page = new Promise((_, no) => { refuse = no; });
  return { wait: () => page, async close() { clearInterval(held); refuse(new Error("closed")); } };
} };
export const chromium = type;`);
    writeFileSync(file, `import test from ${JSON.stringify(new URL("browser-test.mjs", here).href)};
import { chromium } from "./playwright.mjs";
test("hung", { timeout: 300 }, async () => { const b = await chromium.launch(); try { await b.wait(); } finally { await b.close(); } });
test("next", () => {});`);
    const env = { ...process.env, PLAYWRIGHT_MODULE: stand }; delete env.NODE_TEST_CONTEXT;
    const ran = spawnSync(process.execPath, ["--test", "--test-reporter=tap", file], { env, encoding: "utf8", timeout: 20_000 });
    assert.equal(ran.error, undefined, "the run ended by itself");
    assert.match(ran.stdout, /not ok 1 - hung/);
    assert.match(ran.stdout, /testTimeoutFailure/);
    assert.match(ran.stdout, /\nok 2 - next/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// The planted cases: an error nobody waits for that comes after its test has passed, and one with no test at all.
// Each prints where it came from, and each still fails its file.
test("an error that belongs to no test prints its stack, and still fails the file", () => {
  const dir = mkdtempSync(join(tmpdir(), "no-owner-"));
  try {
    const stand = join(dir, "playwright.mjs"), helper = JSON.stringify(new URL("browser-test.mjs", here).href);
    writeFileSync(stand, "export const chromium = undefined;");
    const env = { ...process.env, PLAYWRIGHT_MODULE: stand }; delete env.NODE_TEST_CONTEXT;
    const run = (name, text, args) => {
      const file = join(dir, name);
      writeFileSync(file, text);
      const ran = spawnSync(process.execPath, [...args, file], { env, encoding: "utf8", timeout: 20_000 });
      assert.equal(ran.error, undefined, "the run ended by itself");
      assert.notEqual(ran.status, 0, "the file fails");
      return ran.stdout;
    };
    const late = run("late.test.mjs", `import test from ${helper};
const plantedLate = async () => { throw new TypeError("planted"); };
test("passes", () => { setTimeout(() => { plantedLate(); }, 50); });
test("next", () => new Promise((done) => setTimeout(done, 300)));`, ["--test", "--test-reporter=tap"]);
    assert.match(late, /\nok \d+ - passes/);
    assert.match(late, /\nok \d+ - next/);
    assert.match(late, /error outside a test's own wait: TypeError: planted/);
    assert.match(late, /at plantedLate/, "where it came from");
    const alone = run("alone.mjs", `import ${helper};
const plantedAlone = async () => { throw new TypeError("planted"); };
plantedAlone();
setTimeout(() => console.log("went on"), 300);`, []);
    assert.match(alone, /at plantedAlone/);
    assert.doesNotMatch(alone, /went on/, "with no test's listener it ends the process, as without this print");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// A job split into parts runs every file exactly once: the parts hold all the files, and no file twice.
test("the parts of a split job hold every browser file exactly once, and a part that is none is refused", () => {
  const { browser } = testFiles();
  const parts = ["1/3", "2/3", "3/3"].map((part) => partOf(browser, part));
  assert.deepEqual(parts.flat().sort(), [...browser].sort(), "every file, once");
  assert.equal(new Set(parts.flat()).size, browser.length, "no file in two parts");
  for (const part of parts) assert.ok(part.length > 0);
  assert.deepEqual(partOf(browser), browser, "unsplit, a job runs them all");
  assert.deepEqual(partOf(browser, "1/1"), browser);
  for (const bad of ["0/3", "4/3", "1", "a/b", "2/0", ""]) assert.throws(() => partOf(browser, bad), /is no part/, bad);
  assert.throws(() => partOf(["one.test.mjs"], "2/2"), /holds none/);
  // Each split of the workflows is whole: every part of it is there once, so no file is in a part nobody runs.
  const read = (name) => readFileSync(new URL(`../../../.github/workflows/${name}`, import.meta.url), "utf8");
  const whole = (n) => Array.from({ length: n }, (_, i) => `${i + 1}/${n}`);
  const of = (browser) => [...read("shell-test.yml").matchAll(/- \{ browser: (\w+), part: rest(?:, of: "(\d\/\d)")? \}/g)].filter((m) => m[1] === browser).map((m) => m[2]);
  assert.deepEqual([of("chromium"), of("firefox"), of("webkit")], [[undefined], whole(2), whole(3)]);
  for (const name of ["shell-test.yml", "pages.yml"]) {
    const [, list] = /^ {8}node: \[(.*)\]$/m.exec(read(name));
    assert.deepEqual(JSON.parse(`[${list}]`), whole(4), name);
    assert.match(read(name), /TEST_PART: \$\{\{ matrix\.node \}\}\n +run: npm test\n/, name);
  }
  const { node } = testFiles();
  assert.deepEqual(whole(4).flatMap((part) => partOf(node, part)).sort(), [...node].sort());
});

// A test left out of a browser's `rest` by name is run by the part that names it: the names are the tests' own.
test("each test the workflow gives a part of its own is one test of browser.test.mjs, skipped and run by the same name", () => {
  const workflow = readFileSync(new URL("../../../.github/workflows/shell-test.yml", import.meta.url), "utf8");
  const testsOf = (file) => [...readFileSync(new URL(file, here), "utf8").matchAll(/^ {2}test\(`\$\{name\}: (.+?)`,/gm)].map((m) => m[1]);
  const tests = testsOf("browser.test.mjs");
  assert.ok(tests.length > 30, `${tests.length} tests are read`);
  const named = (key) => new RegExp(`^  ${key}: "(.+)"$`, "m").exec(workflow)[1].split("|");
  // SELF_EDIT: every test of self-edit.browser.test.mjs, which Chromium runs in a part of its own.
  for (const [key, count, file] of [["V64", 1, tests], ["MACHINES", 2, tests], ["SELF_EDIT", 5, testsOf("self-edit.browser.test.mjs")]]) {
    assert.equal(named(key).length, count, key);
    for (const name of named(key)) assert.equal(file.filter((t) => new RegExp(name).test(t)).length, 1, name);
    assert.ok(workflow.includes(`--test-skip-pattern=\${${key}}`) && workflow.includes(`--test-name-pattern=\${${key}}`), key);
  }
  // Each browser with a machines part leaves the machines out of its rest; WebKit, with none, runs them in its rest.
  assert.deepEqual([...workflow.matchAll(/browser: (\w+), part: machines/g)].map((m) => m[1]), ["chromium", "firefox"]);
  assert.match(workflow, /matrix\.browser != 'webkit' && '"--test-skip-pattern=\$\{MACHINES\}"'/);
  // Only Chromium has a self-edit part, every one of its five tests is named, and only Chromium's rest leaves them out.
  assert.equal(testsOf("self-edit.browser.test.mjs").length, named("SELF_EDIT").length, "each self-edit test is named");
  assert.deepEqual([...workflow.matchAll(/browser: (\w+), part: self-edit/g)].map((m) => m[1]), ["chromium"]);
  assert.match(workflow, /matrix\.browser == 'chromium' && '"--test-skip-pattern=\$\{SELF_EDIT\}"'/);
});

test("a job asked for one file runs that file, and a name that is no file of it is refused", () => {
  const { browser } = testFiles();
  assert.deepEqual(onlyOf(browser, "browser.test.mjs"), ["browser.test.mjs"]);
  assert.deepEqual(onlyOf(browser, undefined), browser);
  assert.throws(() => onlyOf(browser, "gone.browser.test.mjs"), /is none of the/);
});

// pages.yml signs what it builds, so off a pull request its build waits for the Node tests or their kept pass.
test("pages builds to sign only after the Node tests passed here or are known to have passed", () => {
  const pages = readFileSync(new URL("../../../.github/workflows/pages.yml", import.meta.url), "utf8");
  // A release runs them itself: no kept result is asked for when this run publishes.
  assert.match(pages, /id: tested\r?\n +if: github\.event_name == 'push' && steps\.g\.outputs\.deploy != 'true'\r?\n/);
  const build = pages.slice(pages.indexOf("\n  build:\n"));
  assert.match(build, /^\n {2}build:\n {4}needs: \[plan, release, tests\]\n/);
  assert.ok(build.includes("(github.event_name != 'pull_request' && (needs.tests.result == 'success' || needs.release.outputs.tests == 'false'))"));
});

// A budget held out is one named step of one engine, with its reason, and the budget's own number is left as it was.
test("the one self-edit budget not held is WebKit's check, with its reason, and the budget itself is unchanged", () => {
  const source = readFileSync(new URL("./self-edit.browser.test.mjs", import.meta.url), "utf8");
  const table = source.slice(source.indexOf("export const BUDGET_HELD_OUT"), source.indexOf("/** Cursor-like goals"));
  assert.deepEqual([...table.matchAll(/^  (\w+): Object\.freeze\(\{ (\w+): "([^"]{40,})"/gm)].map((m) => `${m[1]}.${m[2]}`), ["webkit.check"]);
  assert.match(source, /webkit: \{ open: 12000, patch: 3000, check: 20000, keep: 6000 \}/);
});
