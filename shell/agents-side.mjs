// The home's sidebar, as Claude Desktop's: icons over the rows that begin things, then the person's sections of
// projects, each project with its chats nested beneath it.
// Its chrome is LexLean data (ui/app/src/AgentsSideSurface.lex.tex), drawn by the one renderer; its element ids are
// the page's own (agents.mjs binds new-chat, customize, side-find … by id). What fills the projects region is the
// page's: the projects begun here (agents.mjs remembered), placed in sections the person names, folds and orders, as
// the region's model (ui/app/src/SideProjects.lex.tex) decides. What the model holds is kept in this browser beside
// the projects; nothing here is sent anywhere.
import { renderSurface } from "./surface-render.mjs";
import { SIDE_CODES, SIDE_SAYS, SURFACES } from "./ui-surfaces.mjs";
import { openSide } from "./desk-kernel.mjs";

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

// ---- The projects region: a host for its model --------------------------------------------------------------------
// The model is ui/app/src/SideProjects.lex.tex (its `step` and `view`, asked through the ui kernel's side word,
// desk-kernel.mjs). It decides which sections there are and in what order, which project is drawn in which, which
// are pinned, which are folded (a project is folded unless it is the current one or the person opened it), which menu
// is open and what it offers, when a name is being typed and what it names, and what each row and its marks say. This
// host turns each press, drop, key and list the page hands it into the model's numbers, sends them with the state the
// model last answered, keeps that answer as the state, draws the view that came with it and carries out its effect
// (keeping a section's name, taking a project off the list). What it holds besides is data: the names the person gave
// sections, by the model's number for each; the number it gives each project's id; and the page's list (names, chats).

const { on: ON, act: ACT, menu: MENU, naming: NAMING, do: DO, section: SECTION } = SIDE_CODES;
const { headerNumbers: HEADER, sectionNumbers: SECTION_NUMBERS, entryNumbers: ENTRY_NUMBERS, viewNumbers: VIEW_NUMBERS, blockNumbers: BLOCK_NUMBERS, shownNumbers: SHOWN_NUMBERS } = SIDE_CODES;
const word = (text) => SIDE_SAYS.indexOf(text) + 1;
const SAY_PINNED = word("Pinned"), SAY_PROJECTS = word("Projects"), SAY_WORKING = word("Q is working"), SAY_ANSWERED = word("Q answered");
const SAY_MORE = word("More"), SAY_MORE_FOR = word("More for {name}"), SAY_MORE_SECTION = word("More for the section {name}"), SAY_SECTION_NAME = word("Section name");
const SAY_MOVE_TO = word("Move to"), SAY_NEW = word("New section…"), SAY_REMOVE = word("Remove from the sidebar"), SAY_RENAME = word("Rename"), SAY_DELETE = word("Delete the section");

/** Say `n` of the model, its {name} and {n} filled from `fill`; "" for none. */
export const sayOf = (n, fill = {}) => (n ? SIDE_SAYS[n - 1].replace(/\{(\w+)\}/g, (_, k) => String(fill[k] ?? "")) : "");

/**
 * An answer of the side word read into its parts: `state`, the numbers to send back; `view`, what to draw: the
 * header, then each block with its rows, then the sections the project menu offers to move to.
 */
export function readSideAnswer(text) {
  if (/^refused/.test(text)) throw Object.assign(new Error(text), { code: "side.refused" });
  const n = text.trim().split(" ").map(Number);
  const used = HEADER + SECTION_NUMBERS * n[10] + ENTRY_NUMBERS * n[11];
  const v = n.slice(used);
  const [empty, menu, menuOf, pinSay, deletable, naming, namingOf, namingFor, effect, effectOf, blockCount] = v;
  let at = VIEW_NUMBERS;
  const blocks = [];
  for (let i = 0; i < blockCount; i++) {
    const [id, nameSay, folded, emptySay, menuable, count] = v.slice(at, at + BLOCK_NUMBERS);
    at += BLOCK_NUMBERS;
    const rows = [];
    for (let j = 0; j < count; j++, at += SHOWN_NUMBERS) {
      const [project, current, shut, chatsShown, foldSay, dotSay, changed, changedSay] = v.slice(at, at + SHOWN_NUMBERS);
      rows.push({ n: project, current: current === 1, folded: shut === 1, chatsShown, foldSay, dotSay, changed, changedSay });
    }
    blocks.push({ id, nameSay, folded: folded === 1, emptySay, menuable: menuable === 1, rows });
  }
  const items = [];
  for (let i = 0, count = v[at++]; i < count; i++, at += 2) items.push({ id: v[at], checked: v[at + 1] === 1 });
  return { state: n.slice(0, used).join(" "), view: { empty: empty === 1, menu, menuOf, pinSay, deletable: deletable === 1, naming, namingOf, namingFor, effect, effectOf, blocks, items } };
}

const KEPT = "holospace-home-sidebar";
const OLD = "holospace-home-sections"; // the layout as this file kept it before its model: read once, as events
const SECTION_KEY = { [SECTION.pinned]: "pinned", [SECTION.projects]: "projects" };
const sectionKey = (id) => SECTION_KEY[id] ?? `s${id}`;
const readKept = (key) => { try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; } };

/**
 * The projects region. `choose(id)` opens a project; `forget(id)` takes one off this browser's list; `ageOf(at)` says
 * how long ago; `ask` is the side word (the ui kernel's, by default). Gives { draw(view), newSection(), settled(),
 * state() }: view is { list, current, working: Set, unread: Set, changes: Map }.
 */
export function sideProjects({ root, choose, forget = () => {}, ageOf = () => "", ask = openSide() }) {
  const kept = readKept(KEPT);
  const names = new Map(Object.entries(kept?.names ?? {}).map(([k, v]) => [Number(k), String(v)]));
  const ids = new Map(Object.entries(kept?.ids ?? {}).map(([k, v]) => [k, Number(v)]));
  const numberOf = (id) => { if (!ids.has(id)) ids.set(id, ids.size + 1); return ids.get(id); };
  let page = { list: [], current: null, working: new Set(), unread: new Set(), changes: new Map() };
  const byNumber = () => new Map(page.list.map((p) => [numberOf(p.id), p]));
  let state = kept?.state ?? "";
  let view = null;
  let chain = Promise.resolve();
  const keep = () => { try { localStorage.setItem(KEPT, JSON.stringify({ state, names: Object.fromEntries(names), ids: Object.fromEntries(ids) })); } catch { /* not kept */ } };

  /** Ask the model: each event in turn, with the state the last answer left; then its effect, then the draw. */
  function send(kind, a = 0, b = 0, rows = [], data = null) {
    const answered = chain.then(async () => {
      if (!state) state = readSideAnswer(await ask(`${ON.look} 0 0`)).state;
      let answer;
      try { answer = readSideAnswer(await ask([kind, a, b, state, ...rows].join(" "))); } catch (error) {
        // Numbers kept by an earlier form of the model are not its state: it begins again from its own.
        if (error?.code !== "side.refused") throw error;
        state = readSideAnswer(await ask(`${ON.look} 0 0`)).state;
        answer = readSideAnswer(await ask([kind, a, b, state, ...rows].join(" ")));
      }
      state = answer.state;
      view = answer.view;
      perform(view, data);
      keep();
      paint();
      return answer;
    });
    chain = answered.catch((error) => console.error("the sidebar did not answer:", error));
    return answered;
  }
  function perform(shown, data) {
    if (shown.effect === DO.name) names.set(shown.effectOf, String(data ?? ""));
    else if (shown.effect === DO.unname) names.delete(shown.effectOf);
    else if (shown.effect === DO.forget) { const p = [...ids].find(([, n]) => n === shown.effectOf); if (p) forget(p[0]); }
  }

  // ---- input: each press, key and drop is an event for the model ----
  document.addEventListener("pointerdown", (event) => {
    if (nameInput && event.target !== nameInput) endName(1);
    if (view?.menu && !menuNode?.contains(event.target)) send(ON.closeMenu);
  }, true);
  document.addEventListener("keydown", (event) => { if (event.key === "Escape" && view?.menu) send(ON.closeMenu); });
  // The name being typed: the input is the page's, kept while the model says a name is asked for.
  let nameInput = null;
  const endName = (accept) => { const typed = nameInput?.value.trim() ?? ""; return send(ON.nameEnd, accept, typed ? 1 : 0, [], typed); };

  // ---- drawing the view ----
  const sectionName = (id, nameSay) => (nameSay ? sayOf(nameSay) : names.get(id) ?? "");
  function projectRow(r, p) {
    const more = el("button", { type: "button", class: "side-more", "aria-label": sayOf(SAY_MORE_FOR, { name: p.name }), title: sayOf(SAY_MORE), "data-more-project": String(r.n), on: { click: (event) => { event.stopPropagation(); send(ON.projectMenu, r.n); } } }, glyph(ICON.more, "row-icon"));
    const fold = r.foldSay ? el("button", { type: "button", class: `side-fold${r.folded ? " folded" : ""}`, "aria-label": sayOf(r.foldSay, { name: p.name }), "aria-expanded": String(!r.folded), on: { click: (event) => { event.stopPropagation(); send(ON.foldProject, r.n); } } }, glyph(ICON.chevron, "chev")) : null;
    const row = el("div", { class: "row project", role: "button", tabindex: "0", draggable: "true", "data-project": p.id, "aria-current": r.current ? "true" : null,
      on: { click: () => choose(p.id), keydown: (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); choose(p.id); } }, dragstart: (event) => { event.dataTransfer.setData("text/x-holospace-project", p.id); event.dataTransfer.effectAllowed = "move"; row.classList.add("dragging"); }, dragend: () => row.classList.remove("dragging") } },
      el("span", { class: "name", text: p.name }), fold,
      r.changedSay ? el("span", { class: "side-changes", title: sayOf(r.changedSay, { n: r.changed }) }, glyph(ICON.branch, "row-icon"), el("span", { text: String(r.changed) })) : null,
      more,
      el("span", { class: `side-dot${r.dotSay === SAY_WORKING ? " working" : r.dotSay === SAY_ANSWERED ? " unread" : ""}`, title: sayOf(r.dotSay) }));
    const nested = (p.chats ?? []).slice(0, r.chatsShown).map((c) => el("div", { class: "row chat", role: "button", tabindex: "0", title: c.title, on: { click: () => choose(p.id) } }, el("span", { class: "name", text: c.title }), el("span", { class: "age", text: ageOf(c.at) })));
    return el("div", { class: "side-project" }, row, nested.length ? el("div", { class: "side-chats" }, nested) : null);
  }
  function sectionBlock(b, projects) {
    const name = sectionName(b.id, b.nameSay);
    const head = el("div", { class: "side-section-head" },
      el("button", { type: "button", class: "side-section-name", "aria-expanded": String(!b.folded), on: { click: () => send(ON.foldSection, b.id) } }, el("span", { text: name }), glyph(ICON.chevron, `chev${b.folded ? " folded" : ""}`)));
    if (b.menuable) head.append(el("button", { type: "button", class: "side-more", "aria-label": sayOf(SAY_MORE_SECTION, { name }), "data-more-section": String(b.id), on: { click: (event) => { event.stopPropagation(); send(ON.sectionMenu, b.id); } } }, glyph(ICON.more, "row-icon")));
    const list = b.rows.map((r) => (projects.has(r.n) ? projectRow(r, projects.get(r.n)) : null));
    const block = el("section", { class: "side-section", "data-section": sectionKey(b.id), "aria-label": name },
      view.naming === NAMING.rename && view.namingOf === b.id ? nameField(name) : head,
      b.folded ? null : el("div", { class: "side-list" }, b.emptySay ? el("div", { class: "side-empty", text: sayOf(b.emptySay) }) : list));
    // A project dragged onto a section is the model's to place.
    block.addEventListener("dragover", (event) => { if (event.dataTransfer.types.includes("text/x-holospace-project")) { event.preventDefault(); block.classList.add("drop"); } });
    block.addEventListener("dragleave", (event) => { if (!block.contains(event.relatedTarget)) block.classList.remove("drop"); });
    block.addEventListener("drop", (event) => { block.classList.remove("drop"); const id = event.dataTransfer.getData("text/x-holospace-project"); if (id) { event.preventDefault(); send(ON.drop, numberOf(id), b.id); } });
    return block;
  }
  // The name field, drawn where the model says a name is asked for; the same input while the model asks.
  function nameField(value) {
    if (nameInput) return nameInput;
    nameInput = el("input", { type: "text", class: "side-name", value, "aria-label": sayOf(SAY_SECTION_NAME), maxlength: "40", spellcheck: "false" });
    nameInput.value = value;
    nameInput.addEventListener("keydown", (event) => { if (event.key === "Enter") endName(1); else if (event.key === "Escape") endName(0); });
    queueMicrotask(() => { nameInput?.focus(); nameInput?.select(); });
    return nameInput;
  }
  let menuNode = null;
  function paintMenu() {
    menuNode?.remove();
    menuNode = null;
    if (!view.menu) return;
    const pick = (act, arg = 0) => () => send(ON.pick, act, arg);
    const items = view.menu === MENU.project
      ? [{ name: sayOf(view.pinSay), run: pick(ACT.pin) }, "-", { heading: sayOf(SAY_MOVE_TO) },
        ...view.items.map((s) => ({ name: sectionName(s.id, view.blocks.find((b) => b.id === s.id)?.nameSay ?? 0), checked: s.checked, run: pick(ACT.move, s.id) })),
        { name: sayOf(SAY_NEW), run: pick(ACT.newSection) }, "-", { name: sayOf(SAY_REMOVE), danger: true, run: pick(ACT.remove) }]
      : [{ name: sayOf(SAY_RENAME), run: pick(ACT.rename) }, ...(view.deletable ? [{ name: sayOf(SAY_DELETE), danger: true, run: pick(ACT.delete) }] : [])];
    const anchor = root.querySelector(view.menu === MENU.project ? `[data-more-project="${view.menuOf}"]` : `[data-more-section="${view.menuOf}"]`);
    const at = anchor?.getBoundingClientRect?.() ?? { right: 0, top: 0 };
    menuNode = el("div", { class: "side-menu", role: "menu", style: `left:${Math.round(at.right - 4)}px;top:${Math.round(at.top)}px` },
      items.map((item) => item === "-" ? el("div", { class: "sep", role: "separator" }) : item.heading ? el("div", { class: "head", text: item.heading })
        : el("button", { type: "button", role: "menuitem", class: item.danger ? "danger" : "", "aria-checked": item.checked == null ? null : String(item.checked), on: { click: item.run } }, item.checked ? el("span", { class: "tick", text: "✓" }) : el("span", { class: "tick" }), el("span", { text: item.name }))));
    document.body.append(menuNode);
    const box = menuNode.getBoundingClientRect?.();
    if (box && box.bottom > innerHeight - 8) menuNode.style.top = `${Math.max(8, innerHeight - 8 - box.height)}px`;
    menuNode.querySelector("button")?.focus({ preventScroll: true });
  }
  // Drawn again only when what it shows changed: a redraw under the pointer would take a press from under it.
  let drawn = "";
  function paint() {
    if (!view.naming) nameInput = null;
    const key = JSON.stringify([view.blocks, view.naming, view.namingOf, [...names], page.list.map((p) => [p.id, p.name, (p.chats ?? []).map((c) => [c.title, c.at])])]);
    if (key !== drawn || !root.childElementCount) {
      drawn = key;
      const projects = byNumber();
      const blocks = view.blocks.map((b) => sectionBlock(b, projects));
      if (view.naming === NAMING.new) blocks.unshift(el("div", { class: "side-section-head" }, nameField("")));
      root.replaceChildren(...blocks);
    }
    paintMenu();
  }

  // Kept before this host had its model: the layout is read once, into the model, as the events that made it.
  async function fromOld() {
    const old = readKept(OLD);
    if (!old || !Array.isArray(old.sections)) return;
    const at = new Map([["pinned", SECTION.pinned], ["projects", SECTION.projects]]);
    for (const s of old.sections.filter((x) => typeof x?.id === "string" && typeof x?.name === "string")) {
      if (s.id === "projects") { if (s.name !== sayOf(SAY_PROJECTS)) { await send(ON.sectionMenu, SECTION.projects); await send(ON.pick, ACT.rename); await send(ON.nameEnd, 1, 1, [], s.name); } continue; }
      await send(ON.newSection);
      at.set(s.id, (await send(ON.nameEnd, 1, 1, [], s.name)).view.effectOf);
    }
    for (const [project, s] of Object.entries(old.placed ?? {})) if (at.has(s)) await send(ON.drop, numberOf(project), at.get(s));
    for (const project of Array.isArray(old.pinned) ? old.pinned : []) await send(ON.drop, numberOf(project), SECTION.pinned);
    for (const [key, shut] of Object.entries(old.folded ?? {})) {
      const s = key.startsWith("section:") ? key.slice("section:".length) : null;
      if (s !== null) { if (shut === true && at.has(s)) await send(ON.foldSection, at.get(s)); continue; }
      for (let i = 0; i < (shut === true ? 2 : 1); i++) await send(ON.foldProject, numberOf(key));
    }
  }
  const reading = kept ? Promise.resolve() : fromOld().catch((error) => console.error("the sidebar's old layout was not read:", error));

  /** The page's list: each project's facts, in the page's order, sent for the model to place and draw. */
  function draw(next) {
    page = { ...page, ...next };
    const rows = page.list.flatMap((p) => [numberOf(p.id), page.working.has(p.id) ? 1 : 0, page.unread.has(p.id) ? 1 : 0, page.changes.get(p.id) ?? p.changed ?? 0, (p.chats ?? []).length]);
    return send(ON.listed, page.current ? numberOf(page.current) : 0, 0, rows);
  }
  return { draw, newSection: () => send(ON.newSection), settled: async () => { await reading; await chain; }, state: () => ({ state, view, names: new Map(names), ids: new Map(ids) }) };
}
