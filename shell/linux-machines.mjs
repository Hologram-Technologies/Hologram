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
import { machineAct, roleOf, ANSWERS } from "./machine-act.mjs";
import { commandFacts, pathOf } from "./machine-command.mjs";
import { readTree, nodeAt, focusedOf } from "./machine-tree.mjs";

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

/** The pointer's place reaches the driver on the input call's absolute axis, 0..32767 across the screen (machine-driver.mjs). */
const AXIS = 32767;
/**
 * The structure the guest's holo-tree server keeps (machine/ubuntu/holo-tree), asked for only if it changed since the
 * change the app holds: "same" when nothing moved, else the change's number and the tree. With no live server (the
 * file touched within 3 seconds) the tree is read afresh.
 */
const treeSince = (seq) => `f=/run/user/1000/holo-tree; if [ -f $f.json ] && [ $(( $(date +%s) - $(stat -c %Y $f.json) )) -lt 3 ]; then s=$(cat $f.seq); if [ "$s" = "${/^[0-9.]+$/.test(seq) ? seq : "-"}" ]; then echo same; else echo "$s"; cat $f.json; fi; else holo-tree; fi`;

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
  // The screen as structure (machine-tree.mjs), read by the guest's holo-tree; null where the machine has no reader
  // (Alpine, or an Ubuntu image made before it). The κ of the tree each agent last saw, per machine: an act aimed by
  // an older one is aimed by a screen that has since changed.
  const seen = new Map();
  // The last tree each machine gave, with the guest's change number: only a change is copied across and hashed.
  const trees = new Map();
  const treeNow = async (driver, id) => {
    if (typeof driver.run !== "function") return null;
    try {
      const had = trees.get(id);
      const ran = await driver.run(id, treeSince(had?.seq ?? ""));
      if (ran?.status !== 0) return null;
      const out = ran.out.trim();
      if (out === "same" && had) return had.tree;
      const cut = out.indexOf("\n"), first = cut < 0 ? out : out.slice(0, cut);
      const numbered = /^[0-9.]+$/.test(first);
      const tree = readTree(numbered ? out.slice(cut + 1) : out);
      if (tree) trees.set(id, { seq: numbered ? first : "", tree });
      return tree;
    } catch { return null; }
  };
  // Every act an agent takes is judged first, by MachineAct's rules (machine-act.mjs): a run by where it writes; a
  // point, type or key by what it lands on and whether the screen it was aimed by is still the one there. Refused,
  // ask and look-again stop the act with the reason.
  const VERB = { point: 1, type: 2, key: 3, run: 4 };
  // The person's yes to this one call (core's confirm card, passed as { yes: true } in the call's options) lets an
  // act the judge would ask about go; it never lets a refused act go, nor one aimed by a screen that has changed.
  const judged = async (driver, name, [id, what, more]) => {
    let role = 0, path = 0, fresh = 0, once = false;
    const yes = [what, more].some((o) => o && typeof o === "object" && o.yes === true);
    // A run in a folder other than home reads its relative paths there, so it is not plainly home.
    if (name === "run") {
      const facts = commandFacts(what);
      path = more?.cwd && !pathOf(commandFacts(`touch ${more.cwd}/x`)) ? 0 : pathOf(facts);
      // Raising privilege or running a shell on fetched text is asked about each time: never a standing "always".
      once = facts.raises === 1 || facts.shellOnInput === 1;
    }
    else {
      const tree = await treeNow(driver, id);
      // A machine that cannot say what is on its screen is judged by the grant the person gave, as before.
      if (!tree) return;
      // A point by ref names a thing in the structure it was read from (its κ): fresh only while that is still the screen.
      // A ref is the thing's place in the structure, as a whole number or its digits (as a look gives it).
      const refAt = name === "point" && /^\d{1,5}$/.test(String(what?.ref ?? "")) ? Number(what.ref) : null;
      const byRef = refAt !== null;
      fresh = (byRef ? what.tree ?? seen.get(id) : seen.get(id)) === tree.kappa ? 1 : 0;
      const at = byRef ? (fresh ? tree.nodes[refAt] ?? null : null) : name === "point" ? nodeAt(tree, (what?.to?.x ?? -1) / AXIS, (what?.to?.y ?? -1) / AXIS) : focusedOf(tree);
      if (byRef && fresh && !at) throw Object.assign(new Error("no thing has that ref in the screen's structure: look again"), { code: "machine.ref" });
      // Aimed at its centre, on the driver's axis.
      if (byRef && fresh && at) { const [w, h] = tree.screen; what.to = { x: Math.round(((at.x + at.w / 2) / w) * AXIS), y: Math.round(((at.y + at.h / 2) / h) * AXIS) }; }
      role = roleOf(at?.role);
    }
    const answer = machineAct(1, VERB[name], role, path, fresh);
    if (answer === 0 || (answer === 1 && yes)) return;
    const why = answer === 2 ? "refused: an agent never acts into a password field"
      : answer === 3 ? "the screen has changed since your last look: look again, then act"
      : name === "run" ? "this command may write outside the home folder: ask the person, and let them run it or say yes"
      : "this lands somewhere that needs the person's yes (a terminal, or something unnamed): ask them first";
    throw Object.assign(new Error(why), { code: `machine.${ANSWERS[answer].replace(" ", "-")}`, answer: ANSWERS[answer], ...(answer === 1 && once ? { once: true } : {}) });
  };
  const call = (name) => async (...args) => {
    const driver = now();
    if (typeof driver[name] !== "function") throw Object.assign(new Error(`this app cannot ${name} a machine yet`), { code: "machines.unsupported" });
    if (name in VERB) await judged(driver, name, args);
    // A look reads the structure beside the picture, at the same time, so the agent's next act is judged against it.
    const [answer, tree] = await Promise.all([driver[name](...args), name === "look" ? treeNow(driver, args[0]) : null]);
    // Only the delta crosses: a structure the agent already holds (same κ) is named, not sent again.
    const held = tree && seen.get(args[0]) === tree.kappa;
    if (tree) seen.set(args[0], tree.kappa);
    // What Q saw and did is kept as a fact (q-facts.mjs), after the call and without holding it up.
    if (facts) noted(name, args, answer, tree);
    return tree && answer && typeof answer === "object" ? { ...answer, tree: held ? { kappa: tree.kappa, same: true } : { kappa: tree.kappa, screen: tree.screen, nodes: tree.nodes.map(({ ref, depth, role, name: n, x, y, w, h, focused }) => ({ ref, depth, role, name: n, x, y, w, h, ...(focused ? { focused } : {}) })) } } : answer;
  };
  const enc = new TextEncoder();
  const noted = (name, [id, ...rest], answer, tree) => {
    if (name === "look" && answer) facts.note(id, "machine.look", { screen: answer.root ?? (answer.png ? labelOf(enc.encode(answer.png)) : null), tree: tree?.bytes ?? null });
    else if (name === "run") facts.note(id, "machine.run", { command: rest[0], out: answer?.out, err: answer?.err, code: answer?.status ?? null });
    else if (name === "type") facts.note(id, "machine.type", { text: rest[0] });
    else if (name === "key") facts.note(id, "machine.key", { keys: Array.isArray(rest[0]) ? rest[0].join("+") : rest[0] });
    else if (name === "point") facts.note(id, "machine.point", { action: rest[0]?.action ?? "click", to: rest[0]?.to ?? null });
  };
  return Object.freeze(Object.fromEntries(["list", "run", "look", "changed", "type", "key", "point", "record", "keep", "create", "remove", "node", "token"].map((name) => [name, call(name)])));
}
