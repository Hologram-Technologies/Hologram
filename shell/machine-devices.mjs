// Linux on the person's devices, from any page that has the Holospace runtime: one call starts device sync on the
// person's Prism ID (front-session.mjs, no frame needed) and gives what a phone's view and a computer's switches need.
// The phone's frame (window-frame-phone.mjs, the Mobile session's) and Q call this; nothing here draws a menu.
//
//   const d = await machineDevices({ h });            h: the Holospace runtime (store, kernels)
//   d.peers()                                         the person's devices reached now: [{ device, path }]
//   await d.see(device)                               { device, id, machine } of that device's shared Linux
//   d.show(canvas, seen)                              draws it there and sends touches: { keys(items), stop() }
//                                                     keys([{ key, code, text, down }]): a phone keyboard's keys
//   d.sharing                                         on a device with the app's machine (the holder): share(on),
//                                                     control(device, on), forget(device), each giving state();
//                                                     state() is { id, offered, share, shown, control: [device keys] },
//                                                     kept in this browser; onSharing({ share, control }) hears each
//                                                     change as it happens. null elsewhere
//   d.on("peer", fn), d.stop()
// Control is only ever the holder's own press (machine-share.mjs); nothing that arrives over the link reaches it.
import { deviceSync } from "./device-sync.mjs";
import { frontSession } from "./front-session.mjs";
import { IMAGES } from "./linux-entry.mjs";
import { attachDisplay, keyEventsOf } from "./machine-display.mjs";
import { nativeDisplay } from "./machine-native-display.mjs";
import { machineSharing, openFromDevices } from "./machine-share.mjs";
import { netKernel } from "./net-kernel.mjs";
import { readRelay, relayLabel, stunOf } from "./relay.mjs";
import { labelOf } from "./store.mjs";

export const MACHINE_IDS = Object.freeze(Object.values(IMAGES).map((image) => image.id));

export async function machineDevices({ h, bridge = globalThis.hologramMachine ?? null, session = null, ids = MACHINE_IDS, onSharing = null } = {}) {
  const setting = await readRelay(h.store);
  if (setting.relay === null) throw Object.assign(new Error("relaying is off in this browser, so no other device can be reached"), { code: "sync.off" });
  const { identity, channel, expires } = session ?? (await frontSession());
  const ports = new Map();
  const admit = async (bytes, label) => (await h.kernels.admission.decide(`${labelOf(bytes) === label ? "matches" : "differs"} blake3 import none`)) === "accept";
  const sync = deviceSync({ identity, channel, store: h.store, admit, net: netKernel(h.kernels), stun: stunOf(setting), relay: true, ports, skip: async (label) => label === (await relayLabel(h.store)) });
  await sync.start();
  // Every image's machine is switched together; the first tells `onSharing` its state after each change.
  const sharings = bridge ? ids.map((id, i) => machineSharing({ ports, machine: bridge, id, onChange: i === 0 && onSharing ? (state) => onSharing({ share: state.share, control: state.control }) : null })) : null;
  const sharing = sharings && {
    share: (on) => sharings.map((s) => s.share(on))[0],
    control: (device, on) => sharings.map((s) => s.control(device, on))[0],
    forget: (device) => sharings.map((s) => s.forget(device))[0],
    state: () => sharings[0].state(),
  };
  return {
    expires,
    sharing,
    peers: () => sync.peers(),
    on: (type, fn) => sync.on(type, fn),
    see: (device) => openFromDevices({ peers: () => sync.peers().filter((p) => p.device === device), linkTo: (d) => sync.linkTo(d) }, ids),
    /** Draws `seen` on `canvas` at the canvas's own size in device pixels, and asks the machine for that size. */
    show(canvas, { id, machine }) {
      const ratio = globalThis.devicePixelRatio || 1;
      const box = canvas.getBoundingClientRect();
      machine.screen({ width: Math.floor(box.width * ratio / 8) * 8, height: Math.floor(box.height * ratio / 8) * 8 }).catch(() => {});
      const view = attachDisplay(canvas, nativeDisplay(machine, id));
      return {
        /** Keys from a keyboard that is not the canvas's (machine-display.mjs keyEventsOf): { sent, skipped }. */
        async keys(items) {
          const { events, skipped } = keyEventsOf(items);
          for (let at = 0; at < events.length; at += 256) await machine.input({ events: events.slice(at, at + 256) });
          return { sent: events.length, skipped };
        },
        stop() { view.stop?.(); machine.close(); },
      };
    },
    stop() { for (const s of sharings ?? []) s.stop(); sync.stop(); },
  };
}
