// The ui kernel's words: the ui kernel (ui/, Hologram's interface model, built by prism-code into a pinned holo) asked
// for a model's next state and view, through App.lex.tex `dispatch`: the desk word for the desk's windows
// (WindowDesk.lex.tex `step` and `view`), the panel word for the AI settings panel (AgentPanel.lex.tex), the side word
// for the home sidebar (SideProjects.lex.tex), the card word for the agents list's card (AgentCard.lex.tex), the window word for the
// window frame (FrameShell.lex.tex). The kernel is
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
// next worker is opened shortly before that, so a drag waits for none to open unless it outruns that opening
// (about 100 ms in Chromium; 32 asks at a pointer's pace take longer).
const RECYCLE_AFTER = 32;
// Answers kept by request: the kernel is the pinned holo, so an answer is fixed by the request's bytes.
const KEPT = 512;

// A kernel is one memory on the device, and a browser gives a tab only a few fast ones (WebKit: fewer than eight for a
// page and all its workers). So a page holds ONE worker for each kernel, answering every word that kernel has, not one
// for each word, opened when a page first says it will use one of the kernel's words. The worker beside it for the next recycle is made only when that recycle is near, one kernel at a time
// across the page, and a kernel not asked for a while is let go; its next ask opens it again.
const WARM_BEFORE = 8;
const IDLE_MS = 120000;
let warming = 0;

/**
 * The workers of one kernel. `start()` gives `{ ask(word, line), ready, end() }` or null where no worker can start.
 * `ask(word, line)` answers; `held()` is how many workers live now. Exported for its test (test/desk-kernel.test.mjs).
 */
export function poolOf({ start, recycleAfter = RECYCLE_AFTER, warmBefore = WARM_BEFORE, idleMs = IDLE_MS, later = setTimeout, never = clearTimeout }) {
  let current = null, standby = null, idle = null, live = 0;
  const finish = (one) => { if (one.ended) return; one.ended = true; live -= 1; one.end(); if (standby === one) { standby = null; warming -= 1; } if (current === one) current = null; };
  const begin = () => { const one = start(); if (!one) return null; live += 1; one.made = 0; one.waiting = 0; one.retired = false; one.ended = false; one.ready.catch(() => finish(one)); return one; };
  const retire = (one) => { one.retired = true; if (one.waiting === 0) finish(one); };
  const rest = () => { if (standby) finish(standby); if (current && current.waiting === 0) finish(current); };
  const ask = async (word, line) => {
    never(idle);
    if (current && current.made >= recycleAfter) { const old = current; current = standby; if (standby) { standby = null; warming -= 1; } retire(old); }
    current ??= begin();
    if (!current) throw Object.assign(new Error("no worker can start here"), { code: "desk.worker.none" });
    const one = current;
    one.made += 1; one.waiting += 1;
    if (!standby && warming === 0 && one.made === recycleAfter - warmBefore) { standby = begin(); if (standby) warming += 1; }
    try { await one.ready; return await one.ask(word, line); }
    finally { one.waiting -= 1; if (one.retired && one.waiting === 0) finish(one); never(idle); idle = later(rest, idleMs); }
  };
  // Open the kernel now, so the first ask finds it open: called when a page says it will use one of the kernel's words.
  const open = () => { never(idle); current ??= begin(); if (current) idle = later(rest, idleMs); return Boolean(current); };
  return { ask, open, held: () => live };
}

const pools = new Map();
let pinned = null;
/** The name of the kernel whose pin lists `word`, read once from kernels/kernel.json. */
const kernelOf = async (word) => {
  pinned ??= fetched("kernels/kernel.json").then((bytes) => JSON.parse(new TextDecoder().decode(bytes)));
  return ((await pinned).onDemand ?? []).find((k) => k.words?.includes(word))?.name ?? null;
};

/** `word` answered by its kernel's one worker (desk-worker.mjs), or null where its kernel is not pinned. */
async function inWorkers(word) {
  const name = await kernelOf(word);
  if (!name) return null;
  if (!pools.has(name)) {
    const { scriptURL } = await import("./trusted-types.mjs");
    let next = 0;
    const start = () => {
      let worker;
      try { worker = new Worker(scriptURL(new URL(typeof DESK_WORKER_ENTRY === "string" ? DESK_WORKER_ENTRY : "./desk-worker.mjs", import.meta.url)), { type: "module" }); } catch { return null; }
      const waiting = new Map();
      worker.postMessage({ open: word });
      const ready = new Promise((resolve, reject) => {
        worker.onerror = (event) => { event.preventDefault?.(); reject(Object.assign(new Error(`the desk worker failed: ${event.message ?? "it did not load"}`), { code: "desk.worker" })); };
        worker.onmessage = ({ data }) => {
          if (data.ready) return resolve();
          if (data.failed) return reject(Object.assign(new Error(data.failed.message), { code: data.failed.code }));
          const pending = waiting.get(data.id);
          if (!pending) return;
          waiting.delete(data.id);
          if (data.error) pending.reject(Object.assign(new Error(data.error.message), { code: data.error.code })); else pending.resolve(data.answer);
        };
      });
      return { ready, end: () => worker.terminate(), ask: (w, line) => new Promise((resolve, reject) => { const id = (next += 1); waiting.set(id, { resolve, reject }); worker.postMessage({ id, word: w, line }); }) };
    };
    pools.set(name, poolOf({ start }));
  }
  const pool = pools.get(name);
  pool.open();
  const answers = new Map();
  return (line) => {
    const known = answers.get(line);
    if (known) return known;
    const asking = pool.ask(word, line);
    answers.set(line, asking);
    asking.catch(() => { if (answers.get(line) === asking) answers.delete(line); });
    if (answers.size > KEPT) answers.delete(answers.keys().next().value);
    return asking;
  };
}

/** The ui kernel opened here, by `bytes(path)` of shell/, asked `word`. */
function opened(word, bytes) {
  const kernel = (async () => {
    const pinned = JSON.parse(new TextDecoder().decode(await bytes("kernels/kernel.json")));
    const entry = onDemandOf(pinned, bytes).find((k) => k.words?.includes(word));
    if (!entry) throw Object.assign(new Error(`no kernel in kernels/kernel.json answers the ${word} word`), { code: "desk.kernel" });
    return onDemandKernel(entry);
  })();
  kernel.catch(() => {});
  return (line) => kernel.then((k) => k.ask(word, line));
}

/**
 * One of the ui kernel's words as a function: `line` (the event's numbers, then the model's) in, the kernel's answer
 * text out. On a page, the kernel answers in workers of its own, so the page's policy need not allow WebAssembly to
 * compile; where no worker starts, and in Node, it is opened here. `bytes(path)` reads a path of shell/ (a test reads
 * the files).
 */
export function openWord(word, { bytes = null } = {}) {
  if (bytes || typeof window !== "object" || typeof Worker !== "function") return opened(word, bytes ?? fetched);
  // The kernel's one worker is opened now, shared with every other word of that kernel, so the first ask finds it open.
  let inPage = null;
  const asking = inWorkers(word).then((ask) => ask ?? opened(word, fetched));
  asking.catch(() => {});
  const here = () => asking;
  return (line) => here().then((ask) => ask(line)).catch((error) => {
    if (error?.code !== "desk.worker.none") throw error;
    return (inPage ??= opened(word, fetched))(line);
  });
}

/** The desk word (wm.mjs): the desk's windows. */
export const openDesk = (options) => openWord("desk", options);
/** The panel word (agent-panel.mjs): the AI settings panel. */
export const openPanel = (options) => openWord("panel", options);
/** The side word (agents-side.mjs): the home sidebar's sections of projects. */
export const openSide = (options) => openWord("side", options);
/** The card word (agents-roster.mjs): the agents list and its card. */
export const openCard = (options) => openWord("card", options);
/** The window word (window-frame.mjs): the window frame. */
export const openWindowFrame = (options) => openWord("window", options);
/** The rules word (window-frame-q.mjs): the rules the search box keeps. */
export const openRules = (options) => openWord("rules", options);
/** The match word (window-frame-q.mjs): which of the frame's commands a phrase names. */
export const openMatch = (options) => openWord("match", options);
/** The wake word (window-frame-q.mjs): whether what was heard is for Q, and where its words begin. */
export const openWake = (options) => openWord("wake", options);
/** The means word (window-frame-q.mjs): that one word means another, kept on a person's yes. */
export const openMeans = (options) => openWord("means", options);
/** What the left column holds of the person's widgets: `dock <op> <widget> <count> <in view> <table…>`. */
export const openDock = (options) => openWord("dock", options);
/** The person's desktop, its three views and the widgets on each: `home <op> <view> <widget> <count> <now> <table…>`. */
export const openHome = (options) => openWord("home", options);
/** The Messenger heading: `rooms <op> <room> <open> <count> <section unread muted>…`. */
export const openRooms = (options) => openWord("rooms", options);
/** The switches of Settings: `set <op> <switch> <by the person> <six switches>`. */
export const openSet = (options) => openWord("set", options);
/** What Home shows at a window's size: `fit <height> <width>`. */
export const openFit = (options) => openWord("fit", options);
/** Which keys do which command: `keys <0 Windows and others, 1 Apple>`. */
export const openKeys = (options) => openWord("keys", options);
/** The scene word, answered by the scene kernel (scene/app/src/Scene.lex.tex): a screen's tiles, drawer, sharpness and kept tiles, and its layers clipped and marked hidden. */
export const openScene = (options) => openWord("scene", options);
// How a window is divided, held as a value by the same small kernel (scene/app/src/Panes.lex.tex).
export const openLayout = (options) => openWord("layout", options);
