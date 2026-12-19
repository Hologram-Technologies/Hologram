// The home's sidebar, as Claude Desktop's: icons over the rows that begin things, then the person's sections of
// projects, each project with its chats nested beneath it.
// Its chrome is LexLean data (model/foundation/interface/app/src/AgentsSideSurface.lex.tex), drawn by the one renderer; its element ids are
// the page's own (agents.mjs binds new-chat, customize, side-find … by id). What fills the projects region is the
// page's: the projects begun here (agents.mjs remembered), placed in sections the person names, folds and orders.
// Sections, folds and pins are kept in this browser beside the projects; nothing here is sent anywhere.
import { renderSurface } from "./surface-render.mjs";
import { SURFACES } from "./ui-surfaces.mjs";

const SVG = "http://www.w3.org/2000/svg";
const glyph = (d, cls = "row-icon") => { const s = document.createElementNS(SVG, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", cls); for (const part of d.split("|")) { const p = document.createElementNS(SVG, "path"); p.setAttribute("d", part); s.append(p); } return s; };
const ICON = {
  "side-hide": "M4 5h16v14H4z|M9 5v14", "side-find": "M10.5 4.5a6 6 0 1 0 0 12a6 6 0 0 0 0-12z|M15 15l4.5 4.5", "side-back": "M19 12H5|M11 6l-6 6 6 6", "side-forward": "M5 12h14|M13 6l6 6-6 6",
  "new-chat": "M12 5v14|M5 12h14", "side-search": "M10.5 4.5a6 6 0 1 0 0 12a6 6 0 0 0 0-12z|M15 15l4.5 4.5", customize: "M4 4h7v7H4z|M4 13h7v7H4z|M13 13h7v7h-7z|M16.5 3.5l3.5 3.5-3.5 3.5-3.5-3.5z", "side-new-section": "M4 7h16|M4 12h10|M4 17h7|M17 14v6|M14 17h6",
  chevron: "M8 10l4 4 4-4", more: "M6 12h.01|M12 12h.01|M18 12h.01", branch: "M7 4v10|M7 14a3 3 0 1 0 0 6 3 3 0 0 0 0-6z|M17 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6z|M17 10c0 4-10 2-10 6", pin: "M9 4h6l-1 6 3 3H7l3-3z|M12 13v7",
};
const ICON_ONLY = new Set(["side-hide", "side-find", "side-back", "side-forward"]);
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

/** Draws the sidebar's chrome from its model into `nav`: the icons and rows, each with its icon and name. */
export function drawSideChrome(nav) {
  renderSurface(nav, SURFACES.AgentsSideSurface);
  for (const button of nav.querySelectorAll("button[data-surface-id]")) {
    const id = button.dataset.surfaceId;
    const name = button.textContent.trim();
    if (ICON_ONLY.has(id)) {
      button.className = "side-icon";
      button.setAttribute("aria-label", id === "side-find" ? "Search" : name);
      button.title = name;
      button.replaceChildren(glyph(ICON[id]));
    } else {
      button.className = "row";
      button.prepend(glyph(ICON[id] ?? ICON.more));
    }
  }
  for (const id of ["side-back", "side-forward"]) nav.querySelector(`#${id}`).disabled = true;
  nav.querySelector('[data-surface-id="side-icons"]').id = "side-icons";
  nav.querySelector('[data-surface-id="side-spacer"]').className = "spacer";
  nav.querySelector('[data-surface-id="projects"]').id = "projects";
  // The person's agents (agents-roster.mjs draws them): Q first, then each one named, above the projects.
  const title = nav.querySelector('[data-surface-id="agents-title"]');
  title.id = "agents-title";
  const agents = nav.querySelector('[data-surface-id="agents"]');
  agents.id = "agents";
  agents.setAttribute("role", "group");
  agents.setAttribute("aria-labelledby", "agents-title");
}

const LAYOUT = "holospace-home-sections";
const DEFAULT = "projects";
function layoutOf() {
  try {
    const kept = JSON.parse(localStorage.getItem(LAYOUT) ?? "null");
    if (kept && Array.isArray(kept.sections)) return { sections: kept.sections.filter((s) => typeof s?.id === "string" && typeof s?.name === "string"), placed: kept.placed ?? {}, folded: kept.folded ?? {}, pinned: Array.isArray(kept.pinned) ? kept.pinned : [] };
  } catch { /* drawn as new */ }
  return { sections: [{ id: DEFAULT, name: "Projects" }], placed: {}, folded: {}, pinned: [] };
}
const keep = (layout) => { try { localStorage.setItem(LAYOUT, JSON.stringify(layout)); } catch { /* not kept */ } };

/**
 * The projects region. `choose(id)` opens a project; `forget(id)` takes one off this browser's list; `ageOf(at)` says
 * how long ago. Gives { draw(view), newSection() }: view is { list, current, working: Set, unread: Set, changes: Map }.
 */
export function sideProjects({ root, choose, forget = () => {}, ageOf = () => "" }) {
  let layout = layoutOf();
  let view = { list: [], current: null, working: new Set(), unread: new Set(), changes: new Map() };
  let menu = null;
  const save = () => { keep(layout); draw(view); };
  const closeMenu = () => { menu?.remove(); menu = null; };
  document.addEventListener("pointerdown", (event) => { if (menu && !menu.contains(event.target)) closeMenu(); });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeMenu(); });

  // A small menu beside the row it belongs to: each item a word and what it does.
  function openMenu(anchor, items) {
    closeMenu();
    const at = anchor.getBoundingClientRect();
    menu = el("div", { class: "side-menu", role: "menu", style: `left:${Math.round(at.right - 4)}px;top:${Math.round(at.top)}px` },
      items.map((item) => item === "-" ? el("div", { class: "sep", role: "separator" }) : item.heading ? el("div", { class: "head", text: item.heading })
        : el("button", { type: "button", role: "menuitem", class: item.danger ? "danger" : "", "aria-checked": item.checked == null ? null : String(item.checked), on: { click: () => { closeMenu(); item.run(); } } }, item.checked ? el("span", { class: "tick", text: "✓" }) : el("span", { class: "tick" }), el("span", { text: item.name }))));
    document.body.append(menu);
    const box = menu.getBoundingClientRect();
    if (box.bottom > innerHeight - 8) menu.style.top = `${Math.max(8, innerHeight - 8 - box.height)}px`;
    menu.querySelector("button")?.focus({ preventScroll: true });
  }
  // A name asked for in place, where the section's header will be.
  let naming = false; // while a name is being typed, the region is not drawn again under it
  function askName(where, value, done) {
    naming = true;
    const input = el("input", { type: "text", class: "side-name", value, "aria-label": "Section name", maxlength: "40", spellcheck: "false" });
    where.replaceWith(input);
    input.focus(); input.select();
    let over = false;
    const end = (ok) => { if (over) return; over = true; naming = false; document.removeEventListener("pointerdown", outside, true); const name = input.value.trim(); drawn = ""; if (ok && name) done(name); else draw(view); };
    input.addEventListener("keydown", (event) => { if (event.key === "Enter") end(true); else if (event.key === "Escape") end(false); });
    // Ended by Enter, Escape or a press elsewhere; not by losing focus, which the chat beside it may take while Q works.
    const outside = (event) => { if (event.target !== input) { document.removeEventListener("pointerdown", outside, true); end(true); } };
    document.addEventListener("pointerdown", outside, true);
  }
  function newSection(project = null) {
    const id = `s${Date.now().toString(36)}`;
    const holder = el("div", { class: "side-section-head" });
    root.prepend(holder);
    askName(holder, "", (name) => { layout.sections.push({ id, name }); if (project) layout.placed[project] = id; save(); });
  }
  const sectionOf = (p) => (layout.pinned.includes(p.id) ? "pinned" : layout.sections.some((s) => s.id === layout.placed[p.id]) ? layout.placed[p.id] : DEFAULT);
  const place = (project, section) => { if (section === "pinned") { if (!layout.pinned.includes(project)) layout.pinned.push(project); } else { layout.pinned = layout.pinned.filter((x) => x !== project); layout.placed[project] = section; } save(); };

  function projectRow(p) {
    const folded = layout.folded[p.id] ?? (p.id !== view.current);
    const chats = (p.chats ?? []).slice(0, 8);
    const changed = view.changes.get(p.id) ?? p.changed ?? 0;
    const more = el("button", { type: "button", class: "side-more", "aria-label": `More for ${p.name}`, title: "More", on: { click: (event) => { event.stopPropagation(); openMenu(more, [
      { name: layout.pinned.includes(p.id) ? "Unpin" : "Pin", run: () => (layout.pinned.includes(p.id) ? place(p.id, layout.placed[p.id] ?? DEFAULT) : place(p.id, "pinned")) },
      "-", { heading: "Move to" },
      ...layout.sections.map((s) => ({ name: s.name, checked: sectionOf(p) === s.id, run: () => place(p.id, s.id) })),
      { name: "New section…", run: () => newSection(p.id) },
      "-", { name: "Remove from the sidebar", danger: true, run: () => forget(p.id) },
    ]); } } }, glyph(ICON.more, "row-icon"));
    const fold = el("button", { type: "button", class: `side-fold${folded ? " folded" : ""}`, "aria-label": `${folded ? "Show" : "Hide"} the chats of ${p.name}`, "aria-expanded": String(!folded), on: { click: (event) => { event.stopPropagation(); layout.folded[p.id] = !folded; save(); } } }, glyph(ICON.chevron, "chev"));
    const row = el("div", { class: "row project", role: "button", tabindex: "0", draggable: "true", "data-project": p.id, "aria-current": p.id === view.current ? "true" : null,
      on: { click: () => choose(p.id), keydown: (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); choose(p.id); } }, dragstart: (event) => { event.dataTransfer.setData("text/x-holospace-project", p.id); event.dataTransfer.effectAllowed = "move"; row.classList.add("dragging"); }, dragend: () => row.classList.remove("dragging") } },
      el("span", { class: "name", text: p.name }), chats.length ? fold : null,
      changed ? el("span", { class: "side-changes", title: `${changed} file${changed === 1 ? "" : "s"} changed on Q's branch` }, glyph(ICON.branch, "row-icon"), el("span", { text: String(changed) })) : null,
      more,
      el("span", { class: `side-dot${view.working.has(p.id) ? " working" : view.unread.has(p.id) ? " unread" : ""}`, title: view.working.has(p.id) ? "Q is working" : view.unread.has(p.id) ? "Q answered" : "" }));
    const nested = folded ? [] : chats.map((c) => el("div", { class: "row chat", role: "button", tabindex: "0", title: c.title, on: { click: () => choose(p.id) } }, el("span", { class: "name", text: c.title }), el("span", { class: "age", text: ageOf(c.at) })));
    return el("div", { class: "side-project" }, row, nested.length ? el("div", { class: "side-chats" }, nested) : null);
  }

  function sectionBlock(section, projects) {
    const folded = layout.folded[`section:${section.id}`] === true;
    const head = el("div", { class: "side-section-head" },
      el("button", { type: "button", class: "side-section-name", "aria-expanded": String(!folded), on: { click: () => { layout.folded[`section:${section.id}`] = !folded; save(); } } }, el("span", { text: section.name }), glyph(ICON.chevron, `chev${folded ? " folded" : ""}`)));
    if (section.id !== "pinned") {
      const more = el("button", { type: "button", class: "side-more", "aria-label": `More for the section ${section.name}`, on: { click: (event) => { event.stopPropagation(); openMenu(more, [
        { name: "Rename", run: () => askName(head, section.name, (name) => { section.name = name; save(); }) },
        ...(section.id === DEFAULT ? [] : [{ name: "Delete the section", danger: true, run: () => { layout.sections = layout.sections.filter((s) => s.id !== section.id); for (const [k, v] of Object.entries(layout.placed)) if (v === section.id) delete layout.placed[k]; save(); } }]),
      ]); } } }, glyph(ICON.more, "row-icon"));
      head.append(more);
    }
    const block = el("section", { class: "side-section", "data-section": section.id, "aria-label": section.name }, head,
      folded ? null : el("div", { class: "side-list" }, projects.length ? projects.map(projectRow) : el("div", { class: "side-empty", text: section.id === DEFAULT ? "A project begins with your first message." : "Drag a project here." })));
    // A project dragged onto a section is moved there.
    block.addEventListener("dragover", (event) => { if (event.dataTransfer.types.includes("text/x-holospace-project")) { event.preventDefault(); block.classList.add("drop"); } });
    block.addEventListener("dragleave", (event) => { if (!block.contains(event.relatedTarget)) block.classList.remove("drop"); });
    block.addEventListener("drop", (event) => { block.classList.remove("drop"); const id = event.dataTransfer.getData("text/x-holospace-project"); if (id) { event.preventDefault(); place(id, section.id); } });
    return block;
  }

  // Drawn again only when what it shows changed: a redraw under the pointer would take a press from under it.
  let drawn = "";
  function draw(next) {
    view = { ...view, ...next };
    if (naming) return;
    const key = JSON.stringify([view.list.map((p) => [p.id, p.name, p.at, p.changed, (p.chats ?? []).slice(0, 8)]), view.current, [...view.working], [...view.unread], [...view.changes], layout]);
    if (key === drawn && root.childElementCount) return;
    drawn = key;
    // Nothing yet, and no section of the person's: the region says nothing, as Claude's does before a first chat.
    if (!view.list.length && layout.sections.length === 1) { root.replaceChildren(); return; }
    const pinned = view.list.filter((p) => layout.pinned.includes(p.id));
    const blocks = [];
    if (pinned.length) blocks.push(sectionBlock({ id: "pinned", name: "Pinned" }, pinned));
    for (const s of layout.sections) blocks.push(sectionBlock(s, view.list.filter((p) => sectionOf(p) === s.id)));
    root.replaceChildren(...blocks);
  }
  return { draw, newSection: () => newSection() };
}
