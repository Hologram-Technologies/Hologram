// Which test files are run is decided by their names (test/run.mjs): held here. Every test file is in exactly one of
// the Node tests, the browser tests, or the few held out by name with a reason; package.json's scripts call the
// runner and hold no list; and the files run today are the ones the old lists named, with the one they forgot.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { HELD_OUT, testFiles } from "./run.mjs";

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
