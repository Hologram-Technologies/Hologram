// screen.html: the machine's own graphical desktop, in a window that can go full screen. It is a machine of its own
// (machine/default.json's desktop: Alpine with Xfce, 1 GiB, 1024 by 768), run in this page's worker, so closing the
// window ends it. Two things are asked before a byte of it is fetched: the engine word, for this browser (its refusal
// is shown by its name, machine.engine, and nothing is started); and the person, by the Start button (a window the
// desktop reopens from an earlier visit starts nothing by itself). While the tab is hidden the visit word pauses it.
// Which devices can hold it is the profile word's to say, and that word is not here yet (the Compute work's): until
// it is, no device is refused for its size, and the window says so beside the button.
//
// window.desktopScreen says how far it got: { phase: deciding | offered | fetching | running | refused | failed,
// error, machine, frames, width, height }.
import { deviceLabels, holdToVisit, kernelWords, lines, parentMachine, REFUSALS, resumeMachine } from "./machine-home.mjs";
import { attachDisplay } from "./machine-display.mjs";

const $ = (id) => document.getElementById(id);
const out = { phase: "deciding", error: null, machine: null, frames: 0, width: 0, height: 0 };
globalThis.desktopScreen = out;
const say = (text, state = "wait") => { $("state").textContent = text; $("state").dataset.state = state; };
const failed = (error) => {
  out.error = { code: error?.code ?? "error", message: String(error?.message ?? error) };
  out.phase = out.error.code in REFUSALS ? "refused" : "failed";
  say(out.phase === "refused" ? `${out.error.message} The desktop is not started here. (${out.error.code})` : `The desktop did not start. ${out.error.code}: ${out.error.message}`, out.phase === "refused" ? "refused" : "fail");
};

const home = parentMachine();
// On its own, this page asks the same kernels itself: the engine word.
const decide = home ? home.decide : kernelWords();
try {
  if (home) out.machine = await home.desktop();
  else {
    const engine = await decide("engine", lines.engine(deviceLabels()));
    if (engine !== "tab") throw Object.assign(new Error(REFUSALS[engine] ?? `the engine word answered ${JSON.stringify(engine)}`), { code: engine in REFUSALS ? engine : "machine.kernel" });
    out.machine = (await fetch(new URL("./machine/default.json", import.meta.url)).then((r) => r.json())).desktop.machine;
  }
  out.phase = "offered";
  say("", "ok");
  $("offer").hidden = false;
} catch (error) { failed(error); }

$("start").addEventListener("click", async () => {
  $("offer").hidden = true;
  out.phase = "fetching";
  say(`Fetching the desktop's machine ${out.machine.slice(0, 19)}… by its label.`);
  try {
    const { machine } = await resumeMachine(out.machine);
    addEventListener("pagehide", () => machine.stop());
    const release = holdToVisit({ decide, machine });
    addEventListener("pagehide", release);
    $("mount").hidden = false;
    $("foot").hidden = false;
    $("label").textContent = `Machine ${out.machine.slice(0, 19)}…`;
    say("Resumed. Waiting for its first frame.");
    const screen = attachDisplay($("screen"), machine.display, { fit: true, onFrame: (frame) => {
      out.frames += 1;
      out.width = frame.width;
      out.height = frame.height;
      if (out.phase === "running") return;
      out.phase = "running";
      say("", "ok");
    } });
    addEventListener("pagehide", () => screen.stop());
  } catch (error) { failed(error); }
}, { once: true });

$("full").addEventListener("click", () => { $("mount").requestFullscreen?.().then(() => $("screen").focus()).catch(() => {}); });
