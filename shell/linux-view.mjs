// The Linux view alone, for the window frame to hold (window-frame.html frames this page as linux-view.html?framed):
// the machine's screen and the card that pairs an outside agent with it, and nothing else. The screen is
// linux-entry.mjs's and the card linux-agent.mjs's, the same two the home page uses, so there is one implementation.
//
// The app gives window.hologramMachine to the window's top page only. Framed by a page of Hologram's own origin, this
// page uses that page's machine: both are one origin, so its calls and their callbacks are made directly. A machine
// already awake is attached to (the app's wake of an awake machine answers the same machine), never started twice.
//
// It has no menu of its own. The frame says what the person chose, as its pages do, { hologramFrame: 1, type, … }:
//   linux.image  { image }   use this image ("alpine" or "ubuntu") from now on, and show it if nothing is shown
//   linux.wake               show Linux (it is shown when the page opens; this is for after linux.sleep)
//   linux.sleep              put the machine to sleep and show nothing
//   linux.agent              open the card that pairs an agent on this computer with the machine
// and this page tells the frame, when any of it changes:
//   linux.state  { machine, image, phase, reason, agent, pushed, looked, failed, error, stats }
// phase is idle, waking, linux or refused (linux-entry.mjs); agent is the bridge's state (off, connecting, pairing,
// paired, refused, unreachable). Only a message from the page that frames this one, of this origin, is read.
import { startLinuxAgent } from "./linux-agent.mjs";
import { IMAGES, sizeHere, startLinuxEntry } from "./linux-entry.mjs";

export const SAYS = Object.freeze({ image: "linux.image", wake: "linux.wake", sleep: "linux.sleep", agent: "linux.agent", state: "linux.state" });

/** The machine: this page's own when it is the window's top page, else that of the page framing it, when that page is of this origin. */
export function machineOf(win = globalThis) {
  if (win.hologramMachine) return win.hologramMachine;
  try { return win.parent && win.parent !== win && win.parent.location.origin === win.location.origin ? win.parent.hologramMachine ?? null : null; }
  catch { return null; } // another origin's page frames this one: its machine is not this page's to read
}

/** What a message asks, or null: the frame's own words only, from the page that frames this one, of this origin. */
export function asked(event, { parent, origin }) {
  if (!parent || event.source !== parent || event.origin !== origin) return null;
  const said = event.data;
  if (!said || said.hologramFrame !== 1 || typeof said.type !== "string") return null;
  if (said.type === SAYS.image) return typeof said.image === "string" && Object.hasOwn(IMAGES, said.image) ? { act: "image", image: said.image } : null;
  if (said.type === SAYS.wake) return { act: "wake" };
  if (said.type === SAYS.sleep) return { act: "sleep" };
  if (said.type === SAYS.agent) return { act: "agent" };
  return null;
}

/**
 * The machine as given, counting what it sends the screen: `seen.pushed` frames the app pushed (watch), `seen.looked`
 * looks answered, `seen.failed` calls that threw, and the last failure's words. An installed app has no console, so
 * this is how a person's screen says whether frames arrive at all. Every other call is the machine's own.
 */
export function counted(machine, seen = { pushed: 0, looked: 0, failed: 0, error: "" }) {
  if (!machine) return { machine, seen };
  const failed = (error) => { seen.failed += 1; seen.error = String(error?.message ?? error).slice(0, 200); throw error; };
  // A plain object of the machine's own calls, each bound to it: the app's machine is frozen, and a proxy may not
  // answer a frozen object's property with anything but the property itself.
  const wrapped = {};
  for (const name of Object.keys(machine)) {
    const value = machine[name];
    if (typeof value !== "function") { wrapped[name] = value; continue; }
    if (name === "watch") wrapped[name] = (ask, hear, ...rest) => { try { return Promise.resolve(value.call(machine, ask, (...given) => { seen.pushed += 1; return hear(...given); }, ...rest)).catch(failed); } catch (error) { return failed(error); } };
    else if (name === "look") wrapped[name] = (...asks) => { try { return Promise.resolve(value.apply(machine, asks)).then((answer) => { seen.looked += 1; return answer; }, failed); } catch (error) { return failed(error); } };
    else wrapped[name] = value.bind(machine);
  }
  return { machine: wrapped, seen };
}

/** What the frame is told: facts only, bounded. `seen`, when given, adds what the screen has received and what failed. */
export function stateSaid({ machine, linux, agent, seen = null, error = "" }) {
  const said = { hologramFrame: 1, type: SAYS.state, machine: Boolean(machine), image: linux.state.image, phase: linux.state.phase, reason: String(linux.state.reason ?? "").slice(0, 300), agent: String(agent.state().at ?? "off") };
  if (seen) Object.assign(said, { pushed: seen.pushed, looked: seen.looked, failed: seen.failed, error: String(error || seen.error || "").slice(0, 200) });
  // The entry's own count of its screen (linux-entry.mjs stats): numbers and short words only.
  const stats = typeof linux.stats === "function" ? linux.stats() : null;
  if (seen && stats && typeof stats === "object") said.stats = Object.fromEntries(Object.entries(stats).slice(0, 16).filter(([, v]) => typeof v === "number" || typeof v === "string" || typeof v === "boolean").map(([k, v]) => [String(k).slice(0, 24), typeof v === "string" ? v.slice(0, 200) : v]));
  return said;
}

/** What a person is told when Linux runs and nothing is drawn: one plain sentence. */
export const BLANK = "Linux is running, but its screen has not arrived yet.";

/** The same, for whoever looks closer (the line's tooltip; the frame is told it too): what arrived, how it draws, what went wrong. */
export function blankDetail(stats, seen, wrong = "") {
  const why = wrong || stats.drawError || stats.lookError || seen.error || "";
  return `Drawing by ${stats.backend ?? "nothing"}; pictures pushed ${seen.pushed}, asked for ${seen.looked}, asked late ${stats.askedLate ?? 0}, draws tried ${stats.requests ?? 0}, failed ${stats.failures ?? 0}.${why ? ` ${String(why).slice(0, 200)}` : ""}`;
}

/** The ground the frame names in the address (?ground=rrggbb), or null. */
export function groundOf(search) {
  const hex = new URLSearchParams(search).get("ground") ?? "";
  return /^[0-9a-f]{6}$/i.test(hex) ? `#${hex.toLowerCase()}` : null;
}

function start() {
  const { machine, seen } = counted(machineOf());
  const framed = window.parent !== window;
  // What goes wrong on this page with nobody to read a console: the last error's words, told to the frame.
  let wrong = "";
  addEventListener("error", (event) => { wrong = String(event.message ?? event.error ?? "error").slice(0, 200); });
  addEventListener("unhandledrejection", (event) => { wrong = String(event.reason?.message ?? event.reason ?? "rejected").slice(0, 200); });
  const drawing = () => (globalThis.navigator?.gpu ? "" : "this page has no WebGPU; ");
  const ground = groundOf(location.search);
  if (ground) document.documentElement.style.setProperty("--ground", ground);
  const layer = document.getElementById("linux-entry");
  let told = "";
  const tell = () => {
    if (!framed) return;
    const now = stateSaid({ machine, linux, agent, seen, error: wrong ? drawing() + wrong : "" });
    const key = JSON.stringify(now);
    if (key !== told) { told = key; window.parent.postMessage(now, location.origin); }
  };
  // The entry says each change of phase (onState) and of image (onImage); the frame is told then.
  const linux = startLinuxEntry({ layer, bridge: machine, size: sizeHere, onImage: () => tell(), onState: () => queueMicrotask(tell) });
  const agent = startLinuxAgent({ card: document.getElementById("linux-agent"), button: null, open: async () => {
    if (!machine) return null;
    const [{ linuxBridge }, { openPinnedKernels }] = await Promise.all([import("./agent-page.bundle.mjs"), import("./api.mjs")]);
    return linuxBridge({ kernels: await openPinnedKernels(), machine, screen: () => layer.querySelector("canvas.linux-screen") });
  } });
  globalThis.hologramLinuxEntry = linux;
  globalThis.hologramLinuxAgent = agent;
  const settled = (work) => Promise.resolve(work).then(tell, tell);
  addEventListener("message", (event) => {
    const ask = asked(event, { parent: framed ? window.parent : null, origin: location.origin });
    if (!ask) return;
    // Choosing an image shows Linux: choosing the one already in use changes nothing by itself (linux-entry's choose),
    // so after a sleep it is woken here. The frame's menu has no Wake of its own; an image is how a person comes back.
    if (ask.act === "image") settled(Promise.resolve(linux.choose(ask.image)).then(() => (linux.state.phase === "idle" ? linux.enter() : null)));
    else if (ask.act === "wake") settled(linux.state.phase === "idle" || linux.state.phase === "refused" ? linux.enter() : null);
    else if (ask.act === "sleep") settled(linux.leave());
    else settled(agent.connect());
  });
  // The agent's card says nothing of its own changes (paired, refused, gone), so the bridge's state is read twice a
  // second and told only when it differs. The entry's phase needs no such look: it says each change itself.
  setInterval(tell, 500);
  // Linux said to be on screen with no picture drawn for five seconds is told to the person in one sentence, on this
  // page: a blank pane says nothing. The line goes when a frame is drawn.
  const none = document.getElementById("linux-blank");
  let since = 0;
  setInterval(() => {
    const stats = typeof linux.stats === "function" ? linux.stats() : null;
    const blank = linux.state.phase === "linux" && stats && !(stats.frames > 0);
    since = blank ? since || Date.now() : 0;
    const late = blank && Date.now() - since > 5000;
    // Only a screen that stays blank is said, in one sentence; an error while Linux draws is the frame's to hear.
    none.hidden = !late;
    if (late) { none.textContent = BLANK; none.title = blankDetail(stats, seen, wrong); }
  }, 1000);
  if (machine) settled(linux.enter());
  else { document.getElementById("linux-none").hidden = false; tell(); }
}

if (typeof document !== "undefined" && document.getElementById("linux-entry")) start();
