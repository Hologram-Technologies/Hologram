// The Linux tab in a browser (owner 2026-12-13, "stream it"): the Linux that runs in the person's Hologram app, on
// their own computer, drawn here and touched from here. Nothing runs in the page. The devices are found and the screen
// carried by machine-devices.mjs, which the frame loads (window-frame.mjs is on the list of pages that may sign a
// device session; this file is not, and is handed what the frame loaded).
//
// What each state says and offers is FrameLinuxSurface (ui/app/src): one card a state, its sentence and its presses.
// This file only draws the card of the state it is in, and maps what happened to a state by name.
const STATE_OF = { "front.identity": "signin", "sync.off": "off", "account.offline": "off", "machine-share.none": "none" };
const WAIT = 12_000;

/**
 * `rows` is the surface; `load()` gives machineDevices' answer; `notice(text, actions)` draws a sentence with its
 * buttons; `carry(line)` carries a press out. Gives { node, state(), start(), stop() }.
 */
export function linuxStream({ rows, load, notice, carry, el }) {
  const node = el("div", { class: "empty linux-stream" });
  const canvas = el("canvas", { class: "linux-screen", tabindex: "0" });
  canvas.setAttribute("aria-label", "Linux on your computer");
  let state = "", devices = null, view = null, run = 0, waiting = 0, trying = false;
  const set = (name) => {
    state = name; node.dataset.state = name;
    const kids = rows.filter((e) => e.parent === `linux-${name}`);
    const says = kids.find((e) => e.slot === "card-description")?.text ?? "";
    const acts = kids.filter((e) => e.slot === "button").map((e) => {
      const b = el("button", { class: e.variant === "default" ? "act main" : "act", type: "button", text: e.text });
      b.addEventListener("click", (event) => { event.stopPropagation(); carry(e.action); });
      return b;
    });
    node.replaceChildren(...(name === "shown" ? [canvas] : [notice(says, acts)]));
  };
  const failed = (error) => set(STATE_OF[error?.code] ?? "failed");
  const attempt = async (mine) => {
    if (view || trying || !devices) return;
    trying = true;
    try {
      for (const { device, path } of devices.peers()) {
        if (path !== "direct") continue;
        let seen = null;
        try { seen = await devices.see(device); } catch (error) { if (error?.code !== "machine-share.none") throw error; continue; }
        if (mine !== run) { seen.machine.close(); return; }
        clearTimeout(waiting);
        set("shown");
        view = devices.show(canvas, seen);
        canvas.focus();
        return;
      }
    } catch (error) { if (mine === run) failed(error); } finally { trying = false; }
  };
  // Signed in since? Looked at again while the tab waits for a sign-in and the page is seen; nothing runs otherwise.
  const again = setInterval(() => { if (state === "signin" && document.visibilityState === "visible" && node.isConnected) start(true); }, 4000);
  void again;
  const stop = () => { run += 1; clearTimeout(waiting); view?.stop(); view = null; devices?.stop(); devices = null; state = ""; };
  const start = async (quiet = false) => {
    stop();
    const mine = run;
    if (quiet) state = node.dataset.state; else set("looking");
    try {
      const made = await load();
      if (mine !== run) { made.stop(); return; }
      devices = made;
      made.on("peer", () => attempt(mine));
      waiting = setTimeout(() => { if (mine === run && !view) set("none"); }, WAIT);
      await attempt(mine);
    } catch (error) { if (mine === run) failed(error); }
  };
  return { node, state: () => state, start, stop };
}
