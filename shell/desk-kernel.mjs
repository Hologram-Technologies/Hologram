// The desk word: the ui kernel (ui/, Hologram's interface model, built by prism-code into a pinned holo) asked for the
// desk's next state and view (WindowDesk.lex.tex `step` and `view`, through App.lex.tex `dispatch`). The kernel is
// opened by the fixed rule every on-demand kernel is (kernel.mjs): pinned bytes by both names, verified as a holo,
// its vectors settled by its pin. Nothing here decides anything; it carries the request and the answer.
import { onDemandKernel, onDemandOf } from "./kernel.mjs";

const here = new URL("./", import.meta.url);
const fetched = async (path) => {
  const answer = await fetch(new URL(path, here));
  if (!answer.ok) throw new Error(`${path} answered ${answer.status}`);
  return new Uint8Array(await answer.arrayBuffer());
};

// A worker is ended after this many asks: each answer is a fresh instance of the kernel's guest, and each instance
// holds about 10 GiB of the renderer's address space until that worker's collector takes it (api.mjs says why). The
// next worker is always open and warm beside it, so a drag waits for none to open unless it outruns that opening
// (about 100 ms in Chromium; 32 asks at a pointer's pace take longer).
const RECYCLE_AFTER = 32;
// Answers kept by request: the kernel is the pinned holo, so an answer is fixed by the request's bytes.
const KEPT = 512;

/** The desk word answered by the ui kernel in workers of its own (desk-worker.mjs), or null where none can start. */
async function deskInWorkers() {
  const { scriptURL } = await import("./trusted-types.mjs");
  let next = 0;
  const start = () => {
    let worker;
    try { worker = new Worker(scriptURL(new URL("./desk-worker.mjs", import.meta.url)), { type: "module" }); } catch { return null; }
    const one = { worker, waiting: new Map(), made: 0, retired: false };
    one.ready = new Promise((resolve, reject) => {
      worker.onerror = (event) => { event.preventDefault?.(); reject(Object.assign(new Error(`the desk worker failed: ${event.message ?? "it did not load"}`), { code: "desk.worker" })); };
      worker.onmessage = ({ data }) => {
        if (data.ready) return resolve();
        if (data.failed) return reject(Object.assign(new Error(data.failed.message), { code: data.failed.code }));
        const pending = one.waiting.get(data.id);
        if (!pending) return;
        one.waiting.delete(data.id);
        if (data.error) pending.reject(Object.assign(new Error(data.error.message), { code: data.error.code })); else pending.resolve(data.answer);
        if (one.retired && one.waiting.size === 0) worker.terminate();
      };
    });
    one.ready.catch(() => worker.terminate());
    return one;
  };
  let current = start();
  if (!current) return null;
  await current.ready;
  const warm = () => { const one = start(); one?.ready.catch(() => { if (standby === one) standby = null; }); return one; };
  let standby = warm();
  const answers = new Map();
  const askWorker = async (line) => {
    if (current.made >= RECYCLE_AFTER) {
      const old = current;
      current = standby ?? start();
      standby = warm();
      old.retired = true;
      if (old.waiting.size === 0) old.worker.terminate();
    }
    const one = current;
    one.made += 1;
    await one.ready;
    const id = (next += 1);
    const answer = new Promise((resolve, reject) => one.waiting.set(id, { resolve, reject }));
    one.worker.postMessage({ id, line });
    return answer;
  };
  return (line) => {
    const known = answers.get(line);
    if (known) return known;
    const asking = askWorker(line);
    answers.set(line, asking);
    asking.catch(() => { if (answers.get(line) === asking) answers.delete(line); });
    if (answers.size > KEPT) answers.delete(answers.keys().next().value);
    return asking;
  };
}

/** The ui kernel opened here, by `bytes(path)` of shell/. */
function deskHere(bytes) {
  const kernel = (async () => {
    const pinned = JSON.parse(new TextDecoder().decode(await bytes("kernels/kernel.json")));
    const entry = onDemandOf(pinned, bytes).find((k) => k.words?.includes("desk"));
    if (!entry) throw Object.assign(new Error("no kernel in kernels/kernel.json answers the desk word"), { code: "desk.kernel" });
    return onDemandKernel(entry);
  })();
  kernel.catch(() => {});
  return (line) => kernel.then((k) => k.ask("desk", line));
}

/**
 * The desk word as a function: `line` (the event's numbers, then the desk's) in, the kernel's answer text out. On a
 * page, the kernel answers in workers of its own, so the page's policy need not allow WebAssembly to compile; where
 * no worker starts, and in Node, it is opened here. `bytes(path)` reads a path of shell/ (a test reads the files).
 */
export function openDesk({ bytes = null } = {}) {
  if (bytes || typeof window !== "object" || typeof Worker !== "function") return deskHere(bytes ?? fetched);
  const asking = deskInWorkers().then((ask) => ask ?? deskHere(fetched));
  asking.catch(() => {});
  return (line) => asking.then((ask) => ask(line));
}
