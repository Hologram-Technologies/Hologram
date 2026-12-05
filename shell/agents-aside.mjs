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
//   App       the built app is shown by the editor; this card opens the project there.
// It is the page's own DOM: no frame, nothing fetched, nothing kept. A project must be open; without one each tab
// says so.
import { renderSurface } from "./surface-render.mjs";
import { readSurface } from "./surface.mjs";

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
const ICON = { file: "M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7z|M14 3v4h4", terminal: "M4 5h16v14H4z|M8 10l3 2.5L8 15|M13 15h4", app: "M4 5h16v14H4z|M4 9h16", preview: "M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z|M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z", plus: "M12 5v14M5 12h14", close: "M7 7l10 10M17 7L7 17", expand: "M9 4H4v5M15 20h5v-5M4 4l6 6M20 20l-6-6" };
const dec = new TextDecoder();
const SKIP = new Set(["node_modules", ".git", ".claude", ".agents", "target"]);
const derivedPath = (path) => path.split("/").includes(".prism");

/**
 * `root`: the panel's element. `project()`: the open project ({ space, name }) or null. `toolchain()`: the pinned
 * toolchain. `check(path)`: LexLean on a module of the project. `ideLink()`: the editor's address for the project.
 * `walk(workspace)`: the project's files. `surface(path)`: a surface module as the agent's branch has it,
 * { path, text, source: "branch" | "project" } or null; with no path, the project's first. Gives { toggle(),
 * open(kind), refresh(), isOpen(), surfaceChanged(path) }.
 */
export function aside({ root, project, toolchain, check, ideLink, walk, projection = async () => null, surface = async () => null, onChange = () => {} }) {
  const tabs = [];
  let active = -1, seq = 0;
  const strip = el("div", { class: "aside-tabs", role: "tablist", "aria-label": "Panel tabs" });
  const body = el("div", { class: "aside-body" });
  const add = el("button", { type: "button", class: "aside-icon", "aria-label": "New tab", title: "New tab", on: { click: () => open("new") } }, glyph(ICON.plus));
  const expand = el("button", { type: "button", class: "aside-icon", "aria-label": "Expand the panel", title: "Expand the panel", "aria-pressed": "false", on: { click: () => { const on = !document.body.classList.contains("aside-wide"); document.body.classList.toggle("aside-wide", on); expand.setAttribute("aria-pressed", String(on)); onChange(); } } }, glyph(ICON.expand));
  root.replaceChildren(el("div", { class: "aside-head" }, strip, add, el("span", { class: "spacer" }), expand), body);

  const none = (text) => el("p", { class: "aside-none", text });
  const TITLES = { new: "New tab", file: "File", terminal: "Terminal", preview: "Preview" };

  // ---- the cards ---------------------------------------------------------------------------------------------------
  function cards(tab) {
    const card = (kind, name, icon, does) => el("button", { type: "button", class: "aside-card", "data-card": kind, title: does, on: { click: () => { if (kind === "app") { globalThis.open(ideLink(), "_blank", "noopener"); return; } tab.kind = kind; tab.title = TITLES[kind]; draw(); } } }, glyph(icon), el("span", { text: name }));
    return el("div", { class: "aside-cards" },
      card("file", "File", ICON.file, "A file of this project, read only, with what LexLean says of it"),
      card("terminal", "Terminal", ICON.terminal, "The project's own shell: check, build, verify, lexlean"),
      card("preview", "Preview", ICON.preview, "The project's interface, drawn from its model as Q changes it"),
      card("app", "App ↗", ICON.app, "The built app, in the editor"));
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
      paintStrip();
      for (const row of list.children) row.setAttribute("aria-selected", String(row.dataset.path === path));
      view.replaceChildren(none("Reading…"));
      let text = "";
      try { text = dec.decode(await open.space.workspace.readFile(path)); } catch (error) { view.replaceChildren(none(`Not read: ${error?.message ?? error}`)); return; }
      const lines = text.split("\n");
      const code = el("ol", { class: "aside-code", "aria-label": path }, lines.slice(0, 4000).map((line, i) => el("li", { "data-line": String(i + 1), text: line === "" ? " " : line })));
      const parts = [el("div", { class: "aside-path", text: `${path} · read only` })];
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
    const first = tab.path && entries.includes(tab.path) ? tab.path : entries[0];
    if (first) show(first);
    return el("div", { class: "aside-file-tab" }, el("div", { class: "aside-pick" }, filter, list), view);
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
  function terminal(tab) {
    tab.screen ??= [];
    const out = el("pre", { class: "aside-screen", "aria-live": "polite", "aria-label": "Terminal output" });
    const line = el("input", { type: "text", class: "aside-line", "aria-label": "A line for the project's shell", placeholder: "check, build, verify, lexlean --version, explain LLP2003 …", autocomplete: "off", spellcheck: "false" });
    const paint = () => { out.textContent = tab.screen.join(""); out.scrollTop = out.scrollHeight; };
    const run = async () => {
      const text = line.value.trim();
      if (!text || tab.busy) return;
      const open = project();
      line.value = "";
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
    return el("div", { class: "aside-term" }, out, el("label", { class: "aside-prompt" }, el("span", { text: "$", "aria-hidden": "true" }), line));
  }

  // ---- tabs --------------------------------------------------------------------------------------------------------
  function paintStrip() {
    strip.replaceChildren(...tabs.map((tab, i) => el("div", { class: `aside-tab${i === active ? " active" : ""}` },
      el("button", { type: "button", role: "tab", "aria-selected": String(i === active), title: tab.path ?? tab.title, text: tab.title, on: { click: () => { active = i; draw(); } } }),
      el("button", { type: "button", class: "x", "aria-label": `Close ${tab.title}`, on: { click: () => close(i) } }, glyph(ICON.close)))));
  }
  let drawing = 0;
  async function draw() {
    const mine = (drawing += 1);
    paintStrip();
    const tab = tabs[active];
    if (!tab) { body.replaceChildren(); return; }
    const made = tab.kind === "new" ? cards(tab) : tab.kind === "file" ? await file(tab) : tab.kind === "preview" ? await preview(tab) : terminal(tab);
    if (mine !== drawing) return; // another tab was chosen while this one was being read
    body.replaceChildren(made);
    paintStrip();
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
    if (!on) document.body.classList.remove("aside-wide");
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
    if (tabs[active]?.kind === "file") draw();
    else if (tabs[active]?.kind === "preview" && tabs[active].paint) tabs[active].paint();
  };
  return { toggle: () => show(root.hidden), open, openFile, refresh, surfaceChanged, isOpen: () => !root.hidden };
}
