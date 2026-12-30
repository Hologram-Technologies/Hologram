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
// Anything after the kind is passed to `node --test` (for example --test-name-pattern). The exit code is its own; a
// browser test that fails is run once more by its name, and fails the run only if it fails again.
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Test files that are there and are not run, each with why. Remove a line when its test is shown to pass. */
export const HELD_OUT = Object.freeze({
  "save-path.browser.test.mjs": "added with the save path (#28) and never in the browser list; not yet shown to pass in three engines",
});

/** How long one Node test, or one Node test file, may run when it sets no timeout of its own: ten minutes. */
export const TEST_TIMEOUT_MS = 10 * 60 * 1000;

const isBrowser = (name) => name.endsWith(".browser.test.mjs") || name === "browser.test.mjs";

/** The test files of `dir` (hosts/web/test/), sorted: { node, browser, heldOut }, each a list of file names. */
export function testFiles(dir = fileURLToPath(new URL("./", import.meta.url))) {
  const all = readdirSync(dir).filter((name) => name.endsWith(".test.mjs")).sort();
  const run = all.filter((name) => !(name in HELD_OUT));
  return { node: run.filter((name) => !isBrowser(name)), browser: run.filter(isBrowser), heldOut: all.filter((name) => name in HELD_OUT) };
}

/**
 * The files of part `k/n` of `files`: every n-th, from the k-th. The n parts hold every file exactly once, so a job
 * split into parts (TEST_PART, one runner each) runs each test once. The files are picked here, not by node's own
 * --test-shard: the run-once-more step gives node only the files that hold a failed test, and a shard of that short
 * list can be empty, which would pass a failed test without running it.
 */
export function partOf(files, part = "1/1") {
  const [k, n] = String(part).split("/").map(Number);
  if (!(Number.isInteger(k) && Number.isInteger(n) && k >= 1 && k <= n)) throw new Error(`${part} is no part: give k/n with k from 1 to n`);
  const mine = files.filter((_, i) => i % n === k - 1);
  if (mine.length === 0) throw new Error(`part ${part} of ${files.length} files holds none`);
  return mine;
}

/**
 * The one file `only` of `files` (TEST_ONLY): a job that runs a few tests of one file by name, so the other files are not
 * opened to find none of theirs asked for. A name that is no file of the kind is refused, never an empty run.
 */
export function onlyOf(files, only) {
  if (!only) return files;
  if (!files.includes(only)) throw new Error(`TEST_ONLY=${only} is none of the ${files.length} files`);
  return [only];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [kind, ...rest] = process.argv.slice(2);
  if (+process.versions.node.split(".")[0] < 22) { console.error(`Node.js 22 or later is needed to run these tests; this is Node.js ${process.versions.node}.`); process.exit(1); }
  if (kind !== "node" && kind !== "browser") { console.error("usage: node test/run.mjs node|browser [arguments for node --test]"); process.exit(64); }
  const files = onlyOf(partOf(testFiles()[kind], process.env.TEST_PART || "1/1"), process.env.TEST_ONLY);
  // A Node test that sets no timeout of its own is stopped after TEST_TIMEOUT_MS, so a hang is a named failure in
  // minutes, not a job cut off hours later with the last line printed as the only clue. node --test holds each file to
  // it too, and a browser file runs far longer than any one test in it, so the browser kind is left to its job's limit.
  // One given after the kind wins.
  const timeout = kind === "node" && !rest.some((arg) => arg.startsWith("--test-timeout")) ? [`--test-timeout=${TEST_TIMEOUT_MS}`] : [];
  const cwd = fileURLToPath(new URL("../", import.meta.url));
  const args = ["--test", ...timeout, ...rest];
  if (kind === "node") {
    const ran = spawnSync(process.execPath, [...args, ...files.map((name) => `test/${name}`)], { stdio: "inherit", cwd });
    process.exit(ran.status ?? 1);
  }
  process.exit(await runWithRetry(args, files, cwd));
}

/**
 * Runs node --test with `args` over `files` (names under `cwd`test/) and gives its exit status. A test that fails is run
 * once more, by its name, in this same job: a flaky one (a network wait, a busy runner) passes the second time and is
 * reported as flaky, where it once cost a re-run of the whole job; a broken one fails twice and fails the run. Only
 * the tests that failed are run again, from the files that hold them.
 */
export async function runWithRetry(args, files, cwd) {
  const first = await tee([...args, ...files.map((name) => `test/${name}`)], cwd);
  const failed = failedTests(first.output);
  if (first.status === 0 || failed.length === 0) return first.status;
  // The files that hold a failed test, found by its name's text. A name built from a value (`opens every one of the
  // ${n} registered apps`) is in no file as text: then every file is given, and the name pattern picks the test.
  // Never no file at all: node --test given none runs everything under test/, helpers among them.
  const holds = (t, name) => t.file === `test/${name}` || readFileSync(`${cwd}test/${name}`, "utf8").includes(t.stem);
  const held = failed.every((t) => files.some((name) => holds(t, name))) ? files.filter((name) => failed.some((t) => holds(t, name))) : files;
  console.log(`\n# ${failed.length} failed; run once more, by name: ${failed.map((t) => t.name).join(" | ")}`);
  // The names given the first run by (--test-name-pattern) are left out: beside the failed ones they would run every test
  // they name again. A whole file that failed keeps them, or tests never asked for would run.
  const rerun = failed.some((t) => t.file) ? args : args.filter((arg) => !arg.startsWith("--test-name-pattern"));
  const again = await tee([...rerun, ...failed.filter((t) => !t.file).map((t) => `--test-name-pattern=^${escapeRegExp(t.name)}$`), ...held.map((name) => `test/${name}`)], cwd);
  if (again.status === 0) for (const t of failed) console.log(`::warning title=flaky test::${t.name} failed, then passed when run again`);
  // A pass that took two tries is no pass to keep (shell-test.yml, qualification): the job says so in FLAKY_FILE.
  if (again.status === 0 && process.env.FLAKY_FILE) appendFileSync(process.env.FLAKY_FILE, failed.map((t) => `${t.name}\n`).join(""));
  return again.status;
}

/**
 * The top-level tests a node --test run reported failed, from its TAP output: { name, stem, file }. `stem` is the
 * name without the engine it was run in ("firefox: "), as its file spells it; `file` is set when a whole file failed
 * to run. Tests marked to do or skipped are not failures.
 */
export function failedTests(output) {
  const out = [];
  for (const line of String(output).split(/\r?\n/)) {
    const m = /^not ok \d+ - (.+?)(?: # (TODO|SKIP)\b.*)?$/.exec(line);
    if (!m || m[2]) continue;
    const name = m[1];
    // A whole file that failed is named by its path, its separator escaped in TAP ("test\\compat.test.mjs").
    const file = /^test(?:\\{1,2}|\/)[\w.-]+\.mjs$/.test(name) ? name.replace(/\\+/g, "/") : null;
    out.push({ name, stem: name.replace(/^[a-z]+: /, "").slice(0, 60), file });
  }
  return out;
}

// A function declaration, so the code above may call it: a const here is not yet set when the run starts.
function escapeRegExp(text) { return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

/**
 * Runs node with `args` in `cwd`, its output shown as it comes and kept: { status, output }. The run reports in TAP
 * whatever it is started from (a terminal would get the spec reporter, and a run started inside another test run a
 * private one), since the failures are read from TAP.
 */
function tee(args, cwd) {
  return new Promise((done) => {
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const reporter = args.some((arg) => arg.startsWith("--test-reporter")) ? [] : ["--test-reporter=tap"];
    const child = spawn(process.execPath, [...reporter, ...args], { cwd, env, stdio: ["inherit", "pipe", "inherit"] });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk; process.stdout.write(chunk); });
    child.on("close", (status) => done({ status: status ?? 1, output }));
  });
}
