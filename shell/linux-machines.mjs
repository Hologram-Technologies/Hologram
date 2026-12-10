// The app's Linux machines as Q's to use (agent-machines.mjs's driver, machine-driver.mjs over the app's bridge), for
// the session of the chat page in the frame: an agent paired with Q reaches Linux through Q's tools, decided by Q's
// rules, and no longer pairs with the Linux tab on its own.
//
// The screen an agent looks at is the one the person sees: the canvas the Linux tab draws on (linux-view.html, a tab
// beside this page in the same frame, so of the same origin). Where no Linux tab is open there is no screen to give,
// and machine.look answers so; commands still run.
import { machineDriver } from "./machine-driver.mjs";

/** The canvas Linux is drawn on, in this page or in any tab of the frame around it; null when none is shown. */
export function linuxScreen(here = globalThis) {
  const inside = (doc) => { try { return doc?.querySelector?.("canvas.linux-screen") ?? null; } catch { return null; } };
  const own = inside(here.document);
  if (own) return own;
  let top = null;
  try { top = here.parent && here.parent !== here ? here.parent.document : null; } catch { return null; }
  for (const frame of top?.querySelectorAll?.("iframe") ?? []) {
    let doc = null;
    try { doc = frame.contentDocument; } catch { continue; }
    const canvas = inside(doc);
    if (canvas) return canvas;
  }
  return null;
}

/** The driver for Q's machine tools, or null where the app's machine bridge is not here (a browser). */
export function frameMachines(here = globalThis) {
  const bridge = here.hologramMachine ?? (() => { try { return here.parent?.hologramMachine ?? null; } catch { return null; } })();
  return machineDriver(bridge, { screen: () => linuxScreen(here) });
}
