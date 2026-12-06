// The home's right panel (docs/GROK-BUILD-OBSERVED.md): a panel beside the chat with tabs, each opened from a card.
// What it shows is the open project's own, read where it is:
//   File      one file of the project, read only. For a LexLean module, what LexLean itself says of it (the pinned
//             LexLean over the project, agent-lexlean.mjs `check`), each diagnostic with its place and what its code
//             means. Nothing is written and no model is called.
//   Terminal  the project's own shell: prism-code's verbs and `lexlean`, as the editor's terminal runs them
//             (check, build, verify, vectors, lexlean …, explain <code>). One line at a time.
//   Preview   the project's interface, where it has one as LexLean data (a surface module, surface.mjs): drawn by the
//             one renderer every surface is drawn by, as Q's branch has it, and drawn again in place as each of
//             Q's changes lands there, before its check and before it is kept (a two-way door: nothing is written
//             by drawing). Opened by itself the first time Q changes a surface. Its controls answer nothing here.
//   App       the project's built app, in a sealed frame as every View is, once a build exists and verifies.
//   Computer  the person's Linux machine (agent-machine.mjs): Debian in this tab, its console, what Q runs there, and
//             its screen where it has a display. It wakes on use and sleeps when nobody uses it. One for the person and
//             all their agents, and the tab says it is not a wall between them.
// The panel follows the agent (docs/Q-BOT-PHASE1.md): `follow(step)` is told each step the agent takes, and the File,
// Terminal and App tabs show what it is touching. The person can take the terminal or the app over at any moment;
// who holds each is the hold word's to decide (agent-hold.mjs), and this file only shows it and reports the presses.
// Under the File tab, the Library lists what the agent produced (agent-library.mjs).
// It is the page's own DOM: no frame, nothing fetched, nothing kept. A project must be open; without one each tab
// says so.
import { renderSurface } from "./surface-render.mjs";
import { readSurface } from "./surface.mjs";
import { SURFACES } from "./ui-surfaces.mjs";

const el = (tag, props = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "text") node.textContent = v;
    else if (k === "class") node.className = v;
    else if (k === "on") for (const [type, f] of Object.entries(v)) node.addEventListener(type, f);
    else if (v === true) node.setAttribute(k, "");
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  for (const child of children.flat()) if (child != null && child !== false) node.append(child);
  return node;
};
const SVG = "http://www.w3.org/2000/svg";
const glyph = (d) => { const s = document.createElementNS(SVG, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); for (const part of d.split("|")) { const p = document.createElementNS(SVG, "path"); p.setAttribute("d", part); s.append(p); } return s; };
const ICON = { computer: "M3 5h18v11H3z|M8 20h8|M12 16v4", file: "M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7z|M14 3v4h4", terminal: "M4 5h16v14H4z|M8 10l3 2.5L8 15|M13 15h4", app: "M4 5h16v14H4z|M4 9h16", preview: "M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z|M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z", plus: "M12 5v14M5 12h14", close: "M7 7l10 10M17 7L7 17", expand: "M9 4H4v5M15 20h5v-5M4 4l6 6M20 20l-6-6",
  "new-tab": "M12 5v14M5 12h14", back: "M15 6l-6 6 6 6", forward: "M9 6l6 6-6 6", reload: "M20 11a8 8 0 1 0-2.3 5.7|M20 5v6h-6", open: "M14 4h6v6|M20 4l-8 8|M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  pick: "M5 3l6 16 2.2-6.8L20 10z", draw: "M4 20c4-1 5-6 8-8s5 0 8-4", box: "M5 5h14v14H5z", note: "M5 5h14v10H9l-4 4z", changes: "M8 4v16M4 8h8M12 16h8", session: "M4 5h16v14H4z|M15 5v14", folder: "M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z", laptop: "M5 6h14v9H5z|M3 18h18", spark: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6", key: "M7 14a3 3 0 1 0 0-6 3 3 0 0 0 0 6z|M10 11h10M17 11v3M20 11v2", spin: "M12 4a8 8 0 1 0 8 8", "tools-close": "M7 7l10 10M17 7L7 17", dot: "M12 11.5a.5.5 0 1 0 0 1" };
const dec = new TextDecoder();
// What a console shows: control sequences dropped, carriage returns and backspaces honoured (machine-app.mjs plain).
// Windows Terminal's Campbell scheme, its default: background, foreground and the sixteen colours programs ask for.
const CAMPBELL = Object.freeze({ background: "#0C0C0C", foreground: "#CCCCCC", cursor: "#FFFFFF", selectionBackground: "#FFFFFF40",
  black: "#0C0C0C", red: "#C50F1F", green: "#13A10E", yellow: "#C19C00", blue: "#0037DA", magenta: "#881798", cyan: "#3A96DD", white: "#CCCCCC",
  brightBlack: "#767676", brightRed: "#E74856", brightGreen: "#16C60C", brightYellow: "#F9F1A5", brightBlue: "#3B78FF", brightMagenta: "#B4009E", brightCyan: "#61D6D6", brightWhite: "#F2F2F2" });
const plainText = (text) => {
  let out = "";
  for (const part of String(text).replace(/\u001b\[[0-9;?]*[ -\/]*[@-~]|\u001b\][^\u0007]*\u0007|\u001b[@-_]/g, "").replace(/\r+\n/g, "\n").split(/(\n|\r|\u0008)/)) {
    if (part === "\n") out += "\n";
    else if (part === "\r") out = out.slice(0, out.lastIndexOf("\n") + 1);
    else if (part === "\u0008") { if (out && !out.endsWith("\n")) out = out.slice(0, -1); }
    else out += part;
  }
  return out;
};
const SKIP = new Set(["node_modules", ".git", ".claude", ".agents", "target"]);
const derivedPath = (path) => path.split("/").includes(".prism");

/**
 * `root`: the panel's element. `project()`: the open project ({ space, name }) or null. `toolchain()`: the pinned
 * toolchain. `check(path)`: LexLean on a module of the project. `ideLink()`: the editor's address for the project.
 * `walk(workspace)`: the project's files. `surface(path)`: a surface module as the agent's branch has it,
 * { path, text, source: "branch" | "project" } or null; with no path, the project's first. Gives { toggle(),
 * open(kind), refresh(), isOpen(), surfaceChanged(path) }.
 */
export function aside({ root, project, toolchain, check, ideLink, walk, projection = async () => null, surface = async () => null, session = () => null, changes = async () => [], onKeep = () => {}, onChange = () => {}, onPick = () => {},
  desk = {}, hold = null, library = async () => [], agentFile = async () => null, appView = null, computer = null, attachDisplay = null }) {
  const word = (key, what = "") => String(desk[key] ?? key).replace("{what}", what);
  const tabs = [];
  let active = -1, seq = 0;
  const strip = el("div", { class: "aside-tabs", role: "tablist", "aria-label": "Panel tabs" });
  const body = el("div", { class: "aside-body" });
  const address = el("div", { class: "aside-address", title: "" });
  // The panel's chrome is LexLean data (ui/app/src/AgentsPanelSurface.lex.tex), drawn by the one renderer: Q changes it
  // as it changes any interface. Each of its buttons is a request line, answered here.
  const chrome = el("div", { class: "aside-chrome" });
  renderSurface(chrome, SURFACES.AgentsPanelSurface, { onAction: (line) => act(line) });
  const part = (id) => chrome.querySelector(`[data-surface-id="${id}"]`);
  // An icon button keeps its words as its name (aria-label, title): what the model says it is, what a person hears.
  for (const button of chrome.querySelectorAll("button[data-surface-id]")) {
    const id = button.dataset.surfaceId;
    const name = button.textContent.trim();
    button.setAttribute("aria-label", name);
    button.title = name;
    button.classList.add("aside-icon");
    button.replaceChildren(glyph(ICON[id.replace(/^panel-/, "")] ?? ICON.dot));
  }
  part("panel-tabs").replaceWith(strip);
  // In a narrow window the panel is shown in place of the chat: this is the way back to it.
  part("panel-tabs-bar").prepend(el("button", { type: "button", class: "aside-icon aside-back", "aria-label": "Back to the chat", title: "Back to the chat", on: { click: () => show(false) } }, glyph("M19 12H5|M11 6l-6 6 6 6")));
  part("panel-address").replaceWith(address);
  part("panel-body").replaceWith(body);
  const expand = part("panel-expand");
  expand.setAttribute("aria-pressed", "false");
  const tools = part("panel-tools");
  tools.classList.add("aside-tools");
  // The splitter between the chat and the panel: dragged, or moved by the arrow keys; its width is kept for next time.
  const grip = el("div", { class: "aside-grip", role: "separator", "aria-orientation": "vertical", "aria-label": "Resize the panel", tabindex: "0" });
  const WIDTH = "holospace.aside.width";
  const widthTo = (px) => {
    const most = Math.max(320, globalThis.innerWidth - 360);
    const w = Math.round(Math.min(most, Math.max(320, px)));
    document.body.style.setProperty("--aside-w", `${w}px`);
    grip.setAttribute("aria-valuenow", String(w));
    try { localStorage.setItem(WIDTH, String(w)); } catch {}
  };
  try { const kept = Number(localStorage.getItem(WIDTH)); if (kept > 0) document.body.style.setProperty("--aside-w", `${kept}px`); } catch {}
  grip.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    grip.setPointerCapture(event.pointerId);
    document.body.classList.add("aside-dragging");
    const move = (e) => widthTo(globalThis.innerWidth - e.clientX);
    const up = () => { grip.removeEventListener("pointermove", move); document.body.classList.remove("aside-dragging"); };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", up, { once: true });
    grip.addEventListener("pointercancel", up, { once: true });
  });
  grip.addEventListener("keydown", (event) => {
    const by = event.key === "ArrowLeft" ? 32 : event.key === "ArrowRight" ? -32 : 0;
    if (!by) return;
    event.preventDefault();
    widthTo(root.getBoundingClientRect().width + by);
  });
  root.replaceChildren(grip, chrome);
  queueMicrotask(() => root.append(menu));
  const widen = (on) => { document.body.classList.toggle("aside-wide", on); expand.setAttribute("aria-pressed", String(on)); onChange(); };
  function act(line) {
    const tab = tabs[active];
    if (line === "panel new") menuOpen(menu.hidden);
    else if (line.startsWith("panel open ")) { menuOpen(false); openKind(line.slice("panel open ".length), { fresh: true }); }
    else if (line === "panel expand") widen(!document.body.classList.contains("aside-wide"));
    else if (line === "panel close") show(false);
    else if (line === "panel back" || line === "panel forward") travel(line === "panel back" ? -1 : 1);
    else if (line === "panel reload") { if (tab?.kind === "preview" && tab.paint) tab.paint(); else draw(); }
    else if (line === "panel open") globalThis.open(ideLink(), "_blank", "noopener");
    else if (line === "panel pick" || line === "panel draw" || line === "panel box" || line === "panel note") markMode(line.slice("panel ".length));
    else if (line === "panel unpick") { markMode(null); clearMarks(); }
  }
  // Back and forward walk what this tab showed (a file, a card, a surface), as a browser's history does.
  const visit = (tab) => {
    const at = JSON.stringify([tab.kind, tab.path ?? null]);
    tab.history ??= [];
    tab.at ??= -1;
    if (tab.history[tab.at] === at) return;
    tab.history.splice(tab.at + 1, Infinity, at);
    tab.at = tab.history.length - 1;
  };
  function travel(by) {
    const tab = tabs[active];
    const to = (tab?.at ?? -1) + by;
    if (!tab || to < 0 || to >= tab.history.length) return;
    tab.at = to;
    const [kind, path] = JSON.parse(tab.history[to]);
    tab.kind = kind; tab.path = path ?? undefined; tab.title = kind === "file" && path ? path.split("/").pop() : TITLES[kind] ?? "New tab";
    draw();
  }
  // ---- the + menu: what a tab may show, each with the keys that open it -------------------------------------------
  // The menu is LexLean data (ui/app/src/AgentsPanelMenuSurface.lex.tex), and so are its keys: each item's badge is
  // bound here as it reads, so a change to the model changes the keys.
  const menu = el("div", { class: "aside-menu", role: "menu", "aria-label": "Open in a new tab", hidden: true });
  renderSurface(menu, SURFACES.AgentsPanelMenuSurface, { onAction: (line) => act(line) });
  const KINDS = SURFACES.AgentsPanelMenuSurface.filter((e) => e.slot === "button").map((e) => ({ kind: e.action.slice("panel open ".length), keys: SURFACES.AgentsPanelMenuSurface.find((k) => k.id === e.id.replace(/-open$/, "-keys"))?.text ?? "" }));
  for (const { kind } of KINDS) {
    const button = menu.querySelector(`[data-surface-id="menu-${kind}-open"]`);
    button.setAttribute("role", "menuitem");
    button.prepend(glyph(ICON[kind] ?? ICON.dot));
  }
  const keysOf = (text) => {
    const parts = text.split("+");
    const key = parts.pop();
    return key ? { ctrl: parts.includes("Ctrl"), shift: parts.includes("Shift"), alt: parts.includes("Alt"), key: key.toLowerCase() } : null;
  };
  const pressed = (k, event) => k && (event.ctrlKey || event.metaKey) === k.ctrl && event.shiftKey === k.shift && event.altKey === k.alt
    && (k.key === "`" ? event.code === "Backquote" : event.key.toLowerCase() === k.key);
  const BOUND = KINDS.map((x) => ({ ...x, k: keysOf(x.keys) })).filter((x) => x.k);
  document.addEventListener("keydown", (event) => {
    const hit = BOUND.find((x) => pressed(x.k, event));
    if (!hit) return;
    event.preventDefault();
    // A key opens its tab, or closes the panel when that tab is already in front: one key shows and hides it.
    if (!root.hidden && tabs[active]?.kind === hit.kind) show(false); else openKind(hit.kind);
  });
  function menuOpen(on) {
    menu.hidden = !on;
    part("panel-new-tab").setAttribute("aria-expanded", String(on));
    if (!on) return;
    const at = part("panel-new-tab").getBoundingClientRect(), box = root.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(at.left - box.left, box.width - 268))}px`;
    menu.style.top = `${at.bottom - box.top + 6}px`;
    const delta = menu.querySelector('[data-surface-id="menu-changes"] .delta') ?? menu.querySelector('[data-surface-id="menu-changes-open"]').appendChild(el("span", { class: "delta" }));
    const now = session()?.changes ?? [];
    const added = now.reduce((n, c) => n + (c.added ?? 0), 0), removed = now.reduce((n, c) => n + (c.removed ?? 0), 0);
    delta.replaceChildren(...(now.length ? [el("span", { class: "add", text: `+${added}` }), el("span", { class: "del", text: ` −${removed}` })] : []));
    menu.querySelector("button")?.focus({ preventScroll: true });
  }
  document.addEventListener("pointerdown", (event) => { if (!menu.hidden && !menu.contains(event.target) && !part("panel-new-tab").contains(event.target)) menuOpen(false); });
  menu.addEventListener("keydown", (event) => {
    const items = [...menu.querySelectorAll("button")];
    const at = items.indexOf(document.activeElement);
    if (event.key === "Escape") { menuOpen(false); part("panel-new-tab").focus(); }
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); items[(at + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus(); }
  });
  /** A tab of `kind`: the one already showing it, or a new one. The App opens in the editor. */
  function openKind(kind, { fresh = false } = {}) {
    if (kind === "app" && !appView) { globalThis.open(ideLink(), "_blank", "noopener"); return; }
    const at = fresh ? -1 : tabs.findIndex((tab) => tab.kind === kind);
    if (at >= 0) active = at; else { tabs.push({ id: (seq += 1), kind, title: TITLES[kind] ?? "New tab" }); active = tabs.length - 1; }
    if (root.hidden) show(true); else draw();
  }

  // ---- marks on the preview: point, draw, box and note -----------------------------------------------------------
  // Each mark is said to the chat by the elements of the model it touches (their ids), not by pixels: Q changes the
  // model, so what the person marked is named in the model's own words. The marks are drawn over the preview until
  // the tools are closed.
  let mode = null;
  let picking = false; // pointing, the one mode that answers a plain click on the preview
  const overlay = document.createElementNS(SVG, "svg");
  overlay.setAttribute("class", "aside-marks");
  overlay.setAttribute("aria-hidden", "true");
  const stageOf = () => body.querySelector(".aside-surface");
  const nameOf = (node) => ({ id: node.dataset.surfaceId, slot: node.dataset.slot ?? ({ h2: "heading", h3: "subheading", p: "text", div: "region" })[node.localName] ?? node.localName, text: node.textContent.trim().slice(0, 80) });
  const nodes = () => [...(stageOf()?.querySelectorAll("[data-surface-id]") ?? [])];
  // The deepest element of the model under a point (the last in document order whose box holds it).
  const hitAt = (x, y) => { let found = null; for (const node of nodes()) { const r = node.getBoundingClientRect(); if (r.width && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) found = node; } return found; };
  function markMode(next) {
    mode = next && tabs[active]?.kind === "preview" ? (mode === next ? null : next) : null;
    picking = mode === "pick";
    document.body.classList.toggle("aside-picking", mode !== null);
    for (const name of ["pick", "draw", "box", "note"]) part(`panel-${name}`).setAttribute("aria-pressed", String(mode === name));
    overlay.classList.toggle("on", mode === "draw" || mode === "box" || mode === "note");
    if (mode && !overlay.isConnected) body.append(overlay);
  }
  const pickMode = (on) => markMode(on ? "pick" : null);
  function clearMarks() { overlay.replaceChildren(); if (tabs[active]) tabs[active].marks = []; overlay.remove(); }
  function said(tab) {
    const all = tab.marks ?? [];
    const words = all.map((m) => m.kind === "point" ? `the ${m.els[0].slot} \`${m.els[0].id}\`${m.els[0].text ? ` ("${m.els[0].text}")` : ""}`
      : m.kind === "note" ? `the ${m.els[0].slot} \`${m.els[0].id}\`: ${m.note}`
      : `${m.kind === "box" ? "the box around" : "what I drew over"} ${m.els.map((e) => `\`${e.id}\``).join(", ")}`);
    return words;
  }
  function marked(kind, els, note) {
    const tab = tabs[active];
    if (!tab || !els.length) return;
    tab.marks = [...(tab.marks ?? []), { kind, els, note }];
    onPick({ path: tab.path, id: els[0].id, slot: els[0].slot, text: els[0].text, marks: said(tab) });
  }
  const pickOver = (event) => {
    if (!picking) return;
    for (const old of root.querySelectorAll(".aside-hover")) old.classList.remove("aside-hover");
    event.target.closest?.(".aside-surface [data-surface-id]")?.classList.add("aside-hover");
  };
  const pickAt = (event) => {
    if (!picking) return;
    const node = event.target.closest?.(".aside-surface [data-surface-id]");
    if (!node) return;
    event.preventDefault();
    event.stopPropagation();
    node.classList.remove("aside-hover");
    marked("point", [nameOf(node)]);
    markMode(null);
  };
  const svg = (tag, attrs) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  overlay.addEventListener("pointerdown", (event) => {
    if (!mode || mode === "pick") return;
    event.preventDefault();
    const box = overlay.getBoundingClientRect();
    const at = (e) => [e.clientX - box.left, e.clientY - box.top];
    const [x0, y0] = at(event);
    if (mode === "note") {
      const node = hitAt(event.clientX, event.clientY);
      if (!node) return;
      const input = el("input", { type: "text", class: "aside-note", placeholder: "Say what to change, then Enter", "aria-label": "A note on this element", style: `left:${x0}px;top:${y0}px` });
      body.append(input);
      input.focus();
      const done = (keep) => { const text = input.value.trim(); input.remove(); if (keep && text) { overlay.append(svg("circle", { cx: x0, cy: y0, r: 5, class: "pin" })); const t = svg("text", { x: x0 + 9, y: y0 + 4 }); t.textContent = text.slice(0, 60); overlay.append(t); marked("note", [nameOf(node)], text); } };
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); done(true); } else if (e.key === "Escape") done(false); });
      input.addEventListener("blur", () => { if (input.isConnected) done(true); });
      return;
    }
    overlay.setPointerCapture(event.pointerId);
    const points = [[event.clientX, event.clientY]];
    const shape = mode === "box" ? svg("rect", { x: x0, y: y0, width: 0, height: 0 }) : svg("polyline", { points: `${x0},${y0}` });
    overlay.append(shape);
    const move = (e) => {
      const [x, y] = at(e);
      if (mode === "box") { shape.setAttribute("x", Math.min(x, x0)); shape.setAttribute("y", Math.min(y, y0)); shape.setAttribute("width", Math.abs(x - x0)); shape.setAttribute("height", Math.abs(y - y0)); }
      else { points.push([e.clientX, e.clientY]); shape.setAttribute("points", `${shape.getAttribute("points")} ${x},${y}`); }
    };
    const up = (e) => {
      overlay.removeEventListener("pointermove", move);
      let found;
      if (mode === "box") {
        // The outermost elements wholly in the box: a box around a form names the form, not each of its fields.
        const l = Math.min(e.clientX, event.clientX), r = Math.max(e.clientX, event.clientX), t = Math.min(e.clientY, event.clientY), b = Math.max(e.clientY, event.clientY);
        const inside = nodes().filter((n) => { const q = n.getBoundingClientRect(); return q.width && q.left >= l - 2 && q.right <= r + 2 && q.top >= t - 2 && q.bottom <= b + 2; });
        found = inside.filter((n) => !inside.some((o) => o !== n && o.contains(n)));
        if (!found.length) { const n = hitAt((l + r) / 2, (t + b) / 2); if (n) found = [n]; }
      } else {
        found = [...new Set(points.filter((_, i) => i % 3 === 0).map(([x, y]) => hitAt(x, y)).filter(Boolean))];
        found = found.filter((n) => !found.some((o) => o !== n && n.contains(o)));
      }
      marked(mode, (found ?? []).slice(0, 8).map(nameOf));
    };
    overlay.addEventListener("pointermove", move);
    overlay.addEventListener("pointerup", up, { once: true });
  });
  root.addEventListener("pointerover", pickOver);
  root.addEventListener("click", pickAt, true);
  root.addEventListener("keydown", (event) => { if (event.key === "Escape" && mode) markMode(null); });

  const none = (text) => el("p", { class: "aside-none", text });
  const TITLES = { new: "New tab", session: "Session", changes: "Changes", file: "File", terminal: "Terminal", preview: "Preview", app: "App" };
  TITLES.computer = word("computer.title");

  // ---- the cards ---------------------------------------------------------------------------------------------------
  function cards(tab) {
    const card = (kind, name, icon, does) => el("button", { type: "button", class: "aside-card", "data-card": kind, title: does, on: { click: () => { if (kind === "app" && !appView) { globalThis.open(ideLink(), "_blank", "noopener"); return; } tab.kind = kind; tab.title = TITLES[kind]; draw(); } } }, glyph(icon), el("span", { text: name }));
    return el("div", { class: "aside-cards" },
      card("session", "Session", ICON.session, "This chat's project, model, changes and what runs"),
      card("changes", "Changes", ICON.changes, "Q's branch against your files, hunk by hunk: keep or undo"),
      card("file", "File", ICON.file, "A file of this project, read only, with what LexLean says of it"),
      card("terminal", "Terminal", ICON.terminal, "The project's own shell: check, build, verify, lexlean"),
      card("preview", "Preview", ICON.preview, "The project's interface, drawn from its model as Q changes it"),
      appView ? card("app", "App", ICON.app, "The project's built app, here beside the chat") : card("app", "App ↗", ICON.app, "The built app, in the editor"),
      computer ? card("computer", word("computer.title"), ICON.computer, word("computer.card")) : null);
  }

  // ---- the session: what this chat works in and on, as Claude Desktop's side panel shows it --------------------------
  // Its sections are LexLean data (ui/app/src/AgentsSessionSurface.lex.tex); what fills them is the page's own state.
  function sessionTab() {
    const now = session();
    if (!project() || !now) return none("Start or open a project to see its session here.");
    const view = el("div", { class: "aside-session" });
    renderSurface(view, SURFACES.AgentsSessionSurface);
    const fill = (id, ...rows) => view.querySelector(`[data-surface-id="${id}"]`).replaceChildren(...rows.flat().filter(Boolean));
    const row = (icon, name, value, props = {}) => el(props.on ? "button" : "div", { class: "aside-row", ...(props.on ? { type: "button" } : {}), ...props }, glyph(icon), el("span", { class: "name", text: name }), value == null ? null : el("span", { class: "value", text: value }));
    fill("session-env",
      row(ICON.folder, now.project, now.where ?? null),
      row(ICON.laptop, "Runs on", now.runOn ?? "This tab"),
      row(ICON.spark, "Model", now.model ?? "Auto"),
      now.label ? row(ICON.key, "κ", now.label.replace(/^blake3:/, "").slice(0, 12), { title: now.label }) : null);
    const changes = now.changes ?? [];
    fill("session-changes", changes.length
      ? changes.map((c) => {
        const line = row(ICON.file, c.path.split("/").pop(), null, { title: c.path, "data-path": c.path, on: { click: () => openFile(c.path) } });
        line.append(el("span", { class: "delta" }, el("span", { class: "add", text: `+${c.added ?? 0}` }), el("span", { class: "del", text: ` −${c.removed ?? 0}` })));
        return line;
      })
      : [none("Q's branch holds no change. What it changes waits here for Keep all or Undo.")]);
    const drawn = changes.filter((c) => /Surface\.lex\.tex$/.test(c.path));
    fill("session-outputs", drawn.length
      ? drawn.map((c) => row(ICON.preview, c.path.split("/").pop().replace(/\.lex\.tex$/, ""), "Preview", { title: c.path, on: { click: () => surfaceChanged(c.path) } }))
      : [none("An interface Q changes is drawn here, before it is kept.")]);
    fill("session-tasks", now.working
      ? row(ICON.spin, now.task ?? "Q is working", now.since ? ages(Date.now() - now.since) : null, { class: "aside-row working" })
      : [none(now.task ? `Last: ${now.task}` : "Nothing runs.")]);
    return view;
  }
  const ages = (ms) => (ms < 60_000 ? `${Math.max(1, Math.round(ms / 1000))}s` : ms < 3_600_000 ? `${Math.round(ms / 60_000)}m` : `${Math.round(ms / 3_600_000)}h`);

  // ---- the changes: Q's branch against the person's files, as a diff (AgentsChangesSurface.lex.tex) ---------------
  // Each hunk is named by its κ-label (agent-review.mjs). Keep all and Undo all are the person's, as in the chat.
  async function changesTab() {
    if (!project()) return none("Start or open a project to review Q's changes here.");
    const files = await Promise.resolve().then(() => changes()).catch(() => []);
    const view = el("div", { class: "aside-changes" });
    renderSurface(view, SURFACES.AgentsChangesSurface, { onAction: (line) => { if (line === "changes keep" || line === "changes undo") onKeep(line === "changes keep"); } });
    const at = (id) => view.querySelector(`[data-surface-id="${id}"]`);
    const added = files.reduce((n, f) => n + (f.added ?? 0), 0), removed = files.reduce((n, f) => n + (f.removed ?? 0), 0);
    at("changes-summary").replaceWith(el("span", { class: "aside-summary" }, el("span", { text: files.length ? `${files.length} file${files.length === 1 ? "" : "s"}` : "No changes" }), files.length ? el("span", { class: "delta" }, el("span", { class: "add", text: ` +${added}` }), el("span", { class: "del", text: ` −${removed}` })) : null));
    for (const id of ["changes-keep", "changes-undo"]) at(id).disabled = files.length === 0;
    at("changes-list").replaceWith(el("div", { class: "aside-diff" }, files.length ? files.map((f) => el("section", { class: "aside-diff-file", "data-path": f.path },
      el("button", { type: "button", class: "aside-diff-head", title: `Open ${f.path}`, on: { click: () => openFile(f.path) } }, glyph(ICON.file), el("span", { class: "name", text: f.path }), f.created ? el("span", { class: "tag", text: "new" }) : f.deleted ? el("span", { class: "tag", text: "deleted" }) : null, el("span", { class: "delta" }, el("span", { class: "add", text: `+${f.added ?? 0}` }), el("span", { class: "del", text: ` −${f.removed ?? 0}` }))),
      ...(f.hunks ?? []).map((h) => el("div", { class: `aside-hunk ${h.state ?? "pending"}`, "data-hunk": h.id ?? "" },
        el("div", { class: "aside-hunk-at", text: `@@ −${(h.from?.[0] ?? 0) + 1} +${(h.to?.[0] ?? 0) + 1} @@  κ ${h.id ?? ""}` }),
        ...(h.removed ?? []).slice(0, 400).map((line) => el("div", { class: "aside-line-del", text: line === "" ? " " : line })),
        ...(h.added ?? []).slice(0, 400).map((line) => el("div", { class: "aside-line-add", text: line === "" ? " " : line })))))) : none("Q's branch holds no change. Ask Q for one in the chat.")));
    return view;
  }

  // ---- a file ------------------------------------------------------------------------------------------------------
  async function file(tab) {
    const open = project();
    if (!open) return none("Start or open a project to read its files here.");
    const list = el("div", { class: "aside-files", role: "listbox", "aria-label": "Files of this project" });
    const filter = el("input", { type: "search", class: "aside-filter", placeholder: "Find a file…", "aria-label": "Find a file", autocomplete: "off", spellcheck: "false" });
    const view = el("div", { class: "aside-view" });
    const entries = (await walk(open.space.workspace)).filter((e) => !e.dir && !e.path.split("/").some((part) => SKIP.has(part))).map((e) => e.path);
    // A LexLean module first: the model is what a project is.
    // What the toolchain derived from it (under .prism/) comes last, each said to be what it may be called.
    entries.sort((a, b) => (Number(derivedPath(a)) - Number(derivedPath(b))) || (Number(b.endsWith(".lex.tex")) - Number(a.endsWith(".lex.tex"))) || (a < b ? -1 : a > b ? 1 : 0));
    const show = async (path) => {
      tab.path = path; tab.title = path.split("/").pop();
      visit(tab);
      paintStrip();
      paintBar();
      for (const row of list.children) row.setAttribute("aria-selected", String(row.dataset.path === path));
      view.replaceChildren(none("Reading…"));
      let text = "";
      // A file the agent wrote and the person has not kept yet is read from the agent's branch, and said to be.
      const theirs = await Promise.resolve().then(() => agentFile(path)).catch(() => null);
      try { text = dec.decode(theirs ?? await open.space.workspace.readFile(path)); } catch (error) { view.replaceChildren(none(`Not read: ${error?.message ?? error}`)); return; }
      const lines = text.split("\n");
      const code = el("ol", { class: "aside-code", "aria-label": path }, lines.slice(0, 4000).map((line, i) => el("li", { "data-line": String(i + 1), text: line === "" ? " " : line })));
      const parts = [el("div", { class: "aside-path", "data-from": theirs ? "branch" : "project", text: `${path} · ${theirs ? word("library.branch") : "read only"}` })];
      if (derivedPath(path)) {
        const mark = el("div", { class: "aside-said derived", role: "status", text: "Derived from the model by the toolchain." });
        parts.push(mark);
        Promise.resolve().then(() => projection(path)).then((said) => { if (tab.path === path && said?.derived) { mark.dataset.label = said.label; mark.textContent = said.says; } }, () => {});
      }
      if (path.endsWith(".lex.tex")) {
        const said = el("div", { class: "aside-said", role: "status", text: "LexLean is reading the model…" });
        parts.push(said);
        Promise.resolve().then(() => check(path)).then((result) => {
          if (tab.path !== path) return;
          if (!result?.checked) { said.textContent = `LexLean did not read it: ${result?.reason ?? "no result"}`; return; }
          const mine = result.diagnostics.filter((d) => d.path === path);
          const others = result.diagnostics.length - mine.length;
          said.className = `aside-said ${result.ok ? "ok" : "bad"}`;
          said.replaceChildren(el("div", { class: "aside-verdict", text: result.ok ? `LexLean accepts the model (${result.modules.length} module${result.modules.length === 1 ? "" : "s"}). Lean's kernel proves on check.` : `LexLean refuses the model: ${mine.length} here${others ? `, ${others} in other files` : ""}.` }),
            ...mine.map((d) => el("button", { type: "button", class: `aside-diag ${d.severity}`, title: d.explanation ?? "", on: { click: () => code.querySelector(`[data-line="${d.line}"]`)?.scrollIntoView({ block: "center" }) } },
              el("span", { class: "where", text: `${d.line}:${d.column}` }), el("span", { class: "code", text: d.code }), el("span", { class: "what", text: d.message }), d.explanation ? el("span", { class: "means", text: String(d.explanation).split("\n")[0].slice(0, 240) }) : null)));
          for (const d of mine) code.querySelector(`[data-line="${d.line}"]`)?.classList.add(d.severity === "warning" ? "warn" : "err");
        }, (error) => { if (tab.path === path) said.textContent = `LexLean did not read it: ${error?.message ?? error}`; });
      }
      view.replaceChildren(...parts, code);
    };
    const paintList = () => {
      const wanted = filter.value.trim().toLowerCase();
      const rows = entries.filter((p) => wanted === "" || p.toLowerCase().includes(wanted)).slice(0, 300).map((path) => el("button", { type: "button", class: "aside-file", role: "option", "data-path": path, "aria-selected": String(path === tab.path), title: path, on: { click: () => show(path) } }, el("span", { class: "name", text: path.split("/").pop() }), derivedPath(path) ? el("span", { class: "dir", text: "derived" }) : null, el("span", { class: "dir", text: path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "" })));
      list.replaceChildren(...(rows.length ? rows : [none(entries.length ? "No file by that name." : "This project has no files yet.")]));
    };
    filter.addEventListener("input", paintList);
    paintList();
    // The Library: what the agent produced here, the files not kept yet first. A press shows the file.
    const made = await Promise.resolve().then(() => library()).catch(() => []);
    const shelf = el("div", { class: "aside-library", role: "group", "aria-label": word("library.title") },
      el("h4", { text: word("library.title") }),
      made.length ? made.slice(0, 100).map((m) => el("button", { type: "button", class: "aside-file made", "data-made": m.path, "data-state": m.state, title: m.path, on: { click: () => show(m.path) } }, el("span", { class: "name", text: m.path.split("/").pop() }), el("span", { class: "dir", text: word(m.state === "kept" ? "library.kept" : "library.branch") }))) : el("p", { class: "aside-none small", text: word("library.none") }));
    const known = new Set([...entries, ...made.map((m) => m.path)]);
    const first = tab.path && known.has(tab.path) ? tab.path : entries[0];
    if (first) show(first);
    return el("div", { class: "aside-file-tab" }, el("div", { class: "aside-pick" }, filter, shelf, list), view);
  }

  // ---- the preview: a surface module, drawn as Q's branch has it ---------------------------------------------------
  async function preview(tab) {
    if (!project()) return none("Start or open a project to see its interface here.");
    const said = el("div", { class: "aside-path", role: "status" });
    const stage = el("div", { class: "aside-surface" });
    // A form of the surface is drawn, never sent: its controls answer in the app, not in this preview.
    stage.addEventListener("submit", (event) => event.preventDefault());
    // Drawn again in place: the renderer changes only what the model changed, so a change shows in the next frame.
    tab.paint = async () => {
      const found = await Promise.resolve().then(() => surface(tab.path ?? null)).catch(() => null);
      if (!found) { said.textContent = "This project has no interface as LexLean data yet (a module whose definition is surface)."; return; }
      tab.path = found.path;
      tab.title = `Preview ${found.path.split("/").pop().replace(/\.lex\.tex$/, "")}`;
      const from = performance.now();
      try {
        const did = renderSurface(stage, readSurface(found.text).elements);
        tab.drawn = (tab.drawn ?? 0) + 1;
        stage.dataset.drawn = String(tab.drawn);
        stage.dataset.source = found.source;
        said.textContent = `${found.path} · ${found.source === "branch" ? "as Q's branch has it, not yet kept" : "as the project has it"} · drawn in ${(performance.now() - from).toFixed(1)} ms (${did.created} made, ${did.changed} changed)`;
      } catch (error) { said.textContent = `${found.path} · the last drawing is kept: ${error?.message ?? error}`; }
    };
    await tab.paint();
    return el("div", { class: "aside-preview" }, said, stage);
  }

  // ---- the terminal ------------------------------------------------------------------------------------------------
  // Who holds a surface, said in one line with the one button that changes it. The person's press is put to the hold
  // word by the page (agent-hold.mjs); this only reports it and shows the answer.
  function holdStrip(surface) {
    if (!hold) return null;
    const mine = hold.holder(surface) === "person";
    return el("div", { class: `aside-hold${mine ? " mine" : ""}`, "data-hold": surface, "data-holder": hold.holder(surface), role: "status" },
      el("span", { class: "says", text: word(`hold.${mine ? "person" : "agent"}.${surface}`) }),
      el("button", { type: "button", class: "aside-hold-act", "data-act": mine ? "handback" : "take", text: word(mine ? "hold.back" : "hold.take"), on: { click: async () => { await (mine ? hold.handBack(surface) : hold.take(surface)); } } }));
  }
  // The terminal's screen is the project's one: the person's lines and the agent's are on it together, each marked.
  const SCREEN = [];
  // A screen is one project's: another project starts with a clear one.
  let screenOf = null;
  const mine = () => { const id = project()?.id ?? null; if (id !== screenOf) { SCREEN.length = 0; screenOf = id; } };
  const typed = (text) => { mine(); SCREEN.push(text); if (SCREEN.length > 2000) SCREEN.splice(0, SCREEN.length - 2000); for (const paint of painters) paint(); };
  const painters = new Set();
  function terminal(tab) {
    mine();
    tab.screen = SCREEN;
    const out = el("pre", { class: "aside-screen", "aria-live": "polite", "aria-label": "Terminal output" });
    const line = el("input", { type: "text", class: "aside-line", "aria-label": "A line for the project's shell", placeholder: "check, build, verify, lexlean --version, explain LLP2003 …", autocomplete: "off", spellcheck: "false" });
    const paint = () => { out.textContent = tab.screen.join(""); out.scrollTop = out.scrollHeight; };
    // One terminal is drawn at a time: what the agent types reaches the one on screen.
    painters.clear(); painters.add(paint);
    const run = async () => {
      const text = line.value.trim();
      if (!text || tab.busy) return;
      const open = project();
      line.value = "";
      // The person's line takes the terminal: from here the agent's lines are refused until the hand back.
      if (hold && hold.holder("terminal") !== "person") await hold.personInput("terminal");
      tab.screen.push(`$ ${text}\n`);
      if (!open) { tab.screen.push("Start or open a project first: the shell runs in a project.\n"); paint(); return; }
      tab.busy = true; line.disabled = true; paint();
      const told = (bytes) => { tab.screen.push(dec.decode(bytes)); if (tab.screen.length > 2000) tab.screen.splice(0, tab.screen.length - 2000); paint(); };
      try {
        const ran = await open.space.shell({ toolchain: toolchain() }).run(text, { out: told, err: told });
        if (ran.status !== 0) tab.screen.push(`(ended with ${ran.status})\n`);
      } catch (error) { tab.screen.push(`not run: ${error?.message ?? error}\n`); }
      tab.busy = false; line.disabled = false; paint(); line.focus();
      onChange("ran");
    };
    line.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); run(); } });
    paint();
    return el("div", { class: "aside-term" }, holdStrip("terminal"), out, el("label", { class: "aside-prompt" }, el("span", { text: "$", "aria-hidden": "true" }), line));
  }

  // ---- the app -----------------------------------------------------------------------------------------------------
  // The project's built app in a sealed frame (view.mjs), mounted by the page once a build exists and verifies. A
  // press inside the frame cannot be seen from here, so the frame taking the focus is what says the person took it.
  let appFrame = null;
  async function app(tab) {
    if (!project()) return none("Start or open a project to see its app here.");
    const frame = el("iframe", { class: "aside-app", title: "The app", referrerpolicy: "no-referrer" });
    const said = el("p", { class: "aside-none", role: "status", text: word("app.building") });
    const link = el("a", { class: "aside-app-link", href: ideLink(), target: "_blank", rel: "noopener", text: "Open in the editor ↗" });
    appFrame = frame;
    frame.hidden = true;
    const box = el("div", { class: "aside-app-tab" }, holdStrip("view"), said, frame, link);
    // Mounted once the frame is in the page: a frame that is not attached has no window to write the View into.
    queueMicrotask(async () => {
      for (let i = 0; i < 40 && !frame.isConnected; i += 1) await new Promise((r) => setTimeout(r, 25));
      const shown = await Promise.resolve().then(() => appView.mount(frame)).catch((error) => ({ shown: false, why: String(error?.message ?? error) }));
      if (appFrame !== frame) return;
      tab.shown = shown.shown === true;
      frame.hidden = !tab.shown;
      said.hidden = tab.shown;
      said.textContent = tab.shown ? "" : shown.why === "none" ? word("app.none") : shown.why === "blocked" ? word("app.blocked") : String(shown.why ?? word("app.none"));
      box.dataset.shown = String(tab.shown);
    });
    return box;
  }
  // A press or a key inside the app takes it too: the page hears it from the View itself (view.mjs serveTouched).

  // ---- the computer ------------------------------------------------------------------------------------------------
  // The person's Linux machine: its console as the screen shows it, with what Q runs there marked Q$, as the terminal's
  // lines are. A line typed here goes to the console and takes the machine (the hold word decides). Whether Q may use
  // it at all is the person's yes (the tool word's machine class), given here or in Customize.
  const MACHINE = [];
  const machinePainters = new Set();
  const machineTyped = (text) => { MACHINE.push(text); if (MACHINE.length > 4000) MACHINE.splice(0, MACHINE.length - 4000); for (const paint of machinePainters) paint(text); };
  // A line of the panel's own (a refusal Q met), as a terminal shows it: each line starts at the left edge.
  const machineSaid = (text) => machineTyped(text.replace(/\r?\n/g, "\r\n"));
  // The console's own output, kept from the start: the tab shows the prompt the machine waits at when it is opened.
  if (computer) computer.console((text) => { if (text) machineTyped(text); });
  function computerTab(tab) {
    // One row: a dot and one word for the machine's state, its one action, and who holds it (Take over / Hand back).
    // One quiet line under it: that it is shared by the person's agents, and Q's access with a small Revoke. Before the
    // person has given it, that line is the one question instead: "Let Q use this computer?" Allow.
    const status = el("div", { class: "aside-computer-state", role: "status" });
    const meta = el("div", { class: "aside-computer-meta" });
    // One row: the state, then what is shared and Q's access, then (only while the person holds it) Hand back. Typing
    // in the terminal wakes the machine and takes it; it sleeps by itself when nobody uses it. Nothing else to press.
    const head = el("div", { class: "aside-computer-head" }, el("span", { class: "aside-computer-dot", "aria-hidden": "true" }), status, meta, holdStrip("machine"));
    // The console, in a real terminal: xterm (terminal.mjs, the IDE's own, each file held to its pinned label), fed what
    // the machine prints and given what the person types, keys as they are. Until it has loaded, and where it cannot,
    // the console is plain text (`.aside-screen`), as it always was.
    const out = el("pre", { class: "aside-screen", "aria-live": "polite", "aria-label": "The computer's console" });
    const termBox = el("div", { class: "aside-xterm", "aria-label": "The computer's terminal" });
    const screen = el("canvas", { class: "aside-display", hidden: true, tabindex: "0", "aria-label": "The computer's screen" });
    let shownDisplay = null;
    let term = null;
    const paint = (text) => {
      out.textContent = plainText(MACHINE.join("")).split("\n").slice(-400).join("\n");
      out.scrollTop = out.scrollHeight;
      if (term && typeof text === "string") term.write(firstOut(text));
    };
    const firstOut = (text) => {
      if (!term?.fresh) return text;
      const kept = text.replace(/^(?:\r?\n)+/, "");
      if (kept) term.fresh = false;
      return kept;
    };
    machinePainters.clear(); machinePainters.add(paint);
    // The person's keys take the machine (the hold word decides), then go to its console as typed.
    const typed = async (data) => {
      if (hold && hold.holder("machine") !== "person") await hold.personInput("machine");
      await computer.type(data).catch((error) => machineSaid(`\nnot sent: ${error?.message ?? error}\n`));
    };
    tab.releaseTerm?.();
    import(/* @vite-ignore */ new URL("./terminal.mjs", import.meta.url).href)
      // Windows Terminal's own look (its default profile, Campbell): the console a person on Windows knows.
      // Bold is the bright colour at the normal weight, as Windows Terminal draws it.
      .then((t) => t.openTerminal(termBox, { convertEol: false, fontSize: 14, lineHeight: 1.2, cursorStyle: "bar", fontFamily: '"Cascadia Mono", "Cascadia Code", Consolas, "Courier New", monospace', theme: CAMPBELL, fontWeightBold: "normal" })
        .then((opened) => { opened.releaseKeys = t.windowsKeys(opened, termBox); return opened; }))
      .then((opened) => {
        if (!termBox.isConnected && !document.body.contains(termBox)) { opened.release(); return; }
        term = opened;
        // Like a terminal window opening: who it is, one blank line, then the prompt (or, asleep, what wakes it). The
        // console's own first line feeds are dropped, so there is one blank line, not two.
        term.write(`${word("computer.banner")}\r\n${word("computer.banner.shared")}\r\n\r\n`);
        term.fresh = true;
        term.write(firstOut(MACHINE.join("")));
        term.onData((data) => { typed(data); });
        term.onResize(({ cols, rows }) => computer.size?.(cols, rows));
        computer.size?.(term.cols, term.rows);
        computer.openScreen?.();
        termBox.dataset.xterm = "ready";
        // Ready to type into at once, as a terminal window is when it opens.
        term.focus();
        out.hidden = true;
        tab.releaseTerm = () => { computer.closeScreen?.(); term?.releaseKeys?.(); term?.release(); term = null; };
      })
      .catch(() => { termBox.hidden = true; out.hidden = false; });
    const paintState = async () => {
      const now = computer.state();
      const given = await Promise.resolve().then(() => computer.given?.()).catch(() => null);
      head.dataset.state = now;
      status.dataset.state = now;
      // A failure is one plain sentence; its technical reason only on hover.
      const why = computer.why?.() ?? "";
      status.replaceChildren(...[el("span", { class: "says", text: word(`computer.${now}`), title: now === "sleeping" ? word("computer.sleeping.note") : null }),
        now === "asleep" && why ? el("span", { class: "aside-computer-failed", title: why, text: word("computer.failed") }) : null].filter(Boolean));
      // The person's yes, or taking it back: the tool word's machine class reads it at Q's next step.
      const give = given === null ? null : el("button", { type: "button", class: given ? "aside-computer-give quiet" : "aside-computer-give", "data-given": String(given), text: word(given ? "computer.revoke" : "computer.give"), title: given ? word("computer.revoke.note") : null, on: { click: async () => { await computer.give?.(!given); paintState(); } } });
      meta.dataset.given = String(given);
      meta.replaceChildren(...[given === false ? null : el("span", { class: "aside-computer-shared", text: word("computer.shared"), title: word("computer.shared.note") }),
        given === null ? null : el("span", { class: "aside-computer-grant", "data-given": String(given) }, el("span", { text: word(given ? "computer.given" : "computer.notgiven") }), give)].filter(Boolean));
      const display = computer.display?.();
      if (display && attachDisplay && shownDisplay !== display) { shownDisplay = display; screen.hidden = false; tab.stopDisplay?.(); tab.stopDisplay = attachDisplay(screen, display).stop; }
    };
    tab.unwatch?.();
    tab.unwatch = computer.watch(() => { if (status.isConnected) paintState(); });
    // A press on the screen takes it too.
    screen.addEventListener("pointerdown", () => { if (hold && hold.holder("machine") !== "person") hold.personInput("machine"); });
    paint();
    paintState();
    out.hidden = true;
    return el("div", { class: "aside-term aside-computer" }, head, screen, termBox, out);
  }

  // ---- following the agent ------------------------------------------------------------------------------------------
  const wide = () => (typeof matchMedia === "function" ? matchMedia("(min-width: 60.01rem)").matches : true);
  /** The tab of this kind, made when there is none, and put in front unless the person holds what is in front. */
  function front(kind, path = null) {
    let at = tabs.findIndex((t) => t.kind === kind && (kind !== "file" || path === null || t.path === path));
    if (at < 0 && kind === "file") at = tabs.findIndex((t) => t.kind === "file" && t.followed);
    if (at < 0) { tabs.push({ id: (seq += 1), kind, title: TITLES[kind], followed: true }); at = tabs.length - 1; }
    if (kind === "file" && path) { tabs[at].path = path; tabs[at].title = path.split("/").pop(); }
    const shownNow = tabs[active];
    const held = hold && shownNow && ((shownNow.kind === "terminal" && hold.holder("terminal") === "person") || (shownNow.kind === "app" && hold.holder("view") === "person") || (shownNow.kind === "computer" && hold.holder("machine") === "person"));
    // A narrow window shows the panel in place of the chat: there it is not opened unasked, only kept up to date.
    if (root.hidden && !wide()) return;
    if (held && at !== active) { paintStrip(); return; }
    const moved = at !== active || root.hidden;
    active = at;
    // A tab already in front is drawn again only for a file (its text may have changed): the terminal keeps its
    // screen, and the app keeps its frame, which the agent may be reading at this moment.
    if (root.hidden) show(true); else if (moved || kind === "file") draw(); else paintStrip();
  }
  /**
   * One step of the agent's (agent-hold.mjs withHold): the File tab opens the file it writes, the Terminal shows the
   * line it runs and what came back, the App tab comes forward when it reads or uses the app or a build finishes.
   */
  function follow(step) {
    const input = step.input ?? {};
    const refused = step.phase === "done" && step.surface && step.answer !== "ok" && step.answer !== "ask" && step.answer !== "refuse";
    if (step.surface === "terminal") {
      const line = step.name === "run_command" ? String(input.command ?? "") : `${String(step.name).replace("prism.", "prism-code ")}${input.dir ? ` ${input.dir}` : ""}`;
      if (step.phase === "start") { typed(`Q$ ${line}\n`); front("terminal"); }
      else if (refused) typed(`Q$ ${line}\n(not run: ${step.answer})\n`);
      else if (step.answer === "ok") {
        const r = step.result ?? {};
        const text = typeof r.output === "string" ? r.output : r.report ? (r.report.ok ? "passed" : `failed: ${r.report.diagnostics?.length ?? 0} diagnostics`) : typeof r.error === "string" ? `refused: ${r.message ?? r.error}` : "";
        typed(`${text ? `${text.replace(/\n?$/, "\n")}` : ""}${Number.isInteger(r.status) && r.status !== 0 ? `(ended with ${r.status})\n` : ""}`);
        // A build that passed is what the App tab shows next: an App tab in front is drawn again with it.
        if (step.name === "prism.build" && r.status === 0 && appView && !root.hidden && tabs[active]?.kind === "app") draw();
      }
    } else if (String(step.name).startsWith("machine.") && computer) {
      // What Q does on the computer: the command it runs, then what came back and how it ended; a look or keys, said.
      const what = step.name === "machine.run" ? String(input.command ?? "") : step.name === "machine.input" ? `(keys) ${String(input.text ?? "")}${(input.keys ?? []).join(" ")}` : "(looks at the screen)";
      // A command that runs is shown by the machine itself, on every view of its console (agent-machine.mjs run): here
      // only what never reached it, a refusal, is written.
      if (step.phase === "start") front("computer");
      else if (refused) machineSaid(`\nQ# ${what}\n(not run: ${step.answer})\n`);
      else if (step.answer === "ok" && typeof step.result?.error === "string") machineSaid(`\nQ# ${what}\nrefused: ${step.result.message ?? step.result.error}\n`);
      else if (step.answer === "ok" && step.name !== "machine.run") machineSaid(`\nQ# ${what}\n`);
    } else if (step.surface === "view") {
      if (step.phase === "start" && appView) front("app");
    } else if (step.phase === "done" && step.answer === "ok" && ["write_file", "delete_file", "surface.patch"].includes(step.name) && typeof input.path === "string" && !(step.result && typeof step.result.error === "string")) {
      if (step.name !== "delete_file") front("file", String(input.path).replace(/^\.?\//, ""));
    } else if (step.phase === "start" && step.name === "view_read" && appView) front("app");
  }
  // When who holds a surface changes, only its one line is drawn again: the terminal and the app stay as they are.
  if (hold) hold.watch((surface) => { const old = body.querySelector(`.aside-hold[data-hold="${surface}"]`); if (old) old.replaceWith(holdStrip(surface)); });

  // ---- tabs --------------------------------------------------------------------------------------------------------
  function paintStrip() {
    strip.replaceChildren(...tabs.map((tab, i) => el("div", { class: `aside-tab${i === active ? " active" : ""}` },
      el("button", { type: "button", role: "tab", "aria-selected": String(i === active), title: tab.path ?? tab.title, text: tab.title, on: { click: () => { active = i; draw(); } } }),
      el("button", { type: "button", class: "x", "aria-label": `Close ${tab.title}`, on: { click: () => close(i) } }, glyph(ICON.close)))));
  }
  // The bar names what the tab shows, as an address: the project, then the file or surface.
  function paintBar() {
    const tab = tabs[active];
    const name = project()?.name ?? "No project";
    const where = tab?.path ?? (tab?.kind === "terminal" ? "shell" : tab?.kind === "new" || !tab ? "" : tab.kind);
    address.replaceChildren(...[el("span", { class: "host", text: name }), where ? el("span", { class: "path", text: ` / ${where}` }) : null].filter(Boolean));
    address.title = where ? `${name} / ${where}` : name;
    part("panel-back").disabled = !tab || !(tab.at > 0);
    part("panel-forward").disabled = !tab || tab.at == null || tab.at >= (tab.history?.length ?? 0) - 1;
    part("panel-open").disabled = !project();
  }
  let drawing = 0;
  async function draw() {
    const mine = (drawing += 1);
    paintStrip();
    const tab = tabs[active];
    if (picking) pickMode(false);
    tools.hidden = tab?.kind !== "preview";
    paintBar();
    if (!tab) { body.replaceChildren(); return; }
    const made = tab.kind === "new" ? cards(tab) : tab.kind === "session" ? sessionTab() : tab.kind === "changes" ? await changesTab()
      : tab.kind === "file" ? await file(tab)
      : tab.kind === "preview" ? await preview(tab)
      : tab.kind === "app" ? await app(tab)
      : tab.kind === "computer" && computer ? computerTab(tab)
      : terminal(tab);
    if (mine !== drawing) return; // another tab was chosen while this one was being read
    body.replaceChildren(made);
    visit(tab);
    paintStrip();
    paintBar();
    body.querySelector(".aside-line, .aside-filter")?.focus({ preventScroll: true });
  }
  function open(kind = "new") {
    tabs.push({ id: (seq += 1), kind, title: TITLES[kind] ?? "New tab" });
    active = tabs.length - 1;
    if (root.hidden) show(true); else draw();
  }
  function close(i) {
    tabs.splice(i, 1);
    active = Math.min(active > i ? active - 1 : active, tabs.length - 1);
    if (!tabs.length) show(false); else draw();
  }
  function show(on) {
    root.hidden = !on;
    document.body.classList.toggle("aside-open", on);
    if (!on && document.body.classList.contains("aside-wide")) widen(false);
    if (on && !tabs.length) { tabs.push({ id: (seq += 1), kind: "new", title: TITLES.new }); active = 0; }
    if (on) draw();
    onChange();
  }
  /** A file of the project in a File tab of its own (the one already showing it, when there is one). */
  function openFile(path) {
    const at = tabs.findIndex((tab) => tab.kind === "file" && tab.path === path);
    if (at >= 0) active = at; else { tabs.push({ id: (seq += 1), kind: "file", title: path.split("/").pop(), path }); active = tabs.length - 1; }
    if (root.hidden) show(true); else draw();
  }
  /**
   * A surface module changed on the agent's branch: its Preview tab is drawn again in place, or opened beside the chat
   * when there is none yet. Settles once it is drawn.
   */
  async function surfaceChanged(path) {
    const at = tabs.findIndex((tab) => tab.kind === "preview" && (tab.path === path || tab.path == null));
    if (at >= 0 && at === active && !root.hidden && tabs[at].paint) { tabs[at].path = path; await tabs[at].paint(); paintStrip(); return; }
    if (at >= 0) { tabs[at].path = path; active = at; } else { tabs.push({ id: (seq += 1), kind: "preview", title: TITLES.preview, path }); active = tabs.length - 1; }
    if (root.hidden) show(true); else await draw();
  }
  const refresh = () => {
    if (root.hidden) return;
    if (["file", "session", "changes"].includes(tabs[active]?.kind)) draw();
    else if (tabs[active]?.kind === "preview" && tabs[active].paint) tabs[active].paint();
  };
  return { toggle: () => show(root.hidden), open, openFile, refresh, surfaceChanged, isOpen: () => !root.hidden,
    follow, appFrame: () => appFrame, screen: () => SCREEN.join(""), machineScreen: () => plainText(MACHINE.join("")), tabs: () => tabs.map((t, i) => ({ kind: t.kind, path: t.path ?? null, active: i === active })) };
}

// ---- the details frame: what this chat runs on and with, at the right of the chat (AgentsDetailsSurface.lex.tex) -------
// Each row is a fact the page holds, said as it is: where Q runs, the project and its κ-label, the model, the person's
// computer, the day's budget as the budget word keeps it (HK-98), the MCP servers and their grants, the kernels that
// decide every act (each pinned by its BLAKE3 label, with the acceptance vectors it passed), Q's branch and what runs.
// `facts()` gives them (agents.mjs); `onOpen(kind)` opens a panel tab; nothing here decides anything.
const DETAIL_ICON = { shield: "M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z|M9 12l2 2 4-4", plug: "M9 3v5M15 3v5|M7 8h10v3a5 5 0 0 1-10 0z|M12 16v5", gauge: "M4 15a8 8 0 1 1 16 0|M12 15l4-5", lock: "M6 11h12v9H6z|M8 11V8a4 4 0 0 1 8 0v3", branch: "M7 4v12|M7 16a3 3 0 1 0 0 .01|M17 8a3 3 0 1 0 0-.01|M17 8c0 5-10 3-10 8", people: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z|M3 20c0-3 3-5 6-5s6 2 6 5|M16 5a3 3 0 0 1 0 6|M17 15c2 .5 4 2 4 5" };
const KERNEL_NAMES = Object.freeze({ holospace: "Holospace kernel", runtime: "Runtime", agent: "Agent", work: "Work", voice: "Voice", net: "Network" });
const agesOf = (ms) => (ms < 60_000 ? `${Math.max(1, Math.round(ms / 1000))}s` : ms < 3_600_000 ? `${Math.round(ms / 60_000)}m` : `${Math.round(ms / 3_600_000)}h`);
const tokens = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));
const shortLabel = (label) => String(label ?? "").replace(/^blake3:/, "").slice(0, 10);
const engineOf = (nav = globalThis.navigator) => {
  const ua = nav?.userAgent ?? "";
  return /Firefox\//.test(ua) ? "Firefox" : /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chromium" : /Safari\//.test(ua) ? "Safari" : "this browser";
};
export function details({ root, facts, onOpen = () => {} }) {
  const row = (icon, name, value, props = {}) => el(props.on ? "button" : "div", { class: "aside-row", ...(props.on ? { type: "button" } : {}), ...props }, glyph(icon), el("span", { class: "name", text: name }), value == null ? null : el("span", { class: "value", text: value }));
  const note = (text) => el("p", { class: "details-note", text });
  const bar = (share, tone) => el("span", { class: "details-bar", "data-tone": tone, role: "presentation" }, el("span", { style: `width:${Math.max(0, Math.min(100, Math.round(share * 100)))}%` }));
  let drawing = null;
  async function draw() {
    if (root.hidden) return;
    if (drawing) return drawing;
    drawing = (async () => {
      const f = await facts();
      const view = el("div", { class: "details" });
      renderSurface(view, SURFACES.AgentsDetailsSurface);
      const fill = (id, ...rows) => view.querySelector(`[data-surface-id="${id}"]`).replaceChildren(...rows.flat().filter(Boolean));
      // Environment: where Q runs and on what.
      const computer = f.computer ?? null;
      fill("details-env",
        row(ICON.laptop, "Runs on", `${f.runOn ?? "This tab"} · ${engineOf()}`),
        f.project ? row(ICON.folder, f.project.name, f.project.where ?? (f.project.label ? `κ ${shortLabel(f.project.label)}` : null), { title: f.project.label ?? f.project.name }) : row(ICON.folder, "No project", "Start from scratch"),
        f.project ? row(DETAIL_ICON.branch, "Q's branch", `${(f.changes ?? []).length} file${(f.changes ?? []).length === 1 ? "" : "s"} changed`, { title: "What Q changes is kept on its own branch until you keep it" }) : null,
        row(ICON.spark, "Model", f.model ?? "Auto"),
        row(ICON.computer, "Computer", computer ? `Debian 13 · ${computer.word}` : "Debian 13", { title: "Linux in this tab, yours and your agents'", on: { click: () => onOpen("computer") } }),
        f.privacy ? row(DETAIL_ICON.lock, "Privacy", f.privacy === "local" ? "On this device only" : f.privacy === "private" ? "Private" : "Open", { title: "Where Q's context may go: the privacy class of every pack it sends" }) : null,
        f.allowed ? row(DETAIL_ICON.people, "Q may", f.allowed === "network" ? "Read, write, use the web" : f.allowed === "write" ? "Read and write" : "Read", { title: "The class of tools Q may use without asking (the tool word, HK-27)" }) : null);
      // Budget: the day's tokens and the helpers, as the budget word keeps them.
      const b = f.budget ?? null;
      fill("details-budget", b
        ? [el("div", { class: "aside-row details-meter", title: "Kept by the budget word (HK-98): a call that does not fit what is left is refused" },
            glyph(DETAIL_ICON.gauge), el("span", { class: "name", text: "Today" }), el("span", { class: "value", text: b.limit ? `${tokens(b.spent)} of ${tokens(b.limit)}` : `${tokens(b.spent)} · no limit` })),
          b.limit ? bar(b.spent / b.limit, b.spent >= b.limit ? "over" : b.spent / b.limit > 0.8 ? "high" : "ok") : null,
          row(DETAIL_ICON.people, "Helpers", `${b.running} of ${b.cap} running`)]
        : [note("No budget yet: set one in Customize.")]);
      // Connectors: the person's MCP servers, each with its grant.
      const servers = f.connectors ?? [];
      fill("details-connectors", servers.length
        ? servers.map((s) => row(DETAIL_ICON.plug, s.name, s.grant === "none" ? "Not granted" : `Granted · ${s.grant}`, { title: s.url }))
        : [note("No MCP server. Add one in Customize.")]);
      // Proofs: the kernels that decide every act here, each pinned by its label.
      const kernels = f.kernels ?? [];
      fill("details-proofs",
        note(`Every act of Q is a kernel's decision, proved by Lean's kernel. ${kernels.reduce((n, k) => n + (k.vectors ?? 0), 0).toLocaleString()} acceptance vectors replayed.`),
        kernels.map((k) => row(DETAIL_ICON.shield, KERNEL_NAMES[k.name] ?? k.name, `${k.vectors} checks · κ ${shortLabel(k.blake3).slice(0, 6)}`, { title: `${k.blake3}\n${k.words?.length ? `Words: ${k.words.join(", ")}` : ""}`.trim() })));
      // Outputs: interfaces Q drew and files it made, on its branch.
      const changes = f.changes ?? [];
      const outputs = changes.filter((c) => c.created || /Surface\.lex\.tex$/.test(c.path));
      fill("details-outputs", outputs.length
        ? outputs.map((c) => row(/Surface\.lex\.tex$/.test(c.path) ? ICON.preview : ICON.file, c.path.split("/").pop(), /Surface\.lex\.tex$/.test(c.path) ? "Interface" : "New", { title: c.path, on: { click: () => onOpen("changes") } }))
        : [note("What Q makes shows here.")]);
      // Changes: Q's branch against the person's files.
      const added = changes.reduce((n, c) => n + (c.added ?? 0), 0), removed = changes.reduce((n, c) => n + (c.removed ?? 0), 0);
      if (changes.length) {
        const line = row(ICON.changes, `${changes.length} file${changes.length === 1 ? "" : "s"}`, null, { title: "Review Q's changes, hunk by hunk", on: { click: () => onOpen("changes") } });
        line.append(el("span", { class: "delta" }, el("span", { class: "add", text: `+${added}` }), el("span", { class: "del", text: ` −${removed}` })));
        fill("details-changes", line);
      } else fill("details-changes", note("Q's branch holds no change."));
      // Background tasks: Q's turn, its helpers, and the computer.
      fill("details-tasks",
        f.working ? row(ICON.spin, f.task ?? "Q is working", f.since ? agesOf(Date.now() - f.since) : null, { class: "aside-row working" }) : null,
        b && b.running > 0 ? row(DETAIL_ICON.people, `${b.running} helper${b.running === 1 ? "" : "s"}`, "running") : null,
        computer && computer.state !== "asleep" ? row(ICON.computer, "Computer", computer.word, { on: { click: () => onOpen("computer") } }) : null,
        !f.working && !(b?.running > 0) && !(computer && computer.state !== "asleep") ? note(f.task ? `Last: ${f.task}` : "Nothing runs.") : null);
      root.replaceChildren(view);
    })().finally(() => { drawing = null; });
    return drawing;
  }
  let timer = null;
  const show = (on) => {
    root.hidden = !on;
    clearInterval(timer);
    timer = on ? setInterval(() => { if (document.visibilityState === "visible") draw().catch(() => {}); }, 3000) : null;
    if (on) draw().catch(() => {});
  };
  return { draw, show, toggle: () => show(root.hidden), isOpen: () => !root.hidden };
}
