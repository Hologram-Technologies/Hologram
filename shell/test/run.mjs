// Which test files `npm test` and `npm run test:browser` run: decided by each file's name, not by a list.
//
//   node test/run.mjs node      every test/*.test.mjs that is not a browser test
//   node test/run.mjs browser   every test/*.browser.test.mjs, and test/browser.test.mjs
//
// Before, package.json held both lists on one line each, and every pull request that added a test changed that line:
// two such pull requests always conflicted, and a test left off the line was never run (tree.test.mjs was not, for
// months). A test file is now run because it is there. One that must not run yet is named in HELD_OUT with the reason,
// and test/run.test.mjs holds that every test file is in exactly one of the three.
//
// Anything after the kind is passed to `node --test` (for example --test-name-pattern). The exit code is its own.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Test files that are there and are not run, each with why. Remove a line when its test is shown to pass. */
export const HELD_OUT = Object.freeze({
  "save-path.browser.test.mjs": "added with the save path (#28) and never in the browser list; not yet shown to pass in three engines",
});

/** How long one Node test, or one Node test file, may run when it sets no timeout of its own: ten minutes. */
export const TEST_TIMEOUT_MS = 10 * 60 * 1000;

const isBrowser = (name) => name.endsWith(".browser.test.mjs") || name === "browser.test.mjs";

/** The test files of `dir` (shell/test/), sorted: { node, browser, heldOut }, each a list of file names. */
export function testFiles(dir = fileURLToPath(new URL("./", import.meta.url))) {
  const all = readdirSync(dir).filter((name) => name.endsWith(".test.mjs")).sort();
  const run = all.filter((name) => !(name in HELD_OUT));
  return { node: run.filter((name) => !isBrowser(name)), browser: run.filter(isBrowser), heldOut: all.filter((name) => name in HELD_OUT) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [kind, ...rest] = process.argv.slice(2);
  const files = testFiles()[kind];
  if (kind !== "node" && kind !== "browser") { console.error("usage: node test/run.mjs node|browser [arguments for node --test]"); process.exit(64); }
  // A Node test that sets no timeout of its own is stopped after TEST_TIMEOUT_MS, so a hang is a named failure in
  // minutes, not a job cut off hours later with the last line printed as the only clue. node --test holds each file to
  // it too, and a browser file runs far longer than any one test in it, so the browser kind is left to its job's limit.
  // One given after the kind wins.
  const timeout = kind === "node" && !rest.some((arg) => arg.startsWith("--test-timeout")) ? [`--test-timeout=${TEST_TIMEOUT_MS}`] : [];
  const ran = spawnSync(process.execPath, ["--test", ...timeout, ...rest, ...files.map((name) => `test/${name}`)], { stdio: "inherit", cwd: fileURLToPath(new URL("../", import.meta.url)) });
  process.exit(ran.status ?? 1);
}
