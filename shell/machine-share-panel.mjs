// "Linux on your devices", in the space page's Your devices panel: the person's switches on the computer that runs the
// machine, and on any of their devices a way to see (and, once allowed, touch) the Linux of another.
//
// On a device with the app's machine bridge (the holder): "Share this computer's Linux with my devices", and for each
// of the person's devices reached now, "Control from <device>": off by default, kept per device, removable. Both are
// changed only by a press here (machine-share.mjs); nothing that arrives over the link reaches them.
// On every device: for each device reached directly, "See its Linux", which draws that machine full-window with the
// same nativeDisplay and attachDisplay the app's own Linux uses (machine-link.mjs carries it, every frame checked).
import { IMAGES, screenSize } from "./linux-entry.mjs";

const IDS = Object.values(IMAGES).map((image) => image.id);
const short = (device) => `${String(device).slice(7, 19)}…`;
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };

/**
 * `root` is where the switches are drawn; `devices` gives `ports` (the map device sync answers streams from),
 * `peers()` and `linkTo(device)`. `bridge` is the app's machine bridge, absent in a browser.
 */
export function startMachineSharePanel({ root, devices, bridge = globalThis.hologramMachine ?? null, ids = IDS }) {
  let sharings = null; // one machineSharing for each image id, on the holder only
  let viewing = null;
  const ready = bridge ? import("./machine-share.mjs").then(({ machineSharing }) => {
    sharings = ids.map((id) => machineSharing({ ports: devices.ports, machine: bridge, id }));
    paint();
  }) : Promise.resolve();

  const shared = () => Boolean(sharings?.[0]?.state().share);
  const controls = (device) => Boolean(sharings?.[0]?.state().control.includes(device));

  const open = async (device, button) => {
    button.disabled = true;
    button.textContent = "Opening…";
    try {
      const [{ openFromDevices }, { nativeDisplay }, { attachDisplay }] = await Promise.all([import("./machine-share.mjs"), import("./machine-native-display.mjs"), import("./machine-display.mjs")]);
      const found = await openFromDevices({ peers: () => [{ device, path: "direct" }], linkTo: devices.linkTo }, ids);
      show(found, nativeDisplay, attachDisplay);
    } catch (error) {
      button.textContent = error?.code === "machine-share.none" ? "Not shared now" : "Could not open";
      setTimeout(() => { drawn = null; paint(); }, 2500);
      return;
    }
  };

  const show = ({ device, id, machine }, nativeDisplay, attachDisplay) => {
    close();
    const layer = el("div", { className: "machine-view" });
    Object.assign(layer.style, { position: "fixed", inset: "0", zIndex: "50", background: "#000", display: "flex", flexDirection: "column" });
    const bar = el("div", {}, el("span", { textContent: `Linux on ${short(device)}` }), el("button", { type: "button", textContent: "Close", onclick: () => close() }));
    Object.assign(bar.style, { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", padding: "0.25rem 0.75rem", color: "#fff", font: "13px system-ui" });
    const room = el("div");
    Object.assign(room.style, { flex: "1", minHeight: "0", overflow: "hidden" });
    const canvas = el("canvas", { className: "linux-screen" });
    canvas.setAttribute("aria-label", "Linux from another of your devices");
    room.append(canvas);
    layer.append(bar, room);
    document.body.append(layer);
    const ratio = () => globalThis.devicePixelRatio || 1;
    const fit = () => {
      const box = room.getBoundingClientRect();
      const [width, height] = screenSize(box.width, box.height, ratio());
      Object.assign(canvas.style, { width: `${width / ratio()}px`, height: `${height / ratio()}px` });
      machine.screen({ width, height }).catch(() => {});
    };
    let resizing = 0;
    const onResize = () => { clearTimeout(resizing); resizing = setTimeout(fit, 150); };
    fit();
    const display = nativeDisplay(machine, id, { onFail: () => close() });
    const attached = attachDisplay(canvas, display);
    (attached.canvas ?? canvas).focus?.();
    addEventListener("resize", onResize);
    viewing = { layer, stop() { removeEventListener("resize", onResize); clearTimeout(resizing); attached.stop?.(); machine.close(); layer.remove(); } };
  };
  const close = () => { viewing?.stop(); viewing = null; };

  // Drawn again only when what it shows changed: device sync tells of its devices often, and a box redrawn under a
  // press would lose it.
  let drawn = null;
  const paint = () => {
    const reached = (devices.peers?.() ?? []).filter((p) => p.path === "direct");
    const now = JSON.stringify([sharings === null, shared(), reached.map((p) => [p.device, controls(p.device)])]);
    if (now === drawn && root.childElementCount > 0) return;
    drawn = now;
    const parts = [el("h3", { textContent: "Linux on your devices" })];
    if (bridge) {
      const share = el("input", { type: "checkbox", checked: shared(), disabled: sharings === null, onchange: () => { for (const s of sharings) s.share(share.checked); paint(); } });
      parts.push(el("label", {}, share, " Share this computer's Linux with my devices"));
      if (shared()) {
        parts.push(el("p", { textContent: reached.length ? "Seeing it never gives control: tick a device to let it type and point." : "No other device of yours is reached directly now." }));
        for (const { device } of reached) {
          const box = el("input", { type: "checkbox", checked: controls(device), onchange: () => { for (const s of sharings) s.control(device, box.checked); paint(); } });
          parts.push(el("label", {}, box, ` Control from ${short(device)}`));
        }
      }
    }
    for (const { device } of reached) {
      const button = el("button", { type: "button", textContent: `See Linux on ${short(device)}` });
      button.onclick = () => open(device, button);
      parts.push(el("p", {}, button));
    }
    root.replaceChildren(...parts);
  };
  paint();
  /** A device removed from the person's Prism ID: dropped from every machine's control list in this one step. */
  const forget = (device) => { for (const s of sharings ?? []) s.forget(device); drawn = null; paint(); };
  return { paint, ready, close, forget, get viewing() { return viewing !== null; } };
}
