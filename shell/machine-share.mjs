// The person's two switches for a machine seen from their other devices (machine-link.mjs), and the viewer's way in.
//
// On the device that runs the machine (the holder):
//   share     "Share to my devices": the machine's view (screen and size) is offered to the person's own devices.
//             It is also offered, without the switch, while the machine is shown on this device (`shown(true)`), as
//             the core session set it: what the person has on screen here they may see on their phone.
//   control   "Control from this device", one per device: keys and the pointer from that device. Off by default,
//             kept per device, removable, and only ever set by the person's own press here. Nothing that arrives
//             over the link reaches these functions.
// The switches are kept in this browser (`keep`, localStorage by default), by machine and device, so a device given
// control keeps it across visits until the person takes it away.
//
// On a viewing device (a phone): `openFromDevices(sync, id)` asks each of the person's devices reached directly for
// the machine's view and gives the first that answers, as an object nativeDisplay draws (machine-link.mjs).
import { remoteMachine, shareMachine } from "./machine-link.mjs";

const KEY = "holo.machine-share/1";
const fail = (code, message) => Object.assign(new Error(message), { code });

/** localStorage, or a map in memory where there is none or it throws. */
export function keepHere(storage = globalThis.localStorage) {
  const memory = new Map();
  return {
    get(key) { try { const v = storage?.getItem(key); if (v !== null && v !== undefined) return v; } catch { /* memory */ } return memory.get(key) ?? null; },
    set(key, value) { memory.set(key, value); try { storage?.setItem(key, value); } catch { /* memory only */ } },
  };
}

/**
 * The holder's switches for machine `id`, run here through the app's bridge `machine`, shared into `ports` (the map
 * device sync answers streams from). Gives share(on), shown(on), control(device, on), state() and stop().
 */
export function machineSharing({ ports, machine, id, keep = keepHere(), onChange = null }) {
  const key = `${KEY}/${id}`;
  const read = () => {
    try {
      const kept = JSON.parse(keep.get(key) ?? "{}");
      return { share: kept.share === true, control: Array.isArray(kept.control) ? kept.control.filter((d) => typeof d === "string" && d) : [] };
    } catch { return { share: false, control: [] }; }
  };
  let kept = read();
  let shownHere = false;
  let sharing = null;
  const save = () => keep.set(key, JSON.stringify(kept));
  const apply = () => {
    const offer = kept.share || shownHere;
    if (offer && !sharing) sharing = shareMachine(ports, machine, id);
    if (!offer && sharing) { sharing.stop(); sharing = null; }
    if (sharing) {
      for (const device of sharing.controllers) if (!kept.control.includes(device)) sharing.control(device, false);
      for (const device of kept.control) sharing.control(device, true);
    }
    try { onChange?.(state()); } catch { /* the listener's own */ }
  };
  const state = () => ({ id, offered: sharing !== null, share: kept.share, shown: shownHere, control: [...kept.control] });
  apply();
  return {
    state,
    /** "Share to my devices": the person's own press. */
    share(on) { kept = { ...kept, share: on === true }; save(); apply(); return state(); },
    /** Whether the machine is on screen on this device now: the page that shows it says so. */
    shown(on) { shownHere = on === true; apply(); return state(); },
    /** "Control from this device" for `device`: the person's own press, here. */
    control(device, on) {
      if (typeof device !== "string" || !device) throw fail("machine-share.device", "control is turned on for one named device");
      const rest = kept.control.filter((d) => d !== device);
      kept = { ...kept, control: on === true ? [...rest, device] : rest };
      save();
      apply();
      return state();
    },
    /** A device removed from the person's Prism ID: its control is dropped at once, so a key never inherits it. */
    forget(device) { if (kept.control.includes(device)) { kept = { ...kept, control: kept.control.filter((d) => d !== device) }; save(); apply(); } return state(); },
    stop() { sharing?.stop(); sharing = null; },
  };
}

/**
 * A machine from one of the person's devices, over device sync (`sync.peers()`, `sync.linkTo(device)`): the first of
 * `ids` that a device reached directly shares, as { device, id, machine }, or a refusal `machine-share.none`.
 */
export async function openFromDevices(sync, ids, { within = 15_000 } = {}) {
  const names = Array.isArray(ids) ? ids : [ids];
  const reached = (sync?.peers?.() ?? []).filter((p) => p.path === "direct");
  const tried = [];
  for (const { device } of reached) {
    const link = sync.linkTo(device);
    if (!link) continue;
    for (const id of names) {
      try { return { device, id, machine: await remoteMachine(link, id, { within }) }; } catch (error) { tried.push(error?.code ?? "failed"); }
    }
  }
  throw Object.assign(fail("machine-share.none", reached.length ? "none of your devices shares its Linux now" : "no other device of yours is reached directly now"), { tried });
}
