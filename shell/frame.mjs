// The window as a browser-like frame: the panel's tabs across the top, its bar with the one field under them, the tab's
// page below, edge to edge, and Q's chat as a panel at the side. It is the same panel (agents-aside.mjs) and the same
// chat, laid out the other way round: no tab, button or rule of its own. The layout is agents.html's `body.frame`.
//
// On in the desktop app whenever its core gives `hologramWindow`, which it does only when it has taken the system's
// frame from the window (not built yet: desktop-tauri/). In a plain browser it is off unless asked for, to try it:
// `?frame` in the address turns it on and keeps it on for this browser, `?frame=0` turns it off.

export const KEY = "holospace.frame";
const Q_KEY = "holospace.frame.q";

/** Whether the frame is on: always in the app's frameless window; else the address (`?frame`, `?frame=0`), else what this browser kept. */
export function frameOn({ search = "", stored = null, app = false } = {}) {
  if (app) return true; // the app's window has no frame of the system's: this is its frame, whatever the address says
  const asked = new URLSearchParams(search).get("frame");
  if (asked === "0") return false;
  if (asked !== null) return true;
  return stored === "1";
}

const keep = (storage, key, value) => { try { if (value === null) storage.removeItem(key); else storage.setItem(key, value); } catch {} };
const kept = (storage, key) => { try { return storage.getItem(key); } catch { return null; } };

/**
 * Lays the page out as the frame, when it is on. `panel` is agents-aside's: { isOpen(), toggle() }. Gives whether it
 * is on. The tabs' row is the window's drag region (Tauri reads `data-tauri-drag-region`); a press on a tab or a button
 * in it is that tab's or button's, as the attribute is on the row alone.
 */
export function startFrame({ panel, doc = globalThis.document, storage = globalThis.localStorage, search = globalThis.location?.search ?? "" }) {
  const asked = new URLSearchParams(search).has("frame");
  const app = Boolean(globalThis.hologramWindow);
  const on = frameOn({ search, stored: kept(storage, KEY), app });
  if (asked && !app) keep(storage, KEY, on ? "1" : null);
  if (!on) return false;
  const body = doc.body;
  body.classList.add("frame", "side-hidden");
  if (!panel.isOpen()) panel.toggle();
  const bar = doc.querySelector('[data-surface-id="panel-tabs-bar"]');
  bar?.setAttribute("data-tauri-drag-region", "");
  // More tabs than fit scroll sideways; a mouse's wheel, which turns up and down, moves them too.
  const strip = bar?.querySelector?.(".aside-tabs");
  strip?.addEventListener("wheel", (event) => { if (!event.deltaX && event.deltaY) { strip.scrollLeft += event.deltaY; event.preventDefault(); } }, { passive: false });
  const q = doc.createElement("button");
  q.type = "button";
  q.className = "frame-q";
  q.textContent = "Q";
  q.title = "Q, beside the page";
  q.setAttribute("aria-label", "Show Q beside the page");
  const show = (open) => { body.classList.toggle("q-open", open); q.setAttribute("aria-pressed", String(open)); keep(storage, Q_KEY, open ? "1" : null); globalThis.dispatchEvent?.(new Event("resize")); };
  q.addEventListener("click", () => show(!body.classList.contains("q-open")));
  doc.querySelector('[data-surface-id="panel-bar"]')?.append(q);
  show(kept(storage, Q_KEY) === "1");
  // The window's own buttons, where the app's window has none of the system's (Windows and Linux): the core gives
  // `hologramWindow`, and a Mac keeps the system's buttons, so it gives none to draw. Each is named for the core's hit
  // test (Windows 11's snap menu is found by `data-frame-button="maximize"`).
  const win = globalThis.hologramWindow;
  if (win && win.buttons !== false && bar) {
    const box = doc.createElement("div");
    box.className = "frame-window";
    for (const [name, label, call] of [["minimize", "Minimise", "minimize"], ["maximize", "Maximise", "toggleMaximize"], ["close", "Close", "close"]]) {
      const b = doc.createElement("button");
      b.type = "button";
      b.setAttribute("data-frame-button", name);
      b.setAttribute("aria-label", label);
      b.title = label;
      b.addEventListener("click", () => { Promise.resolve(win[call]?.()).catch(() => {}); });
      box.append(b);
    }
    bar.append(box);
  }
  return true;
}
