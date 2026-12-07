// The desktop's windows, and the open apps in the top bar. An app opens in a window over the desktop, as on a computer: the window shows the
// app's own page (same site, in an iframe), and can be moved by its title bar, resized from its edges and corner,
// minimised to the dock, maximised to the space between the top bar and the dock, and closed. The dock shows every
// app, with a dot under the open ones; clicking one opens it, brings it forward, or minimises it when it is already in
// front. Where each window was is kept for a logged-in account (`key` names where), and comes back when that account
// logs in again; a guest's desktop is not kept.
//
// Snapping, as desktop systems do it: drag a window to the left or right edge for half the screen, to the top for all
// of it, into a corner for a quarter; a preview shows where it will land. Hovering the maximise button offers layouts
// (halves, thirds, two-thirds, quarters): pick a tile and the window goes there, so a few apps make a dashboard.
// Dragging a snapped window away gives it back the size it had. On a narrow screen every window fills it.

// A desktop kept before it belonged to an account; no one's now, so it is cleared.
const UNOWNED = "holo.windows";
const MIN = { w: 360, h: 260 };
const TOP = 32; // the top bar
const DOCK = 0; // nothing below: open apps sit in the top bar

const GAP = 6;
/** Every place a window can snap to, as fractions of the area: [x, y, w, h]. */
export const SNAPS = Object.freeze({
  full: [0, 0, 1, 1],
  left: [0, 0, 1 / 2, 1], right: [1 / 2, 0, 1 / 2, 1],
  "top-left": [0, 0, 1 / 2, 1 / 2], "top-right": [1 / 2, 0, 1 / 2, 1 / 2], "bottom-left": [0, 1 / 2, 1 / 2, 1 / 2], "bottom-right": [1 / 2, 1 / 2, 1 / 2, 1 / 2],
  "left-third": [0, 0, 1 / 3, 1], "middle-third": [1 / 3, 0, 1 / 3, 1], "right-third": [2 / 3, 0, 1 / 3, 1],
  "left-two-thirds": [0, 0, 2 / 3, 1], "right-two-thirds": [1 / 3, 0, 2 / 3, 1],
});
/** The layouts the maximise button offers, each a row of the snaps it is made of. */
export const LAYOUTS = Object.freeze([
  ["left", "right"],
  ["left-two-thirds", "right-third"],
  ["left-third", "middle-third", "right-third"],
  ["top-left", "top-right", "bottom-left", "bottom-right"],
]);

/** A snap's box in the area, with a small gap between neighbours. */
export function snapBox(name, area) {
  const [fx, fy, fw, fh] = SNAPS[name] ?? SNAPS.full;
  const x = area.x + area.w * fx, y = area.y + area.h * fy;
  const half = GAP / 2;
  const left = fx > 0 ? half : 0, top = fy > 0 ? half : 0;
  const right = fx + fw < 0.999 ? half : 0, bottom = fy + fh < 0.999 ? half : 0;
  return { x: Math.round(x + left), y: Math.round(y + top), w: Math.round(area.w * fw - left - right), h: Math.round(area.h * fh - top - bottom) };
}

/** Where a window dragged to (px, py) would snap, or null: corners first, then edges; the top edge fills the area. */
export function snapAt(px, py, view, edge = 18, corner = 90) {
  const left = px <= edge, right = px >= view.w - edge, top = py <= view.top + edge, bottom = py >= view.h - edge;
  if ((left && py <= view.top + corner) || (top && px <= corner)) return "top-left";
  if ((right && py <= view.top + corner) || (top && px >= view.w - corner)) return "top-right";
  if ((left && py >= view.h - corner) || (bottom && px <= corner)) return "bottom-left";
  if ((right && py >= view.h - corner) || (bottom && px >= view.w - corner)) return "bottom-right";
  if (left) return "left";
  if (right) return "right";
  if (top) return "full";
  return null;
}

/** The apps the desktop opens, in dock order. */
export const APPS = Object.freeze([
  { id: "assistant", title: "Q", url: "./agents.html", icon: "#i-spark" }, // Q's own window: the whole conversation and its agents
  { id: "editor", title: "Code Editor", url: "./space.html#new", icon: "#i-code" },
  // The site's Linux machine (machine-home.mjs) is what these three show: its /workspace, its shell, its own desktop.
  { id: "projects", title: "Projects", url: "./files.html", icon: "#i-folder" },
  { id: "console", title: "System Console", url: "./linux.html", icon: "#i-terminal" },
  { id: "screen", title: "Linux Desktop", url: "./screen.html", icon: "#i-screen" },
  // The kernel console (open a .holo, the registry, the kernels' own machines): in the Applications menu, not an icon.
  { id: "kernel", title: "Kernel Console", url: "./console.html", icon: "#i-terminal", desk: false },
]);
export const appOf = (id) => APPS.find((app) => app.id === id) ?? null;

/**
 * Which app a link of this site opens in: Q's window for agents.html, the Code Editor for space.html (a project,
 * #new, or its list of recent projects), Projects for files.html, the System Console for linux.html, the Linux
 * Desktop for screen.html, the Kernel Console for console.html. Null for a link
 * that leaves this site, or for this site's root (the desktop itself).
 */
export function appForLink(href, origin) {
  let url, base;
  try { base = new URL(origin); url = new URL(href, base); } catch { return null; }
  if (url.origin !== base.origin) return null;
  const page = url.pathname.split("/").pop();
  if (page === "agents.html") return "assistant";
  if (page === "space.html") return "editor";
  if (page === "files.html") return "projects";
  if (page === "linux.html") return "console";
  if (page === "screen.html") return "screen";
  if (page === "console.html") return "kernel";
  return null;
}

/** A window's box kept inside the area between the top bar and the dock, never smaller than the least. */
export function fit(box, area) {
  const w = Math.max(MIN.w, Math.min(box.w, area.w));
  const h = Math.max(MIN.h, Math.min(box.h, area.h));
  const x = Math.min(Math.max(box.x, area.x), area.x + area.w - Math.min(w, area.w));
  const y = Math.min(Math.max(box.y, area.y), area.y + area.h - Math.min(h, area.h));
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

/** Where a new window goes: centred, at most 1200 by 780, each one a little below and right of the last. */
export function placeNew(count, area) {
  const w = Math.min(1200, area.w - 48), h = Math.min(780, area.h - 32);
  const step = 28 * (count % 6);
  return fit({ x: area.x + (area.w - w) / 2 + step, y: area.y + (area.h - h) / 2 + step - 12, w, h }, area);
}

export function startWindows({ layer, dock, onChange = () => {}, key = () => null, bar = () => TOP }) {
  // The space windows use: the screen below the bar, with a thin 4px margin; with no bar (the homepage), all of it.
  const area = () => { const top = bar(), m = top ? 4 : 0; return { x: m, y: top + m, w: innerWidth - 2 * m, h: innerHeight - top - DOCK - 2 * m }; };
  const open = new Map(); // id -> { el, frame, box, max, min, snap }
  let z = 10;
  const narrow = () => innerWidth < 720;
  const preview = Object.assign(document.createElement("div"), { className: "snap-preview" });
  preview.hidden = true;
  layer.append(preview);

  const save = () => {
    const where = key();
    if (!where) return;
    const kept = [...open.entries()].filter(([id]) => appOf(id)).map(([id, win]) => ({ id, ...win.box, max: win.max, min: win.min, snap: win.snap ?? null }));
    try { localStorage.setItem(where, JSON.stringify(kept)); } catch { /* not kept: still open */ }
  };
  const paintDock = () => {
    for (const button of dock?.querySelectorAll("[data-app]") ?? []) {
      const win = open.get(button.dataset.app);
      button.classList.toggle("running", Boolean(win));
      button.classList.toggle("front", Boolean(win && !win.min && Number(win.el.style.zIndex) === z));
    }
    onChange(open.size);
  };
  const place = (win) => {
    const box = win.max || narrow() ? area() : win.snap ? snapBox(win.snap, area()) : win.box;
    Object.assign(win.el.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
    win.el.classList.toggle("max", win.max || narrow());
    win.el.classList.toggle("snapped", Boolean(win.snap));
    win.el.hidden = win.min;
  };
  const focus = (id) => {
    const win = open.get(id);
    if (!win) return;
    win.min = false;
    win.el.style.zIndex = String(++z);
    for (const [other, w] of open) w.el.classList.toggle("active", other === id);
    place(win);
    paintDock();
    save();
  };
  const close = (id) => {
    const win = open.get(id);
    if (!win) return;
    win.el.classList.add("closing");
    win.onClose?.();
    setTimeout(() => win.el.remove(), 160);
    open.delete(id);
    const next = [...open.entries()].filter(([, w]) => !w.min).sort((a, b) => Number(b[1].el.style.zIndex) - Number(a[1].el.style.zIndex))[0];
    if (next) focus(next[0]);
    paintDock();
    save();
  };
  const minimise = (id) => {
    const win = open.get(id);
    if (!win) return;
    win.min = true;
    place(win);
    paintDock();
    save();
  };
  const toggleMax = (id) => {
    const win = open.get(id);
    if (!win) return;
    win.max = !win.max;
    win.snap = null;
    place(win);
    save();
  };

  // Drag by the title bar; resize by the edges and corner. The frame ignores the pointer while it moves, so the
  // app's page never takes the drag away; each move is drawn once per frame. Moving shows where it would snap.
  const drag = (win, event, mode) => {
    if (event.button !== 0 || narrow()) return;
    event.preventDefault();
    const shown = win.max ? area() : win.snap ? snapBox(win.snap, area()) : win.box;
    const start = { x: event.clientX, y: event.clientY, box: { ...shown } };
    // A snapped or maximised window dragged away takes back its own size, under the pointer.
    if ((win.max || win.snap) && mode === "move") {
      const share = (event.clientX - shown.x) / shown.w;
      start.box = { ...win.box, x: event.clientX - win.box.w * share, y: event.clientY - 16 };
      win.max = false;
      win.snap = null;
    } else if (win.snap && mode !== "move") { win.box = { ...shown }; win.snap = null; }
    win.el.classList.add("moving");
    let frame = 0, last = event, snap = null;
    const draw = () => {
      frame = 0;
      const dx = last.clientX - start.x, dy = last.clientY - start.y;
      const b = { ...start.box };
      if (mode === "move") { b.x += dx; b.y += dy; }
      if (mode.includes("e")) b.w += dx;
      if (mode.includes("s")) b.h += dy;
      if (mode.includes("w")) { b.x += dx; b.w -= dx; }
      win.box = mode === "move" ? { ...b, x: Math.round(b.x), y: Math.round(Math.max(TOP, b.y)) } : fit(b, area());
      place(win);
      if (mode === "move") {
        snap = snapAt(last.clientX, last.clientY, { top: TOP, w: innerWidth, h: innerHeight });
        if (snap) Object.assign(preview.style, Object.fromEntries(Object.entries(snapBox(snap, area())).map(([k, v]) => [{ x: "left", y: "top", w: "width", h: "height" }[k], `${v}px`])));
        preview.hidden = !snap;
        preview.style.zIndex = String(z + 1);
      }
    };
    const moved = (e) => { last = e; frame ||= requestAnimationFrame(draw); };
    const done = (e) => {
      cancelAnimationFrame(frame);
      // Where the pointer let go counts, even when no frame was drawn there yet.
      last = e ?? last;
      draw();
      win.el.classList.remove("moving");
      preview.hidden = true;
      removeEventListener("pointermove", moved);
      removeEventListener("pointerup", done);
      if (snap === "full") win.max = true;
      else if (snap) win.snap = snap;
      if (!snap) win.box = fit(win.box, area());
      place(win);
      save();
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
  let pickingFor = null, pickTimer = 0;
  const hidePicker = () => { clearTimeout(pickTimer); picker.hidden = true; pickingFor = null; };
  const showPicker = (id, button) => {
    const r = button.getBoundingClientRect();
    pickingFor = id;
    picker.hidden = false;
    const w = picker.offsetWidth;
    Object.assign(picker.style, { left: `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w + 8))}px`, top: `${r.bottom + 6}px`, zIndex: String(z + 2) });
  };
  picker.addEventListener("click", (event) => {
    const tile = event.target.closest("[data-snap]");
    const win = pickingFor && open.get(pickingFor);
    if (!tile || !win) return;
    win.max = false;
    win.snap = tile.dataset.snap;
    const id = pickingFor;
    hidePicker();
    focus(id);
  });
  picker.addEventListener("pointerleave", () => { pickTimer = setTimeout(hidePicker, 250); });
  picker.addEventListener("pointerenter", () => clearTimeout(pickTimer));
  addEventListener("keydown", (event) => { if (event.key === "Escape") hidePicker(); });
  addEventListener("pointerdown", (event) => { if (!picker.hidden && !picker.contains(event.target)) hidePicker(); });

  // `app` is { id, title, url } for an app, or { id, title, body } for a view the desktop draws itself (a folder).
  const make = (app, kept, url = app.url) => {
    const el = document.createElement("section");
    el.className = "win";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", app.title);
    const bar = document.createElement("header");
    bar.className = "win-bar";
    const title = Object.assign(document.createElement("span"), { className: "win-title", textContent: app.title });
    const controls = document.createElement("div");
    controls.className = "win-controls";
    const control = (name, label, act) => {
      const button = Object.assign(document.createElement("button"), { type: "button", className: `win-${name}`, title: label });
      button.setAttribute("aria-label", label);
      button.addEventListener("pointerdown", (e) => e.stopPropagation());
      button.addEventListener("click", (e) => { e.stopPropagation(); act(); });
      return button;
    };
    const maxButton = control("max", "Maximise, or hover for layouts", () => { hidePicker(); toggleMax(app.id); });
    maxButton.addEventListener("pointerenter", () => { clearTimeout(pickTimer); pickTimer = setTimeout(() => showPicker(app.id, maxButton), 350); });
    maxButton.addEventListener("pointerleave", () => { clearTimeout(pickTimer); if (pickingFor === app.id) pickTimer = setTimeout(hidePicker, 300); });
    controls.append(control("min", "Minimise", () => minimise(app.id)), maxButton, control("close", "Close", () => close(app.id)));
    bar.append(title, controls);
    let frame = null;
    if (app.body) { el.classList.add("view"); el.append(bar, app.body); } else {
      frame = Object.assign(document.createElement("iframe"), { src: url, title: app.title });
      // Inside the app, links and window.open to this site open as Hologram windows, never a browser tab.
      frame.addEventListener("load", () => keepInside(frame));
      frame.setAttribute("allow", "clipboard-read; clipboard-write; fullscreen; publickey-credentials-get; publickey-credentials-create");
      el.append(bar, frame);
    }
    for (const edge of ["e", "s", "w", "se", "sw"]) {
      const handle = Object.assign(document.createElement("div"), { className: `win-edge ${edge}` });
      handle.addEventListener("pointerdown", (e) => drag(open.get(app.id), e, edge));
      el.append(handle);
    }
    bar.addEventListener("pointerdown", (e) => drag(open.get(app.id), e, "move"));
    bar.addEventListener("dblclick", () => toggleMax(app.id));
    el.addEventListener("pointerdown", () => focus(app.id), true);
    // A click inside the app's page reaches the frame, not this document: focus follows it there.
    if (frame) addEventListener("blur", () => { if (document.activeElement === frame && open.get(app.id)?.frame === frame) focus(app.id); });
    layer.append(el);
    // A new window opens maximised, as an app does on a desktop; one coming back keeps how it was left.
    // A view (a folder) opens at a window's own size, as a file manager does.
    const box = app.body && !kept ? fit({ ...placeNew(open.size, area()), w: Math.min(820, area().w - 48), h: Math.min(520, area().h - 48) }, area()) : null;
    const win = { el, frame, title: app.title, titleEl: title, onClose: app.onClose, box: box ?? (kept ? fit(kept, area()) : placeNew(open.size, area())), max: kept ? Boolean(kept.max) : !app.body, min: Boolean(kept?.min), snap: kept?.snap in SNAPS ? kept.snap : null };
    open.set(app.id, win);
    return win;
  };

  /** Open an app (or bring its window forward); with `url`, at that page of it. */
  const launch = (id, url = null) => {
    const app = appOf(id);
    if (!app) return;
    if (!open.has(id)) make(app, null, url ?? app.url);
    else if (url) open.get(id).frame.src = url;
    focus(id);
  };

  /** Open a view the desktop draws itself (a folder): `body` is its content. Brings it forward when it is open. */
  const openView = ({ id, title, body, onClose, size = null }) => {
    if (!open.has(id)) {
      const win = make({ id, title, body, onClose }, null);
      // A window of a given size (a settings or an about window) opens centred, as such windows do.
      // `max`: the whole screen. `fit`: as tall as its content, so nothing in it scrolls (up to the screen's height).
      if (size) {
        const a = area();
        let h = size.h;
        if (size.fit) { Object.assign(win.el.style, { width: `${size.w}px`, height: "auto" }); h = win.el.offsetHeight || h; }
        win.box = fit({ x: a.x + (a.w - size.w) / 2, y: a.y + Math.max(0, (a.h - h) / 2.4), w: size.w, h }, a);
        if (size.max) win.max = true;
      }
    }
    focus(id);
  };
  /** A window's new title (a folder renamed). */
  const retitle = (id, title) => {
    const win = open.get(id);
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
    if (!button) return;
    const id = button.dataset.app;
    const win = open.get(id);
    if (win && !win.min && Number(win.el.style.zIndex) === z) minimise(id);
    else launch(id);
  });
  addEventListener("resize", () => { for (const win of open.values()) { win.box = fit(win.box, area()); place(win); } });

  /** The account's windows, as it left them; nothing for a guest. */
  const restore = () => {
    const where = key();
    if (!where) return;
    let kept = [];
    try { kept = JSON.parse(localStorage.getItem(where) ?? "[]"); } catch { kept = []; }
    for (const entry of Array.isArray(kept) ? kept : []) {
      const app = appOf(entry?.id);
      if (!app || open.has(app.id)) continue;
      const win = make(app, entry);
      win.el.style.zIndex = String(++z);
      place(win);
    }
    paintDock();
  };

  try { localStorage.removeItem(UNOWNED); } catch { /* nothing kept */ }
  paintDock();
  /** The window in front, or null. */
  const front = () => [...open.entries()].filter(([, w]) => !w.min).sort((a, b) => Number(b[1].el.style.zIndex) - Number(a[1].el.style.zIndex))[0]?.[0] ?? null;
  /** Put a window in a snap (left, right, …) or back to its own size (null). */
  const snapTo = (id, name) => {
    const win = open.get(id);
    if (!win) return;
    win.max = name === "full";
    win.snap = name && name !== "full" ? name : null;
    focus(id);
  };
  /** Every open window, in front-to-back order: { id, title, min, front }. */
  const list = () => {
    const top = front();
    return [...open.entries()].sort((a, b) => Number(b[1].el.style.zIndex) - Number(a[1].el.style.zIndex)).map(([id, w]) => ({ id, title: w.title, min: w.min, front: id === top }));
  };
  const showDesktop = () => { for (const id of open.keys()) minimise(id); };

  return { launch, openView, retitle, follow, close, minimise, restore, front, snapTo, list, showDesktop, toggleMax, isOpen: (id) => open.has(id), count: () => open.size };
}
