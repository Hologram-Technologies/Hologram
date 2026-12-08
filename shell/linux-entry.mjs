// The front door's way straight into Linux, inside the Hologram app: someone who comes in (logged in, or a guest) sees
// the machine's own screen over the whole page, at the display's own pixels, with no step between. The machine is the
// app's (window.hologramMachine, hologram-hv on the computer's own hypervisor); nothing here runs Linux in the page.
//
//   in the app, the machine starts   its screen fills the page under the top bar; keys and pointer are its own
//   in the app, the machine refuses  one sentence saying why, with "Try again" and "Use Hologram's desktop"
//   in a browser                     nothing here: front-app.mjs hands over to the app
//
// Leaving (log out) puts the machine to sleep, kept by its name, so the next coming in wakes it where it was.
import { attachDisplay } from "./machine-display.mjs";
import { startNativeMachine } from "./machine-native-display.mjs";

/** The machine the front door opens: one per person's app, by this name. */
export const MACHINE = "desktop";
const LATER = "holo.linux-later"; // this tab chose Hologram's own desktop

/**
 * The door's rule: the one thing the front page shows, from five facts. It is the LexLean model `door` written out
 * (proved for every input; test/door-table.json is the model's own table, and the test holds this to all 32 rows):
 *   who     someone is in (signed in or guest)
 *   later   this tab chose Hologram's own desktop
 *   bridge  the app's machine bridge is here (the page is inside the app)
 *   peer    another device of the same Prism ID offers its machine   (never true yet: not built)
 *   wasm    Linux compiled to WebAssembly can start in this tab      (never true yet: not built)
 * First match wins: nobody in, welcome; later, web; bridge, here; peer, mine; wasm, tab; otherwise web. A fact counts
 * only when it is exactly true, so an unknown value never opens a source.
 */
export function doorPlan({ who, later, bridge, peer, wasm } = {}) {
  if (who !== true) return "welcome";
  if (later === true) return "web";
  if (bridge === true) return "here";
  if (peer === true) return "mine";
  if (wasm === true) return "tab";
  return "web";
}

/** What the front door does for someone who is in: `bridge` is the app's machine bridge (absent in a browser). */
export function entryPlan({ bridge, later }) {
  return doorPlan({ who: true, later: Boolean(later), bridge: Boolean(bridge) }) === "here" ? "linux" : "nothing";
}

/**
 * The screen asked of the machine for a box of `width` by `height` CSS pixels at `ratio` device pixels each: every
 * device pixel the box has, rounded down to a multiple of 8 each way (hologram-hv's screen does not come up at a size
 * that is not), and never under 320 by 200.
 */
export function screenSize(width, height, ratio = 1) {
  const whole = (n, least) => Math.max(least, Math.floor((Number(n) || 0) * ratio / 8) * 8);
  return [whole(width, 320), whole(height, 200)];
}

/** One plain sentence for a refusal (the app names them: machine.grant, machine.busy, machine.call, machine.failed). */
export function refusalWords(error) {
  const code = error?.code ?? "";
  if (code === "machine.grant") return "This window may not use the Linux machine.";
  if (code === "machine.busy") return "Linux is still starting or going to sleep. Try again in a moment.";
  const why = typeof error === "string" ? error : error?.message ?? error?.reason ?? "";
  return why ? `Linux could not start on this computer: ${why}` : "Linux could not start on this computer.";
}

/** One plain sentence for a machine that runs while its screen cannot be read here. */
export function screenWords(error) {
  const why = typeof error === "string" ? error : error?.message ?? "";
  return why ? `Linux started, but its screen could not be shown: ${why}` : "Linux started, but its screen could not be shown.";
}

/** The image the machine is made from, as the release names it (machine/native-base.json), or null when it names none. */
export async function manifestHere(get = fetch) {
  try {
    const answer = await get(new URL("./machine/native-base.json", import.meta.url));
    return answer.ok ? await answer.json() : null;
  } catch { return null; }
}

/** What is said while the app gets the image, the first time only: `progress` is the app's { stage, done, total }. */
export function progressWords({ stage, done = 0, total = 0 } = {}) {
  if (stage === "import") return "Getting Linux ready. This happens once.";
  if (stage !== "boot" && stage !== "disk") return "Starting Linux";
  const mb = (n) => Math.round(n / 1e6);
  return total > 0 ? `Getting Linux, this once: ${mb(done)} of ${mb(total)} MB` : "Getting Linux, this once";
}

const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const kept = (key) => { try { return sessionStorage.getItem(key) === "1"; } catch { return false; } };
const keep = (key) => { try { sessionStorage.setItem(key, "1"); } catch { /* a browser that keeps nothing */ } };

/**
 * Start the entry in `layer` (an empty element over the page, under the top bar). Gives { state, can, enter(), leave() }.
 * state.phase: idle | waking | linux | refused. `start` and `attach` are the machine's and the display's (given for tests).
 */
export function startLinuxEntry({ layer, bridge = globalThis.hologramMachine, manifest = manifestHere, start = startNativeMachine, attach = attachDisplay }) {
  const state = { phase: "idle", reason: "" };
  let machine = null, view = null, resizing = 0;
  const ratio = () => globalThis.devicePixelRatio || 1;
  const size = () => { const box = layer.getBoundingClientRect(); return screenSize(box.width, box.height, ratio()); };
  // The canvas is exactly the machine's screen: one device pixel for each of its pixels, so nothing is scaled or blurred.
  // It sits on whole device pixels too: half a pixel off and every edge is smeared over two.
  const fit = (canvas, [width, height]) => {
    const box = layer.getBoundingClientRect(), r = ratio();
    const edge = (room, used) => `${Math.max(0, Math.floor((room * r - used) / 2)) / r}px`;
    Object.assign(canvas.style, { width: `${width / r}px`, height: `${height / r}px`, marginLeft: edge(box.width, width), marginTop: edge(box.height, height) });
  };
  const hide = () => { layer.hidden = true; layer.replaceChildren(); };
  const resize = () => {
    clearTimeout(resizing);
    resizing = setTimeout(() => { if (state.phase === "linux") { const [width, height] = size(); const canvas = layer.querySelector("canvas"); if (canvas) fit(canvas, [width, height]); bridge.screen({ id: MACHINE, width, height }).catch(() => {}); } }, 150);
  };
  const note = (words, ...rest) => {
    const box = el("div", { className: "linux-note" });
    box.append(el("p", { textContent: words }), ...rest);
    layer.replaceChildren(box);
  };

  const refuse = (words) => {
    state.phase = "refused";
    state.reason = words;
    const row = el("div", { className: "linux-row" });
    row.append(
      el("button", { type: "button", textContent: "Try again", onclick: enter }),
      el("button", { type: "button", textContent: "Use Hologram's desktop", onclick: () => { keep(LATER); state.phase = "idle"; hide(); } }),
    );
    note(words, row);
  };
  // The machine's screen came in a form that cannot be read: said in words, the machine put to sleep, in place of a
  // black box. It may come before the canvas is up (`broken` is kept until then).
  let broken = null;
  const unseen = (error) => {
    broken = error;
    if (state.phase !== "linux") return;
    removeEventListener("resize", resize);
    clearTimeout(resizing);
    view?.stop();
    machine?.stop();
    [view, machine] = [null, null];
    refuse(screenWords(error));
  };

  const enter = async () => {
    if (state.phase === "waking" || state.phase === "linux") return;
    state.phase = "waking";
    state.reason = "";
    broken = null;
    layer.hidden = false;
    note("Starting Linux");
    try {
      const [width, height] = size();
      // The first time, the app gets the image the release names and holds it to its names; it tells how far it is.
      const onProgress = (progress) => { if (state.phase === "waking") note(progressWords(progress)); };
      machine = await start(bridge, { id: MACHINE, manifest: await manifest(), onProgress, onFail: unseen, width, height });
      if (state.phase !== "waking") { machine.stop(); machine = null; return; }
      const canvas = el("canvas", { className: "linux-screen" });
      canvas.setAttribute("aria-label", "Linux desktop");
      fit(canvas, [width, height]);
      layer.replaceChildren(canvas);
      view = attach(canvas, machine.display);
      (view.canvas ?? canvas).focus();
      addEventListener("resize", resize);
      state.phase = "linux";
      if (broken) unseen(broken);
    } catch (error) {
      if (state.phase !== "waking") return;
      refuse(refusalWords(error));
    }
  };

  return {
    state,
    /** Whether coming in leads to Linux here: in the app, unless this tab chose Hologram's own desktop. */
    get can() { return entryPlan({ bridge, later: kept(LATER) }) === "linux"; },
    enter,
    leave() {
      removeEventListener("resize", resize);
      clearTimeout(resizing);
      view?.stop();
      machine?.stop();
      [view, machine] = [null, null];
      state.phase = "idle";
      hide();
    },
  };
}
