// V8's stack trace API where the engine lacks it (node/stack-trace.mjs): stack text as SpiderMonkey and
// JavaScriptCore write it, read into CallSites, and depd's own use of the API (getStack, then getFileName on a caller)
// answered as in V8. Node is V8, so the API is installed here by force over a stand-in Error and a given stack text.
import assert from "node:assert/strict";
import test from "node:test";
import { callSite, hasV8StackApi, installStackTraceApi, parseStack } from "../node/stack-trace.mjs";

// As Firefox writes it, inside the tab's runtime (express requiring depd).
const FIREFOX = [
  "captureStackTrace@http://127.0.0.1:5000/node-worker.bundle.mjs:120:20",
  "getStack@/home/project/node_modules/depd/index.js:382:9",
  "depd@/home/project/node_modules/depd/index.js:111:30",
  "anonymous@/home/project/node_modules/http-errors/index.js:17:32",
  "async*runNode/</<@http://127.0.0.1:5000/node-worker.bundle.mjs:7186:13",
  "@http://127.0.0.1:5000/node-worker.bundle.mjs:7416:6",
  "",
].join("\n");
// As WebKit writes it.
const WEBKIT = [
  "captureStackTrace@http://127.0.0.1:5000/node-worker.bundle.mjs:120:20",
  "getStack@/home/project/node_modules/depd/index.js:382:9",
  "depd@/home/project/node_modules/depd/index.js:111:30",
  "global code@/home/project/index.js:1:8",
  "module code@http://127.0.0.1:5000/x.mjs",
].join("\n");

test("stack text from SpiderMonkey and JavaScriptCore is read into frames", () => {
  const ff = parseStack(FIREFOX);
  assert.equal(ff.length, 6);
  assert.deepEqual(ff[2], { name: "depd", file: "/model/foundation/home/project/node_modules/depd/index.js", line: 111, column: 30 });
  assert.equal(ff[4].name, "runNode", "async* and /< marks dropped");
  assert.equal(ff[5].name, null, "an unnamed frame has no name");
  const wk = parseStack(WEBKIT);
  assert.equal(wk[3].name, null, "global code is top level");
  assert.equal(wk[3].file, "/model/foundation/home/project/index.js");
  assert.deepEqual([wk[4].file, wk[4].line], ["http://127.0.0.1:5000/x.mjs", null]);
});

test("a CallSite answers V8's methods", () => {
  const s = callSite({ name: "Router.handle", file: "/a.js", line: 3, column: 7 });
  assert.equal(s.getFileName(), "/a.js");
  assert.equal(s.getLineNumber(), 3);
  assert.equal(s.getColumnNumber(), 7);
  assert.equal(s.getFunctionName(), "Router.handle");
  assert.equal(s.getTypeName(), "Router");
  assert.equal(s.getMethodName(), "handle");
  assert.equal(s.isEval(), false);
  assert.equal(s.toString(), "Router.handle (/a.js:3:7)");
});

for (const [engine, text] of [["Firefox", FIREFOX], ["WebKit", WEBKIT]]) {
  test(`${engine}: depd's getStack and callSiteLocation work over the installed API`, () => {
    class E extends Error {}
    delete E.captureStackTrace; E.prepareStackTrace = undefined; E.stackTraceLimit = undefined;
    assert.equal(installStackTraceApi(E, { force: true, stackOf: () => text }), true);
    // depd 2.0.0's getStack, as written there.
    const limit = E.stackTraceLimit;
    const obj = {};
    const prep = E.prepareStackTrace;
    E.prepareStackTrace = (_obj, stack) => stack;
    E.stackTraceLimit = Math.max(10, limit);
    E.captureStackTrace(obj);
    const stack = obj.stack.slice(1);
    E.prepareStackTrace = prep;
    E.stackTraceLimit = limit;
    // callSiteLocation on the caller.
    const site = stack[0];
    assert.deepEqual([site.getFileName(), site.getLineNumber(), site.getColumnNumber()], ["/model/foundation/home/project/node_modules/depd/index.js", 111, 30]);
    assert.equal(stack[0].getFunctionName(), "depd");
  });
}

test("without prepareStackTrace, captureStackTrace writes V8-shaped text; fn and the limit cut it", () => {
  class E extends Error {}
  installStackTraceApi(E, { force: true, stackOf: () => FIREFOX });
  assert.equal(E.stackTraceLimit, 10);
  const o = { name: "Error", message: "boom" };
  E.captureStackTrace(o);
  assert.equal(o.stack.split("\n")[0], "Error: boom");
  assert.equal(o.stack.split("\n")[1], "    at getStack (/model/foundation/home/project/node_modules/depd/index.js:382:9)");
  assert.equal(Object.keys(o).includes("stack"), false, "not enumerable, as in V8");
  const cut = {};
  E.captureStackTrace(cut, function depd() {});
  assert.match(cut.stack.split("\n")[1], /at anonymous \(\/home\/project\/node_modules\/http-errors/);
  E.stackTraceLimit = 1;
  const one = {};
  E.captureStackTrace(one);
  assert.equal(one.stack.split("\n").length, 2);
  assert.throws(() => E.captureStackTrace(1), TypeError);
});

test("in V8 nothing is installed", () => {
  assert.equal(hasV8StackApi(Error), true);
  assert.equal(installStackTraceApi(Error), false);
});
