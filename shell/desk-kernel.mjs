// The ui kernel's words: the ui kernel (ui/, Hologram's interface model, built by prism-code into a pinned holo) asked
// for a model's next state and view, through App.lex.tex `dispatch`: the desk word for the desk's windows
// (WindowDesk.lex.tex `step` and `view`), the panel word for the AI settings panel (AgentPanel.lex.tex), the side word
// for the home sidebar (SideProjects.lex.tex), the card word for the agents list's card (AgentCard.lex.tex), and one
// word for each other app's page: boot (BootPage.lex.tex), run (RunPage.lex.tex), talk (VoicePage.lex.tex),
// project (ProjectPage.lex.tex) and console (ConsolePage.lex.tex). The kernel is opened by the fixed rule every
// on-demand kernel is (kernel.mjs): pinned bytes by both names, verified as a holo, its vectors settled by its pin.
// Nothing here decides anything; it carries the request and the answer.
// kernel.mjs is imported only where the kernel is opened in this realm: on a page it would start hash.mjs, whose
// WebAssembly a page that does not allow it to compile (console.html) reports as refused before it falls back.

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

/**
 * The ui kernel in workers of its own (desk-worker.mjs), as `(word, line)` to its answer, or null where none can start.
 * A page has one pair of them (one answering, one warm beside it) whatever number of words it asks: every word is the
 * same kernel's, and a pair for each word held that many more instances' address space at once, which WebKit ran out of
 * beside a LexLean check on the same page.
 */
async function startWorkers() {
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
  const askWorker = async (word, line) => {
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
    one.worker.postMessage({ id, word, line });
    return answer;
  };
  return (word, line) => {
    const key = `${word} ${line}`;
    const known = answers.get(key);
    if (known) return known;
    const asking = askWorker(word, line);
    answers.set(key, asking);
    asking.catch(() => { if (answers.get(key) === asking) answers.delete(key); });
    if (answers.size > KEPT) answers.delete(answers.keys().next().value);
    return asking;
  };
}
let workers = null; // this page's pair, started at the first word opened
/** `word` answered by this page's workers, or null where none can start. */
async function inWorkers(word) {
  workers ??= startWorkers();
  const ask = await workers;
  return ask ? (line) => ask(word, line) : null;
}

/** The ui kernel opened here, by `bytes(path)` of shell/, asked `word`. */
function opened(word, bytes) {
  const kernel = (async () => {
    const { onDemandKernel, onDemandOf } = await import("./kernel.mjs");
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
  const asking = inWorkers(word).then((ask) => ask ?? opened(word, fetched));
  asking.catch(() => {});
  return (line) => asking.then((ask) => ask(line));
}

/** The desk word (wm.mjs): the desk's windows. */
export const openDesk = (options) => openWord("desk", options);
/** The panel word (agent-panel.mjs): the AI settings panel. */
export const openPanel = (options) => openWord("panel", options);
/** The side word (agents-side.mjs): the home sidebar's sections of projects. */
export const openSide = (options) => openWord("side", options);
/** The card word (agents-roster.mjs): the agents list and its card. */
export const openCard = (options) => openWord("card", options);
/** The boot word (boot.mjs): the boot page's progress. */
export const openBoot = (options) => openWord("boot", options);
/** The talk word (voice-demo.mjs): the voice test page. */
export const openTalk = (options) => openWord("talk", options);
/** The run word (electron/run-page.mjs): the run page. */
export const openRun = (options) => openWord("run", options);
/** The project word (project.mjs): the project page. */
export const openProject = (options) => openWord("project", options);
/** The console word (shell.mjs): the System Console's verdict. */
export const openConsole = (options) => openWord("console", options);
