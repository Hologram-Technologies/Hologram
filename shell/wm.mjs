// The desktop's windows and dock. An app opens in a window over the desktop, as on a computer: the window shows the
// app's own page (same site, in an iframe), and can be moved by its title bar, resized from its edges and corner,
// minimised to the dock, maximised to the space between the top bar and the dock, and closed. The dock shows every
// app, with a dot under the open ones; clicking one opens it, brings it forward, or minimises it when it is already in
// front. Where each window was is kept in this browser and comes back on the next visit.

const KEY = "holo.windows";
const MIN = { w: 360, h: 260 };
const TOP = 32; // the top bar
const DOCK = 76; // the dock and its margin

/** The apps the desktop opens, in dock order. */
export const APPS = Object.freeze([
  { id: "assistant", title: "Assistant", url: "./agents.html", icon: "#i-spark" },
  { id: "editor", title: "Code Editor", url: "./space.html#new", icon: "#i-code" },
  { id: "projects", title: "Projects", url: "./space.html", icon: "#i-folder" },
  { id: "console", title: "System Console", url: "./console.html", icon: "#i-terminal" },
]);
export const appOf = (id) => APPS.find((app) => app.id === id) ?? null;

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

export function startWindows({ layer, dock, onChange = () => {} }) {
  const area = () => ({ x: 8, y: TOP + 8, w: innerWidth - 16, h: innerHeight - TOP - DOCK - 16 });
  const open = new Map(); // id -> { el, frame, box, max, min }
  let z = 10;

  const save = () => {
    const kept = [...open.entries()].map(([id, win]) => ({ id, ...win.box, max: win.max, min: win.min }));
    try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* not kept: still open */ }
  };
  const paintDock = () => {
    for (const button of dock.querySelectorAll("[data-app]")) {
      const win = open.get(button.dataset.app);
      button.classList.toggle("running", Boolean(win));
      button.classList.toggle("front", Boolean(win && !win.min && Number(win.el.style.zIndex) === z));
    }
    onChange(open.size);
  };
  const place = (win) => {
    const box = win.max ? area() : win.box;
    Object.assign(win.el.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
    win.el.classList.toggle("max", win.max);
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
    place(win);
    save();
  };

  // Drag by the title bar; resize by the edges and corner. The frame ignores the pointer while it moves, so the
  // app's page never takes the drag away.
  const drag = (win, event, mode) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const start = { x: event.clientX, y: event.clientY, box: { ...(win.max ? area() : win.box) } };
    if (win.max && mode === "move") { win.max = false; start.box = { ...win.box, x: event.clientX - win.box.w / 2, y: TOP + 8 }; }
    win.el.classList.add("moving");
    const moved = (e) => {
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      const b = { ...start.box };
      if (mode === "move") { b.x += dx; b.y += dy; }
      if (mode.includes("e")) b.w += dx;
      if (mode.includes("s")) b.h += dy;
      if (mode.includes("w")) { b.x += dx; b.w -= dx; }
      win.box = fit(b, area());
      place(win);
    };
    const done = () => {
      win.el.classList.remove("moving");
      removeEventListener("pointermove", moved);
      removeEventListener("pointerup", done);
      save();
    };
    addEventListener("pointermove", moved);
    addEventListener("pointerup", done);
  };

  const make = (app, kept) => {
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
    controls.append(control("min", "Minimise", () => minimise(app.id)), control("max", "Maximise", () => toggleMax(app.id)), control("close", "Close", () => close(app.id)));
    bar.append(title, controls);
    const frame = Object.assign(document.createElement("iframe"), { src: app.url, title: app.title });
    frame.setAttribute("allow", "clipboard-read; clipboard-write; fullscreen; publickey-credentials-get; publickey-credentials-create");
    el.append(bar, frame);
    for (const edge of ["e", "s", "w", "se", "sw"]) {
      const handle = Object.assign(document.createElement("div"), { className: `win-edge ${edge}` });
      handle.addEventListener("pointerdown", (e) => drag(open.get(app.id), e, edge));
      el.append(handle);
    }
    bar.addEventListener("pointerdown", (e) => drag(open.get(app.id), e, "move"));
    bar.addEventListener("dblclick", () => toggleMax(app.id));
    el.addEventListener("pointerdown", () => focus(app.id), true);
    // A click inside the app's page reaches the frame, not this document: focus follows it there.
    addEventListener("blur", () => { if (document.activeElement === frame) focus(app.id); });
    layer.append(el);
    const win = { el, frame, box: kept ? fit(kept, area()) : placeNew(open.size, area()), max: Boolean(kept?.max), min: Boolean(kept?.min) };
    open.set(app.id, win);
    return win;
  };

  /** Open an app (or bring its window forward). */
  const launch = (id) => {
    const app = appOf(id);
    if (!app) return;
    if (!open.has(id)) make(app);
    focus(id);
  };

  dock.addEventListener("click", (event) => {
    const button = event.target.closest("[data-app]");
    if (!button) return;
    const id = button.dataset.app;
    const win = open.get(id);
    if (win && !win.min && Number(win.el.style.zIndex) === z) minimise(id);
    else launch(id);
  });
  addEventListener("resize", () => { for (const win of open.values()) { win.box = fit(win.box, area()); place(win); } });

  /** The windows of the last visit, as they were. */
  const restore = () => {
    let kept = [];
    try { kept = JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { kept = []; }
    for (const entry of Array.isArray(kept) ? kept : []) {
      const app = appOf(entry?.id);
      if (!app || open.has(app.id)) continue;
      const win = make(app, entry);
      win.el.style.zIndex = String(++z);
      place(win);
    }
    paintDock();
  };

  paintDock();
  return { launch, close, minimise, restore, isOpen: (id) => open.has(id), count: () => open.size };
}
