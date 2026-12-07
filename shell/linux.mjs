// linux.html: the System Console. A terminal on the console of the site's Linux machine (machine-home.mjs): the
// desktop's own machine when this page is one of its windows, else one this page starts by the same words. Opening it
// is asking for the machine, so one that waits asleep is woken. A refusal is shown by its name; nothing stands in for it.
//
// window.linux says how far it got: { phase, error, machine, screen(), type(text) }.
import { homeMachine, sentence } from "./machine-home.mjs";
import { openTerminal, screenOf } from "./terminal.mjs";

const $ = (id) => document.getElementById(id);
const home = homeMachine();
const linux = { phase: home.state.phase, error: null, machine: null, screen: () => [], type: () => {} };
globalThis.linux = linux;
let open = false;
const show = (state) => {
  // Once the terminal is on the machine's console the window is open; the machine's own state (paused, awake) is in the sentence.
  linux.phase = open ? "open" : state.phase;
  linux.machine = state.machine;
  const text = sentence(state);
  $("state").textContent = text;
  $("state").dataset.state = state.phase === "refused" ? "refused" : state.phase === "failed" ? "fail" : text ? "wait" : "ok";
  $("label").textContent = state.machine ? `Machine ${state.machine.slice(0, 19)}…` : "";
};
const off = home.on(show);
show(home.state);
try {
  const term = await openTerminal($("term"), { convertEol: false });
  linux.screen = () => screenOf(term);
  const tty = await home.terminal((text) => term.write(text));
  term.onData((data) => { tty.write(data); });
  term.onResize(({ cols, rows }) => { tty.resize(cols, rows); });
  tty.resize(term.cols, term.rows);
  linux.type = (text) => tty.write(text);
  addEventListener("pagehide", () => { tty.close(); off(); });
  show(home.state);
  term.focus();
  open = true;
  linux.phase = "open";
} catch (error) {
  linux.error = { code: error?.code ?? "error", message: String(error?.message ?? error) };
  show(home.state);
  if (home.state.phase !== "refused" && home.state.phase !== "failed") { $("state").textContent = `The console did not open. ${linux.error.code}: ${linux.error.message}`; $("state").dataset.state = "fail"; }
}
