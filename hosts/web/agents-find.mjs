// The home's search (docs/GROK-BUILD-OBSERVED.md): one palette over what the home holds, opened from the sidebar's
// search icon. Sections: Projects (and the chats begun in each), Files (the open project's, shown in the right
// panel), and Actions (what the home's own buttons do, and the chat's modes). Tabs narrow it to one section. It is
// the page's own DOM and reads only what the page already has: nothing is fetched, nothing is kept.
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
const TABS = [["all", "All"], ["projects", "Chats"], ["files", "Files"], ["actions", "Actions"]];

/**
 * `root`: the palette's element (hidden when closed). `sources()` gives, when asked, { projects: [{ name, age, chats:
 * [title], open }], files: async () => [{ path, open }], actions: [{ name, hint, run }] }.
 * Gives { open(), close(), isOpen() }.
 */
export function finder({ root, sources }) {
  let tab = "all", active = 0, rows = [], files = null, was = null;
  const input = el("input", { type: "search", class: "find-input", placeholder: "Search chats, files, and actions…", "aria-label": "Search chats, files, and actions", autocomplete: "off", spellcheck: "false" });
  const tabs = el("div", { class: "find-tabs", role: "tablist" });
  const list = el("div", { class: "find-list", role: "listbox", "aria-label": "Results" });
  const box = el("div", { class: "find-box", role: "dialog", "aria-modal": "true", "aria-label": "Search" }, input, tabs, list);
  root.replaceChildren(box);
  root.addEventListener("pointerdown", (event) => { if (event.target === root) close(); });

  function draw() {
    const wanted = input.value.trim().toLowerCase();
    const has = (text) => wanted === "" || String(text).toLowerCase().includes(wanted);
    const src = sources();
    const sections = [];
    if (tab === "all" || tab === "projects") {
      const found = [];
      for (const p of src.projects) {
        if (has(p.name)) found.push({ name: p.name, hint: p.age, run: p.open });
        for (const title of p.chats) if (has(title)) found.push({ name: title, hint: p.name, sub: true, run: p.open });
      }
      if (found.length) sections.push(["Chats", found]);
    }
    if (tab === "all" || tab === "files") {
      const found = (files ?? []).filter((f) => has(f.path)).slice(0, tab === "files" ? 200 : wanted === "" ? 0 : 12).map((f) => ({ name: f.path.split("/").pop(), hint: f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "", run: f.open }));
      if (found.length) sections.push(["Files", found]);
      else if (tab === "files") sections.push(["Files", []]);
    }
    if (tab === "all" || tab === "actions") {
      const found = src.actions.filter((a) => has(a.name));
      if (found.length) sections.push(["Actions", found]);
    }
    rows = sections.flatMap(([, items]) => items);
    active = Math.min(active, Math.max(0, rows.length - 1));
    let n = 0;
    const nodes = sections.flatMap(([title, items]) => [el("h4", { text: title }), ...(items.length ? items.map((item) => { const i = n; n += 1; return el("button", { type: "button", class: `find-row${item.sub ? " sub" : ""}`, role: "option", "aria-selected": String(i === active), on: { click: () => pick(i), pointermove: () => { if (active !== i) { active = i; mark(); } } } }, el("span", { class: "name", text: item.name }), item.hint ? el("span", { class: "hint", text: item.hint }) : null); }) : [el("div", { class: "find-none", text: files === null ? "Reading the project's files…" : "Open a project to search its files." })])]);
    list.replaceChildren(...(nodes.length ? nodes : [el("div", { class: "find-none", text: "Nothing by that name." })]));
    tabs.replaceChildren(...TABS.map(([id, name]) => el("button", { type: "button", role: "tab", "aria-selected": String(id === tab), text: name, on: { click: () => { tab = id; active = 0; draw(); input.focus(); } } })));
  }
  const mark = () => { let i = 0; for (const node of list.querySelectorAll(".find-row")) { node.setAttribute("aria-selected", String(i === active)); i += 1; } };
  function pick(i) {
    const item = rows[i];
    if (!item) return;
    close({ refocus: false });
    item.run();
  }
  input.addEventListener("input", () => { active = 0; draw(); });
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); if (rows.length) { active = (active + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length; mark(); list.querySelectorAll(".find-row")[active]?.scrollIntoView({ block: "nearest" }); } }
    else if (event.key === "Enter") { event.preventDefault(); pick(active); }
    else if (event.key === "Escape") { event.preventDefault(); close(); }
  });

  function open() {
    if (!root.hidden) return;
    was = document.activeElement;
    tab = "all"; active = 0; input.value = ""; files = null;
    root.hidden = false;
    draw();
    input.focus();
    // The open project's files are read once per opening; the list is drawn again when they are in.
    Promise.resolve().then(() => sources().files()).then((found) => { files = found; if (!root.hidden) draw(); }, () => { files = []; if (!root.hidden) draw(); });
  }
  function close({ refocus = true } = {}) {
    if (root.hidden) return;
    root.hidden = true;
    // Focus is not held on a button of this page (a held one stops Firefox focusing the chat's box on the next press).
    if (refocus && was instanceof HTMLElement) was.blur();
    was = null;
  }
  return { open, close, isOpen: () => !root.hidden };
}
