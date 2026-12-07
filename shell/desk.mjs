// The desktop's icons, as on a computer: app shortcuts, folders and a Trash, laid out in a grid from the top left.
// Click selects, double-click opens (one tap on a touch screen). Drag an icon to move it, onto a folder to put it
// there, onto the Trash to throw it away; drag it out of a folder's window to bring it back. Right-click the desktop
// for New folder, Sort by name and Wallpaper; right-click an icon to open, rename or move it to the Trash. A folder
// opens in a window of its own. A logged-in person's desktop is kept for their account; a guest starts fresh.
//
// The model is plain data, so it is tested on its own: items { id, kind, name, app?, action?, parent, cell? }.
// `parent` is null on the desktop, a folder's id inside it, or "trash"; `from` remembers where a thrown-away item was.

export const TRASH = "trash";
const KINDS = new Set(["app", "folder", "action", "trash"]);

/** A first desktop: the apps, a folder of things to start with, and the Trash. Q is not an icon: it is the orb in the corner, everywhere. */
export const DEFAULT_ITEMS = Object.freeze([
  { id: "editor", kind: "app", app: "editor", name: "Code Editor", parent: null },
  { id: "projects", kind: "app", app: "projects", name: "Projects", parent: null },
  { id: "console", kind: "app", app: "console", name: "System Console", parent: null },
  { id: "screen", kind: "app", app: "screen", name: "Linux Desktop", parent: null },
  { id: "start", kind: "folder", name: "Getting Started", parent: null },
  { id: "about", kind: "action", action: "about", name: "About Hologram", parent: "start" },
  { id: "pricing", kind: "action", action: "pricing", name: "Pricing", parent: "start" },
  { id: "feedback", kind: "action", action: "feedback", name: "Send Feedback", parent: "start" },
  { id: "wallpaper", kind: "action", action: "wallpaper", name: "Theme", parent: "start" },
  { id: "boot-log", kind: "action", action: "boot-log", name: "Boot Log", parent: "start" },
  { id: TRASH, kind: "trash", name: "Trash", parent: null },
].map((item) => Object.freeze(item)));

/** The icon each kind of item shows: an app's own glyph, or the folder, Trash, or action glyph. */
export const GLYPHS = Object.freeze({ assistant: "#i-spark", editor: "#i-code", projects: "#i-folder", console: "#i-terminal", screen: "#i-screen", kernel: "#i-terminal", about: "#i-info", pricing: "#i-tag", feedback: "#i-chat", wallpaper: "#i-image", "boot-log": "#i-terminal" });

const clean = (name) => String(name ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 64);

/** Items as kept, made safe: known kinds, names, parents that exist, one Trash, no folder inside itself. */
export function normalise(items) {
  if (!Array.isArray(items)) return DEFAULT_ITEMS.map((i) => ({ ...i }));
  const seen = new Set();
  let out = [];
  for (const raw of items) {
    if (!raw || typeof raw.id !== "string" || seen.has(raw.id) || !KINDS.has(raw.kind) || !clean(raw.name)) continue;
    if (raw.kind === "trash" && raw.id !== TRASH) continue;
    // Q's icon, on desktops kept before Q became the orb in the corner.
    if (raw.kind === "app" && raw.app === "assistant") continue;
    seen.add(raw.id);
    const item = { id: raw.id, kind: raw.kind, name: clean(raw.name), parent: typeof raw.parent === "string" ? raw.parent : null };
    if (raw.kind === "app") item.app = String(raw.app ?? "");
    if (raw.kind === "action") item.action = String(raw.action ?? "");
    if (typeof raw.from === "string") item.from = raw.from;
    if (Array.isArray(raw.cell) && raw.cell.length === 2 && raw.cell.every((n) => Number.isInteger(n) && n >= 0 && n < 200)) item.cell = [...raw.cell];
    out.push(item);
  }
  if (!seen.has(TRASH)) out.push({ id: TRASH, kind: "trash", name: "Trash", parent: null });
  const trash = out.find((i) => i.id === TRASH);
  trash.parent = null;
  trash.name = "Trash";
  const folders = new Set(out.filter((i) => i.kind === "folder" || i.kind === "trash").map((i) => i.id));
  out = out.map((i) => (i.parent && (!folders.has(i.parent) || inside(out, i.parent, i.id)) ? { ...i, parent: null } : i));
  return out;
}

/** Whether `id` is `folder` or holds it, however deep: a folder never goes inside itself. */
export function inside(items, folder, id) {
  for (let at = folder, steps = 0; at && steps < 200; steps += 1) {
    if (at === id) return true;
    at = items.find((i) => i.id === at)?.parent ?? null;
  }
  return false;
}

/** The items in a place (null for the desktop): folders first, then by name, for a folder's window. */
export const childrenOf = (items, parent) => items.filter((i) => i.parent === parent);
export const sorted = (list) => [...list].sort((a, b) => Number(b.kind === "folder") - Number(a.kind === "folder") || a.name.localeCompare(b.name, undefined, { numeric: true }));

/** A name not yet used in that place: "New Folder", then "New Folder 2", … */
export function uniqueName(items, parent, base, except = null) {
  const taken = new Set(childrenOf(items, parent).filter((i) => i.id !== except).map((i) => i.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n += 1) if (!taken.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`;
}

/** Desktop cells, column by column from the top left, as a computer lays them out: each icon keeps its cell, the rest fill the first free ones. */
export function layout(items, rows) {
  rows = Math.max(1, rows);
  const on = childrenOf(items, null);
  const used = new Set();
  const placed = new Map();
  for (const item of on) {
    if (!item.cell || item.cell[1] >= rows || used.has(String(item.cell))) continue;
    used.add(String(item.cell));
    placed.set(item.id, item.cell);
  }
  let next = 0;
  for (const item of on) {
    if (placed.has(item.id)) continue;
    while (used.has(String([Math.floor(next / rows), next % rows]))) next += 1;
    const cell = [Math.floor(next / rows), next % rows];
    used.add(String(cell));
    placed.set(item.id, cell);
  }
  return placed;
}

/** Give every desktop icon without a cell the one it was shown in (`cells`, from layout), when that one is still free. */
export function pin(items, cells) {
  const taken = new Set(items.filter((i) => i.parent === null && i.cell).map((i) => String(i.cell)));
  return items.map((i) => {
    if (i.parent !== null || i.cell || !cells.has(i.id) || taken.has(String(cells.get(i.id)))) return i;
    taken.add(String(cells.get(i.id)));
    return { ...i, cell: [...cells.get(i.id)] };
  });
}

/** The first free cell at or after `cell`, going down the column then on to the next. */
export function freeCell(cells, cell, rows, except = null) {
  const used = new Set([...cells].filter(([id]) => id !== except).map(([, c]) => String(c)));
  let n = cell[0] * rows + Math.min(cell[1], rows - 1);
  while (used.has(String([Math.floor(n / rows), n % rows]))) n += 1;
  return [Math.floor(n / rows), n % rows];
}

/** Move an item to a place (null, a folder, or the Trash). Gives new items, or the same ones when it can't go. */
export function moveTo(items, id, parent, cell = null) {
  const item = items.find((i) => i.id === id);
  if (!item || item.kind === "trash" || (parent && inside(items, parent, id))) return items;
  if (parent && !items.some((i) => i.id === parent && (i.kind === "folder" || i.kind === "trash"))) return items;
  return items.map((i) => {
    if (i.id !== id) return i;
    const next = { ...i, parent, name: parent === i.parent ? i.name : uniqueName(items, parent, i.name, i.id) };
    if (parent === TRASH && i.parent !== TRASH) next.from = i.parent ?? "";
    if (parent !== TRASH) delete next.from;
    if (parent === null && cell) next.cell = cell; else if (parent !== null) delete next.cell;
    return next;
  });
}

/** Back from the Trash to where it was, or the desktop when that folder is gone. */
export function restore(items, id) {
  const item = items.find((i) => i.id === id);
  if (!item || item.parent !== TRASH) return items;
  const home = item.from && items.some((i) => i.id === item.from && i.kind === "folder" && !inside(items, i.id, TRASH)) ? item.from : null;
  return moveTo(items, id, home);
}

/** Everything in the Trash, and what those folders held, gone for good. */
export const emptyTrash = (items) => items.filter((i) => i.id === TRASH || !inside(items, i.id, TRASH));
/** One item, and what it holds, gone for good. */
export const remove = (items, id) => (id === TRASH ? items : items.filter((i) => !inside(items, i.id, id)));

export const rename = (items, id, name) => {
  const item = items.find((i) => i.id === id);
  const named = clean(name);
  if (!item || item.kind === "trash" || !named) return items;
  return items.map((i) => (i.id === id ? { ...i, name: uniqueName(items, i.parent, named, id) } : i));
};

export function newFolder(items, parent = null, cell = null) {
  const id = `f-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const folder = { id, kind: "folder", name: uniqueName(items, parent, "New Folder"), parent };
  if (parent === null && cell) folder.cell = cell;
  return { items: [...items, folder], id };
}

// ---- The desktop on the page ----

const CELL = { w: 96, h: 100 }, PAD = 10;
const svgNS = "http://www.w3.org/2000/svg";

/**
 * Start the desktop's icons in `layer`. `windows` is the window manager (wm.mjs), `actions` what an action item does
 * (about, pricing, feedback, wallpaper, boot-log), `key()` where the account keeps its desktop (null for a guest).
 */
export function startDesk({ layer, windows, actions = {}, key = () => null }) {
  let items = DEFAULT_ITEMS.map((i) => ({ ...i }));
  let keptFor = undefined;
  let selected = null;
  const views = new Map(); // folder id -> its window's grid
  const coarse = matchMedia("(pointer: coarse)");

  const save = () => {
    const where = key();
    if (!where) return;
    try { localStorage.setItem(where, JSON.stringify(items)); } catch { /* not kept: still shown */ }
  };
  const load = () => {
    const where = key();
    if (where === keptFor) return;
    keptFor = where;
    let kept = null;
    try { kept = where ? JSON.parse(localStorage.getItem(where) ?? "null") : null; } catch { kept = null; }
    items = kept ? normalise(kept) : DEFAULT_ITEMS.map((i) => ({ ...i }));
    for (const id of [...views.keys()]) windows.close(`folder:${id}`);
    paint();
  };
  // Icons stay where they were when another comes or goes, as on a computer: each keeps the cell it was shown in.
  const change = (next) => { items = pin(next, layout(items, rows())); save(); paint(); };
  const rows = () => Math.max(1, Math.floor((layer.clientHeight - PAD * 2) / CELL.h));
  const itemOf = (id) => items.find((i) => i.id === id);

  // An icon: its glyph (a tile for an app or action, a folder, the Trash) and its name.
  const glyph = (item) => {
    const box = document.createElement("span");
    const kind = item.kind === "trash" ? (childrenOf(items, TRASH).length ? "trash full" : "trash") : item.kind;
    box.className = `glyph ${kind} ${item.app ?? item.action ?? ""}`;
    // Q's icon is its orb.
    if (item.app === "assistant") {
      box.className = "glyph q";
      box.append(Object.assign(document.createElement("img"), { src: "./q/orb-192.webp", alt: "", draggable: false }));
      return box;
    }
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS(svgNS, "use");
    use.setAttribute("href", item.kind === "folder" ? "#i-folder-fill" : item.kind === "trash" ? "#i-trash" : GLYPHS[item.app ?? item.action] ?? "#i-grid");
    svg.append(use);
    box.append(svg);
    return box;
  };
  const icon = (item) => {
    const button = Object.assign(document.createElement("button"), { type: "button", className: "icon" });
    button.dataset.id = item.id;
    button.classList.toggle("selected", item.id === selected);
    button.setAttribute("aria-label", item.kind === "folder" ? `${item.name}, folder` : item.name);
    button.append(glyph(item), Object.assign(document.createElement("span"), { className: "label", textContent: item.name }));
    return button;
  };

  function paint() {
    const cells = layout(items, rows());
    layer.replaceChildren(...childrenOf(items, null).map((item) => {
      const el = icon(item);
      const [c, r] = cells.get(item.id);
      el.style.left = `${PAD + c * CELL.w}px`;
      el.style.top = `${PAD + r * CELL.h}px`;
      return el;
    }));
    for (const [id, grid] of views) {
      const folder = itemOf(id);
      if (!folder || (folder.kind !== "trash" && inside(items, id, TRASH))) { windows.close(`folder:${id}`); continue; }
      windows.retitle(`folder:${id}`, folder.name);
      const list = sorted(childrenOf(items, id));
      grid.replaceChildren(...list.map(icon));
      if (!list.length) grid.append(Object.assign(document.createElement("p"), { className: "empty", textContent: id === TRASH ? "Trash is empty" : "This folder is empty" }));
      grid.parentElement.querySelector(".view-empty-trash")?.toggleAttribute("disabled", !list.length);
    }
  }

  const open = (id) => {
    const item = itemOf(id);
    if (!item) return;
    if (item.parent === TRASH) { openFolder(TRASH); return; }
    if (item.kind === "app") windows.launch(item.app);
    else if (item.kind === "action") actions[item.action]?.();
    else openFolder(id);
  };
  function openFolder(id) {
    const folder = itemOf(id);
    if (!folder) return;
    if (!views.has(id)) {
      const body = document.createElement("div");
      body.className = "view-body";
      body.dataset.folder = id;
      if (id === TRASH) {
        const bar = document.createElement("div");
        bar.className = "view-bar";
        const empty = Object.assign(document.createElement("button"), { type: "button", className: "view-empty-trash", textContent: "Empty Trash" });
        empty.addEventListener("click", () => change(emptyTrash(items)));
        bar.append(Object.assign(document.createElement("span"), { textContent: "Items here can be put back or deleted for good." }), empty);
        body.append(bar);
      }
      const grid = Object.assign(document.createElement("div"), { className: "view-grid" });
      body.append(grid);
      wire(body, id);
      views.set(id, grid);
      windows.openView({ id: `folder:${id}`, title: folder.name, body, onClose: () => views.delete(id) });
      paint();
    } else windows.openView({ id: `folder:${id}` });
  }

  const select = (id) => {
    selected = id;
    for (const el of document.querySelectorAll(".icon")) el.classList.toggle("selected", el.dataset.id === id);
  };

  // Rename in place: the name becomes a field; Enter or leaving it keeps the new name, Escape keeps the old.
  const startRename = (id) => {
    const el = document.querySelector(`.icon[data-id="${CSS.escape(id)}"]`);
    const item = itemOf(id);
    if (!el || !item || item.kind === "trash") return;
    const label = el.querySelector(".label");
    const field = Object.assign(document.createElement("textarea"), { className: "rename", value: item.name, rows: 2, maxLength: 64, spellcheck: false });
    field.setAttribute("aria-label", "Name");
    let done = false;
    const finish = (keep, refocus = true) => {
      if (done) return;
      done = true;
      if (keep) change(rename(items, id, field.value)); else paint();
      // The icon stays selected and focused, as it does on a computer, so F2 or Enter works again.
      if (refocus) document.querySelector(`.icon[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    };
    field.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") { e.preventDefault(); finish(true); }
      if (e.key === "Escape") { e.preventDefault(); finish(false); }
    });
    field.addEventListener("blur", () => finish(true, false));
    field.addEventListener("pointerdown", (e) => e.stopPropagation());
    field.addEventListener("dblclick", (e) => e.stopPropagation());
    label.replaceWith(field);
    field.focus();
    field.select();
  };

  // The right-click menu: for an icon, or for the place under the pointer (the desktop, or a folder's window).
  const menu = Object.assign(document.createElement("div"), { className: "ctx", hidden: true });
  menu.setAttribute("role", "menu");
  document.body.append(menu);
  const hideMenu = () => { menu.hidden = true; };
  const showMenu = (x, y, entries) => {
    menu.replaceChildren(...entries.map((entry) => {
      if (entry === "-") return Object.assign(document.createElement("hr"), {});
      const button = Object.assign(document.createElement("button"), { type: "button", textContent: entry.label, disabled: Boolean(entry.disabled) });
      button.setAttribute("role", "menuitem");
      button.addEventListener("click", () => { hideMenu(); entry.run(); });
      return button;
    }));
    menu.hidden = false;
    const w = menu.offsetWidth, h = menu.offsetHeight;
    Object.assign(menu.style, { left: `${Math.min(x, innerWidth - w - 6)}px`, top: `${Math.min(y, innerHeight - h - 6)}px` });
    menu.querySelector("button:not(:disabled)")?.focus();
  };
  addEventListener("pointerdown", (e) => { if (!menu.hidden && !menu.contains(e.target)) hideMenu(); }, true);
  addEventListener("keydown", (e) => { if (e.key === "Escape") hideMenu(); });
  addEventListener("blur", hideMenu);

  const iconMenu = (item) => {
    if (item.parent === TRASH) return [
      { label: "Put Back", run: () => change(restore(items, item.id)) },
      { label: "Delete Now", run: () => change(remove(items, item.id)) },
    ];
    if (item.kind === "trash") return [
      { label: "Open", run: () => open(item.id) },
      { label: "Empty Trash", disabled: !childrenOf(items, TRASH).length, run: () => change(emptyTrash(items)) },
    ];
    return [
      { label: "Open", run: () => open(item.id) },
      "-",
      { label: "Rename", run: () => startRename(item.id) },
      ...(item.parent ? [{ label: "Move to Desktop", run: () => change(moveTo(items, item.id, null)) }] : []),
      { label: "Move to Trash", run: () => change(moveTo(items, item.id, TRASH)) },
    ];
  };
  const placeMenu = (parent, x, y) => [
    { label: "New Folder", run: () => {
      const made = newFolder(items, parent, parent === null ? cellAt(x, y) : null);
      change(made.items);
      select(made.id);
      startRename(made.id);
    } },
    ...(parent === null ? [
      { label: "Sort by Name", run: () => {
        const order = sorted(childrenOf(items, null)).filter((i) => i.kind !== "trash").concat(childrenOf(items, null).filter((i) => i.kind === "trash"));
        const r = rows();
        change(items.map((i) => { const n = order.indexOf(i); return n < 0 ? i : { ...i, cell: [Math.floor(n / r), n % r] }; }));
      } },
      "-",
      { label: "Change Theme…", run: () => actions.wallpaper?.() },
      { label: "Show Desktop", disabled: !windows.count(), run: () => windows.showDesktop() },
    ] : []),
  ];
  const cellAt = (x, y) => {
    const r = layer.getBoundingClientRect();
    return [Math.max(0, Math.floor((x - r.left - PAD) / CELL.w)), Math.max(0, Math.min(rows() - 1, Math.floor((y - r.top - PAD) / CELL.h)))];
  };

  // What is under the pointer, topmost first: a folder or Trash icon, a folder's window, another window, or the desktop.
  const targetAt = (x, y, dragged) => {
    for (const el of document.elementsFromPoint(x, y)) {
      if (el.closest(".ghost")) continue;
      const icon = el.closest(".icon");
      if (icon && icon.dataset.id !== dragged) {
        const item = itemOf(icon.dataset.id);
        if (item && (item.kind === "folder" || item.kind === "trash")) return { folder: item.id, icon };
      }
      const win = el.closest(".win");
      if (win) { const view = win.querySelector(".view-body"); return view ? { view: view.dataset.folder } : null; }
      if (el === layer || layer.contains(el)) return { desktop: true };
      if (el.closest(".ctx, .panel, .pop")) return null;
    }
    return null;
  };
  // Where an icon dropped at (x, y) goes: onto a folder or the Trash, into a folder's window, or onto the desktop.
  const dropAt = (id, x, y) => {
    const at = targetAt(x, y, id);
    if (at?.folder) return change(moveTo(items, id, at.folder));
    if (at?.view && at.view !== itemOf(id)?.parent) return change(moveTo(items, id, at.view));
    if (at?.desktop) return change(moveTo(items, id, null, freeCell(layout(items, rows()), cellAt(x, y), rows(), id)));
    paint();
  };

  // Every place icons live (the desktop, each folder's window) takes the same clicks, drags, keys and menus.
  function wire(place, parent) {
    place.addEventListener("pointerdown", (event) => {
      const el = event.target.closest(".icon");
      if (!el || !place.contains(el)) { if (event.button === 0) select(null); return; }
      if (event.button !== 0) return;
      select(el.dataset.id);
      const start = { x: event.clientX, y: event.clientY };
      let ghost = null;
      const moved = (e) => {
        if (!ghost && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) return;
        if (!ghost) {
          const r = el.getBoundingClientRect();
          ghost = el.cloneNode(true);
          ghost.classList.add("ghost");
          ghost.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px`;
          ghost.dataset.dx = String(start.x - r.left);
          ghost.dataset.dy = String(start.y - r.top);
          document.body.append(ghost);
          el.classList.add("dragging");
        }
        ghost.style.left = `${e.clientX - Number(ghost.dataset.dx)}px`;
        ghost.style.top = `${e.clientY - Number(ghost.dataset.dy)}px`;
        for (const t of document.querySelectorAll(".icon.drop")) t.classList.remove("drop");
        targetAt(e.clientX, e.clientY, el.dataset.id)?.icon?.classList.add("drop");
      };
      const up = (e) => {
        removeEventListener("pointermove", moved);
        removeEventListener("pointerup", up);
        if (!ghost) return;
        ghost.remove();
        el.classList.remove("dragging");
        for (const t of document.querySelectorAll(".icon.drop")) t.classList.remove("drop");
        dropAt(el.dataset.id, e.clientX, e.clientY);
      };
      addEventListener("pointermove", moved);
      addEventListener("pointerup", up);
    });
    place.addEventListener("click", (event) => {
      const el = event.target.closest(".icon");
      if (el && coarse.matches) open(el.dataset.id);
    });
    place.addEventListener("dblclick", (event) => {
      const el = event.target.closest(".icon");
      if (el && !coarse.matches) open(el.dataset.id);
    });
    place.addEventListener("keydown", (event) => {
      const el = event.target.closest(".icon");
      if (!el) return;
      const id = el.dataset.id;
      if (event.key === "Enter") { event.preventDefault(); open(id); }
      else if (event.key === "F2") { event.preventDefault(); startRename(id); }
      else if (event.key === "Delete" && itemOf(id)?.kind !== "trash" && itemOf(id)?.parent !== TRASH) { event.preventDefault(); change(moveTo(items, id, TRASH)); }
    });
    place.addEventListener("focusin", (event) => { const el = event.target.closest(".icon"); if (el) select(el.dataset.id); });
    place.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      const el = event.target.closest(".icon");
      const item = el && itemOf(el.dataset.id);
      if (item) { select(item.id); showMenu(event.clientX, event.clientY, iconMenu(item)); }
      else if (parent !== TRASH) { select(null); showMenu(event.clientX, event.clientY, placeMenu(parent, event.clientX, event.clientY)); }
    });
  }
  wire(layer, null);
  let resized = 0;
  addEventListener("resize", () => { cancelAnimationFrame(resized); resized = requestAnimationFrame(paint); });

  load();
  return {
    /** The account changed (logged in, out, or a guest): show its desktop. */
    load,
    open,
    items: () => items.map((i) => ({ ...i })),
    /** Open an item by its name, as Q is asked to: one on the desktop first, then anywhere not in the Trash. */
    openNamed(name) {
      const n = String(name).toLowerCase();
      const found = items.find((i) => i.parent === null && i.name.toLowerCase() === n) ?? items.find((i) => i.name.toLowerCase() === n && !inside(items, i.id, TRASH));
      if (found) open(found.id);
      return Boolean(found);
    },
    /** A new folder on the desktop, named, as Q is asked to. Gives its name. */
    newFolder(name = "") {
      const made = newFolder(items, null);
      change(name ? rename(made.items, made.id, name) : made.items);
      return itemOf(made.id)?.name ?? "";
    },
    emptyTrash: () => change(emptyTrash(items)),
  };
}
