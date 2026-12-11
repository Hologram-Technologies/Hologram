// The host's machine driver for the agent's machine tools (agent-machines.mjs), over the app's own bridge
// (window.hologramMachine, desktop-tauri/src-tauri/src/machine.rs). It gives an agent what the page already has:
// the machines there are, a command run in one, and the screen as the page draws it. It makes, removes and joins
// nothing: the cluster's verbs are not the app's yet, and each says so by name.
//
// `bridge` is window.hologramMachine. `screen(id)` gives the canvas the page draws machine `id` on, or null when it
// is not on screen; the picture is that canvas as a PNG, so what an agent sees is what the person sees.
/** The most pixels a look gives on its long side. */
export const LOOK_MAX = 1600;
// Control (agent-machines.mjs machine.type, machine.key, machine.point), when the bridge has it: typed text through
// the app's type call; keys and the pointer as the input call's events (evdev codes, the screen 0..32767 across).
const BUTTON = Object.freeze({ left: 0x110, right: 0x111, middle: 0x112 });
/** A position in a picture `width` x `height` as the input call's absolute axis, 0..32767 across the screen. */
export const axisOf = (at, across) => Math.max(0, Math.min(32767, Math.round((at / Math.max(1, across - 1)) * 32767)));
export function machineDriver(bridge, { screen = () => null } = {}) {
  if (!bridge || typeof bridge.list !== "function" || typeof bridge.run !== "function") return null;
  const not = (what) => async () => { throw Object.assign(new Error(`this app does not ${what} yet`), { code: "cluster.unsupported" }); };
  return Object.freeze({
    async list() {
      // The app's list is its record of each machine; whether one is awake now is asked of each (asleep, waking,
      // awake, sleeping), and one the engine does not hold now is absent.
      const said = await bridge.list();
      const records = Array.isArray(said?.machines) ? said.machines : Object.entries(said?.machines ?? {}).map(([id, r]) => ({ id, ...r }));
      const state = async (id) => { try { const now = typeof bridge.state === "function" ? await bridge.state({ id }) : null; return typeof now === "string" ? now : String(now?.state ?? "absent"); } catch { return "absent"; } };
      return Promise.all(records.map(async (m) => ({ id: String(m.id), state: await state(String(m.id)), kind: String(m.kind ?? "desktop") })));
    },
    async run(id, command, { cwd = "", timeoutMs = 60000 } = {}) {
      const done = await bridge.run({ id, command, cwd, timeout_ms: timeoutMs });
      return { status: done?.code ?? null, out: String(done?.stdout ?? ""), err: String(done?.stderr ?? "") };
    },
    async look(id) {
      const canvas = screen(id);
      if (!canvas || typeof canvas.toDataURL !== "function" || !canvas.width || !canvas.height) return null;
      // A screen larger than LOOK_MAX on its long side is drawn smaller first: a whole high-density screen as PNG text
      // can pass what one message to the bridge may hold, and an agent's image reader shrinks it about that far anyway.
      // `screen` then says the screen's own size, so a point in the picture can be put back on the screen.
      const scale = Math.min(1, LOOK_MAX / Math.max(canvas.width, canvas.height));
      const small = scale < 1 ? canvas.ownerDocument?.createElement?.("canvas") : null;
      if (small) {
        small.width = Math.max(1, Math.round(canvas.width * scale)); small.height = Math.max(1, Math.round(canvas.height * scale));
        small.getContext("2d").drawImage(canvas, 0, 0, small.width, small.height);
      }
      const shown = small ?? canvas;
      const url = shown.toDataURL("image/png");
      return { png: url.slice(url.indexOf(",") + 1), width: shown.width, height: shown.height, ...(small ? { screen: { width: canvas.width, height: canvas.height } } : {}) };
    },
    ...(typeof bridge.input === "function" && typeof bridge.type === "function" ? {
      async type(id, text) { await bridge.type({ id, text }); return true; },
      /** `codes`: evdev key codes held together, pressed in order and let go in reverse. */
      async key(id, codes) {
        await bridge.input({ id, events: [...codes.map((code) => ({ kind: "key", code, down: true })), ...[...codes].reverse().map((code) => ({ kind: "key", code, down: false }))] });
        return true;
      },
      /** `to` and `from`: { x, y } on the absolute axis; `button`: left, right or middle; `action`: move, click, double or drag. */
      async point(id, { to, from = null, button = "left", action = "click" }) {
        const code = BUTTON[button] ?? BUTTON.left;
        const move = (p) => ({ kind: "move", x: p.x, y: p.y });
        const press = (down) => ({ kind: "button", code, down });
        const events = action === "move" ? [move(to)]
          : action === "drag" ? [move(from), press(true), move(to), press(false)]
          : action === "double" ? [move(to), press(true), press(false), press(true), press(false)]
          : [move(to), press(true), press(false)];
        await bridge.input({ id, events });
        return true;
      },
    } : {}),
    record: async () => null,
    keep: not("keep a cluster's record"),
    create: not("make a machine for an agent"),
    remove: not("remove a machine for an agent"),
    node: not("hold a node image"),
    token: not("hold a cluster's token"),
  });
}
