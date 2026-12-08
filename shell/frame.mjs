// The window as a browser-like frame: the panel's tabs across the top, its bar with the one field under them, the tab's
// page below, edge to edge, and Q's chat as a panel at the side. It is the same panel (agents-aside.mjs) and the same
// chat, laid out the other way round: no tab, button or rule of its own. The layout is agents.html's `body.frame`.
//
// Whether it is on, and what it shows below its bar, are the agent kernel's to say, never this module's: the `frame`
// word (HK-1052) from whether this is the app's window (the core gives `hologramBrowser`) and whether the app took the
// system's frame from it (`hologramWindow.bare`),
// what the address asks (`?frame`, `?frame=0`, to try it in a plain browser) and what this browser kept; the `beside`
// word (HK-1053) from whether Q was asked for and whether the window is narrow. This module reads those facts, asks,
// and sets the answer on the page: `body.frame`, and `data-shows` (page, both or q), which the stylesheet lays out.
import { ask, lineOf } from "./agent-kernel.mjs";

export const KEY = "holospace.frame";
const Q_KEY = "holospace.frame.q";
// The kernel's own answers, kept by the request each answered, so the window is laid out in its first frame and not
// when the kernel has opened (measured in a browser: first paint at 60 ms, the kernel's answer at 361 ms). A kept
// answer is only ever one the kernel gave; the kernel is asked again every time, and where it now says otherwise its
// answer is kept and the page is laid out again.
export const SAID = "holospace.frame.said";
/** The width under which a window has room for one of the page and Q: the stylesheet's sixty times the text size. */
export const NARROW = "(max-width: 60rem)";

/** The `frame` word's facts, read from the window, the address and what was kept. */
export function frameFacts({ search = "", stored = null, app = false, inApp = false } = {}) {
  const asked = new URLSearchParams(search).get("frame");
  return { window: app ? "bare" : inApp ? "app" : "system", asked: asked === null ? "none" : asked === "0" ? "off" : asked === "page" ? "page" : "on", kept: stored === "1" ? "yes" : "no" };
}

const keep = (storage, key, value) => { try { if (value === null) storage.removeItem(key); else storage.setItem(key, value); } catch {} };
const kept = (storage, key) => { try { return storage.getItem(key); } catch { return null; } };
const saidBefore = (storage, word, facts) => { try { return JSON.parse(kept(storage, SAID) ?? "{}")[`${word} ${lineOf(word, facts)}`] ?? null; } catch { return null; } };
const keepSaid = (storage, word, facts, answer) => { try { keep(storage, SAID, JSON.stringify({ ...JSON.parse(kept(storage, SAID) ?? "{}"), [`${word} ${lineOf(word, facts)}`]: answer })); } catch {} };

/**
 * Lays the page out as the frame, when the kernel says it is on. `panel` is agents-aside's: { isOpen(), toggle() };
 * `kernels` gives the open kernels, or a promise of them. Gives whether it is on. The tabs' row is the window's drag
 * region (Tauri reads `data-tauri-drag-region`); a press on a tab or a button in it is that tab's or button's, as the
 * attribute is on the row alone.
 *
 * A kernel that cannot be asked gives no answer. A plain browser tab is then left as it is. A window the app took the
 * system's frame from is laid out all the same: with no answer and no frame it would have nothing to close it by.
 */
export async function startFrame({ panel, kernels = () => null, doc = globalThis.document, storage = globalThis.localStorage, search = globalThis.location?.search ?? "", narrow = globalThis.matchMedia?.(NARROW) ?? null, again = () => globalThis.location?.reload?.() }) {
  const asked = new URLSearchParams(search).has("frame");
  // The app's core gives `hologramWindow` in every window of the app (the page tells it when it has painted, below);
  // it says `bare: true` where it took the system's title bar and buttons from the window.
  const app = globalThis.hologramWindow?.bare === true;
  // In the app's window, with the system's title bar still above the page: the app's core gives the page its Browser
  // bridge (`hologramBrowser`), which is how the front page knows it is in the app too (front-app.mjs).
  const inApp = Boolean(globalThis.hologramBrowser);
  const open = async () => kernels();
  const facts = frameFacts({ search, stored: kept(storage, KEY), app, inApp });
  const before = saidBefore(storage, "frame", facts);
  const asking = open().then((k) => ask(k, "frame", facts)).catch(() => null);
  const said = before ?? await asking;
  if (before) asking.then((now) => { if (["on", "off", "page"].includes(now) && now !== before) { keepSaid(storage, "frame", facts, now); again(); } });
  else if (["on", "off", "page"].includes(said)) keepSaid(storage, "frame", facts, said);
  const on = said === "on" || (said === null && app);
  // The home page with no rows of its own (the word's `page`): the same layout, the same panel and the same Q, with the
  // tabs' row and the bar left to the browser the page is already in. It is never kept: the address asks each time.
  const plain = said === "page";
  if (asked && !app && !inApp) keep(storage, KEY, on ? "1" : null);
  if (!on && !plain) return false;
  const body = doc.body;
  body.classList.add("frame", "side-hidden");
  if (plain) body.classList.add("frame-plain");
  globalThis.performance?.mark?.("frame-on"); // when the frame was laid out, for whoever measures the first paint
  if (!panel.isOpen()) panel.toggle();
  const bar = doc.querySelector('[data-surface-id="panel-tabs-bar"]');
  bar?.setAttribute("data-tauri-drag-region", "deep"); // deep: the empty part of the tab strip inside the row drags too; a tab or button still takes its own press
  // More tabs than fit scroll sideways; a mouse's wheel, which turns up and down, moves them too.
  const strip = bar?.querySelector?.(".aside-tabs");
  strip?.addEventListener("wheel", (event) => { if (!event.deltaX && event.deltaY) { strip.scrollLeft += event.deltaY; event.preventDefault(); } }, { passive: false });
  const q = doc.createElement("button");
  q.type = "button";
  q.className = "frame-q";
  q.textContent = "Q";
  q.title = "Q, beside the page";
  q.setAttribute("aria-label", "Show Q beside the page");
  // What is shown below the bar is the `beside` word's answer to what was asked for and the window's width; the last
  // question asked is the one whose answer is set. With no answer, what is shown stays as it was.
  let turn = 0;
  const lay = async () => {
    const mine = (turn += 1);
    const facts = { q: body.classList.contains("q-open") ? "shown" : "hidden", width: narrow?.matches ? "narrow" : "wide" };
    const set = (shows) => { if (body.getAttribute?.("data-shows") === shows) return; body.setAttribute("data-shows", shows); globalThis.dispatchEvent?.(new Event("resize")); };
    const before = saidBefore(storage, "beside", facts);
    if (before) set(before);
    const shows = await open().then((k) => ask(k, "beside", facts)).catch(() => null);
    if (!["page", "both", "q"].includes(shows)) return;
    keepSaid(storage, "beside", facts, shows);
    if (mine === turn) set(shows);
  };
  const show = (wanted) => { body.classList.toggle("q-open", wanted); q.setAttribute("aria-pressed", String(wanted)); keep(storage, Q_KEY, wanted ? "1" : null); return lay(); };
  q.addEventListener("click", () => show(!body.classList.contains("q-open")));
  narrow?.addEventListener?.("change", lay);
  // Q's button is in the bar; with no bar drawn it is the page's own, at its corner.
  if (plain) body.append?.(q); else doc.querySelector('[data-surface-id="panel-bar"]')?.append(q);
  await show(kept(storage, Q_KEY) === "1");
  // The window's own buttons, where the app's window has none of the system's (Windows and Linux): the core gives
  // `hologramWindow`, and a Mac keeps the system's buttons, so it gives none to draw. Each is named for the core's hit
  // test (Windows 11's snap menu is found by `data-frame-button="maximize"`).
  const win = globalThis.hologramWindow;
  // A Mac keeps the system's three buttons over the page's top left corner: the tab row starts after them.
  if (win?.bare === true && win.buttons === false) body.classList.add("frame-system-buttons");
  if (win?.bare === true && win.buttons !== false && bar) {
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

/**
 * Tells the app's core the page has painted, once: the core builds its window hidden, in the page's background colour,
 * and shows it on this call, so no blank or half-drawn window is ever seen. Called after the first frame that follows
 * the first layout. Outside the app, and in a core that has no such call, it does nothing.
 */
export function painted({ frame = globalThis.requestAnimationFrame ?? ((f) => setTimeout(f, 0)), win = () => globalThis.hologramWindow } = {}) {
  return new Promise((done) => frame(() => frame(() => { try { Promise.resolve(win()?.painted?.()).catch(() => {}); } catch {} done(); })));
}
