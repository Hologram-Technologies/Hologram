// boot.html: a Linux machine booted in this tab, its screen the page. The machine is base.json's debianSplash
// (machine/build-x64.mjs --debian-splash): Debian 13 snapshotted while its own plymouthd draws Hologram's theme on
// the display, so the splash is the first thing drawn, and the rest of the boot, systemd's, runs here, to the login
// prompt on tty1, where the canvas's keyboard logs in (root, no password).
//
//   boot.html#machine=blake3:<label>   the machine by its record's label, from machine/sources.json's places
//   boot.html                          the one this checkout's build made (machine/dist/machine.json)
//   #kappa=<url>                       a place of the link's own, asked first
//
// Every part is taken only if its bytes are its label (machine-app.mjs). This page is a host for its model,
// ui/app/src/BootPage.lex.tex, asked through the ui kernel's boot word: the model decides the phase, what the status
// line says, why a boot failed, and whether the machine is fetched and started. The host reads facts for it (a machine
// is named, the parts are a catalog, a frame was drawn, the console ends in the login prompt, an error was thrown),
// carries out the effect its view names and draws the view. window.boot says how far it got:
// { phase: "fetching" | "splash" | "booted" | "failed" (null until the model's first answer), machine, frames, console,
// error }. frames is a count of the frames drawn, kept beside the display as a measurement; the model decides nothing by it.
import { fetchAcross, fetchMachine, startMachine } from "./machine-app.mjs";
import { attachDisplay } from "./machine-display.mjs";
import { openBoot } from "./desk-kernel.mjs";
import { BOOT_CODES, BOOT_SAYS } from "./ui-surfaces.mjs";

const { on: ON, phase: PHASE, do: DO } = BOOT_CODES;
const PHASES = Object.fromEntries(Object.entries(PHASE).map(([name, n]) => [n, name]));

/** The boot word's answer: the next state's numbers (sent back with the next event) and its view. */
export function readBootAnswer(text) {
  if (!/^\d+( \d+)*$/.test(text)) throw Object.assign(new Error(`the boot word answered ${text}`), { code: "boot.answer" });
  const nums = text.split(" ").map(Number);
  const { stateNumbers, viewNumbers } = BOOT_CODES;
  if (nums.length !== stateNumbers + viewNumbers) throw Object.assign(new Error(`the boot word answered ${nums.length} numbers`), { code: "boot.answer" });
  const [phase, say, why, effect] = nums.slice(stateNumbers);
  return { state: nums.slice(0, stateNumbers).join(" "), view: { phase, say, why, effect } };
}

/** Say `n` of the model (1-based), its {name} and {error} filled in. */
export const bootSay = (n, fill = {}) => (BOOT_SAYS[n - 1] ?? "").replace(/\{(\w+)\}/g, (_, key) => fill[key] ?? "");

/**
 * The page: `$` finds its elements, `hash` is the link's fragment, `fetchJSON(path)` a file of this site or null,
 * `machines` the machine's calls, `display` attaches the screen, `ask` the boot word, `onPageHide` takes what to stop.
 * Returns { state, settled }: the model's last answer, and a promise that holds until every event sent is answered.
 */
export function bootPage({ $, hash, base, fetchJSON, machines = { fetchAcross, fetchMachine, startMachine }, display = attachDisplay, ask = openBoot(), onPageHide = () => {}, shown = {} }) {
  Object.assign(shown, { phase: null, machine: null, frames: 0, console: "", error: null });
  let last = { state: "", view: null };
  const fill = { name: "", error: "" };
  const draw = (view) => {
    const error = view.why ? bootSay(view.why) : fill.error;
    shown.phase = PHASES[view.phase];
    shown.error = view.phase === PHASE.failed ? error : null;
    $("state").textContent = bootSay(view.say, { name: fill.name, error });
  };
  let chain = Promise.resolve();
  const send = (kind, a = 0) => {
    const answered = chain.then(async () => {
      last = readBootAnswer(await ask(last.state ? `${kind} ${a} ${last.state}` : `${kind} ${a}`));
      draw(last.view);
      return last.view;
    });
    chain = answered.catch(() => {});
    return answered;
  };
  // An event not yet sent is not sent twice: the next frame, or the next line of the console, says the same.
  const waiting = new Set();
  const once = (kind) => { if (waiting.has(kind)) return; waiting.add(kind); send(kind).catch(() => {}).finally(() => waiting.delete(kind)); };

  const run = async () => {
    try {
      const listed = await fetchJSON("./machine/sources.json");
      const places = [...(hash.get("kappa") ? [hash.get("kappa")] : []), ...(Array.isArray(listed?.sources) ? listed.sources : []), "./machine/dist/kappa/"]
        .map((place) => new URL(place.endsWith("/") ? place : `${place}/`, base).href);
      const built = hash.get("machine") ? null : await fetchJSON("./machine/dist/machine.json");
      const name = hash.get("machine") ?? built?.debianSplash?.machine ?? "";
      Object.assign(shown, { machine: name || null });
      fill.name = name.slice(0, 19);
      if ((await send(ON.asked, name ? 1 : 0)).effect !== DO.fetch) return;
      const parts = await machines.fetchMachine(name, { from: places[0], fetchBytes: machines.fetchAcross(places) });
      if ((await send(ON.fetched, parts.catalog ? 1 : 0)).effect !== DO.start) return;
      parts.places = places;
      const machine = await machines.startMachine(parts);
      onPageHide(() => machine.stop());
      // The serial console: the kernel's and systemd's lines, and the login prompt the model reads as the boot's end.
      machine.output((text) => {
        shown.console = (shown.console + text).slice(-65536);
        if (/login: $/.test(shown.console)) once(ON.prompt);
      });
      const screen = display($("screen"), machine.display, { onFrame: () => { shown.frames++; once(ON.frame); } });
      onPageHide(() => screen.stop());
    } catch (error) {
      fill.error = `${error.code ?? "error"}: ${error.message}`;
      await send(ON.failed);
    }
  };
  const started = run();
  return { state: () => last, settled: async () => { await started; await chain; } };
}

if (typeof document === "object" && document.getElementById("screen")) {
  const fetchJSON = (path) => fetch(path).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  globalThis.boot = {};
  bootPage({ $: (id) => document.getElementById(id), hash: new URLSearchParams(location.hash.slice(1)), base: location.href, fetchJSON, onPageHide: (stop) => addEventListener("pagehide", stop), shown: globalThis.boot });
}
