// V8's stack trace API, for engines that lack it (SpiderMonkey, JavaScriptCore): `Error.captureStackTrace(object, fn)`
// and `Error.prepareStackTrace(error, callSites)` with CallSite objects, read from the engine's own stack text
// ("name@file:line:column" in both). Packages read their callers this way: depd (under express, body-parser and
// http-errors) calls getFileName() on each CallSite, and fails with a TypeError without it. In V8 nothing is changed.

const FRAME = /^(.*?)@(.*?)(?::(\d+))?(?::(\d+))?$/;

/** Parses one engine's stack text into frames: { name, file, line, column }. */
export function parseStack(text) {
  const frames = [];
  for (const raw of String(text ?? "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const m = FRAME.exec(line);
    if (!m) continue;
    // SpiderMonkey marks async frames "async*" and nested functions "outer/<"; JavaScriptCore names top-level code.
    let name = m[1].replace(/^async\*/, "").replace(/(?:\/?<)+$/, "");
    if (name === "global code" || name === "module code" || name === "eval code") name = "";
    frames.push({ name: name || null, file: m[2] || null, line: m[3] ? Number(m[3]) : null, column: m[4] ? Number(m[4]) : null });
  }
  return frames;
}

/** A V8 CallSite over one parsed frame. */
export function callSite(frame) {
  const dot = frame.name ? frame.name.lastIndexOf(".") : -1;
  return {
    getThis: () => undefined,
    getTypeName: () => (dot > 0 ? frame.name.slice(0, dot) : null),
    getFunction: () => undefined,
    getFunctionName: () => frame.name,
    getMethodName: () => (dot > 0 ? frame.name.slice(dot + 1) : null),
    getFileName: () => frame.file,
    getLineNumber: () => frame.line,
    getColumnNumber: () => frame.column,
    getEvalOrigin: () => undefined,
    getScriptNameOrSourceURL: () => frame.file,
    isToplevel: () => !frame.name,
    isEval: () => false,
    isNative: () => false,
    isConstructor: () => false,
    isAsync: () => false,
    isPromiseAll: () => false,
    getPromiseIndex: () => null,
    toString: () => {
      const at = `${frame.file ?? "<anonymous>"}${frame.line != null ? `:${frame.line}` : ""}${frame.column != null ? `:${frame.column}` : ""}`;
      return frame.name ? `${frame.name} (${at})` : at;
    },
  };
}

/** True when this engine's Error already answers prepareStackTrace with CallSites (V8). */
export function hasV8StackApi(E = globalThis.Error) {
  const before = E.prepareStackTrace;
  try {
    E.prepareStackTrace = (_e, sites) => sites;
    const stack = new E().stack;
    return Array.isArray(stack) && typeof stack[0]?.getFileName === "function";
  } catch { return false; } finally { E.prepareStackTrace = before; }
}

/**
 * Installs captureStackTrace and stackTraceLimit on `E` where the engine lacks V8's API; `stackOf()` gives the stack
 * text at the call (the engine's own `new Error().stack` by default). Gives true when it installed them.
 */
export function installStackTraceApi(E = globalThis.Error, { force = false, stackOf = () => new E().stack } = {}) {
  if (!force && hasV8StackApi(E)) return false;
  if (typeof E.stackTraceLimit !== "number") E.stackTraceLimit = 10;
  const header = (object) => {
    const name = object?.name ?? "Error";
    const message = object?.message ?? "";
    return message ? `${name}: ${message}` : String(name);
  };
  const captureStackTrace = function captureStackTrace(object, fn) {
    if (object === null || (typeof object !== "object" && typeof object !== "function")) throw new TypeError("Invalid argument");
    // Frames to this function's own are dropped, as V8 drops it. With `fn`, frames up to and including fn's go too.
    let frames = parseStack(stackOf());
    const own = frames.findIndex((f) => f.name === "captureStackTrace");
    if (own >= 0) frames = frames.slice(own + 1);
    if (typeof fn === "function" && fn.name) {
      const at = frames.findIndex((f) => f.name === fn.name || f.name?.endsWith(`.${fn.name}`) || f.name?.endsWith(`/${fn.name}`));
      if (at >= 0) frames = frames.slice(at + 1);
    }
    const limit = Number.isFinite(E.stackTraceLimit) ? Math.max(0, E.stackTraceLimit) : frames.length;
    const sites = frames.slice(0, limit).map(callSite);
    const stack = typeof E.prepareStackTrace === "function"
      ? E.prepareStackTrace(object, sites)
      : [header(object), ...sites.map((s) => `    at ${s}`)].join("\n");
    Object.defineProperty(object, "stack", { value: stack, writable: true, configurable: true, enumerable: false });
  };
  Object.defineProperty(E, "captureStackTrace", { value: captureStackTrace, writable: true, configurable: true, enumerable: false });
  return true;
}
