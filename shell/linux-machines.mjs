// The app's Linux machines as Q's to use (agent-machines.mjs's driver, machine-driver.mjs over the app's bridge), for
// the session of the chat page in the frame: an agent paired with Q reaches Linux through Q's tools, decided by Q's
// rules, and no longer pairs with the Linux tab on its own.
//
// The screen an agent looks at is the one the person sees: the canvas the Linux tab draws on (linux-view.html, a tab
// beside this page in the same frame, so of the same origin). Where no Linux tab is open there is no screen to give,
// and machine.look answers so; commands still run.
import { machineDriver } from "./machine-driver.mjs";
import { labelOf } from "./store.mjs";
import { qFacts } from "./q-facts.mjs";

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

const reach = (here, name) => { try { return here[name] ?? (here.parent && here.parent !== here ? here.parent[name] : null) ?? null; } catch { return null; } };

/**
 * The driver for Q's machine tools, or null outside the app (a browser, where no machine runs). The app's bridge is
 * looked up at each call, not once: the chat page's session may be made before the app has defined it.
 */
/** The shell's own store, opened as Q's memory opens it, or null where that page part is not here. */
const storeHere = async () => { try { return await (await import("./window-frame-memory.mjs")).openMemoryStore(); } catch { return null; } };

export function frameMachines(here = globalThis, { facts = qFacts({ open: storeHere }) } = {}) {
  if (!reach(here, "hologramMachine") && !reach(here, "__TAURI_INTERNALS__")) return null;
  // One driver for as long as the app's bridge is the same object: it keeps the screen's last names, so a look
  // that names an earlier root is answered with what changed.
  let held = null, heldFor = null;
  const now = () => {
    const bridge = reach(here, "hologramMachine");
    if (bridge !== heldFor) { held = machineDriver(bridge, { screen: () => linuxScreen(here) }); heldFor = bridge; }
    if (!held) throw Object.assign(new Error("the app's machines are not ready yet: try again in a moment"), { code: "machines.none" });
    return held;
  };
  // Every call a driver may give (machine-driver.mjs): the watch and the keyboard and pointer too. One this app's
  // driver does not have is refused by name when called, not left out, since the driver is made only when asked.
  const call = (name) => async (...args) => {
    const driver = now();
    if (typeof driver[name] !== "function") throw Object.assign(new Error(`this app cannot ${name} a machine yet`), { code: "machines.unsupported" });
    const answer = await driver[name](...args);
    // What Q saw and did is kept as a fact (q-facts.mjs), after the call and without holding it up.
    if (facts) noted(name, args, answer);
    return answer;
  };
  const enc = new TextEncoder();
  const noted = (name, [id, ...rest], answer) => {
    if (name === "look" && answer) facts.note(id, "machine.look", { screen: answer.root ?? (answer.png ? labelOf(enc.encode(answer.png)) : null) });
    else if (name === "run") facts.note(id, "machine.run", { command: rest[0], out: answer?.out, err: answer?.err, code: answer?.status ?? null });
    else if (name === "type") facts.note(id, "machine.type", { text: rest[0] });
    else if (name === "key") facts.note(id, "machine.key", { keys: Array.isArray(rest[0]) ? rest[0].join("+") : rest[0] });
    else if (name === "point") facts.note(id, "machine.point", { action: rest[0]?.action ?? "click", to: rest[0]?.to ?? null });
  };
  return Object.freeze(Object.fromEntries(["list", "run", "look", "changed", "type", "key", "point", "record", "keep", "create", "remove", "node", "token"].map((name) => [name, call(name)])));
}
