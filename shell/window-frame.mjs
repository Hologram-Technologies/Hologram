// Hologram's window frame, a host for its model. The model is ui/app/src/FrameShell.lex.tex (its `step` and `view`,
// asked through the ui kernel's window word, desk-kernel.mjs). It decides which regions show and how wide each is at
// the window's width, which menu or overlay is open, what is inert behind it, whether the welcome or a chat shows,
// which settings section and panel tab are picked, what the account menu offers on this host, and when focus moves.
// This host turns each press, key and resize into the model's numbers, sends them with the state the model last
// answered, keeps that answer as the state and draws the view that came with it. It decides none of those.
//
// What is NOT the model's yet, and is said so on the page: the rows of the tree and the messages of the chat are
// sample data (window-frame-sample.mjs), and the look (colours, type, spacing other than the model's px numbers) is the
// style sheet's.
import { FRAME_CODES, FRAME_SAYS } from "./ui-surfaces.mjs";
import { openWindowFrame } from "./desk-kernel.mjs";
import { SAMPLE } from "./window-frame-sample.mjs";

const { on: ON, over: OVER, mode: MODE, do: DO, host: HOST, px: PX, kind: KIND } = FRAME_CODES;
const say = (n) => (n ? FRAME_SAYS[n - 1] : "");
const sayNumber = (text) => FRAME_SAYS.indexOf(text) + 1;
const words = (text) => { if (!sayNumber(text)) throw new Error(`the frame's model has no word "${text}"`); return text; };

/** An answer of the window word read into its parts: `state`, the numbers to send back, and `view`, what to draw. */
export function readFrameAnswer(text) {
  if (/^refused/.test(text)) throw Object.assign(new Error(text), { code: "frame.refused" });
  const n = text.trim().split(" ").map(Number);
  const used = FRAME_CODES.stateNumbers + n[FRAME_CODES.stateNumbers - 1];
  const v = n.slice(used);
  const [splash, columnMode, columnWide, panelMode, panelWide, talkWide, overlay, modal, welcome, chat, section, tab, effect, titleSay, host, count] = v;
  const items = [];
  let at = FRAME_CODES.viewNumbers + 1;
  for (let i = 0; i < count; i += 1, at += 2) items.push({ say: v[at], group: v[at + 1] });
  const tabs = v.slice(at + 1, at + 1 + v[at]);
  at += 1 + v[at];
  // What a tab may hold: kind k is the k-th of these, said by its word.
  const kinds = v.slice(at + 1, at + 1 + v[at]);
  return { state: n.slice(0, used).join(" "), view: { tabs, kinds, splash: splash === 1, columnMode, columnWide, panelMode, panelWide, talkWide, overlay, modal: modal === 1, welcome: welcome === 1, chat, section, tab, effect, titleSay, host, items } };
}

// ---- Drawing: elements made once, then set from each view -----------------------------------------------------------
const SVG = "http://www.w3.org/2000/svg";
const ICONS = {
  plus: [["path", { d: "M8 3.5v9M3.5 8h9" }]], search: [["circle", { cx: 7, cy: 7, r: 4 }], ["path", { d: "m10 10 3 3" }]],
  folder: [["path", { d: "M2.5 5V4a1 1 0 0 1 1-1h3l1.2 1.5h4.8a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1z" }]],
  machine: [["rect", { x: 2.5, y: 3, width: 11, height: 7.5, rx: 1 }], ["path", { d: "M6 13h4M8 10.5V13" }]],
  more: [["circle", { cx: 4, cy: 8, r: 0.6 }], ["circle", { cx: 8, cy: 8, r: 0.6 }], ["circle", { cx: 12, cy: 8, r: 0.6 }]],
  chev: [["path", { d: "m6 4 4 4-4 4" }]], down: [["path", { d: "m4 6 4 4 4-4" }]],
  side: [["rect", { x: 2.5, y: 3, width: 11, height: 10, rx: 1.5 }], ["path", { d: "M6.5 3v10" }]],
  panel: [["rect", { x: 2.5, y: 3, width: 11, height: 10, rx: 1.5 }], ["path", { d: "M9.5 3v10" }]],
  back: [["path", { d: "M9.5 4 5.5 8l4 4" }]], fwd: [["path", { d: "m6.5 4 4 4-4 4" }]],
  gear: [["circle", { cx: 8, cy: 8, r: 2 }], ["path", { d: "M8 2.5v1.6M8 11.9v1.6M2.5 8h1.6M11.9 8h1.6M4.1 4.1l1.1 1.1M10.8 10.8l1.1 1.1M4.1 11.9l1.1-1.1M10.8 5.2l1.1-1.1" }]],
  gauge: [["path", { d: "M3 11a5 5 0 1 1 10 0" }], ["path", { d: "m8 11 2.5-3" }]],
  globe: [["circle", { cx: 8, cy: 8, r: 5.2 }], ["path", { d: "M2.8 8h10.4M8 2.8c2 2 2 8.4 0 10.4M8 2.8c-2 2-2 8.4 0 10.4" }]],
  help: [["circle", { cx: 8, cy: 8, r: 5.2 }], ["path", { d: "M6.6 6.5a1.5 1.5 0 1 1 2 1.4c-.4.2-.6.5-.6 1M8 11v.2" }]],
  out: [["path", { d: "M6.5 3h-3v10h3M9.5 5.5 12 8l-2.5 2.5M12 8H6.5" }]],
  shield: [["path", { d: "M8 2.5 12.5 4v4c0 2.8-2 4.6-4.5 5.5C5.5 12.6 3.5 10.8 3.5 8V4z" }]],
  file: [["path", { d: "M4.5 2.5h4.5l2.5 2.5v8.5h-7z" }], ["path", { d: "M9 2.5V5h2.5" }]],
  term: [["rect", { x: 2.5, y: 3, width: 11, height: 10, rx: 1.5 }], ["path", { d: "m5 6.5 2 1.5-2 1.5M8.5 10h2.5" }]],
  x: [["path", { d: "m4.5 4.5 7 7M11.5 4.5l-7 7" }]], send: [["path", { d: "M8 12.5v-9M4.5 7 8 3.5 11.5 7" }]],
  chat: [["path", { d: "M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5v5A1.5 1.5 0 0 1 11.5 11H7l-3 2.5V11a1.5 1.5 0 0 1-1-1.5z" }]],
  key: [["circle", { cx: 5.5, cy: 10.5, r: 2.3 }], ["path", { d: "m7.2 8.8 5.3-5.3M10.5 5.5l1.5 1.5" }]],
  app: [["rect", { x: 3, y: 3, width: 4, height: 4, rx: 1 }], ["rect", { x: 9, y: 3, width: 4, height: 4, rx: 1 }], ["rect", { x: 3, y: 9, width: 4, height: 4, rx: 1 }], ["rect", { x: 9, y: 9, width: 4, height: 4, rx: 1 }]],
  merged: [["circle", { cx: 4.5, cy: 4, r: 1.4 }], ["circle", { cx: 4.5, cy: 12, r: 1.4 }], ["circle", { cx: 11.5, cy: 12, r: 1.4 }], ["path", { d: "M4.5 5.4v5.2M4.5 5.4c0 4 3 6.6 5.6 6.6" }]],
  changes: [["rect", { x: 3, y: 2.5, width: 10, height: 11, rx: 1.5 }], ["path", { d: "M8 5v3M6.5 6.5h3M6.5 10.5h3" }]],
  branch: [["circle", { cx: 5, cy: 4, r: 1.4 }], ["circle", { cx: 5, cy: 12, r: 1.4 }], ["circle", { cx: 11, cy: 6, r: 1.4 }], ["path", { d: "M5 5.4v5.2M11 7.4c0 2-2.5 2-6 2.6" }]],
};
const icon = (name, cls = "i") => {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", cls); svg.setAttribute("viewBox", "0 0 16 16"); svg.setAttribute("aria-hidden", "true");
  for (const [tag, attrs] of ICONS[name]) { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); svg.append(e); }
  return svg;
};
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k === "class") e.className = v; else if (k === "text") e.textContent = v; else e.setAttribute(k, v); }
  e.append(...kids.filter((k) => k !== null && k !== undefined));
  return e;
};
const ICON_OF = { Changes: "changes", "Side chat": "chat", "New chat": "plus", Search: "search", Projects: "folder", Machines: "machine", Apps: "app", More: "more", Settings: "gear", Usage: "gauge", Language: "globe", Help: "help", Devices: "machine", "Get Hologram": "app", "Keys and models": "key", "Sign out": "out", General: "gear", "Q and models": "chat", Guard: "shield", "Prism ID": "key", Files: "file", Linux: "machine", Terminal: "term", Browser: "globe" };
const ENTRIES = ["New chat", "Search", "Projects", "Machines", "Apps", "More"].map(words);
const SECTIONS = ["General", "Q and models", "Guard", "Machines", "Prism ID"].map(words);

/**
 * The frame in `root`. `ask` is the window word (the ui kernel's, by default); `host` is the model's number for where
 * this runs. Gives { send(kind, a, b), settled(), state(), view(), timings }.
 */
export function frameShell({ root, ask = openWindowFrame(), host = HOST.browser, width = () => root.clientWidth }) {
  let state = "";
  let view = null;
  let chain = Promise.resolve();
  let before = null;
  const timings = [];

  // -- elements, made once --
  const btn = (label, iconName, kind, a = 0, cls = "ib") => { const b = el("button", { class: cls, type: "button", "aria-label": label, title: label }, icon(iconName)); b.addEventListener("click", (e) => { e.stopPropagation(); send(kind, a); }); return b; };
  const title = el("span", { id: "title" });
  const moreStrip = el("button", { class: "ib", type: "button", "aria-label": words("More for this chat"), title: words("More for this chat") }, icon("more"));
  moreStrip.addEventListener("click", (e) => { e.stopPropagation(); moreAt = moreStrip; send(ON.more); });
  // The panel's tabs: exactly the view's, in its order. The plus opens the model's list of what a tab may hold.
  const tabList = el("span", { id: "tablist", role: "tablist" });
  const addBtn = el("button", { class: "ib", id: "addtab", type: "button", "aria-label": words("Add a tab"), title: words("Add a tab"), "aria-haspopup": "menu" }, icon("plus"));
  addBtn.addEventListener("click", (e) => { e.stopPropagation(); send(ON.add); });
  const tabs = el("span", { id: "tabs" }, tabList, addBtn);
  const addMenu = el("div", { class: "menu", id: "addmenu", role: "menu", hidden: "" });
  const strip = el("div", { id: "strip" },
    btn(words("Show or hide the column"), "side", ON.column), el("button", { class: "ib", type: "button", "aria-label": words("Back"), disabled: "" }, icon("back")), el("button", { class: "ib", type: "button", "aria-label": words("Forward"), disabled: "" }, icon("fwd")),
    title, moreStrip, el("span", { class: "sp" }), tabs, btn(words("Show or hide the panel"), "panel", ON.panel));

  const row = (label, iconName, onPress, extra = []) => { const b = el("button", { class: "row", type: "button" }, iconName ? icon(iconName) : null, el("span", { class: "tt", text: label }), ...extra); b.addEventListener("click", (e) => { e.stopPropagation(); onPress(); }); return b; };
  const entries = ENTRIES.map((t) => row(t, ICON_OF[t], () => { if (t === "New chat") send(ON.newChat); else if (t === "Search") send(ON.palette); else if (t === "More") send(ON.more); }));
  const chatRows = new Map();
  // A row of the tree: a press on its title opens it, its chevron folds its children, and at the right, in fixed
  // columns, its mark with a count and its dot; on hover, and on the current row, the dot gives way to "more".
  // A fold is the row's own: the tree's model (SideProjects.lex.tex) is not joined to the frame yet.
  const treeRow = (item, depth) => {
    const kids = item.children?.length ? el("div", { class: "kids", role: "group" }, ...item.children.map((c) => treeRow(c, depth + 1))) : null;
    const open = el("button", { class: "open", type: "button" }, el("span", { class: "tt", text: item.title }));
    open.addEventListener("click", (e) => { e.stopPropagation(); send(ON.chat, item.chat); });
    const line = el("div", { class: "row tree", role: "treeitem" }, open);
    line.style.setProperty("--depth", String(depth));
    if (kids) {
      const fold = el("button", { class: "fold", type: "button", "aria-label": item.title, "aria-expanded": "true" }, icon("down", "i tw"));
      fold.addEventListener("click", (e) => { e.stopPropagation(); const shown = fold.getAttribute("aria-expanded") !== "true"; fold.setAttribute("aria-expanded", String(shown)); kids.hidden = !shown; });
      open.append(fold);
    }
    line.append(el("span", { class: `n${item.mark ? ` m-${item.mark}` : ""}` }, item.mark ? icon(item.mark === "merged" ? "merged" : "branch", "i sm") : null, item.count ? String(item.count) : ""), el("span", { class: `dot ${item.dot ?? ""}` }));
    const more = el("button", { class: "mo", type: "button", "aria-label": `${words("More")}: ${item.title}` }, icon("more"));
    more.addEventListener("click", (e) => { e.stopPropagation(); moreAt = more; send(ON.more); });
    line.append(more);
    chatRows.set(item.chat, line);
    return kids ? el("div", {}, line, kids) : line;
  };
  let moreAt = null;
  const tree = SAMPLE.groups.flatMap((g) => {
    const rows = el("div", { class: "kids", role: "group" }, ...g.rows.map((r) => treeRow(r, 0)));
    const head = el("button", { class: "head", type: "button", "aria-expanded": "true" }, g.title, icon("down", "i tw"));
    head.addEventListener("click", (e) => { e.stopPropagation(); const shown = head.getAttribute("aria-expanded") !== "true"; head.setAttribute("aria-expanded", String(shown)); rows.hidden = !shown; });
    return [head, rows];
  });
  const rowMenu = el("div", { class: "menu", id: "moremenu", role: "menu", hidden: "" }, ...["Rename", "Pin", "Archive"].map((t) => { const r = row(words(t), null, () => send(ON.close)); r.setAttribute("role", "menuitem"); return r; }));
  const menu = el("div", { class: "menu", id: "acctmenu", role: "menu", hidden: "" });
  const acct = row(SAMPLE.person.name, null, () => send(ON.account), [icon("down")]);
  acct.querySelector(".tt").append(el("span", { class: "dimmer", text: ` \u00b7 ${SAMPLE.person.place}` }));
  acct.id = "acctbtn"; acct.setAttribute("aria-haspopup", "menu"); acct.prepend(el("span", { class: "av", text: SAMPLE.person.name[0] }));
  const column = el("div", { id: "col" }, el("nav", { "aria-label": "Chats, projects and machines", role: "tree" }, ...entries, ...tree), menu, el("div", { id: "acct" }, acct));

  const thread = el("div", { id: "thread" }, el("div", {}));
  const input = el("textarea", { id: "ask", rows: "1", placeholder: words("Ask Q to change the model, or describe what you want"), "aria-label": words("Message Q") });
  const go = el("button", { class: "round go", type: "button", "aria-label": words("Send") }, icon("send"));
  const submit = () => { if (!input.value.trim()) return; input.value = ""; send(ON.chat, SAMPLE.firstChat); };
  go.addEventListener("click", submit);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } });
  const dock = el("div", { id: "dock" }, el("div", {}, el("div", { id: "box" }, input, el("div", { class: "bar" }, el("button", { class: "round", type: "button", "aria-label": "Add" }, icon("plus")), el("span", { class: "sp" }), go)), el("div", { id: "under" }, el("span", { text: SAMPLE.status }))));
  const talk = el("div", { id: "conv" }, thread, dock);
  const side = el("div", { id: "side" });
  const main = el("div", { id: "main" }, talk, side);
  const app = el("div", { id: "app" }, strip, column, main);

  const sections = SECTIONS.map((t, i) => row(t, ICON_OF[t], () => send(ON.section, i + 1)));
  const closeSet = btn(words("Close settings"), "x", ON.close);
  const pane = el("section", {});
  const set = el("div", { id: "set", role: "dialog", "aria-modal": "true", "aria-labelledby": "set-t" }, el("header", {}, el("span", { id: "set-t", text: words("Settings") }), el("span", { class: "sp" }), closeSet), el("aside", {}, ...sections), pane);
  const veil = el("div", { id: "veil", hidden: "" }, set);
  veil.addEventListener("click", (e) => { if (e.target === veil) send(ON.close); });
  // The palette: the frame's commands in one list. Choosing one closes the palette, then sends that command's event.
  const COMMANDS = [["New chat", ON.newChat, 0], ["Settings", ON.settings, 0], ["Show or hide the column", ON.column, 0], ["Show or hide the panel", ON.panel, 0], ...Object.entries(KIND).map(([, k]) => [null, ON.addTab, k])];
  const commands = () => COMMANDS.map(([t, kind, a]) => [t ?? say(view.kinds[a - 1]), kind, a]);
  const find = el("input", { id: "find", type: "text", placeholder: words("Search"), "aria-label": words("Search") });
  const found = el("div", { id: "found", role: "listbox" });
  const choose = (kind, a) => { send(ON.close); send(kind, a); };
  const list = () => found.replaceChildren(...commands().filter(([t]) => t.toLowerCase().includes(find.value.trim().toLowerCase())).map(([t, kind, a]) => row(t, ICON_OF[t] ?? "chev", () => choose(kind, a))));
  find.addEventListener("input", list);
  find.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); found.querySelector(".row")?.click(); } });
  const pal = el("div", { id: "pal", role: "dialog", "aria-modal": "true", "aria-label": words("Search") }, find, found);
  const palVeil = el("div", { id: "palveil", class: "veil", hidden: "" }, pal);
  palVeil.addEventListener("click", (e) => { if (e.target === palVeil) send(ON.close); });
  const splash = el("div", { id: "start" }, el("div", { class: "slot", text: SAMPLE.splash }));
  root.append(splash, app, veil, palVeil, rowMenu, addMenu);
  // Arrow keys walk the column's rows, as in a tree.
  column.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const rows = [...column.querySelectorAll("nav > .row, nav .open, nav > .head")].filter((b) => b.offsetParent !== null);
    const i = rows.indexOf(document.activeElement.closest("nav > .row, .open, .head"));
    if (i < 0) return;
    e.preventDefault(); rows[Math.max(0, Math.min(rows.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))].focus();
  });

  // -- the view, drawn --
  const px = (n) => `${n}px`;
  for (const [k, v] of Object.entries(PX)) root.style.setProperty(`--px-${k.toLowerCase()}`, px(v));
  const drawThread = (chat) => {
    const inner = thread.firstElementChild;
    inner.replaceChildren(...(SAMPLE.chats[chat]?.messages ?? []).map((m) => m.me ? el("div", { class: "me", text: m.text }) : m.work ? el("div", { class: "work", text: m.text }) : el("p", { class: "q", text: m.text })));
  };
  let drawnChat = null;
  function draw() {
    const v = view;
    splash.classList.toggle("gone", !v.splash);
    if (v.splash) splash.hidden = false; else if (!splash.hidden) setTimeout(() => { if (!view.splash) splash.hidden = true; }, 320);
    app.dataset.column = String(v.columnMode); app.dataset.panel = String(v.panelMode);
    root.style.setProperty("--col", px(v.columnWide)); root.style.setProperty("--side", px(v.panelWide)); root.style.setProperty("--talk", px(v.talkWide));
    column.hidden = v.columnMode === MODE.hidden; side.hidden = v.panelMode === MODE.hidden; talk.hidden = v.panelMode === MODE.instead;
    tabs.hidden = v.panelMode === MODE.hidden;
    const kindSay = (k) => say(v.kinds[k - 1]);
    tabList.replaceChildren(...v.tabs.map((k, i) => {
      const t = kindSay(k);
      const b = el("button", { class: "tab", role: "tab", type: "button", "aria-selected": String(i + 1 === v.tab) }, icon(ICON_OF[t]), el("span", { text: t }));
      b.addEventListener("click", (e) => { e.stopPropagation(); send(ON.tab, i + 1); });
      const x = el("button", { class: "tabx", type: "button", "aria-label": `${words("Close tab")}: ${t}` }, icon("x", "i sm"));
      x.addEventListener("click", (e) => { e.stopPropagation(); send(ON.closeTab, i + 1); });
      return el("span", { class: "tabwrap" }, b, x);
    }));
    const launch = (k) => { const t = kindSay(k); const r = row(t, ICON_OF[t], () => send(ON.addTab, k)); r.setAttribute("role", "menuitem"); return r; };
    const adding = v.overlay === OVER.add;
    addMenu.hidden = !adding; addBtn.setAttribute("aria-expanded", String(adding));
    if (adding) { addMenu.replaceChildren(...v.kinds.map((_, i) => launch(i + 1))); const at = addBtn.getBoundingClientRect(); addMenu.style.left = px(Math.max(6, Math.min(at.left, root.clientWidth - 236))); addMenu.style.top = px(at.bottom + 4); }
    // The panel's body: the current tab's, or with no tab the same list as launchers.
    const kind = v.tabs[v.tab - 1] ?? 0;
    if (side.dataset.kind !== String(kind) || !kind) {
      side.dataset.kind = String(kind);
      side.replaceChildren(...(kind ? [el("div", { class: "tool" }, el("span", { class: "addr", text: SAMPLE.tabs[kindSay(kind)]?.address ?? kindSay(kind) })), el("div", { class: "empty" }, icon(ICON_OF[kindSay(kind)]), el("b", { text: kindSay(kind) }), el("span", { text: SAMPLE.tabs[kindSay(kind)]?.hint ?? "" }))] : [el("div", { class: "launch" }, ...v.kinds.map((_, i) => launch(i + 1)))]));
    }
    title.textContent = v.welcome ? say(v.titleSay) : (SAMPLE.chats[v.chat]?.title ?? "");
    talk.classList.toggle("welcome", v.welcome);
    if (drawnChat !== v.chat) { drawThread(v.chat); drawnChat = v.chat; }
    for (const [n, b] of chatRows) { if (n === v.chat) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); }
    // The account menu: exactly the entries the view lists, in its order, a line between its groups.
    const open = v.overlay === OVER.account;
    menu.hidden = !open; acct.setAttribute("aria-expanded", String(open));
    if (open) {
      const rows = [el("div", { class: "who", text: SAMPLE.person.identity })];
      v.items.forEach((item, i) => { if (i && item.group !== v.items[i - 1].group) rows.push(el("hr")); const t = say(item.say); rows.push(row(t, ICON_OF[t], () => { if (t === "Settings") send(ON.settings); else send(ON.close); })); });
      rows.forEach((r) => r.classList?.contains("row") && r.setAttribute("role", "menuitem"));
      menu.replaceChildren(...rows);
    }
    // The "more" menu: shown beside the button that asked, wherever that was.
    const moreOpen = v.overlay === OVER.more;
    if (moreOpen) { const at = (moreAt?.isConnected ? moreAt : moreStrip).getBoundingClientRect(); rowMenu.style.left = px(Math.max(6, Math.min(at.left, root.clientWidth - 196))); rowMenu.style.top = px(Math.min(at.bottom + 4, root.clientHeight - 120)); }
    rowMenu.hidden = !moreOpen;
    for (const b of column.querySelectorAll(".mo")) b.setAttribute("aria-expanded", String(moreOpen && b === moreAt));
    veil.hidden = v.overlay !== OVER.settings;
    const searching = v.overlay === OVER.palette;
    if (searching && palVeil.hidden) { find.value = ""; list(); }
    palVeil.hidden = !searching;
    app.inert = v.modal;
    sections.forEach((s, i) => { if (i + 1 === v.section) s.setAttribute("aria-current", "true"); else s.removeAttribute("aria-current"); });
    pane.replaceChildren(el("h3", { text: SECTIONS[v.section - 1] ?? "" }), ...(SAMPLE.settings[SECTIONS[v.section - 1]] ?? []).map((o) => el("div", { class: "opt" }, el("div", {}, o.label, el("small", { text: o.hint })), el("span", { class: `sw${o.on ? " on" : ""}`, role: "img", "aria-label": o.on ? "on" : "off" }))));
    // Focus moves only when the model asks.
    if (v.effect === DO.focusBack) (before?.isConnected ? before : acct).focus();
    if (v.effect === DO.focusPrompt) input.focus();
    if (v.overlay === OVER.settings && !set.contains(document.activeElement)) closeSet.focus();
    if (searching && !pal.contains(document.activeElement)) find.focus();
  }

  function send(kind, a = 0, b = 0) {
    if (kind === ON.settings || kind === ON.account || kind === ON.palette) { const at = document.activeElement; if (at && at !== document.body && !menu.contains(at) && !pal.contains(at) && !set.contains(at)) before = at; }
    chain = chain.then(async () => {
      const began = performance.now();
      const answer = readFrameAnswer(await ask(`${kind} ${a} ${b}${state ? ` ${state}` : ""}`));
      timings.push(performance.now() - began);
      state = answer.state; view = answer.view;
      draw();
    });
    chain.catch((error) => { root.dataset.error = String(error?.message ?? error); });
    return chain;
  }

  document.addEventListener("click", (e) => { if (view && (view.overlay === OVER.account || view.overlay === OVER.more || view.overlay === OVER.add) && !menu.contains(e.target) && !rowMenu.contains(e.target) && !addMenu.contains(e.target)) send(ON.close); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && view?.overlay) { e.preventDefault(); send(ON.close); }
    else if ((e.ctrlKey || e.metaKey) && (e.key === "," || e.code === "Comma")) { e.preventDefault(); send(ON.settings); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); send(ON.palette); }
    else if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "b") { e.preventDefault(); send(ON.column); }
    else if (e.key === "Tab" && view?.modal) { const f = [...(view.overlay === OVER.palette ? pal : set).querySelectorAll("button:not([disabled]), input")]; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length]?.focus(); }
  });
  // The window's width is the model's to judge: sent when it settles into a frame, the latest only.
  let sizing = 0;
  const sized = () => { cancelAnimationFrame(sizing); sizing = requestAnimationFrame(() => send(ON.sized, Math.round(width()), host)); };
  addEventListener("resize", sized);

  send(ON.sized, Math.round(width()), host);
  return { send, settled: () => chain, state: () => state, view: () => view, timings, started: () => send(ON.started) };
}
