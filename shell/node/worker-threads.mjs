// node:worker_threads for the in-tab runtime. A Worker is another Node process of this runtime, in a Web Worker of its
// own, started as a child process is (the page starts it); it is given its workerData, argv and env, and one end of a
// MessageChannel whose other end the Worker object holds, so messages between them go directly, never through the
// page. Ports are Node's (on('message'), once, off, postMessage, close, ref, unref) over the platform's own; a port
// sent in a message (and named in its transfer list) arrives as a port. An uncaught error in a worker is its parent's
// 'error' event, then 'exit' with 1; terminate() ends it (1). A running worker keeps its parent alive unless unref'd;
// a worker listening on its parentPort stays alive. receiveMessageOnPort, which waits, is refused.
const ERROR = "__holospaceWorkerError";
// The last thing a worker sends its parent, on the same port as its messages: every message before it has arrived.
const LAST = "__holospaceWorkerLast";
const notProvided = (what) => Object.assign(new Error(`${what} is not provided here`), { code: "ERR_NOT_PROVIDED" });

// Objects marked by worker_threads.markAsUncloneable, here and inside what is posted.
const uncloneable = new WeakSet();
let anyUncloneable = false;
const markUncloneable = uncloneable.add.bind(uncloneable);
uncloneable.add = (value) => { anyUncloneable = true; return markUncloneable(value); };
function refuseUncloneable(value, seen = new Set()) {
  if (!anyUncloneable || value === null || typeof value !== "object" || seen.has(value)) return;
  if (uncloneable.has(value)) throw new DOMException(`${Object.prototype.toString.call(value)} could not be cloned.`, "DataCloneError");
  seen.add(value);
  if (Array.isArray(value)) for (const v of value) refuseUncloneable(v, seen);
  else if (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) for (const v of Object.values(value)) refuseUncloneable(v, seen);
  else if (value instanceof Map) for (const [k, v] of value) { refuseUncloneable(k, seen); refuseUncloneable(v, seen); }
  else if (value instanceof Set) for (const v of value) refuseUncloneable(v, seen);
}

export function workerThreadsModule({ EventEmitter, spawnChild, keepAlive, process, cwd, worker = null, toPath }) {
  const NativeChannel = globalThis.MessageChannel;
  const wrapped = new WeakMap(); // native port -> Node port
  let held = null; // what keeps this process alive while a port listens

  class MessagePort extends EventEmitter {
    #native; #listening = 0; #release = null; #refd = true;
    constructor(native) {
      super();
      this.#native = native;
      wrapped.set(native, this);
      native.addEventListener("message", (event) => {
        const data = revive(event.data);
        if (data && typeof data === "object" && data[ERROR]) { this.emit("__error", data[ERROR]); return; }
        if (data && typeof data === "object" && data[LAST]) { this.emit("__last"); return; }
        this.emit("message", data);
      });
      native.addEventListener("messageerror", (event) => this.emit("messageerror", event.data));
      native.start?.();
    }
    #closed = false;
    get native() { return this.#native; }
    // Listening for messages keeps the process alive, as Node's ref'd port does.
    on(name, fn) { super.on(name, fn); if (name === "message") this.#listened(1); return this; }
    addListener(name, fn) { return this.on(name, fn); }
    once(name, fn) { const once = (...a) => { this.off(name, once); fn(...a); }; once.listener = fn; return this.on(name, once); }
    off(name, fn) { const before = this.listenerCount(name); super.removeListener(name, fn); if (name === "message" && this.listenerCount(name) < before) this.#listened(-1); return this; }
    removeListener(name, fn) { return this.off(name, fn); }
    removeAllListeners(name) { const n = name === undefined || name === "message" ? this.listenerCount("message") : 0; super.removeAllListeners(name); if (n) this.#listened(-n); return this; }
    #listened(delta) { this.#listening += delta; if (this.#listening > 0 && this.#refd && !this.#release) this.#release = keepAlive(); if ((this.#listening <= 0 || !this.#refd) && this.#release) { this.#release(); this.#release = null; } }
    postMessage(value, transfer = []) { refuseUncloneable(value); const [plain, list] = prepare(value, transfer); this.#native.postMessage(plain, list); }
    start() { this.#native.start?.(); }
    // Closing either end of a channel closes both, as Node's does: neither keeps the process alive after it.
    close() {
      if (this.#closed) return;
      this.#closed = true;
      this.#native.close();
      if (this.#release) { this.#release(); this.#release = null; }
      this.#listening = 0;
      queueMicrotask(() => this.emit("close"));
      this.peer?.close();
    }
    ref() { this.#refd = true; this.#listened(0); return this; }
    unref() { this.#refd = false; this.#listened(0); return this; }
    hasRef() { return this.#refd && this.#listening > 0; }
  }
  class MessageChannel { constructor() { const c = new NativeChannel(); this.port1 = new MessagePort(c.port1); this.port2 = new MessagePort(c.port2); this.port1.peer = this.port2; this.port2.peer = this.port1; } }

  // Node ports in a value and its transfer list, as the platform's own; and back on arrival.
  function prepare(value, transfer) {
    const list = (transfer ?? []).map((t) => (t instanceof MessagePort ? t.native : t));
    const swap = (v, depth) => {
      if (v instanceof MessagePort) return v.native;
      if (depth > 8 || v === null || typeof v !== "object" || ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return v;
      if (Array.isArray(v)) return v.some((x) => x instanceof MessagePort || (x && typeof x === "object")) ? v.map((x) => swap(x, depth + 1)) : v;
      if (Object.getPrototypeOf(v) !== Object.prototype) return v;
      let changed = false; const out = {};
      for (const [k, x] of Object.entries(v)) { out[k] = swap(x, depth + 1); if (out[k] !== x) changed = true; }
      return changed ? out : v;
    };
    return [swap(value, 0), list];
  }
  function revive(v, depth = 0) {
    if (typeof globalThis.MessagePort === "function" && v instanceof globalThis.MessagePort) return wrapped.get(v) ?? new MessagePort(v);
    if (depth > 8 || v === null || typeof v !== "object" || ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return v;
    if (Array.isArray(v)) return v.map((x) => revive(x, depth + 1));
    if (Object.getPrototypeOf(v) !== Object.prototype) return v;
    for (const k of Object.keys(v)) v[k] = revive(v[k], depth + 1);
    return v;
  }

  let threads = 0;
  class Worker extends EventEmitter {
    #port; #child; #release; #exited = false; #exitCode = null; #resolveExit; #online = false; #last = false; #onLast = null;
    constructor(filename, options = {}) {
      super();
      if (!spawnChild) throw notProvided("worker_threads.Worker (this process cannot start others)");
      const eval_ = Boolean(options.eval);
      const target = eval_ ? null : toPath(filename);
      this.threadId = (threads += 1) + (worker?.threadId ?? 0) * 1000;
      this.resourceLimits = { ...(options.resourceLimits ?? {}) };
      const channel = new NativeChannel();
      this.#port = new MessagePort(channel.port1);
      this.#port.on("message", (value) => this.emit("message", value));
      this.#port.on("__last", () => { this.#last = true; this.#onLast?.(); });
      this.#port.on("__error", (error) => this.emit("error", Object.assign(new Error(error.message), { name: error.name, stack: error.stack, code: error.code })));
      // The parent is kept alive by a running worker, not by its own end of the channel.
      this.#port.unref();
      this.#release = keepAlive();
      const exited = new Promise((resolve) => { this.#resolveExit = resolve; });
      this.exited = exited;
      const argv = (options.argv ?? []).map(String);
      const env = options.env && typeof options.env === "object" ? Object.fromEntries(Object.entries(options.env).map(([k, v]) => [k, String(v)])) : { ...process.env };
      this.#child = spawnChild({
        command: "node", args: eval_ ? ["-e", String(filename), ...argv] : [target, ...argv], cwd: cwd(), env,
        worker: { port: channel.port2, workerData: options.workerData ?? null, threadId: this.threadId, ...(options.resourceLimits?.stackSizeMb ? { stackSizeMb: Number(options.resourceLimits.stackSizeMb) } : {}) },
      }, {
        output: (fd, data) => { const out = fd === 2 ? process.stderr : process.stdout; if (!(fd === 2 ? options.stderr : options.stdout)) out.write(typeof data === "string" ? data : data); },
        // A worker that ends by itself sent its last message first: its messages are given before its 'exit', as in
        // Node (they travel on its port, its end on another way, so the end can come first). Not waited for long: a
        // worker that was killed sends none.
        exit: (code) => { if (this.#last) { this.#ended(code); return; } const timer = setTimeout(() => this.#ended(code), 1000); this.#onLast = () => { clearTimeout(timer); this.#ended(code); }; },
        error: (error) => { this.emit("error", error); this.#ended(1); },
      });
      queueMicrotask(() => { if (!this.#exited) { this.#online = true; this.emit("online"); } });
    }
    #ended(code) {
      if (this.#exited) return;
      this.#exited = true;
      this.#exitCode = code;
      this.#release?.(); this.#release = null;
      this.#port.close();
      queueMicrotask(() => { this.emit("exit", code); this.#resolveExit(code); });
    }
    postMessage(value, transfer) { if (!this.#exited) this.#port.postMessage(value, transfer); }
    // As Node: a worker ended before it was online exits with 0; after, with 1.
    terminate() { if (!this.#exited) { this.#child?.kill(); this.#ended(this.#online ? 1 : 0); } return this.exited.then(() => this.#exitCode); }
    ref() { if (!this.#exited && !this.#release) this.#release = keepAlive(); return this; }
    unref() { this.#release?.(); this.#release = null; return this; }
    getHeapSnapshot() { return Promise.reject(notProvided("worker.getHeapSnapshot")); }
  }

  const parentPort = worker ? new MessagePort(worker.port) : null;
  return {
    isMainThread: !worker, parentPort, workerData: worker ? worker.workerData : null, threadId: worker?.threadId ?? 0,
    resourceLimits: {}, SHARE_ENV: Symbol.for("nodejs.worker_threads.SHARE_ENV"),
    Worker, MessageChannel, MessagePort, BroadcastChannel: globalThis.BroadcastChannel,
    receiveMessageOnPort: () => { throw notProvided("worker_threads.receiveMessageOnPort (it waits)"); },
    markAsUntransferable() {}, isMarkedAsUntransferable: () => false,
    // An object marked so is refused by postMessage, as Node's serialiser refuses it (undici marks its web objects).
    markAsUncloneable(value) { if (value !== null && (typeof value === "object" || typeof value === "function")) uncloneable.add(value); },
    moveMessagePortToContext: () => { throw notProvided("worker_threads.moveMessagePortToContext"); },
    getEnvironmentData: () => undefined, setEnvironmentData() {},
    /** For the runtime: an uncaught error of this worker, told to its parent (its 'error' event). */
    /** For the runtime, as this worker ends: its last message to its parent, after all the others. */
    reportEnd() { if (!worker) return; try { worker.port.postMessage({ [LAST]: true }); } catch { /* closed */ } },
    reportError(error) { if (!worker) return false; try { worker.port.postMessage({ [ERROR]: { name: error?.name ?? "Error", message: String(error?.message ?? error), stack: error?.stack, code: error?.code } }); } catch { /* not sendable */ } return true; },
  };
}
