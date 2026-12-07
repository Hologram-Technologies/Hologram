// boot.html: a Linux machine booted in this tab, its screen the page. The machine is base.json's debianSplash
// (machine/build-x64.mjs --debian-splash): Debian 13 snapshotted while its own plymouthd draws Hologram's theme on
// the display, so the splash is the first thing drawn, and the rest of the boot, systemd's, runs here, to the login
// prompt on tty1, where the canvas's keyboard logs in (root, no password).
//
//   boot.html#machine=blake3:<label>   the machine by its record's label, from machine/sources.json's places
//   boot.html                          the one this checkout's build made (machine/dist/machine.json)
//   #kappa=<url>                       a place of the link's own, asked first
//
// Every part is taken only if its bytes are its label (machine-app.mjs). window.boot says how far it got:
// { phase: "fetching" | "splash" | "booted" | "failed", machine, frames, console, error }.
import { fetchAcross, fetchMachine, startMachine } from "./machine-app.mjs";
import { attachDisplay } from "./machine-display.mjs";

const asked = new URLSearchParams(location.hash.slice(1));
const $ = (id) => document.getElementById(id);
const state = { phase: "fetching", machine: null, frames: 0, console: "", error: null };
globalThis.boot = state;
const say = (text) => { $("state").textContent = text; };

try {
  const listed = await fetch("./machine/sources.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const places = [...(asked.get("kappa") ? [asked.get("kappa")] : []), ...(Array.isArray(listed?.sources) ? listed.sources : []), "./machine/dist/kappa/"]
    .map((place) => new URL(place.endsWith("/") ? place : `${place}/`, location.href).href);
  const built = asked.get("machine") ? null : await fetch("./machine/dist/machine.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const name = asked.get("machine") ?? built?.debianSplash?.machine;
  if (!name) throw Object.assign(new Error("no machine: the link names none (#machine=blake3:…) and this checkout has not built one (node machine/build-x64.mjs --debian-splash)"), { code: "machine.name" });
  state.machine = name;
  say(`Fetching the machine ${name.slice(0, 19)}…`);
  const across = fetchAcross(places);
  const parts = await fetchMachine(name, { from: places[0], fetchBytes: across });
  if (parts.catalog) throw Object.assign(new Error("the label names a catalog of machines, not one machine"), { code: "machine.record" });
  parts.places = places;
  const machine = await startMachine(parts);
  addEventListener("pagehide", () => machine.stop());
  // The serial console: the kernel's and systemd's lines, and the login prompt that says the boot is done.
  machine.output((text) => {
    state.console = (state.console + text).slice(-65536);
    if (state.phase === "splash" && /login: $/.test(state.console)) {
      state.phase = "booted";
      say("Booted. Click the screen and log in as root (no password).");
    }
  });
  const screen = attachDisplay($("screen"), machine.display, { fit: true, onFrame: () => {
    state.frames++;
    if (state.phase !== "fetching") return;
    state.phase = "splash";
    say("Booting Debian 13: plymouthd's splash, drawn by the machine itself.");
  } });
  addEventListener("pagehide", () => screen.stop());
} catch (error) {
  state.phase = "failed";
  state.error = `${error.code ?? "error"}: ${error.message}`;
  say(`The machine did not start. ${state.error}`);
}
