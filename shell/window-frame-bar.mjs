// The frame as a browser (owner 2026-12-13): no top bar; one toolbar above the desktop's card, with history, reload,
// voice, one address bar that asks or navigates, then tabs, the assistant and the person. The toolbar is
// FrameBarSurface (ui/app/src), drawn by surface-render.mjs; each of its actions presses one of the frame's own
// controls, so the frame keeps every capability and FrameShell stays the authority. The column's rows are the frame's
// own (window-frame.mjs), from FrameColumnSurface; holohub.io's rows open holohub.io, which does not allow itself to be framed.
import { renderSurface } from "./surface-render.mjs";
import { SURFACES } from "./ui-surfaces.mjs";

const $ = (s, root = document) => root.querySelector(s);
const NS = "http://www.w3.org/2000/svg";
const svg = (d) => {
  const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); s.append(p); return s;
};
const GLYPH = {
  "bar-fold": "M4 5h16v14H4zM9 5v14", "bar-back": "M15 6l-6 6 6 6", "bar-forward": "M9 6l6 6-6 6",
  "bar-reload": "M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4", "bar-voice": "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4",
  "bar-tabs": "M5 7h14M5 12h10M5 17h12", "bar-assist": "M5 5h14v10H10l-5 4z", "bar-more": "M7 10l5 5 5-5",
};
// The site's wordmark, HOLOGRAM as one stroke (gethologram.ai's lockup).
const WORD_D = "M3.8,3.8V36.2M52.2,3.8V36.2M3.8,20.5H52.2 M87.8,3.8H122.2A11,11 0 0 1 133.2,14.8V25.2A11,11 0 0 1 122.2,36.2H87.8A11,11 0 0 1 76.8,25.2V14.8A11,11 0 0 1 87.8,3.8Z M157.8,3.8V36.2H200.2 M235.8,3.8H270.2A11,11 0 0 1 281.2,14.8V25.2A11,11 0 0 1 270.2,36.2H235.8A11,11 0 0 1 224.8,25.2V14.8A11,11 0 0 1 235.8,3.8Z M362.2,3.8H316.8A11,11 0 0 0 305.8,14.8V25.2A11,11 0 0 0 316.8,36.2H351.2A11,11 0 0 0 362.2,25.2V20.5H337.2 M386.8,36.2V3.8H427.7A9.5,9.5 0 0 1 437.2,13.3V11.0A9.5,9.5 0 0 1 427.7,20.5H386.8M413.16,20.5L437.2,36.2 M461.8,36.2L489.0,3.8L516.2,36.2 M540.8,36.2V3.8L570.0,27.8L599.2,3.8V36.2";
const wordmark = () => {
  const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "-4 -4 611 48"); s.setAttribute("class", "bar-wm"); s.setAttribute("role", "img"); s.setAttribute("aria-label", "Hologram");
  const p = document.createElementNS(NS, "path");
  for (const [k, v] of Object.entries({ d: WORD_D, fill: "none", stroke: "currentColor", "stroke-width": "7.6" })) p.setAttribute(k, v);
  s.append(p); return s;
};

const press = (b) => { b?.click(); return Boolean(b); };
const byLabel = (root, l) => [...document.querySelectorAll(`${root} button`)].find((b) => !b.closest("#bar-host") && (b.getAttribute("aria-label") || b.title) === l);
const rowNamed = (t) => [...document.querySelectorAll("#col .row")].find((r) => r.title === t);
const key = (k, mods = {}) => document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, ...mods }));

// A menu opened from the toolbar drops from the button pressed, its right edge on the button's, as a browser's does;
// the frame's own place for it (beside the control in the column or the strip) is for a press there. What is set
// here is taken off when the menu closes, so the next press, wherever it is, starts clean.
const DROP = ["position", "left", "right", "top", "bottom", "width", "max-height"];
const drop = (from, menu) => {
  const m = $(menu); if (!m) return;
  const place = () => {
    const b = $(`[data-surface-id="${from}"]`); if (!b || m.hidden) return;
    const r = b.getBoundingClientRect();
    const props = { position: "fixed", left: "auto", right: `${Math.max(6, Math.round(innerWidth - r.right))}px`, top: `${Math.round(r.bottom + 6)}px`, bottom: "auto", width: "256px", "max-height": `${Math.round(innerHeight - r.bottom - 18)}px` };
    for (const [k, v] of Object.entries(props)) m.style.setProperty(k, v, "important");
  };
  // The frame shows the menu when its model has answered, which may be after this press: it is placed when it shows.
  m.dataset.from = from;
  if (!m.dataset.dropped) {
    m.dataset.dropped = "1";
    new MutationObserver(() => { if (m.hidden) { delete m.dataset.from; for (const k of DROP) m.style.removeProperty(k); } else if (m.dataset.from) drop(m.dataset.from, menu); }).observe(m, { attributes: true, attributeFilter: ["hidden"] });
  }
  place();
  // A press that closed the menu leaves nothing behind for the next one.
  setTimeout(() => { if (m.hidden) delete m.dataset.from; }, 600);
};

const ACTIONS = {
  fold: () => press($("#colbtn")),
  back: () => press($("#backbtn")),
  forward: () => press(byLabel("#strip", "Forward")),
  reload: () => press(byLabel("#navs", "Reload")) || location.reload(),
  voice: () => press($("#orb")),
  ask: () => {
    key("k", { code: "KeyK", ctrlKey: true, cancelable: true });
    // The list drops from the address bar itself, the same width, as a browser's does.
    requestAnimationFrame(() => {
      const r = $('[data-surface-id="bar-ask"]').getBoundingClientRect(), pal = $("#pal"); if (!pal) return;
      Object.assign(pal.style, { position: "fixed", left: `${r.left}px`, top: `${r.bottom + 6}px`, width: `${Math.max(r.width, 420)}px`, maxWidth: "none", margin: "0" });
    });
  },
  tabs: () => press(rowNamed("Apps")),
  assist: () => {
    press(byLabel("#strip", "Show or hide the panel"));
    const b = $('[data-surface-id="bar-assist"]'); b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true"));
  },
  more: () => { press(byLabel("#strip", "More for this chat")); drop("bar-more", "#moremenu"); },
  account: () => { press($("#acctbtn")); drop("bar-me", "#acctmenu"); },
};

let host = null;
const mount = () => {
  const strip = $("#strip"), col = $("#colbtn");
  if (!strip || !col) return false;
  if (host?.isConnected) return true;
  host = document.createElement("span");
  host.id = "bar-host";
  // Each press stops at its button: the frame closes what is open on a press elsewhere, which would undo it.
  host.addEventListener("click", (e) => { if (e.target.closest("button")) e.stopPropagation(); });
  renderSurface(host, SURFACES.FrameBarSurface, { onAction: (line) => ACTIONS[line]?.() });
  for (const [id, d] of Object.entries(GLYPH)) $(`[data-surface-id="${id}"]`, host)?.prepend(svg(d));
  const ask = $('[data-surface-id="bar-ask"]', host);
  ask.prepend(Object.assign(document.createElement("span"), { className: "bar-mark" }));
  $('[data-surface-id="bar-assist"]', host).setAttribute("aria-pressed", "false");
  const word = $('[data-surface-id="bar-word"]', host);
  word.append(wordmark());
  word.addEventListener("click", (e) => { e.stopPropagation(); press(rowNamed("New chat")); });
  col.after(host);
  // Theme and Full screen sit beside Account, the same buttons moved from the removed top bar.
  const acct = $("#acct"), th = $("#themebtn"), fu = $("#fullbtn");
  if (acct && th && !acct.contains(th)) { const box = document.createElement("span"); box.className = "bar-acct-tools"; box.append(th, fu ?? ""); acct.append(box); }
  // A chosen photo is the desktop card's own: it lives inside the card.
  const wall = $("#wall"), main = $("#main");
  if (wall && main && wall.parentElement !== main) main.prepend(wall);
  return true;
};

// The toolbar's left edge stays on the card's left edge, whatever width the column has: the column's head fills the gap.
const align = () => {
  const head = $('[data-surface-id="bar-head"]'), main = $("#main"), col = $("#colbtn"), back = $('[data-surface-id="bar-back"]');
  if (!head || !main || !col || !back) return;
  const want = main.getBoundingClientRect().left - col.getBoundingClientRect().right;
  head.style.width = `${Math.max(0, want)}px`;
  const off = back.getBoundingClientRect().left - main.getBoundingClientRect().left;
  if (Math.abs(off) > 0.5) head.style.width = `${Math.max(0, want - off)}px`;
};

// Golden ratio (owner: "apply golden ratio throughout"): an empty Home is one group, greeting, pickers, composer; its
// width is the panel's over φ, and the space above it to the space below is 1 : φ.
const PHI = (1 + Math.sqrt(5)) / 2;
// The pages inside allow no style element (their CSP), so the numbers are set as style properties, which it allows.
const set = (node, props) => { if (node) for (const [k, v] of Object.entries(props)) node.style.setProperty(k, v, "important"); };
const golden = () => {
  const home = $("#home"), q = $("#q"); if (!home || !q) return;
  let qd, cd; try { qd = q.contentDocument; cd = qd?.querySelector("#chat")?.contentDocument; } catch { return; }
  if (!qd || !cd) return;
  set(cd.querySelector(".composer"), { "border-radius": "21px", "margin-bottom": "0" });
  const app = cd.querySelector("#app");
  if (home.hidden || !home.offsetHeight || !app?.classList.contains("fresh")) {
    // Off the empty Home the chat page lays itself out: nothing set here for Home is left on it.
    app?.style.removeProperty("padding-top");
    for (const k of ["width", "margin-left", "margin-right"]) qd.querySelector("#chat")?.style.removeProperty(k);
    for (const k of ["left", "width", "top"]) qd.querySelector("#where")?.style.removeProperty(k);
    return;
  }
  // The chat's own column is the measure: with that page's panel open beside it, the column is narrower than the card.
  const H = home.offsetHeight, W = Math.min(home.offsetWidth, qd.querySelector("#main")?.clientWidth || home.offsetWidth);
  const cw = Math.round(Math.max(0, Math.min(W - 26, Math.min(760, Math.max(560, W / PHI)))));
  const greet = home.querySelector(".top"), where = qd.querySelector("#where"), comp = cd.querySelector(".composer");
  if (!greet || !where || !comp) return;
  const gH = greet.offsetHeight, pH = where.offsetHeight, cH = comp.offsetHeight;
  const top = Math.round((H - (gH + 34 + pH + 8 + cH)) / (1 + PHI));
  set(qd.querySelector("#chat"), { width: `${cw}px`, "margin-left": "auto", "margin-right": "auto" });
  if (where.classList.contains("floating")) set(where, { left: `calc((100% - ${cw}px) / 2)`, width: `${cw}px`, top: `${top + gH + 34}px` });
  cd.querySelector("#app")?.style.setProperty("padding-top", `${top + gH + 34 + pH + 8}px`, "important");
  document.documentElement.style.setProperty("--os-greet", `${top}px`);
};

const start = setInterval(() => {
  if (!mount()) return;
  clearInterval(start);
  new ResizeObserver(align).observe($("#col"));
  new ResizeObserver(align).observe($("#main"));
  addEventListener("resize", align);
  align();
  // The frame redraws its strip; the toolbar goes back where it belongs if a redraw took it out.
  new MutationObserver(() => { if (!host.isConnected || host.previousElementSibling?.id !== "colbtn") { $("#colbtn")?.after(host); align(); } }).observe($("#strip"), { childList: true });
}, 100);
setInterval(golden, 400);
