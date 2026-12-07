// The site's own Linux machine: the one a visit opens on.
//
// The home page (home.mjs) makes this once, behind its splash. Whether there is a machine, and whether it runs now,
// are not decided here: two words of the pinned net kernel are asked, and their answers are acted on as they are.
//
//   engine <wasm> <worker> <unpack>      tab | machine.engine
//   visit <engine> <visible> <asked>     awake | asleep | none
//
// A visit opens on the machine asleep: nothing of it is fetched until the person opens it (its console, its files,
// its desktop). Which devices are given a machine unasked, and which can hold its graphical desktop, is the profile
// word's to say; that word is the Compute work's and is not here yet, and no table in JavaScript stands in for it.
//
// The fields are labels this file gives the browser (deviceLabels), in JavaScript, unproved; the kernel's theorems hold
// for every combination of them. A refusal is the kernel's own answer, thrown under that name; nothing is tried in its
// place. A kernel that cannot be asked is machine.kernel: no decision, so no machine.
//
// The machine is machine/default.json's, by the BLAKE3 label of its record, fetched from machine/sources.json's
// places and this site's machine/dist/kappa/, every part taken only if its bytes are its label (machine-app.mjs),
// and resumed in a worker. Its windows (linux.html, files.html, screen.html) reach it as parent.hologramMachine.
import { scriptURL } from "./trusted-types.mjs";

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const EMPTY_WASM = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);

/** The labels the two words are asked with, read from this browser. Each is a fact it reports, or its absence. */
export function deviceLabels(env = globalThis) {
  let wasm = false;
  try { wasm = typeof env.WebAssembly === "object" && env.WebAssembly.validate(EMPTY_WASM); } catch { wasm = false; }
  return {
    wasm: wasm ? "yes" : "no",
    worker: typeof env.Worker === "function" ? "yes" : "no",
    unpack: typeof env.DecompressionStream === "function" ? "yes" : "no",
    visible: env.document?.visibilityState === "hidden" ? "no" : "yes",
  };
}

/** The request line of each word, from the labels: the one place a line is spelled. */
export const lines = Object.freeze({
  engine: (d) => `${d.wasm} ${d.worker} ${d.unpack}`,
  visit: (d, engine, asked) => `${engine === "tab" ? "tab" : "none"} ${d.visible} ${asked ? "yes" : "no"}`,
});

/** What each named refusal says to a person. The name is the kernel's answer; only the sentence is written here. */
export const REFUSALS = Object.freeze({
  "machine.engine": "This browser cannot run the machine: it needs WebAssembly, module workers and gzip unpacking.",
});

/**
 * The pinned kernels' two words, asked in the kernel worker (kernel-worker.mjs: the kernels opened by their pins, off
 * this thread). Gives ask(word, line) -> the kernel's answer. A worker that does not start or open is machine.kernel.
 */
export function kernelWords({ worker = new URL("./kernel-worker.bundle.mjs", import.meta.url) } = {}) {
  let opening = null;
  const open = () => (opening ??= new Promise((resolve, reject) => {
    const fail = (message) => reject(Object.assign(new Error(message), { code: "machine.kernel" }));
    let process;
    try { process = new Worker(scriptURL(worker), { type: "module" }); } catch (error) { return fail(`the kernel worker did not start: ${error?.message ?? error}`); }
    const waiting = new Map();
    let next = 0;
    process.onerror = (event) => { event.preventDefault?.(); fail(`the kernel worker failed: ${event.message ?? "it did not load"}`); };
    process.onmessage = ({ data }) => {
      if (data.failed) return fail(`the kernels did not open: ${data.failed.message}`);
      if (data.opened) return resolve((kernel, line) => new Promise((done, failed) => { const id = (next += 1); waiting.set(id, { done, failed }); process.postMessage({ id, kernel, line }); }));
      const pending = waiting.get(data.id);
      waiting.delete(data.id);
      if (!pending) return;
      if (data.error) pending.failed(Object.assign(new Error(data.error.message), { code: "machine.kernel" })); else pending.done(data.answer);
    };
  }));
  return async (word, line) => (await open())(word, line);
}

const pinnedIn = (base) => fetch(new URL("machine/default.json", base)).then((r) => (r.ok ? r.json() : refuse("machine.name", `machine/default.json answered ${r.status}`)));

/**
 * Fetch a machine by its label and resume it in a worker of the calling page; every part is its label's bytes or the
 * fetch refuses (machine-app.mjs). The places are machine/sources.json's, then this site's machine/dist/kappa/.
 */
export async function resumeMachine(name, { base = new URL("./", import.meta.url), load = () => import("./machine-app.mjs") } = {}) {
  const { fetchAcross, fetchMachine, startMachine } = await load();
  const listed = await fetch(new URL("machine/sources.json", base)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const places = [...(Array.isArray(listed?.sources) ? listed.sources : []), new URL("machine/dist/kappa/", base).href].map((place) => new URL(place.endsWith("/") ? place : `${place}/`, base).href);
  const parts = await fetchMachine(name, { from: places[0], fetchBytes: fetchAcross(places) });
  if (parts.catalog) refuse("machine.record", "the pinned label names a catalog of machines, not one machine");
  parts.places = places;
  return { parts, machine: await startMachine(parts) };
}

/**
 * Hold a running machine the person asked for to the visit word: asked again whenever the tab is hidden or shown, it
 * is paused on asleep and run on awake. Gives a function that stops watching.
 */
export function holdToVisit({ decide, machine, labels = () => deviceLabels(), onChange = () => {}, document = globalThis.document }) {
  const follow = async () => {
    const answer = await decide("visit", lines.visit(labels(), "tab", true));
    if (answer === "awake") await machine.unpause(); else await machine.pause();
    onChange(answer);
  };
  const listener = () => { follow().catch(() => {}); };
  document?.addEventListener?.("visibilitychange", listener);
  return () => document?.removeEventListener?.("visibilitychange", listener);
}

/**
 * Start the site's machine. `ask(word, line)` answers a kernel word (kernelWords); `labels()` reads the device.
 * Gives the machine's face, the same whichever engine runs it:
 *   state                 { phase, refusal, decisions, timings, machine } (phase: deciding | asleep | fetching |
 *                         awake | paused | refused | failed); on(listener) is told each change
 *   wake()                the person asked for it: the visit word is asked again with asked yes
 *   ready                 settles with the running machine (startMachine's face), or rejects with the named refusal
 *   terminal(listener)    a terminal on its console, once it runs
 *   shared                its /workspace
 *   desktop()             the graphical desktop's machine, by its pinned label, where there is an engine; else the refusal thrown
 *   decide(word, line)    a kernel word asked through this machine's kernels (a window's own machine is held to them)
 *   stop()
 */
export function startHomeMachine({ ask = kernelWords(), labels = () => deviceLabels(), base = new URL("./", import.meta.url), load = () => import("./machine-app.mjs"), pins = () => pinnedIn(base), document = globalThis.document } = {}) {
  const started = performance.now();
  const state = { phase: "deciding", refusal: null, decisions: [], timings: {}, machine: null, engine: null, visit: null };
  const listeners = new Set();
  const tell = (phase) => { if (phase) state.phase = phase; for (const listener of listeners) { try { listener(state); } catch { /* a listener's own failure */ } } };
  const since = () => Math.round(performance.now() - started);
  let asked = false;
  let running = null;      // the machine once started (startMachine's face)
  let starting = null;     // the one start in flight
  let settle, fail;
  const ready = new Promise((resolve, reject) => { settle = resolve; fail = reject; });
  ready.catch(() => {});

  /** One word asked, its line and answer kept so a test, or the person, can hold the page to them. */
  const decide = async (word, line) => {
    const answer = await ask(word, line);
    state.decisions.push({ word, line, answer, at: since() });
    return answer;
  };
  const refused = (code, message = REFUSALS[code] ?? code) => {
    state.refusal = { code, message };
    tell("refused");
    const error = Object.assign(new Error(message), { code });
    fail(error);
    return error;
  };
  const pinned = pins;
  const resume = (name) => resumeMachine(name, { base, load });

  const start = () => (starting ??= (async () => {
    tell("fetching");
    const { shell } = await pinned();
    state.machine = shell.machine;
    const from = performance.now();
    const { parts, machine } = await resume(shell.machine);
    state.timings.fetchMs = parts.fetchMs;
    state.timings.resumeMs = machine.resumeMs;
    state.timings.hotBytes = machine.hotBytes;
    running = machine;
    const { answered } = await machine.ready;
    state.timings.shellMs = Math.round(performance.now() - from);
    state.timings.shellAt = since();
    if (!answered) refuse("machine.shell", "the machine was resumed, and its shell did not answer");
    tell("awake");
    settle(machine);
    // A tab hidden while the machine was coming up: the word is asked again now that there is something to pause.
    await follow();
    return machine;
  })().catch((error) => {
    state.refusal = { code: error?.code ?? "machine.failed", message: String(error?.message ?? error) };
    tell("failed");
    fail(error);
    throw error;
  }));

  /** Ask the visit word as things stand, and act on its answer: run, wait asleep, or pause what runs. */
  const follow = async () => {
    if (state.engine !== "tab") return state.visit;
    const answer = await decide("visit", lines.visit(labels(), state.engine, asked));
    state.visit = answer;
    if (answer === "awake") {
      if (running) { await running.unpause(); tell("awake"); } else start().catch(() => {});
    } else if (answer === "asleep") {
      if (running) { await running.pause(); tell("paused"); } else if (!starting) tell("asleep");
    } else refuse("machine.kernel", `the visit word answered ${JSON.stringify(answer)}`);
    return answer;
  };

  const opening = (async () => {
    const device = labels();
    state.engine = await decide("engine", lines.engine(device));
    if (state.engine !== "tab") { if (state.engine in REFUSALS) throw refused(state.engine); refuse("machine.kernel", `the engine word answered ${JSON.stringify(state.engine)}`); }
    state.timings.decideMs = since();
    await follow();
  })();
  opening.catch((error) => {
    if (state.phase === "refused") return;
    state.refusal = { code: error?.code ?? "machine.failed", message: String(error?.message ?? error) };
    tell("failed");
    fail(error);
  });

  const onVisibility = () => { opening.then(follow).catch(() => {}); };
  document?.addEventListener?.("visibilitychange", onVisibility);
  const onHide = () => running?.stop();
  globalThis.addEventListener?.("pagehide", onHide);

  const wake = async () => {
    asked = true;
    await opening;
    await follow();
    return ready;
  };

  return Object.freeze({
    state,
    on: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    ready,
    wake,
    terminal: async (listener) => (await wake()).terminal(listener),
    run: async (command) => (await wake()).run(command),
    shared: Object.freeze({
      list: async (path) => (await wake()).shared.list(path),
      read: async (path) => (await wake()).shared.read(path),
      write: async (path, bytes) => (await wake()).shared.write(path, bytes),
      remove: async (path) => (await wake()).shared.remove(path),
    }),
    status: async () => (running ? { ...(await running.runStatus()), lazy: await running.lazyStatus().catch(() => null) } : null),
    /** A kernel word asked through this machine's kernels, the line and answer kept in state.decisions. */
    decide,
    /** The graphical desktop: its pinned machine's label where the engine word gives an engine, else that refusal thrown. Nothing is fetched. */
    desktop: async () => {
      if (state.engine === null) await opening.catch(() => {});
      if (state.engine !== "tab") throw Object.assign(new Error(REFUSALS[state.engine] ?? "no engine"), { code: state.engine in REFUSALS ? state.engine : "machine.kernel" });
      return (await pins()).desktop.machine;
    },
    stop: () => {
      document?.removeEventListener?.("visibilitychange", onVisibility);
      globalThis.removeEventListener?.("pagehide", onHide);
      running?.stop();
    },
  });
}

/**
 * The machine a window of the site uses: the desktop's own (parent.hologramMachine) when the page is one of its
 * windows, else one started here, so each window's page also works opened on its own.
 */
export function homeMachine() {
  return parentMachine() ?? (globalThis.hologramMachine ??= startHomeMachine());
}

/** The desktop's machine when this page is one of its windows; null when the page was opened on its own. */
export function parentMachine() {
  try { if (globalThis.parent && globalThis.parent !== globalThis && globalThis.parent.hologramMachine) return globalThis.parent.hologramMachine; } catch { /* another origin's frame */ }
  return null;
}

/** The sentence a window shows for where the machine is, from its state. */
export function sentence(state) {
  if (state.phase === "refused") return `${state.refusal.message} (${state.refusal.code})`;
  if (state.phase === "failed") return `The machine did not start. ${state.refusal.code}: ${state.refusal.message}`;
  if (state.phase === "deciding") return "Asking the kernel for this browser.";
  if (state.phase === "asleep") return "The machine is asleep. Waking it.";
  if (state.phase === "fetching") return "Fetching the machine by its label and resuming it.";
  if (state.phase === "paused") return "The machine is paused while this tab is hidden.";
  return "";
}
