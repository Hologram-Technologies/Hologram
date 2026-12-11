// The desktop's windows, drawn as the model says. An app opens in a window over the desktop, as on a computer: the
// window shows the app's own page (same site, in an iframe), and can be moved by its title bar, resized from its edges
// and corner, minimised, maximised, snapped and closed. Where each window was is kept for a logged-in account (`key`
// names where), and comes back when that account logs in again; a guest's desktop is not kept.
//
// Nothing here decides where a window goes, which is in front, what a drag or a drop does, or what closing leaves in
// front: the desk's model, ui/app/src/WindowDesk.lex.tex, does (its `step` and `view`, proved by Lean's kernel, run by
// the ui kernel's desk word, desk-kernel.mjs). This file is its host: it turns pointer, key and launch events into the
// model's numbers, sends each with the desk the model last answered, keeps that answer as the desk, and draws the view
// that came with it. The DOM nodes of each window, and which number names a view, are the drawing's, not the desk's.
import { APPS, DESK_CODES, LAYOUTS, SNAP_NAMES } from "./ui-surfaces.mjs";
import { openDesk } from "./desk-kernel.mjs";

export { APPS, LAYOUTS };

// A desktop kept before it belonged to an account; no one's now, so it is cleared.
const UNOWNED = "holo.windows";
const TOP = 32; // the top bar
const { events: EVENT, grips: GRIP, eventNumbers: EVENT_NUMBERS, deskNumbers: DESK_NUMBERS, windowNumbers: WINDOW_NUMBERS } = DESK_CODES;
// The picker's tile art: each snap of the model, drawn as fractions [x, y, w, h] of a small tile. Where a window snaps
// to is the model's snapBox; test/window-desk.test.mjs holds this art to it.
const ART = {
  full: [0, 0, 1, 1], left: [0, 0, 1 / 2, 1], right: [1 / 2, 0, 1 / 2, 1],
  "top-left": [0, 0, 1 / 2, 1 / 2], "top-right": [1 / 2, 0, 1 / 2, 1 / 2], "bottom-left": [0, 1 / 2, 1 / 2, 1 / 2], "bottom-right": [1 / 2, 1 / 2, 1 / 2, 1 / 2],
  "left-third": [0, 0, 1 / 3, 1], "middle-third": [1 / 3, 0, 1 / 3, 1], "right-third": [2 / 3, 0, 1 / 3, 1],
  "left-two-thirds": [0, 0, 2 / 3, 1], "right-two-thirds": [1 / 3, 0, 2 / 3, 1],
};
/** Every snap of the model, by its name, in the model's numbering, with its tile art. */
export const SNAPS = Object.freeze(Object.fromEntries(SNAP_NAMES.map((name) => [name, Object.freeze(ART[name])])));
const snapNumber = (name) => SNAP_NAMES.indexOf(name) + 1; // 0, the model's none, for a name it does not have
export const appOf = (id) => APPS.find((app) => app.id === id) ?? null;

/** Which app a link of this site opens in: the app whose page it is (the one named with a #, for a link with one). */
export function appForLink(href, origin) {
  let url, base;
  try { base = new URL(origin); url = new URL(href, base); } catch { return null; }
  if (url.origin !== base.origin) return null;
  const hashed = Boolean(url.hash && url.hash !== "#");
  const app = APPS.find((a) => { const page = new URL(a.url, base); return page.pathname === url.pathname && Boolean(page.hash) === hashed; });
  return app?.id ?? null;
}

const nat = (v) => Math.max(0, Math.round(Number(v) || 0));

/**
 * An answer of the desk word read into its parts: `desk`, the numbers to send back; `view`, what to draw. Throws the
 * model's refusal as it gave it.
 */
export function readAnswer(text) {
  if (!/^\d+( \d+)*$/.test(text)) throw Object.assign(new Error(text), { code: "desk.refused" });
  const n = text.split(" ").map(Number);
  const deskEnd = DESK_NUMBERS + WINDOW_NUMBERS * n[DESK_NUMBERS - 1];
  const v = n.slice(deskEnd);
  const shown = [];
  for (let i = 9; i + 9 <= v.length; i += 9) {
    const [app, x, y, w, h, hidden, max, snapped, z] = v.slice(i, i + 9);
    shown.push({ app, box: { x, y, w, h }, hidden: hidden === 1, max: max === 1, snapped: snapped === 1, z });
  }
  return {
    desk: n.slice(0, deskEnd).join(" "),
    view: { front: v[0] - 1, held: v[1] - 1, offer: v[2] - 1, preview: v[3] === 1 ? { x: v[4], y: v[5], w: v[6], h: v[7] } : null, shown },
  };
}

export function startWindows({ layer, dock, onChange = () => {}, key = () => null, bar = () => TOP, ask = openDesk() }) {
  const els = new Map(); // id -> { el, frame, titleEl, title, onClose, app }: each window's DOM, made when it is asked for
  const ids = new Map(); // the model's number for a window -> its id: apps by their place in APPS, views numbered here
  let nextView = APPS.length;
  const numberOf = (id) => { const app = APPS.findIndex((a) => a.id === id); return app >= 0 ? app : [...ids].find(([, i]) => i === id)?.[0]; };
  for (const [n, app] of APPS.entries()) ids.set(n, app.id);

  // The desk, as the model last answered it ("" before its first answer: the model's initial desk), and its view.
  let desk = "";
  let view = { front: -1, held: -1, offer: -1, preview: null, shown: [] };
  let chain = Promise.resolve();
  const preview = Object.assign(document.createElement("div"), { className: "snap-preview" });
  preview.hidden = true;
  layer.append(preview);

  const line = ({ kind, app = 0, snap = 0, box = { x: 0, y: 0, w: 0, h: 0 }, px = 0, py = 0, mode = 0, max = false, min = false }) =>
    [kind, app, snap, box.x, box.y, box.w, box.h, bar(), innerWidth, innerHeight, px, py, mode, max ? 1 : 0, min ? 1 : 0].map(nat).join(" ");
  /** Ask the model: each event in turn, with the desk the last answer left. `event` may be a function, read when sent. */
  const send = (event) => {
    chain = chain.then(async () => {
      const e = typeof event === "function" ? event() : event;
      const answer = readAnswer(await ask(desk ? `${line(e)} ${desk}` : line(e)));
      desk = answer.desk;
      view = answer.view;
      draw();
    }).catch((error) => console.error("the desk did not answer:", error));
    return chain;
  };

  const save = () => {
    const where = key();
    if (!where || view.held >= 0) return;
    const n = desk.split(" ").map(Number);
    const kept = [];
    for (let i = DESK_NUMBERS; i + WINDOW_NUMBERS <= n.length; i += WINDOW_NUMBERS) {
      const [app, x, y, w, h, max, min, snap] = n.slice(i, i + WINDOW_NUMBERS);
      if (APPS[app]) kept.push({ id: APPS[app].id, x, y, w, h, max: max === 1, min: min === 1, snap: SNAP_NAMES[snap - 1] ?? null });
    }
    try { localStorage.setItem(where, JSON.stringify(kept)); } catch { /* not kept: still open */ }
  };
  // The screen is the view: every window where it says, as it says, in its order; a window it no longer holds goes.
  const draw = () => {
    const held = new Set();
    for (const s of view.shown) {
      const id = ids.get(s.app);
      const win = els.get(id);
      if (!win) continue;
      held.add(id);
      Object.assign(win.el.style, { left: `${s.box.x}px`, top: `${s.box.y}px`, width: `${s.box.w}px`, height: `${s.box.h}px`, zIndex: String(s.z) });
      win.el.classList.toggle("max", s.max);
      win.el.classList.toggle("snapped", s.snapped);
      win.el.classList.toggle("active", s.app === view.front);
      win.el.classList.toggle("moving", s.app === view.held);
      win.el.hidden = s.hidden;
    }
    for (const [id, win] of els) {
      if (held.has(id) || !win.shown) continue;
      els.delete(id);
      const n = numberOf(id);
      if (n >= APPS.length) ids.delete(n);
      win.el.classList.add("closing");
      win.onClose?.();
      setTimeout(() => win.el.remove(), 160);
    }
    for (const id of held) els.get(id).shown = true;
    preview.hidden = !view.preview;
    if (view.preview) Object.assign(preview.style, { left: `${view.preview.x}px`, top: `${view.preview.y}px`, width: `${view.preview.w}px`, height: `${view.preview.h}px`, zIndex: String((view.shown[0]?.z ?? 0) + 1) });
    drawPicker();
    for (const button of dock?.querySelectorAll("[data-app]") ?? []) {
      const n = numberOf(button.dataset.app);
      button.classList.toggle("running", view.shown.some((s) => s.app === n));
      button.classList.toggle("front", n === view.front);
    }
    onChange(view.shown.length);
    save();
  };

  const act = (kind, id, more = {}) => { const app = numberOf(id); return app === undefined ? chain : send({ kind, app, ...more }); };
  const focus = (id) => act(EVENT.focus, id);
  const close = (id) => act(EVENT.close, id);
  const minimise = (id) => act(EVENT.minimise, id);
  const toggleMax = (id) => act(EVENT.toggleMax, id);

  // Drag by the title bar; resize by the edges and corner: the pointer's press, each move and its release go to the
  // model, which moves the window and says where it would snap. The pointer is captured, so the app's page never takes
  // the drag away; a move not yet sent is replaced by the next.
  const drag = (id, event, grip) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget?.setPointerCapture?.(event.pointerId);
    act(EVENT.grab, id, { mode: grip, px: event.clientX, py: event.clientY });
    let pending = null;
    const moved = (e) => {
      const first = !pending;
      pending = { px: e.clientX, py: e.clientY };
      if (first) send(() => { const at = pending; pending = null; return { kind: EVENT.move, ...at }; });
    };
    const done = (e) => {
      removeEventListener("pointermove", moved);
      removeEventListener("pointerup", done);
      pending = null;
      send({ kind: EVENT.release, px: e.clientX, py: e.clientY });
    };
    addEventListener("pointermove", moved);
    addEventListener("pointerup", done);
  };

  // The layouts the maximise button offers, after a short hover, as they do on a desktop.
  const picker = document.createElement("div");
  picker.className = "snap-picker";
  picker.hidden = true;
  picker.setAttribute("role", "menu");
  picker.setAttribute("aria-label", "Snap layouts");
  for (const row of LAYOUTS) {
    const layout = document.createElement("div");
    layout.className = "snap-layout";
    for (const name of row) {
      const [fx, fy, fw, fh] = SNAPS[name];
      const tile = Object.assign(document.createElement("button"), { type: "button", className: "snap-tile", title: name.replace(/-/g, " ") });
      tile.setAttribute("aria-label", `Snap to ${name.replace(/-/g, " ")}`);
      tile.dataset.snap = name;
      Object.assign(tile.style, { left: `${fx * 100}%`, top: `${fy * 100}%`, width: `${fw * 100}%`, height: `${fh * 100}%` });
      layout.append(tile);
    }
    picker.append(layout);
  }
  document.body.append(picker);
  // The model offers the layouts for one window (its offer) and withdraws them; the timers only wait for the hover.
  let pickTimer = 0;
  const offer = (id) => act(EVENT.offer, id);
  const withdraw = () => { clearTimeout(pickTimer); return send({ kind: EVENT.withdraw }); };
  const drawPicker = () => {
    const button = els.get(ids.get(view.offer))?.maxButton;
    picker.hidden = !button;
    if (!button) return;
    const r = button.getBoundingClientRect();
    const w = picker.offsetWidth;
    Object.assign(picker.style, { left: `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w + 8))}px`, top: `${r.bottom + 6}px`, zIndex: String((view.shown[0]?.z ?? 0) + 2) });
  };
  picker.addEventListener("click", (event) => {
    const tile = event.target.closest("[data-snap]");
    const id = ids.get(view.offer);
    if (!tile || !id) return;
    withdraw();
    act(EVENT.snapTo, id, { snap: snapNumber(tile.dataset.snap) });
  });
  picker.addEventListener("pointerleave", () => { pickTimer = setTimeout(withdraw, 250); });
  picker.addEventListener("pointerenter", () => clearTimeout(pickTimer));
  addEventListener("keydown", (event) => { if (event.key === "Escape") withdraw(); });
  addEventListener("pointerdown", (event) => { if (!picker.hidden && !picker.contains(event.target)) withdraw(); });

  // `app` is { id, title, url } for an app, or { id, title, body } for a view the desktop draws itself (a folder).
  // The window is made hidden; the model's first answer places and shows it.
  const make = (app, url = app.url) => {
    const el = document.createElement("section");
    el.className = "win";
    el.hidden = true;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", app.title);
    const head = document.createElement("header");
    head.className = "win-bar";
    const title = Object.assign(document.createElement("span"), { className: "win-title", textContent: app.title });
    const controls = document.createElement("div");
    controls.className = "win-controls";
    const control = (name, label, run) => {
      const button = Object.assign(document.createElement("button"), { type: "button", className: `win-${name}`, title: label });
      button.setAttribute("aria-label", label);
      button.addEventListener("pointerdown", (e) => e.stopPropagation());
      button.addEventListener("click", (e) => { e.stopPropagation(); run(); });
      return button;
    };
    const maxButton = control("max", "Maximise, or hover for layouts", () => { withdraw(); toggleMax(app.id); });
    maxButton.addEventListener("pointerenter", () => { clearTimeout(pickTimer); pickTimer = setTimeout(() => offer(app.id), 350); });
    maxButton.addEventListener("pointerleave", () => { clearTimeout(pickTimer); pickTimer = setTimeout(withdraw, 300); });
    controls.append(control("min", "Minimise", () => minimise(app.id)), maxButton, control("close", "Close", () => close(app.id)));
    head.append(title, controls);
    let frame = null;
    if (app.body) { el.classList.add("view"); el.append(head, app.body); } else {
      frame = Object.assign(document.createElement("iframe"), { src: url, title: app.title });
      // Inside the app, links and window.open to this site open as Hologram windows, never a browser tab.
      frame.addEventListener("load", () => keepInside(frame));
      frame.setAttribute("allow", "clipboard-read; clipboard-write; fullscreen; publickey-credentials-get; publickey-credentials-create");
      el.append(head, frame);
    }
    for (const [edge, grip] of [["e", GRIP.east], ["s", GRIP.south], ["w", GRIP.west], ["se", GRIP.southEast], ["sw", GRIP.southWest]]) {
      const handle = Object.assign(document.createElement("div"), { className: `win-edge ${edge}` });
      handle.addEventListener("pointerdown", (e) => drag(app.id, e, grip));
      el.append(handle);
    }
    head.addEventListener("pointerdown", (e) => drag(app.id, e, GRIP.move));
    head.addEventListener("dblclick", () => toggleMax(app.id));
    el.addEventListener("pointerdown", () => focus(app.id), true);
    // A click inside the app's page reaches the frame, not this document: focus follows it there.
    if (frame) addEventListener("blur", () => { if (document.activeElement === frame && els.get(app.id)?.frame === frame) focus(app.id); });
    layer.append(el);
    const win = { el, frame, maxButton, title: app.title, titleEl: title, onClose: app.onClose, shown: false };
    els.set(app.id, win);
    return win;
  };

  /** Open an app (or bring its window forward); with `url`, at that page of it. */
  const launch = (id, url = null) => {
    const app = appOf(id);
    if (!app) return chain;
    if (!els.has(id)) make(app, url ?? app.url);
    else if (url) els.get(id).frame.src = url;
    return act(EVENT.launch, id);
  };

  /** Open a view the desktop draws itself (a folder): `body` is its content. Brings it forward when it is open. */
  const openView = ({ id, title, body, onClose, size = null }) => {
    if (!els.has(id)) {
      if (numberOf(id) === undefined) ids.set(nextView++, id);
      const win = make({ id, title, body, onClose });
      // `fit`: as tall as its content, measured as the page lays it out at its width.
      if (size?.fit) { Object.assign(win.el.style, { width: `${size.w}px`, height: "auto" }); win.el.hidden = false; win.el.style.visibility = "hidden"; }
      const h = size?.fit ? win.el.offsetHeight || size.h : size?.h ?? 0;
      win.el.style.visibility = "";
      win.el.hidden = true;
      return act(EVENT.openView, id, { box: { x: 0, y: 0, w: size?.w ?? 0, h }, max: Boolean(size?.max) });
    }
    return act(EVENT.openView, id);
  };
  /** A window's new title (a folder renamed). */
  const retitle = (id, title) => {
    const win = els.get(id);
    if (!win) return;
    win.title = title;
    win.titleEl.textContent = title;
    win.el.setAttribute("aria-label", title);
  };

  /** Follow a link as the desktop does: a page of this site in its app's window; anything else in a browser tab. */
  const follow = (href) => {
    const id = appForLink(href, location.origin);
    if (id) { launch(id, new URL(href, location.origin).href); return true; }
    return false;
  };

  // Links and window.open inside an app's page: the page is this site's, so the desktop can listen in it.
  function keepInside(frame) {
    let doc, win;
    try { doc = frame.contentDocument; win = frame.contentWindow; } catch { return; }
    if (!doc || !win || doc.__holoKept) return;
    doc.__holoKept = true;
    doc.addEventListener("click", (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const link = event.target.closest?.("a[href]");
      if (!link || link.hasAttribute("download")) return;
      const id = appForLink(link.href, location.origin);
      // A link within the same app's page stays in that window, as it would; one to another app opens that app.
      if (!id) return;
      const here = appForLink(win.location.href, location.origin);
      if (id === here && link.target !== "_blank") return;
      event.preventDefault();
      follow(link.href);
    }, true);
    // Q is a key away everywhere: Ctrl+Shift+Space inside an app's page opens it too.
    doc.addEventListener("keydown", (event) => {
      if (event.code !== "Space" || !event.shiftKey || !(event.ctrlKey || event.metaKey) || event.altKey) return;
      event.preventDefault();
      dispatchEvent(new CustomEvent("q:toggle"));
    }, true);
    const own = win.open?.bind(win);
    win.open = (href, ...rest) => (href && follow(String(href)) ? null : own?.(href, ...rest));
  }

  dock?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-app]");
    const app = button && appOf(button.dataset.app);
    if (!app) return;
    if (!els.has(app.id)) make(app);
    act(EVENT.dock, app.id);
  });
  addEventListener("resize", () => send({ kind: EVENT.refit }));

  /** The account's windows, as it left them; nothing for a guest. */
  const restore = () => {
    const where = key();
    if (!where) return chain;
    let kept = [];
    try { kept = JSON.parse(localStorage.getItem(where) ?? "[]"); } catch { kept = []; }
    for (const entry of Array.isArray(kept) ? kept : []) {
      const app = appOf(entry?.id);
      if (!app || els.has(app.id)) continue;
      make(app);
      act(EVENT.restore, app.id, { box: entry, snap: snapNumber(entry.snap), max: Boolean(entry.max), min: Boolean(entry.min) });
    }
    return chain;
  };

  try { localStorage.removeItem(UNOWNED); } catch { /* nothing kept */ }
  /** The window in front, or null. */
  const front = () => ids.get(view.front) ?? null;
  /** Put a window in a snap (left, right, …) or back to its own size (null). */
  const snapTo = (id, name) => act(EVENT.snapTo, id, { snap: name ? snapNumber(name) : 0 });
  /** Every open window, in front-to-back order: { id, title, min, front }. */
  const list = () => view.shown.map((s) => ({ id: ids.get(s.app), title: els.get(ids.get(s.app))?.title ?? "", min: s.hidden, front: s.app === view.front }));
  const showDesktop = () => { for (const s of view.shown) send({ kind: EVENT.minimise, app: s.app }); return chain; };

  return {
    launch, openView, retitle, follow, close, minimise, restore, front, snapTo, list, showDesktop, toggleMax,
    isOpen: (id) => els.has(id), count: () => view.shown.length,
    /** Settles when every event sent so far has been answered and drawn. */
    settled: () => chain,
    /** The desk as the model last answered it, and the view drawn from it. */
    state: () => ({ desk, view }),
  };
}
