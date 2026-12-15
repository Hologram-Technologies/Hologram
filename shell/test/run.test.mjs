// Which test files are run is decided by their names (test/run.mjs): held here. Every test file is in exactly one of
// the Node tests, the browser tests, or the few held out by name with a reason; package.json's scripts call the
// runner and hold no list; and the files run today are the ones the old lists named, with the one they forgot.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { HELD_OUT, TEST_TIMEOUT_MS, partOf, testFiles } from "./run.mjs";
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
  // The workflow's three WebKit parts are these three, and nothing else splits.
  const workflow = readFileSync(new URL("../../.github/workflows/shell-test.yml", import.meta.url), "utf8");
  assert.deepEqual([...workflow.matchAll(/of: "(\d\/\d)"/g)].map((m) => m[1]), ["1/3", "2/3", "3/3"]);
});

// A budget held out is one named step of one engine, with its reason, and the budget's own number is left as it was.
test("the one self-edit budget not held is WebKit's check, with its reason, and the budget itself is unchanged", () => {
  const source = readFileSync(new URL("./self-edit.browser.test.mjs", import.meta.url), "utf8");
  const table = source.slice(source.indexOf("export const BUDGET_HELD_OUT"), source.indexOf("/** Cursor-like goals"));
  assert.deepEqual([...table.matchAll(/^  (\w+): Object\.freeze\(\{ (\w+): "([^"]{40,})"/gm)].map((m) => `${m[1]}.${m[2]}`), ["webkit.check"]);
  assert.match(source, /webkit: \{ open: 12000, patch: 3000, check: 20000, keep: 6000 \}/);
});
