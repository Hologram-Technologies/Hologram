// run.html: an Electron app opened by its κ, gethologram.ai/run.html#blake3:<hex> (open-app.mjs). The app comes from
// this browser's own store when it holds it, else from the Prism registry, verified byte by byte, and is kept, so the
// next visit opens with no network. Its windows are Hologram windows (wm.mjs); the person's files are this tab's.
//
// This page is a host for its model, ui/app/src/RunPage.lex.tex, asked through the ui kernel's run word: the model
// decides the page's phase, what its status line says and whether the app is opened. The host reads facts for it (the
// link names an app, the app was pulled, its grant is minimal, it ended, an error was thrown), carries out the effect
// its view names and draws the view.
import { labelOfLink, openByLabel } from "./open-app.mjs";
import { openRun } from "../desk-kernel.mjs";
import { sayFrom, sender } from "../page-word.mjs";
import { RUN_CODES, RUN_SAYS } from "../ui-surfaces.mjs";

const { on: ON, phase: PHASE, do: DO } = RUN_CODES;
const PHASES = Object.fromEntries(Object.entries(PHASE).map(([name, n]) => [n, name]));
export const runSay = sayFrom(RUN_SAYS);
/** The run word's view, by name. */
export const runView = ([phase, say, noteSay, effect]) => ({ phase, say, noteSay, effect });

/**
 * The page: `status` the status line, `link` the address's fragment, `openApp(label)` opens the app and answers
 * { run, pulled, ms }, `ask` the run word, `shown` takes what the page tells a test (window.__run).
 * Returns { state, settled }.
 */
export function runPage({ status, link, openApp, ask = openRun(), shown = {} }) {
  const fill = { ms: "", code: "", why: "" };
  const words = sender({ word: "run", codes: RUN_CODES, ask, view: runView, draw: (view) => {
    status.textContent = runSay(view.say, fill) + runSay(view.noteSay);
    status.dataset.state = PHASES[view.phase];
  } });
  const started = (async () => {
    const label = labelOfLink(link);
    try {
      if ((await words.send(ON.asked, label ? 1 : 0)).effect !== DO.open) return;
      const { run, pulled, ms } = await openApp(label);
      fill.ms = Math.round(ms);
      await words.send(ON.opened, pulled ? 1 : 0, run.minimal ? 1 : 0);
      shown.run = { run, pulled, ms };
      fill.code = await run.exit;
      await words.send(ON.ended);
    } catch (error) {
      fill.why = `${error?.refusal ?? error?.code ?? ""} ${error?.message ?? error}`.trim();
      shown.run = { error: { code: error?.code, message: String(error?.message ?? error) } };
      await words.send(ON.failed);
    }
  })();
  return { state: words.last, settled: async () => { await started; await words.settled(); } };
}

if (typeof document === "object" && document.getElementById("run-status")) {
  const openApp = async (label) => {
    const [{ startWindows }, { openPinnedKernels }, { bestBacking, openStore }, { createVfs }] = await Promise.all([import("../wm.mjs"), import("../api.mjs"), import("../store.mjs"), import("../vfs.mjs")]);
    const store = openStore(await bestBacking(), await openPinnedKernels());
    const windows = startWindows({ layer: document.getElementById("layer"), dock: document.getElementById("dock") });
    // A registry other than the Prism registry may be named for a test; the bytes are held to the κ wherever they come from.
    const registry = new URLSearchParams(location.search).get("registry") ?? undefined;
    return openByLabel({ label, store, registry, windows, userFiles: createVfs().fs });
  };
  const shown = {};
  Object.defineProperty(window, "__run", { get: () => shown.run, configurable: true });
  runPage({ status: document.getElementById("run-status"), link: location.hash, openApp, shown });
}
