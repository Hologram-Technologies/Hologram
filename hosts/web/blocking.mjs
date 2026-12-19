// A synchronous call from a worker to the page: the worker waits, the page answers with a promise. This is what lets
// a process in a worker make a call that must look synchronous to its own code (Node's readFileSync, a WASI read of
// input that has not come) while the answer is still made asynchronously on the page.
//
// It decides nothing. How to wait is the runtime kernel's word (HK-17, route `blocking`: `<caller> <isolated> <jspi>
// <sw>`), asked with the facts this browser has, and acted on as answered:
//   atomics  the page is cross-origin isolated: the worker waits on shared memory (Atomics.wait)
//   xhr      a service worker of this origin controls the page: the worker makes a synchronous request to it, and it
//            asks the page (sw.js, SYNC_PATH)
//   jspi     only for a WebAssembly caller, which the WASI host already suspends itself (wasi-host.mjs); this channel
//            has no part in it and refuses to make one
//   refuse   no way to wait: every call is refused with `blocking.refused`, never spun on
//
// Page side: `const channel = await syncChannel(handler, { decide })` gives `channel.strategy`, `channel.port` (an
// object to post to the worker: structured-clonable, transfer `channel.transfer`) and `channel.attach(worker)`, which
// must be called with the worker that will call (its own messages carry Atomics calls). Worker side:
// `const call = syncCaller(port)`; `call(bytes)` returns the answer's bytes, or throws an error with a `code`.
// `handler(bytes)` is the page's: a promise of a Uint8Array.

export const SYNC_PATH = "/_holospace/sync/";
/** Bytes of one answer moved through shared memory at a time; a longer answer comes in pieces. */
export const PIECE = 1 << 20;

const yes = (b) => (b ? "yes" : "no");
const failure = (code, message) => Object.assign(new Error(message), { code });

/** What this page has, as HK-17's fields for a caller of the given kind ("js" or "wasm"). */
export function blockingFacts(caller = "js", scope = globalThis) {
  return {
    caller,
    isolated: scope.crossOriginIsolated === true && typeof scope.SharedArrayBuffer === "function" && typeof scope.Atomics?.wait === "function",
    jspi: typeof scope.WebAssembly?.Suspending === "function",
    sw: Boolean(scope.navigator?.serviceWorker?.controller),
  };
}
export const blockingLine = (facts) => `${facts.caller} ${yes(facts.isolated)} ${yes(facts.jspi)} ${yes(facts.sw)}`;

let counter = 0;
const channelName = () => `${Date.now().toString(36)}-${(counter += 1).toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Encodes an answer or a failure as bytes: one status byte (0 ok, 1 failure), then the bytes or the UTF-8 JSON of {code, message}. */
const ok = (bytes) => { const out = new Uint8Array(bytes.length + 1); out.set(bytes, 1); return out; };
const failed = (error) => { const text = new TextEncoder().encode(JSON.stringify({ code: error?.code ?? "blocking.handler", message: String(error?.message ?? error) })); const out = new Uint8Array(text.length + 1); out[0] = 1; out.set(text, 1); return out; };
const opened = (framed) => { if (framed[0] === 0) return framed.slice(1); const { code, message } = JSON.parse(new TextDecoder().decode(framed.slice(1))); throw failure(code, message); };
const answer = async (handler, bytes) => { try { const out = await handler(bytes); if (!(out instanceof Uint8Array)) throw failure("blocking.answer", "the page's handler answered something other than bytes"); return ok(out); } catch (error) { return failed(error); } };

/**
 * The page's end. `decide(line)` is the runtime kernel's `blocking` word; the strategy is its answer for a
 * JavaScript caller. Resolves { strategy, port, transfer, close }.
 */
export async function syncChannel(handler, { decide, caller = "js", scope = globalThis } = {}) {
  if (typeof decide !== "function") throw failure("blocking.decide", "a sync channel needs the runtime kernel's blocking word to choose how to wait");
  const facts = blockingFacts(caller, scope);
  const strategy = await decide(blockingLine(facts));
  if (strategy === "atomics") return atomicsChannel(handler);
  if (strategy === "xhr") return xhrChannel(handler, scope);
  if (strategy === "jspi") throw failure("blocking.jspi", "the kernel answered jspi: a WebAssembly caller is suspended by the WASI host, not through this channel");
  if (strategy === "refuse") return { strategy, port: { strategy }, transfer: [], attach() {}, close() {} };
  throw failure("blocking.answer", `the kernel answered ${strategy}, which is no strategy`);
}

function atomicsChannel(handler) {
  // control: [0] state (0 waiting, 1 piece ready), [1] bytes in this piece, [2] bytes in the whole answer.
  // The worker asks with its own postMessage, not a MessagePort: Firefox does not send a port's message while the
  // sending worker is blocked in Atomics.wait (measured 2026-11-30, Firefox 142), and it does send the worker's own.
  const control = new Int32Array(new SharedArrayBuffer(12));
  const data = new Uint8Array(new SharedArrayBuffer(PIECE));
  const name = channelName();
  let pending = null;
  const put = () => {
    const piece = pending.bytes.subarray(pending.at, pending.at + PIECE);
    data.set(piece);
    pending.at += piece.length;
    Atomics.store(control, 1, piece.length);
    Atomics.store(control, 2, pending.bytes.length);
    Atomics.store(control, 0, 1);
    Atomics.notify(control, 0);
  };
  const listen = async ({ data: message }) => {
    const asked = message?.holospaceSync;
    if (asked?.name !== name) return;
    if (asked.call) { pending = { bytes: await answer(handler, new Uint8Array(asked.call)), at: 0 }; put(); }
    else if (asked.more && pending) put();
  };
  const attached = new Set();
  return {
    strategy: "atomics", port: { strategy: "atomics", name, control, data }, transfer: [],
    /** The worker whose calls this channel answers: its own messages carry them. */
    attach(worker) { worker.addEventListener("message", listen); attached.add(worker); },
    close() { for (const worker of attached) worker.removeEventListener("message", listen); attached.clear(); },
  };
}

async function xhrChannel(handler, scope) {
  const name = channelName();
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = async ({ data: message }) => {
    if (!message?.call || !message.reply) return;
    const framed = await answer(handler, new Uint8Array(message.call));
    message.reply.postMessage(framed, [framed.buffer]);
  };
  const register = (target) => target.postMessage({ holospaceSync: { name } }, [port2]);
  const worker = scope.navigator.serviceWorker;
  register(worker.controller);
  // A service worker that was stopped while idle has forgotten the channel; it asks the pages, and this one
  // answers with a new port to the same handler.
  const again = ({ data: message }) => {
    if (message?.holospaceSyncWho !== name) return;
    const fresh = new MessageChannel();
    fresh.port1.onmessage = port1.onmessage;
    worker.controller?.postMessage({ holospaceSync: { name } }, [fresh.port2]);
  };
  worker.addEventListener("message", again);
  return { strategy: "xhr", port: { strategy: "xhr", url: `${SYNC_PATH}${name}` }, transfer: [], attach() {}, close() { port1.close(); worker.removeEventListener("message", again); } };
}

/** The worker's end: a function that sends bytes and waits for the answer's bytes. */
export function syncCaller(port, scope = globalThis) {
  if (port?.strategy === "atomics") {
    const { name, control, data } = port;
    return (bytes) => {
      Atomics.store(control, 0, 0);
      const copy = bytes.slice();
      scope.postMessage({ holospaceSync: { name, call: copy.buffer } }, [copy.buffer]);
      let whole = null;
      let at = 0;
      for (;;) {
        Atomics.wait(control, 0, 0);
        const length = Atomics.load(control, 1);
        whole ??= new Uint8Array(Atomics.load(control, 2));
        whole.set(data.subarray(0, length), at);
        at += length;
        Atomics.store(control, 0, 0);
        if (at >= whole.length) return opened(whole);
        scope.postMessage({ holospaceSync: { name, more: true } });
      }
    };
  }
  if (port?.strategy === "xhr") {
    return (bytes) => {
      const request = new XMLHttpRequest();
      request.open("POST", port.url, false);
      request.responseType = "arraybuffer";
      request.send(bytes);
      if (request.status !== 200) throw failure("blocking.lost", `the service worker could not reach the page (HTTP ${request.status})`);
      return opened(new Uint8Array(request.response));
    };
  }
  return () => { throw failure("blocking.refused", "this browser gives a worker no way to wait for the page: a synchronous call is refused"); };
}
