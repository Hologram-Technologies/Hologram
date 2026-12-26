// `test` for the browser test files: node:test's, with a default limit for a test that sets none of its own.
//
// The browser kind runs with no --test-timeout (run.mjs), because node --test holds each whole file to it too, and a
// browser file runs far longer than any one test in it. So a browser test that hung used to run on, silent, until
// its job's step limit cut the whole run off with the last passing test as the only clue (webkit, 2026-12-13: "a
// site that carries only the files library.json lists…" passed, then 26 silent minutes). Held here, per test, a hang
// is a failure that names its test within TEST_TIMEOUT_MS, and runWithRetry runs it once more by name. A test that
// sets its own timeout keeps it. The slowest passing test with none of its own took 5.2 minutes (December 2026).
//
// A timed-out test's body goes on waiting for its page, so its `finally` never closes its browser, the file's process
// never ends, and neither the rest of the file nor the run by name happens (webkit, 2026-12-15: the Terminal's test
// timed out at 600 s, then 17 silent minutes to the step's limit). So the browsers a test launched are closed here
// when it times out: what its body waits for is refused, and the file goes on to its next test.
import { AsyncLocalStorage } from "node:async_hooks";
import { execSync } from "node:child_process";
import { freemem } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import nodeTest from "node:test";
import { TEST_TIMEOUT_MS } from "./run.mjs";

// An error that belongs to no running test fails the whole file, and node:test says only its message, not where it came
// from (firefox, 2026-12-25, twice: "Cannot read properties of undefined (reading 'childFrames')"). So its stack is
// printed here first. Only printed: node:test's own listener still fails the file, and where that one is not there,
// the error is thrown on, as it would be with no listener at all.
const printed = (error) => console.log(`error outside a test's own wait: ${String(error?.stack ?? error)}`);
process.on("uncaughtExceptionMonitor", printed);
process.prependListener("unhandledRejection", (error) => {
  if (process.listenerCount("unhandledRejection") === 1) throw error; // the monitor above prints it
  printed(error);
});

/** A test's options with `timeout` TEST_TIMEOUT_MS when it gives none of its own. */
export const withLimit = (options = {}) => ({ ...options, timeout: options.timeout ?? TEST_TIMEOUT_MS });

const running = new AsyncLocalStorage();
const close = (browser) => Promise.resolve(browser.close()).catch(() => { /* already closed */ });

// Three tests lost their WebKit page to "closed" (2026-12-25), which Playwright also says of a page that crashed. So a
// page that crashes, and a browser that goes away before it is closed here, are printed with the test they belong to.
// Only printed: nothing here throws, and no test's result, limit or closing changes. browser.newPage makes its context
// by newContext, and a context tells of every page in it, a page's own popups too.
const printEnds = (browser, kind, test) => {
  const since = Date.now();
  let closed = false;
  const ended = (how) => { if (!closed) try { console.log(`# ${kind}: ${how} ${Date.now() - since} ms after its browser started, ${Math.round(freemem() / 1e6)} MB free, in "${test}"`); } catch { /* only a print */ } };
  const { close, newContext } = browser;
  browser.close = (...args) => { closed = true; return close.apply(browser, args); };
  browser.on?.("disconnected", () => ended("the browser went away"));
  browser.newContext = async (...args) => {
    const context = await newContext.apply(browser, args);
    context.on("page", (page) => page.on("crash", () => ended("a page crashed")));
    return context;
  };
};

/** Playwright's browser types, each launch noted with the test that asked for it. The files import the same module. */
let noted = null;
const noteLaunches = () => noted ??= (async () => {
  let playwright;
  try { playwright = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs")).href); }
  catch { return; } // no Playwright here: the test says so itself
  for (const type of [playwright.chromium, playwright.firefox, playwright.webkit]) {
    if (!type) continue;
    const launch = type.launch.bind(type);
    type.launch = async (...args) => {
      const browser = await launch(...args), own = running.getStore();
      printEnds(browser, type.name?.(), own?.name);
      if (own) { own.browsers.push(browser); if (own.over) close(browser); }
      return browser;
    };
  }
})();

/** A test's body, its browsers closed when the test is cut off. */
const closing = (fn) => async (t) => {
  await noteLaunches();
  const own = { name: t.name, browsers: [], over: false };
  t.signal.addEventListener("abort", () => { own.over = true; own.browsers.forEach(close); }, { once: true });
  return running.run(own, () => fn(t));
};

/** node:test's `test`, held to withLimit's timeout. */
export default function test(name, options, fn) {
  if (typeof options === "function") [options, fn] = [{}, options];
  return nodeTest(name, withLimit(options), fn && closing(fn));
}

test.after = nodeTest.after;
test.before = nodeTest.before;
test.beforeEach = nodeTest.beforeEach;
test.afterEach = nodeTest.afterEach;
test.skip = (name, options, fn) => nodeTest.skip(name, options, fn);
test.todo = (name, options, fn) => nodeTest.todo(name, options, fn);
