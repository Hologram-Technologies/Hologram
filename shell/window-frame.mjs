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
import { FRAME_CODES, FRAME_SAYS, SURFACES } from "./ui-surfaces.mjs";
import { renderSurface } from "./surface-render.mjs";
import { themePanel } from "./window-frame-theme.mjs";
import { openWindowFrame, openRules, openMatch, openWake, openMeans, openDock, openHome, openRooms, openSet, openFit, openKeys } from "./desk-kernel.mjs";
import { qKeys, appleOf, COMMAND } from "./window-frame-keys.mjs";
import { qDock, readNotice, readWidgets, keptAnchors, WIDGETS_KEPT } from "./window-frame-dock.mjs";
import { qHome, keptHome, HOME_VIEWS } from "./window-frame-home.mjs";
import { qRooms, readRooms } from "./window-frame-rooms.mjs";
import { qSet } from "./window-frame-set.mjs";
import { SAMPLE } from "./window-frame-sample.mjs";
import { qMatch, qRules, qHear, qWake, qMeans, LISTEN, keptTable } from "./window-frame-q.mjs";
import { qMemory } from "./window-frame-memory.mjs";
import { kappa } from "./hash.mjs";
import { phoneFeel } from "./window-frame-phone.mjs";
import { linuxStream } from "./window-frame-linux.mjs";
import { messengerAt, fromMessenger, messengerTarget, MESSENGER_SANDBOX } from "./window-frame-messenger.mjs";

const { on: ON, over: OVER, mode: MODE, do: DO, host: HOST, px: PX, kind: KIND, theme: THEME, tone: TONE, size: SIZE, app: APP } = FRAME_CODES;
const hex = (n) => `#${n.toString(16).padStart(6, "0")}`;
/** Where the name the person asked to be called is kept on this device (Settings, or typed before going on as a guest). */
export const CALL_ME = "holo.callme";
/**
 * The person's name: the one they asked to be called, else the one their account on this device was made with
 * (account.mjs keeps it), else none. Never a name made up.
 */
export const personNow = (storage = (() => { try { return globalThis.localStorage; } catch { return null; } })()) => {
  const clean = (name) => (typeof name === "string" ? name.trim().replace(/\s+/g, " ").slice(0, 40) : "");
  try { const own = clean(storage?.getItem(CALL_ME)); if (own) return own; } catch { /* no store */ }
  try { return clean(JSON.parse(storage?.getItem("holo.account") ?? "null")?.name); } catch { return ""; }
};
// The switches something acts on today. The others are their owners' to read (settings-switches-contract): until an
// owner does, a guard shown here would promise what nothing keeps, so it is not shown.
const ACTED_ON = new Set(["Reduce motion"]);
const THEME_NAME = Object.fromEntries(Object.entries(THEME).map(([name, n]) => [n, name]));
const KEPT = "holo.theme"; // the home page's own key (wallpaper.mjs): one look for both
const say = (n) => (n ? FRAME_SAYS[n - 1] : "");
const sayNumber = (text) => FRAME_SAYS.indexOf(text) + 1;
const words = (text) => { if (!sayNumber(text)) throw new Error(`the frame's model has no word "${text}"`); return text; };

/** An answer of the window word read into its parts: `state`, the numbers to send back, and `view`, what to draw. */
export function readFrameAnswer(text) {
  if (/^refused/.test(text)) throw Object.assign(new Error(text), { code: "frame.refused" });
  const n = text.trim().split(" ").map(Number);
  const used = FRAME_CODES.stateNumbers + n[FRAME_CODES.stateNumbers - 1];
  const v = n.slice(used);
  const [splash, columnMode, columnWide, panelMode, panelWide, talkWide, overlay, modal, welcome, chat, section, tab, effect, titleSay, host, theme, desk, count] = v;
  const items = [];
  let at = FRAME_CODES.viewNumbers + 1;
  for (let i = 0; i < count; i += 1, at += 2) items.push({ say: v[at], group: v[at + 1] });
  const tabs = v.slice(at + 1, at + 1 + v[at]);
  at += 1 + v[at];
  // What a tab may hold: kind k is the k-th of these, said by its word.
  const kinds = v.slice(at + 1, at + 1 + v[at]);
  // Then the size class: compact (a phone), narrow or regular, the model's word for this width.
  at += 1 + v[at];
  // Then, for each tab, where an app in it stands (0 no app, 1 not verified, 2 holo verified, 3 verified, 4 refused) and why it was refused.
  const apps = tabs.map((_, i) => ({ state: v[at + 2 * i] ?? 0, reason: v[at + 2 * i + 1] ?? 0 }));
  const size = v[at + 2 * tabs.length] ?? 0;
  return { state: n.slice(0, used).join(" "), view: { size, theme, tabs, kinds, apps, splash: splash === 1, columnMode, columnWide, panelMode, panelWide, talkWide, overlay, modal: modal === 1, welcome: welcome === 1, desk: desk === 1, chat, section, tab, effect, titleSay, host, items } };
}

// ---- Drawing: elements made once, then set from each view -----------------------------------------------------------
const SVG = "http://www.w3.org/2000/svg";
const ICONS = {
  play: [["path", { d: "M5.2 3.4v9.2L12.6 8z", fill: "currentColor", stroke: "none" }]],
  pause: [["path", { d: "M5.4 3.6v8.8M10.6 3.6v8.8" }]],
  next: [["path", { d: "M4 3.8v8.4L10.2 8z", fill: "currentColor", stroke: "none" }], ["path", { d: "M12 3.8v8.4" }]],
  prev: [["path", { d: "M12 3.8v8.4L5.8 8z", fill: "currentColor", stroke: "none" }], ["path", { d: "M4 3.8v8.4" }]],
  pin: [["path", { d: "M9.6 2.4l4 4-2.2.6-2 2 .2 2.8-1 1-5.4-5.4 1-1 2.8.2 2-2zM5.6 10.4l-3 3" }]],
  note: [["path", { d: "M6.2 11.6V3.8l6-1.2v7.8" }], ["circle", { cx: "4.6", cy: "11.6", r: "1.6" }], ["circle", { cx: "10.6", cy: "10.4", r: "1.6" }]],
  home: [["path", { d: "M2.8 7.4 8 3l5.2 4.4V13H9.8V9.6H6.2V13H2.8z" }]],
  net: [["circle", { cx: 8, cy: 3.6, r: 1.6 }], ["circle", { cx: 3.6, cy: 12.2, r: 1.6 }], ["circle", { cx: 12.4, cy: 12.2, r: 1.6 }], ["path", { d: "M7.2 5 4.4 10.8M8.8 5l2.8 5.8M5.2 12.2h5.6" }]],
  check: [["path", { d: "m3.5 8.5 3 3 6-7" }]], download: [["path", { d: "M8 2.5v7.5m-3-3 3 3 3-3M3.5 13h9" }]], plus: [["path", { d: "M8 3.5v9M3.5 8h9" }]], search: [["circle", { cx: 7, cy: 7, r: 4 }], ["path", { d: "m10 10 3 3" }]],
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
  person: [["circle", { cx: "8", cy: "5.5", r: "2.5" }], ["path", { d: "M3.5 13.5c.6-2.5 2.4-3.8 4.5-3.8s3.9 1.3 4.5 3.8" }]],
  chat: [["path", { d: "M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5v5A1.5 1.5 0 0 1 11.5 11H7l-3 2.5V11a1.5 1.5 0 0 1-1-1.5z" }]],
  key: [["circle", { cx: 5.5, cy: 10.5, r: 2.3 }], ["path", { d: "m7.2 8.8 5.3-5.3M10.5 5.5l1.5 1.5" }]],
  app: [["rect", { x: 3, y: 3, width: 4, height: 4, rx: 1 }], ["rect", { x: 9, y: 3, width: 4, height: 4, rx: 1 }], ["rect", { x: 3, y: 9, width: 4, height: 4, rx: 1 }], ["rect", { x: 9, y: 9, width: 4, height: 4, rx: 1 }]],
  merged: [["circle", { cx: 4.5, cy: 4, r: 1.4 }], ["circle", { cx: 4.5, cy: 12, r: 1.4 }], ["circle", { cx: 11.5, cy: 12, r: 1.4 }], ["path", { d: "M4.5 5.4v5.2M4.5 5.4c0 4 3 6.6 5.6 6.6" }]],
  sun: [["circle", { cx: 8, cy: 8, r: 2.6 }], ["path", { d: "M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M3.6 12.4l1.1-1.1M11.3 4.7l1.1-1.1" }]],
  moon: [["path", { d: "M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z" }]],
  image: [["rect", { x: 2.5, y: 3, width: 11, height: 10, rx: 1.5 }], ["circle", { cx: 6, cy: 6.5, r: 1 }], ["path", { d: "M3 11.5l3-3 2.2 2.2 2-2 2.8 2.8" }]],
  full: [["path", { d: "M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3" }]],
  reload: [["path", { d: "M13 8a5 5 0 1 1-1.5-3.5M13 3v2.5h-2.5" }]],
  changes: [["rect", { x: 3, y: 2.5, width: 10, height: 11, rx: 1.5 }], ["path", { d: "M8 5v3M6.5 6.5h3M6.5 10.5h3" }]],
  branch: [["circle", { cx: 5, cy: 4, r: 1.4 }], ["circle", { cx: 5, cy: 12, r: 1.4 }], ["circle", { cx: 11, cy: 6, r: 1.4 }], ["path", { d: "M5 5.4v5.2M11 7.4c0 2-2.5 2-6 2.6" }]],
};
Object.assign(ICONS, { cube: [["path", { d: "M8 1.8l5.5 3.1v6.2L8 14.2l-5.5-3.1V4.9zM2.5 4.9L8 8l5.5-3.1M8 8v6.2" }]], chip: [["rect", { x: 4.5, y: 4.5, width: 7, height: 7, rx: 1 }], ["path", { d: "M6.5 2v2.5M9.5 2v2.5M6.5 11.5V14M9.5 11.5V14M2 6.5h2.5M2 9.5h2.5M11.5 6.5H14M11.5 9.5H14" }]], db: [["ellipse", { cx: 8, cy: 4, rx: 5, ry: 2 }], ["path", { d: "M3 4v8c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8c0 1.1 2.2 2 5 2s5-.9 5-2" }]] });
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
// Where the app is got from a browser tab: the release page the Download session's link names (get-app.mjs).
const GET_APP = "https://github.com/Hologram-Technologies/Hologram/releases/tag/desktop-latest";
// The apps that run only in the Hologram app: why, and the words on the button that gets it. Each app has its own.
const APP_ONLY = { Linux: { why: "Linux runs in the Hologram app, on this device", get: "Download the app to run Linux" } };
const ICON_OF = { App: "cube", Home: "home", Network: "net", Models: "cube", Compute: "chip", Storage: "db", Messenger: "chat", Session: "chat", Preview: "image", Editor: "folder", "Show Q": "chat", "Add to Home": "plus", Theme: "sun", Light: "sun", Dark: "moon", Immersive: "image", "Add a tab": "plus", "Close tab": "x", "Show or hide the column": "side", "Full column": "side", "Icons only": "more", "Hide the column": "x", "Show or hide the panel": "panel", Changes: "changes", "Side chat": "chat", "New chat": "plus", "New agent": "chat", Usage: "gauge", Wallet: "key", Search: "search", Projects: "folder", Machines: "machine", Apps: "app", More: "more", Settings: "gear", Language: "globe", Help: "help", Devices: "machine", "Get Hologram": "app", "Keys and models": "key", "Sign out": "out", General: "gear", "Q and models": "chat", Guard: "shield", Account: "key", Files: "file", Linux: "machine", Terminal: "term", Browser: "globe" };
// One list (owner 2026-12-13): Home is New chat; Browser and Machines are kinds in Apps, with Messenger; holohub.io's
// The column's rows, in order, and what each asks for, are the model's (ui/app/src/FrameColumnSurface.lex.tex).
const COLUMN_ROWS = SURFACES.FrameColumnSurface.filter((e) => e.action);
const ENTRIES = COLUMN_ROWS.map((e) => e.text);
// What vouches for each thing the right side shows is the model's (ui/app/src/FrameChecksSurface.lex.tex): a row per
// experience, found by its name. Until a row reads verified, what it names is shown with the model's words as its mark.
const CHECKS = new Map(SURFACES.FrameChecksSurface.map((e) => [e.id, e]));
const marked = (node, name) => { const c = CHECKS.get(`check-${name.toLowerCase().replace(/[^a-z0-9]/g, "")}`); if (c) { node.dataset.check = c.variant; node.title = `${name}. ${c.text}`; } return node; };
// The first five sections are the frame model's words; the rest are FrameSettingsSurface's (ui/app/src), each a card
// named by its title and drawn from its rows. Shown after the first two, before the three whose switches wait on owners.
const SET_CARDS = SURFACES.FrameSettingsSurface.filter((e) => e.parent === "set" && e.slot === "card").map((c) => ({ id: c.id, starts: c.variant === "muted", name: SURFACES.FrameSettingsSurface.find((e) => e.parent === c.id && e.slot === "card-title").text }));
const SET_FIRST = ["General", "Q and models", "Guard", "Machines", "Account"].map(words);
const SET_MORE = SET_CARDS.filter((c) => !SET_FIRST.includes(c.name));
// Last, the register of what Hologram does and where each thing stands (ui/app/src/HologramFeaturesSurface.lex.tex), named by its own title.
const REGISTER = SURFACES.HologramFeaturesSurface, REGISTER_NAME = REGISTER.find((e) => e.parent === "feat" && e.slot === "card-title").text;
const SECTIONS = [...SET_FIRST, ...SET_MORE.map((m) => m.name), REGISTER_NAME];

/**
 * The phone's own system, for the look: "ios" or "android", else "". The model decides what shows; how it looks follows
 * the device's own grammar (window-frame.html), so the frame is familiar on each. `?platform=ios|android` asks for one.
 */
export function platformOf({ ua = globalThis.navigator?.userAgent ?? "", touch = globalThis.navigator?.maxTouchPoints ?? 0, asked = "" } = {}) {
  if (asked === "ios" || asked === "android") return asked;
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return "ios";
  return "";
}

/**
 * The frame in `root`. `ask` is the window word (the ui kernel's, by default); `host` is the model's number for where
 * this runs. Gives { send(kind, a, b), settled(), state(), view(), timings }.
 */
export function frameShell({ root, ask = openWindowFrame(), askRules = openRules(), askMatch = openMatch(), askWake = openWake(), askMeans = openMeans(), askDock = openDock(), askHome = openHome(), askRooms = openRooms(), askSet = openSet(), person = personNow(), askFit = openFit(), askKeys = openKeys(), apple = appleOf(), nativeSet = globalThis.hologramSettings ?? null, liveOrb = null, wallHeld = null, openMemory = null, host = HOST.browser, width = () => root.clientWidth, chat = null, tabPages = null }) {
  let asked = "";
  try { asked = new URL(location.href).searchParams.get("platform") ?? ""; } catch { /* no address */ }
  const platform = platformOf({ asked });
  if (platform) document.documentElement.dataset.platform = platform;
  let state = "";
  // The state's κ: its numbers, as the model answered them, by BLAKE3. Two screens that hold the same κ show the same
  // Hologram, whatever each draws of it: a phone and a desktop compare this, never pixels.
  // The build is under the hash too (the pinned holo that answers the window word, kernels/kernel.json), so two screens
  // on different builds never compare equal; the state is hashed as the model answered it, one spelling per state
  // (FrameShell's stateAt and stateNums round trip). This comparison is the host's, trusted code: the model has no hash.
  let stateKappa = "", modelPin = "";
  const named = () => { stateKappa = kappa(new TextEncoder().encode(`${modelPin}
${state}`)); root.dataset.kappa = stateKappa; root.dataset.model = modelPin; };
  fetch(new URL("./kernels/kernel.json", import.meta.url)).then((r) => r.json()).then((pinned) => {
    const entry = [...(pinned.onDemand ?? []), pinned].find((k) => k?.words?.includes?.("window"));
    modelPin = entry?.blake3 ? `blake3:${String(entry.blake3).replace(/^blake3:/, "")}` : "";
    if (state) named();
  }).catch(() => { /* no pin read: the κ is the state's alone, and says so by data-model being empty */ });
  let view = null;
  let chain = Promise.resolve();
  let before = null;
  const timings = [];
  // Answers kept by what was asked. The model is one fixed holo for the life of this page and answers the same ask
  // the same way, so an ask seen before is answered from here and the model is not called. Bounded: the oldest go.
  const KEPT_MOST = 4000, keptAnswers = new Map(), kept = { asked: 0, fromModel: 0, fromKept: 0 };

  // -- elements, made once --
  const btn = (label, iconName, kind, a = 0, cls = "ib") => { const b = el("button", { class: cls, type: "button", "aria-label": label, title: label }, icon(iconName)); b.addEventListener("click", (e) => { e.stopPropagation(); send(kind, a); }); return b; };
  const title = el("span", { id: "title" });
  const moreStrip = el("button", { class: "ib sm", type: "button", "aria-label": words("More for this chat"), title: words("More for this chat") }, icon("down", "i sm"));
  moreStrip.addEventListener("click", (e) => { e.stopPropagation(); moreAt = moreStrip; send(ON.more); });
  // The panel's tabs: exactly the view's, in its order. The plus opens the model's list of what a tab may hold.
  const tabList = el("span", { id: "tablist", role: "tablist" });
  const addBtn = el("button", { class: "ib", id: "addtab", type: "button", "aria-label": words("Add a tab"), title: words("Add a tab"), "aria-haspopup": "menu" }, icon("plus"));
  addBtn.addEventListener("click", (e) => { e.stopPropagation(); send(ON.add); });
  // Beside the tabs, what the current tab shows and where: reload it, read its address, open it in a tab of its own.
  const addrText = el("span", { class: "tt" });
  const reload = el("button", { class: "ib sm", type: "button", "aria-label": words("Reload"), title: words("Reload") }, icon("reload", "i sm"));
  // The page's own history, as a browser's bar has it: back and forward act on the page in view, where it lets them.
  // Back, forward and reload act on the page in view: a page the frame holds by its own history, a tab the chat page
  // draws (the Browser among them) by asking the chat page, which keeps that tab's history.
  const tellNav = (what) => q?.contentWindow?.postMessage({ hologramFrame: 1, type: "nav", what }, location.origin);
  const goBy = (by) => { const held = heldNow(); if (!held) return tellNav(by < 0 ? "back" : "forward"); try { held.contentWindow?.history.go(by); } catch { /* another site's page */ } };
  const hist = (name, glyph, by) => { const b = el("button", { class: "ib sm hist", type: "button", "aria-label": words(name), title: words(name) }, icon(glyph, "i sm")); b.addEventListener("click", (e) => { e.stopPropagation(); goBy(by); }); return b; };
  const navs = el("span", { id: "navs" }, hist("Back", "back", -1), hist("Forward", "fwd", 1), reload);
  const addr = el("div", { id: "addr" }, addrText);
  const outside = el("button", { class: "ib", id: "outside", type: "button", "aria-label": words("Open in a new tab"), title: words("Open in a new tab") }, icon("out"));
  const heldNow = () => { const k = view?.tabs[view.tab - 1] ?? 0; return (k === KIND.app ? pages.get(`app:${appAddress(view, view.tab - 1)}`) : pages.get(say(view?.kinds[k - 1] ?? 0))) ?? null; };
  reload.addEventListener("click", (e) => { e.stopPropagation(); const held = heldNow(); if (held) held.contentWindow?.location.reload(); else tellNav("reload"); });
  outside.addEventListener("click", (e) => { e.stopPropagation(); const at = heldNow(); if (at) open(at.src, "_blank", "noopener"); });
  // The page in view, put to Q: its title and address go into the chat's box with the ask, for the person to send.
  // The title is the page's own text: it is set as text there, never as markup.
  const askPage = el("button", { class: "ib", id: "askpage", type: "button", "aria-label": words("Ask Q about this page"), title: words("Ask Q about this page"), "aria-pressed": "false" }, icon("chat"), el("span", {}, words("Ask Q")));
  askPage.addEventListener("click", (e) => {
    e.stopPropagation();
    // Beside a page being browsed Q is closed until asked for: the button opens it on the right and closes it again.
    if (aloneNow()) { send(ON.assist); return; }
    const s = subject(); if (s) askQ(s.text);
  });
  // The page in view, as Q's box names it: its title when the page lets it be read, and the ask that goes with it.
  const titleOf = (at) => { try { return String(at?.contentDocument?.title ?? "").trim().slice(0, 120); } catch { return ""; /* another site's page */ } };
  const subject = () => {
    const at = heldNow(); if (!at) return null;
    const name = titleOf(at), path = new URL(at.src, location.href).pathname;
    return { name: name || path, text: `${words("Summarise this page and tell me what matters")}: ${name ? `${name}, ` : ""}${path}` };
  };
  // A held page is told when it is in view and when it is not (the home page's event 16), so a page out of view
  // asks the network for nothing. Only on a change, and again when the page loads.
  const seen = new WeakMap();
  const tellInView = (again) => { for (const f of pages.values()) { const now = (view?.panelWide && f === heldNow() && !f.hidden) || f === pictured?.page ? 1 : 0; if (seen.get(f) === now && again !== f) continue; seen.set(f, now); f.contentWindow?.postMessage({ hologram: 1, event: 16, argument: now }, location.origin); } };
  const browsingNow = () => Boolean(view) && view.kinds[(view.tabs[view.tab - 1] ?? 0) - 1] !== undefined && view.tabs[view.tab - 1] === KIND.browser && view.panelMode !== MODE.hidden;
  // The Linux desktop is a whole page as the Browser is (the model's browsing): alone, the chat hidden, Ask Q brings it beside.
  const aloneNow = () => Boolean(view) && view.kinds[(view.tabs[view.tab - 1] ?? 0) - 1] !== undefined && [KIND.browser, KIND.linux].includes(view.tabs[view.tab - 1]) && view.panelMode !== MODE.hidden;
  // The home page greets the person by name (its event 19): the name goes to it as text after it loads, and nowhere
  // else. Its greeting pressed (21) opens Q beside the page with the line shown as the matter; its public facts (22)
  // are kept, bounded, for the line Q may write. Both are that page's text: kept and passed on as text only.
  const tellName = (f) => f.contentWindow?.postMessage({ hologram: 1, event: 19, argument: 0, text: person }, location.origin);
  let facts = "";
  addEventListener("message", (event) => {
    if (event.origin !== location.origin || event.data?.hologram !== 1 || ![...pages.values()].some((f) => f.contentWindow === event.source)) return;
    const text = typeof event.data.text === "string" ? event.data.text : "";
    // The facts arrive once the page is drawing: the name is sent again then, in case its load came before it listened.
    if (event.data.event === 22) { facts = text.slice(0, 1200); const from = [...pages.values()].find((f) => f.contentWindow === event.source); if (from) tellName(from); return; }
    if (event.data.event === 21) { send(ON.assist, 1); if (text) askQ(text.slice(0, 200)); }
  });
  let told = "";
  const tellSubject = (again) => {
    const s = view?.panelWide ? subject() : null, beside = view?.panelMode === MODE.beside, key = s ? `${s.name}|${s.text}|${beside}` : "";
    if (key === told && !again) return; told = key;
    q?.contentWindow?.postMessage({ hologramFrame: 1, type: "subject", name: s?.name ?? "", text: s?.text ?? "", beside: Boolean(s) && beside, hint: words("Ask Q anything") }, location.origin);
  };
  const tabs = el("span", { id: "tabs" }, el("span", { id: "seg" }, tabList, addBtn), navs, addr, askPage, outside);
  const addMenu = el("div", { class: "menu", id: "addmenu", role: "menu", hidden: "" });
  // Back: the model's (onBack closes the top layer first, then the panel, then returns a phone to its list). On a
  // phone it is the header's chevron and the system's back gesture; elsewhere it stays as it was, not yet a history.
  const backBtn = el("button", { class: "ib", id: "backbtn", type: "button", "aria-label": words("Back"), disabled: "" }, icon("back"));
  backBtn.addEventListener("click", (e) => { e.stopPropagation(); send(ON.back); });
  const strip = el("div", { id: "strip" },
    Object.assign(btn(words("Show or hide the column"), "side", ON.column, 4), { id: "colbtn" }), backBtn, el("button", { class: "ib", type: "button", "aria-label": words("Forward"), disabled: "" }, icon("fwd")),
    title, moreStrip, el("span", { class: "sp" }), tabs, btn(words("Show or hide the panel"), "panel", ON.panel));

  const row = (label, iconName, onPress, extra = []) => { const b = el("button", { class: "row", type: "button", title: label }, iconName ? icon(iconName) : null, el("span", { class: "tt", text: label }), ...extra); b.addEventListener("click", (e) => { e.stopPropagation(); onPress(); }); return b; };
  // A view opened from the column: its tab is picked when one is open, and added when none is.
  const openKind = (kind) => { const at = view ? view.tabs.indexOf(kind) : -1; if (at >= 0) send(ON.tab, at + 1); else send(ON.addTab, kind); };
  // Apps and Projects open the search list holding only theirs: every app with its label, every project of Q's.
  let scope = "";
  // Messenger's entry is listed only where the shell has a Messenger page (messengerAt).
  // What a row of the column, or an icon of the desktop, asks for is one line the model wrote: a name the frame
  // answers itself, or a verb and what it acts on. The frame carries each out and decides nothing.
  const ASKED = { "new-chat": () => newChat(), "new-agent": () => { newChat(); newAgent(); }, home: () => goHome(), soon: () => {}, stream: () => linux.start(), "get-app": () => open(GET_APP, "_blank", "noopener"), search: () => { scope = ""; send(ON.palette); }, reload: () => reload.click(), voice: () => orb.click(), shortcuts: () => showKeys(true), models: () => openKeys(), listen: () => send(LISTEN.kind, LISTEN.a),
    // Assistant is the one way to Q in the toolbar: beside a page being browsed it brings Q there, else it shows or hides the chat.
    assistant: () => (aloneNow() ? send(ON.assist) : send(ON.panel)) };
  const VERB = {
    // An event of the model, by its name, and its number: the model decides what it does.
    send: (said) => { const [name, a] = said.split(" "); send(ON[name], Number(a) || 0); },
    history: (by) => goBy(Number(by)),
    list: (name) => { scope = name; (view?.overlay === OVER.palette ? list : () => send(ON.palette))(); },
    open: (address) => open(address, "_blank", "noopener"),
    kind: (name) => openKind(KIND[name]),
    // An app, by the label of its packaged file: opened in a tab, drawn only once it is judged (openAppTab).
    app: (address) => openAppTab(address.trim()),
  };
  const carryOut = (line) => { const at = `${line} `.indexOf(" "); (ASKED[line] ?? VERB[line.slice(0, at)])?.(line.slice(at + 1)); };
  // The toolbar is the model's too (ui/app/src/FrameBarSurface.lex.tex): drawn here, each press carried out as its
  // line says. A menu the press opens drops from the button pressed; that is all the frame remembers of it.
  const barHost = el("span", { id: "bar-host" });
  let barAt = null;
  renderSurface(barHost, SURFACES.FrameBarSurface, { onAction: (line, id) => { barAt = barHost.querySelector(`#${id}`); moreAt = barAt; carryOut(line); } });
  barHost.addEventListener("click", (e) => e.stopPropagation());
  barHost.querySelector('[data-surface-id="bar-word"]').addEventListener("click", () => carryOut("new-chat"));
  strip.querySelector("#colbtn").after(barHost);
  const under = (at, wide) => { const r = at.getBoundingClientRect(); return `position:fixed;left:auto;bottom:auto;right:${px(Math.max(6, Math.round(innerWidth - r.right)))};top:${px(Math.round(r.bottom + 6))};width:${px(wide)}`; };
  const entries = COLUMN_ROWS.map((e) => { const r = marked(row(e.text, ICON_OF[e.text], () => carryOut(e.action)), e.text); r.dataset.asks = e.action; return r; });
  const chatRows = new Map();
  // A row of the tree: a press on its title opens it, its chevron folds its children, and at the right, in fixed
  // columns, its mark with a count and its dot; on hover, and on the current row, the dot gives way to "more".
  // A fold is the row's own: the tree's model (SideProjects.lex.tex) is not joined to the frame yet.
  const treeRow = (item, depth) => {
    const kids = item.children?.length ? el("div", { class: "kids", role: "group" }, ...item.children.map((c) => treeRow(c, depth + 1))) : null;
    const open = el("button", { class: "open", type: "button" }, item.chat ? icon("chat", "i ci") : null, el("span", { class: "tt", text: item.title }));
    open.addEventListener("click", (e) => { e.stopPropagation(); item.press(); });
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
    // A long press is the row's "…" (a phone shows the name alone, as the owner's reference does).
    { let held = 0; const press = () => { moreAt = more; send(ON.more); };
      line.addEventListener("contextmenu", (e) => { if (view?.size !== SIZE.compact) return; e.preventDefault(); press(); });
      line.addEventListener("touchstart", () => { clearTimeout(held); held = setTimeout(press, 550); }, { passive: true });
      for (const t of ["touchend", "touchmove", "touchcancel"]) line.addEventListener(t, () => clearTimeout(held), { passive: true }); }
    if (item.chat) chatRows.set(item.chat, line);
    return kids ? el("div", {}, line, kids) : line;
  };
  let moreAt = null;
  // Q's chat is the home's own page (agents.html?framed), framed here: the same session, kernel and panel as the home.
  // It says which projects this browser remembers and which is open; a row here is one of them, numbered by its place,
  // and a press tells that page to open it. Only that frame, of this same origin, is heard or told.
  const q = chat ? el("iframe", { id: "q", title: "Q", src: chat }) : null;
  // The person's last choice wins: a chat page still opening one chat when the person has already chosen another (or New
  // chat) is told again, rather than the frame following the slower answer.
  // Messenger, from the column's entry: its page at its own origin (window-frame-messenger.mjs), framed once and kept,
  // shown in place of the chat. Leaving it for a chat, New chat or Home hides it. Where the shell has no Messenger
  // origin there is no entry.
  const messengerPlace = messengerAt(location.origin, document.documentElement.dataset.theme ?? "dark");
  let messengerFrame = null, messengerNull = false;
  // Only names, counts and fixed words go to it; where its origin reads "null" (the app's scheme only), to "*".
  const toMessenger = (message) => messengerFrame?.contentWindow?.postMessage(message, messengerTarget(messengerPlace.origin, messengerNull));
  const showMessenger = (on) => {
    if (on && messengerPlace && !messengerFrame) {
      messengerFrame = el("iframe", { id: "messenger", title: words("Messenger"), sandbox: MESSENGER_SANDBOX, referrerpolicy: "no-referrer", src: messengerPlace.src });
      messengerFrame.addEventListener("load", () => tellTheme());
      document.getElementById("conv")?.append(messengerFrame);
    }
    const shown = Boolean(on && messengerFrame);
    document.getElementById("app")?.classList.toggle("messaging", shown);
    for (const r of entries ?? []) if (r.textContent.trim() === words("Messenger")) r.setAttribute("aria-current", String(shown));
  };
  let chose = null, choseAt = 0, rechose = false;
  const tell = (id) => { showMessenger(false); chose = id; choseAt = performance.now(); rechose = false; q?.contentWindow?.postMessage({ hologramFrame: 1, type: "open", id }, location.origin); };
  const tellTheme = () => {
    if (messengerFrame && messengerPlace) toMessenger({ hologramFrame: 1, type: "theme", theme: document.documentElement.dataset.theme ?? "dark", tones: Object.fromEntries(Object.entries(TONE).map(([k, v]) => [k.toLowerCase(), hex(v)])) });
    for (const f of [q, ...pages.values()]) f?.contentWindow?.postMessage({ hologramFrame: 1, type: "theme", theme: document.documentElement.dataset.theme ?? "dark", tones: Object.fromEntries(Object.entries(TONE).map(([k, v]) => [k.toLowerCase(), hex(v)])) }, location.origin);
  };
  q?.addEventListener("load", () => { tellTheme(); tellSubject(true); tellWake(false); tellSet(q); });
  let chats = [], wanted = null;
  const work = el("div", { class: "kids", role: "group" });
  const drawChats = () => {
    chatRows.clear();
    work.replaceChildren(...chats.map((p, i) => treeRow({ title: p.name, chat: i + 1, mark: p.changed ? "open" : p.chats ? "draft" : "", count: p.changed || 0, dot: p.working ? "wait" : p.unread ? "unread" : "", press: () => { wanted = i + 1; send(ON.chat, i + 1); tell(p.id); } }, 0)));
    // Rows drawn anew keep the open chat marked.
    if (view?.chat) chatRows.get(view.chat)?.setAttribute("aria-current", "true");
  };
  // Home is drawn over the chat page only while its conversation shows nothing. The chat page says when that changes,
  // whatever put something there, so the two are never drawn one over the other.
  let begun = false;
  if (q) addEventListener("message", (event) => { if (event.source !== q.contentWindow || event.origin !== location.origin || event.data?.hologramFrame !== 1 || (event.data.type !== "begun" && event.data.type !== "empty")) return; const now = event.data.type === "begun"; if (now !== begun) { begun = now; if (view) draw(); } });
  // On a phone the chat page draws its own floating header (Core's agents.html): it is told it is on a phone, how many
  // chats have unread replies (its badge), and its back button comes here as the model's back.
  const post = (message) => q?.contentWindow?.postMessage({ hologramFrame: 1, ...message }, location.origin);
  let phoneSaid = null, unreadSaid = null;
  const tellPhone = (force = false) => { const on = document.documentElement.dataset.size === "1"; if (force || on !== phoneSaid) { phoneSaid = on; post({ type: "phone", on }); } };
  const tellUnread = (force = false) => { const count = chats.filter((p) => p.unread).length; if (force || count !== unreadSaid) { unreadSaid = count; post({ type: "unread", count }); } };
  // One bridge, to Q. The chat page holds the socket and decides nothing on its own; the frame shows the person the one
  // pairing card and each per-call yes, and answers with their press. Everything the page sends is set as text.
  const BRIDGE_AT = { off: "Not connected", connecting: "Connecting", unreachable: "No agent found", pairing: "Waiting for your answer", paired: "Connected", refused: "Refused" };
  const ALLOWED = [["read", "Read"], ["write", "Write"], ["network", "Own"]];
  // What each level gives, in a few words under its name. Own is commands and control of Linux together.
  const ALLOWED_SAYS = { read: "See the screen and files", write: "Also change files", network: "Everything: files, commands and Linux" };
  const cards = el("div", { id: "bridgecards", "aria-live": "polite" });
  const waiting = new Map(); // id -> card
  let bridgeAt = "off";
  const bridgeState = el("small", { text: words(BRIDGE_AT.off) });
  const bridgeBtn = el("button", { type: "button", class: "pbtn", text: words("Connect an agent") });
  bridgeBtn.addEventListener("click", () => post(bridgeAt === "off" || bridgeAt === "unreachable" || bridgeAt === "refused" ? { type: "connect", port: 7358 } : { type: "connect", on: false }));
  const bridgeRow = el("div", { class: "opt" }, el("div", {}, words("Connect an agent"), bridgeState), bridgeBtn);
  // The agents this device has paired, as the page keeps them: each one's code, level, whether it asks first, what it
  // may always do, and Disconnect, which drops the pairing and its rules. Asked for when Settings shows them.
  const agentsBox = el("div", { class: "agents" });
  const askAgents = () => post({ type: "agents" });
  const group16 = (fp) => (String(fp).match(/[0-9a-f]/gi) ?? []).slice(0, 16).join("").replace(/(.{4})(?=.)/g, "$1 ");
  const ruleWords = (rules) => (Array.isArray(rules) ? rules : []).slice(0, 8).map((r) => text(r?.scope, 120) || text(r?.prefix, 40) || text(r?.tool, 40)).filter(Boolean);
  const drawAgents = (list) => agentsBox.replaceChildren(...list.slice(0, 16).map((a) => {
    const fp = text(a?.fp, 200);
    const level = ALLOWED.find(([k]) => k === a?.allowed)?.[1];
    const facts = [level ? words(level) : "", words(a?.unasked === true ? "Runs without asking" : "Asks first")].filter(Boolean).join(" · ");
    // Each standing rule on its own line, with its own button to take it back; the page answers with the new list.
    const rules = (Array.isArray(a?.rules) ? a.rules : []).slice(0, 16).map((r) => {
      const words_ = text(r?.scope, 120) || text(r?.tool, 40), rid = text(r?.id, 64);
      const off = el("button", { type: "button", class: "link", text: words("Remove"), "aria-label": `${words("Remove")}: ${words_}` });
      off.addEventListener("click", () => { off.disabled = true; post({ type: "unrule", fp, id: rid }); });
      return el("div", { class: "rule" }, el("small", { text: `${words("Always allowed")}: ${words_}` }), rid ? off : null);
    });
    const forget = el("button", { type: "button", class: "pbtn", text: words("Disconnect") });
    forget.addEventListener("click", () => { post({ type: "agentForget", fp }); forget.disabled = true; });
    return el("div", { class: "opt agent" }, el("div", {}, el("code", { class: "fp", text: group16(fp), title: fp }), a?.live === true ? el("small", { class: "live", text: ` · ${words("Connected")}` }) : null, el("small", { text: facts }), ...rules), forget);
  }));
  const text = (v, most) => (typeof v === "string" ? v.slice(0, most) : "");
  const answer = (id, type, body) => { const card = waiting.get(id); if (!card) return; waiting.delete(id); card.remove(); post({ type, id, ...body }); };
  // An agent's asks for the same act stack on one card, so one answer settles them all: key -> { card, ids, count }.
  const stacks = new Map();
  const answerStack = (key, body) => { const s = stacks.get(key); if (!s) return; stacks.delete(key); s.card.remove(); for (const id of s.ids) { waiting.delete(id); post({ type: "confirmed", id, ...body }); } };
  const restack = (key) => { const s = stacks.get(key); if (!s) return; if (!s.ids.size) { stacks.delete(key); s.card.remove(); return; } s.count.textContent = s.ids.size > 1 ? `${s.ids.size} ${words("requests")}` : ""; };
  const bridgeHears = (m) => {
    const id = text(m.id, 64);
    if (m.type === "bridge" && Object.hasOwn(BRIDGE_AT, m.at)) {
      bridgeAt = m.at;
      const reason = (m.at === "unreachable" || m.at === "refused") ? text(m.reason, 200) : "";
      // The page's own reason, set as text, says more than a fixed word when there is one.
      bridgeState.textContent = reason || words(BRIDGE_AT[m.at]) + (m.at === "paired" && ALLOWED.some(([a]) => a === m.allowed) ? ` · ${words(ALLOWED.find(([a]) => a === m.allowed)[1])}` : "");
      bridgeBtn.textContent = words(m.at === "off" || m.at === "unreachable" || m.at === "refused" ? "Connect an agent" : "Disconnect");
      askAgents();
      return;
    }
    if (m.type === "agents" && Array.isArray(m.list)) { drawAgents(m.list); return; }
    if ((m.type !== "pair" && m.type !== "confirm") || !id) return;
    if (m.done === true) {
      const held = [...stacks].find(([, s]) => s.ids.has(id));
      if (held) { held[1].ids.delete(id); waiting.delete(id); restack(held[0]); return; }
      waiting.get(id)?.remove(); waiting.delete(id); return;
    }
    const back = m.type === "pair" ? "paired" : "confirmed";
    if (waiting.has(id)) { post({ type: back, id, ok: false }); return; }
    // The same act asked again joins its card; at most four cards and sixteen asks wait at once.
    const key = m.type === "confirm" ? `${text(m.tool, 80)}\n${text(m.summary, 300)}\n${text(m.scope, 120)}\n${JSON.stringify(ruleWords(m.always))}\n${m.once === true}` : "";
    if (m.type === "confirm" && stacks.has(key) && waiting.size < 16) { const s = stacks.get(key); s.ids.add(id); waiting.set(id, s.card); restack(key); return; }
    if (new Set(waiting.values()).size >= 4 || waiting.size >= 16) { post({ type: back, id, ok: false }); return; }
    let allowed = "read";
    const yes = el("button", { type: "button", class: "pbtn primary", text: words("Allow") });
    const no = el("button", { type: "button", class: "pbtn", text: words(m.type === "pair" ? "Not now" : "Refuse") });
    if (m.type !== "pair") {
      // What the act is, in words: the sentence's verb as the title ("Run in desktop"), what it acts on in the box.
      const said = text(m.summary, 300), cut = said.indexOf(": ");
      const head = cut > 0 && cut <= 40 ? said.slice(0, cut) : said || words("Q's agent asks to do this");
      const what = cut > 0 && cut <= 40 ? said.slice(cut + 2) : "";
      yes.textContent = words("Allow once");
      no.textContent = words("Refuse");
      const count = el("small", { class: "count" });
      const ids = new Set([id]);
      yes.addEventListener("click", () => answerStack(key, { ok: true, always: false }));
      no.addEventListener("click", () => answerStack(key, { ok: false, always: false }));
      // Always allow is offered unless the ask is one that must be asked each time (once: true); its scope is the page's.
      // Always allow is offered only when the page says what it would cover (scope, or the rules it would keep), never
      // with once: true; what it covers is shown under the buttons.
      const covers = m.once === true ? "" : text(m.scope, 120) || ruleWords(m.always).join(", ");
      const always = covers ? el("button", { type: "button", class: "pbtn", text: words("Always allow") }) : null;
      always?.addEventListener("click", () => answerStack(key, { ok: true, always: true }));
      const scope = always ? el("small", { class: "scope", text: covers }) : null;
      const card = el("div", { class: "bcard", role: "alertdialog", "aria-label": head }, el("div", { class: "ahead" }, el("strong", { text: head }), count), el("small", { text: text(m.tool, 80) }), what ? el("code", { text: what }) : null, el("div", { class: "acts" }, no, always, yes), scope);
      stacks.set(key, { card, ids, count });
      waiting.set(id, card); cards.append(card); yes.focus();
      return;
    }
    // One choice of three levels, each its name and what it gives; Look is chosen until the person picks another.
    const title = words("Let an agent use Hologram?");
    const choice = el("div", { class: "pick", role: "radiogroup", "aria-label": title }, ...ALLOWED.map(([a, w]) => {
      const r = el("input", { type: "radio", name: `pair-${id}`, value: a });
      r.checked = a === allowed;
      r.addEventListener("change", () => { if (r.checked) { allowed = a; askFollows(); } });
      return el("label", { class: "opt" }, r, el("span", { class: "lvl" }, el("b", { text: words(w) }), el("small", { text: words(ALLOWED_SAYS[a]) })));
    }));
    // Asking before each action follows the level until the person sets it: on for Read and Write, off for Own (the
    // owner's word: Own is Always allow, Q's full autonomy). The person can still turn it on, and then it stays theirs.
    const ask = el("input", { type: "checkbox", role: "switch" }); ask.checked = true;
    let askSet = false;
    ask.addEventListener("change", () => { askSet = true; });
    const askFollows = () => { if (!askSet) ask.checked = allowed !== "network"; };
    const askRow = el("label", { class: "opt askrow" }, ask, el("span", { text: words("Ask me before each action") }));
    // The code to compare: its first sixteen characters in fours; the whole of it on Show all.
    const full = text(m.fingerprint, 200);
    const short = (full.match(/[0-9a-f]/gi) ?? []).slice(0, 16).join("").replace(/(.{4})(?=.)/g, "$1 ");
    const code = el("code", { class: "fp", text: short || full, title: full });
    const all = el("button", { type: "button", class: "link", text: words("Show all") });
    all.addEventListener("click", () => { code.textContent = full; all.remove(); });
    yes.addEventListener("click", () => answer(id, back, { ok: true, allowed, controls: allowed === "network", unasked: ask.checked !== true }));
    no.addEventListener("click", () => answer(id, back, { ok: false, controls: false, unasked: false }));
    const card = el("div", { class: "bcard", role: "alertdialog", "aria-label": title }, el("strong", { text: title }), el("div", { class: "who", text: text(m.name, 80) }),
      el("small", { text: words("Same code as the agent shows?") }), el("div", { class: "code" }, code, all), choice, askRow, el("div", { class: "acts" }, no, yes));
    waiting.set(id, card); cards.append(card); yes.focus();
  };
  // The frame's actions, for Q's session (agent-frame-tools.mjs): that session decides each call first; the frame does
  // only a name on this list, and nothing else. Sign-in, the account, keys, grants, settings, payments, the kernels and
  // the pairing are not on it. A tab's id holds while the tab is open; Home is "home".
  const ACTS = ["tab.list", "tab.focus", "tab.open", "tab.close", "browser.open", "browser.read"];
  const KIND_NAME = Object.fromEntries(Object.entries(KIND).map(([name, k]) => [k, name]));
  let tabIds = [], tabKinds = [], tabNext = 0;
  const tabsNow = () => {
    const kinds = view?.tabs ?? [], ids = [];
    let from = 0;
    for (const k of kinds) {
      const at = tabKinds.indexOf(k, from);
      if (at >= 0) { ids.push(tabIds[at]); from = at + 1; } else ids.push(`tab-${++tabNext}`);
    }
    tabIds = ids; tabKinds = [...kinds];
    return ids;
  };
  const tabAt = (id) => tabsNow().indexOf(typeof id === "string" ? id : "");
  const native = () => globalThis.__TAURI_INTERNALS__?.invoke ?? null;
  const ACT_MOST = 16;
  let acting = 0;
  // Q asked to open a page and the Browser's judge asks the person: their card, and only their press opens it.
  const askOpen = (id, url) => {
    const key = `open-${id}-${url}`;
    if (waiting.has(key) || waiting.size >= 4) return;
    const yes = el("button", { type: "button", class: "pbtn primary", text: words("Allow") });
    const no = el("button", { type: "button", class: "pbtn", text: words("Refuse") });
    const card = el("div", { class: "bcard", role: "alertdialog", "aria-label": words("Q asks to open this page") }, el("strong", { text: words("Q asks to open this page") }), el("code", { text: url }), el("div", { class: "acts" }, no, yes));
    const done = () => { waiting.delete(key); card.remove(); };
    yes.addEventListener("click", () => { done(); native()?.("browser_open", { body: { id, url } }).catch(() => {}); });
    no.addEventListener("click", done);
    waiting.set(key, card); cards.append(card); yes.focus();
  };
  const doAct = async (name, input) => {
    if (name === "tab.list") {
      const ids = tabsNow();
      return { ok: true, result: [{ id: "home", kind: "home", title: words("Home"), current: !view?.tab }, ...(view?.tabs ?? []).map((k, i) => ({ id: ids[i], kind: KIND_NAME[k] ?? "tab", title: say(view.kinds[k - 1]), current: view.tab === i + 1 }))] };
    }
    if (name === "tab.focus") {
      if (input.id === "home") { goHome(); return { ok: true, result: { id: "home" } }; }
      const at = tabAt(input.id);
      if (at < 0) return { ok: false, error: "no tab has that id: read tab.list again" };
      send(ON.tab, at + 1); await chain; return { ok: true, result: { id: input.id } };
    }
    if (name === "tab.close") {
      if (input.id === "home") return { ok: false, error: "Home is never closed" };
      const at = tabAt(input.id);
      if (at < 0) return { ok: false, error: "no tab has that id: read tab.list again" };
      send(ON.closeTab, at + 1); await chain; tabsNow(); return { ok: true, result: { id: input.id } };
    }
    if (name === "tab.open") {
      const kind = input.kind;
      if (kind === "home") { goHome(); return { ok: true, result: { id: "home" } }; }
      if (kind === "projects" || kind === "apps") { scope = words(kind === "apps" ? "Apps" : "Projects"); send(ON.palette); await chain; return { ok: true, result: { shown: kind } }; }
      const k = kind === "browser" ? KIND.browser : kind === "linux" || kind === "machines" ? KIND.linux : 0;
      if (!k) return { ok: false, error: "no such kind of tab" };
      const before = new Set(tabsNow());
      send(ON.addTab, k); await chain;
      const made = tabsNow().find((t) => !before.has(t));
      return made ? { ok: true, result: { id: made } } : { ok: false, error: "the tab did not open" };
    }
    if (name === "browser.open" || name === "browser.read") {
      const call = native();
      if (!call) return { ok: false, error: "no browser here" };
      const id = typeof input.id === "string" && /^[a-z0-9-]{1,40}$/.test(input.id) ? input.id : "q-reading";
      try {
        if (name === "browser.read") { const p = await call("browser_snapshot", { body: { id } }); return { ok: true, result: { id, url: text(p?.url, 2048), title: text(p?.title, 300), page: text(p?.yaml, 200000) } }; }
        const url = text(input.url, 2048);
        // Q's opening is put to the app's judge as Q's, granted by no host: the judge asks the person, never Q.
        const p = await call("browser_navigate", { body: { id, url, who: "q", granted: false, tainted: false } });
        return { ok: true, result: { id, url: text(p?.url, 2048) } };
      } catch (e) {
        if (e?.code === "browser.ask") { askOpen(id, text(input.url, 2048)); return { ok: false, error: "ask" }; }
        return { ok: false, error: text(e?.message ?? String(e), 300) || "refused" };
      }
    }
    return { ok: false, error: `refused: ${text(name, 40)} is not a frame action` };
  };
  const actHears = async (m) => {
    const id = typeof m.id === "string" && m.id.length <= 64 ? m.id : "";
    if (!id) return;
    if (acting >= ACT_MOST) { post({ type: "acted", id, ok: false, error: "too many frame actions are waiting" }); return; }
    const name = typeof m.name === "string" ? m.name : "";
    const input = m.input && typeof m.input === "object" && !Array.isArray(m.input) ? m.input : {};
    acting += 1;
    let done;
    try { done = ACTS.includes(name) ? await doAct(name, input) : { ok: false, error: `refused: ${text(name, 40)} is not a frame action` }; }
    catch (e) { done = { ok: false, error: text(e?.message ?? String(e), 300) || "refused" }; }
    finally { acting -= 1; }
    post(done.ok ? { type: "acted", id, ok: true, result: done.result ?? null } : { type: "acted", id, ok: false, error: done.error });
  };
  if (q) {
    q.addEventListener("load", () => { tellPhone(true); tellUnread(true); for (const [id, card] of waiting) { card.remove(); waiting.delete(id); } post({ type: "acts", version: 1 }); });
    new MutationObserver(() => tellPhone()).observe(document.documentElement, { attributes: true, attributeFilter: ["data-size"] });
    addEventListener("message", (event) => { if (event.source === q.contentWindow && event.origin === location.origin && event.data?.hologramFrame === 1) { if (event.data.type === "back") send(ON.back); else if (event.data.type === "menu") send(ON.column, 1); else if (event.data.type === "act") actHears(event.data); else bridgeHears(event.data); } });
  }
  if (q) addEventListener("message", (event) => {
    if (event.source !== q.contentWindow || event.origin !== location.origin || event.data?.hologramFrame !== 1 || event.data.type !== "chats" || !Array.isArray(event.data.list)) return;
    tellTheme();
    chats = event.data.list.slice(0, 50).map((p) => ({ id: String(p.id), name: String(p.name), chats: Number(p.chats) || 0, changed: Number(p.changed) || 0, working: p.working === true, unread: p.unread === true }));
    const current = typeof event.data.current === "string" ? event.data.current : "";
    const fresh = chose !== null && performance.now() - choseAt < 4000;
    if (fresh && current !== chose && !rechose) { rechose = true; q?.contentWindow?.postMessage({ hologramFrame: 1, type: "open", id: chose }, location.origin); }
    wanted = chats.findIndex((p) => p.id === (fresh ? chose : current)) + 1;
    tellUnread();
    drawChats();
    // The open chat is that page's to say: the model is told, so the title and the current row follow it.
    if (view && wanted !== view.chat) send(wanted ? ON.chat : ON.newChat, wanted); else if (view) draw();
  });
  // A machine's row opens its Linux screen as a tab beside the chat. The rows are sample data: no machine is read yet.
  const groups = [{ title: words("Projects"), rows: work }, ...SAMPLE.groups.map((g) => ({ title: g.title, rows: el("div", { class: "kids", role: "group" }, ...g.rows.map((r) => treeRow({ ...r, press: () => send(ON.addTab, KIND.linux), children: r.children?.map((c) => ({ ...c, press: () => send(ON.addTab, KIND.linux) })) }, 0))) }))];
  const tree = groups.flatMap((g) => {
    const rows = g.rows;
    // On a phone the chats' group reads "Recents", the owner's reference, without its fold.
    const head = el("button", { class: "head", type: "button", "aria-expanded": "true" }, el("span", { class: "ht", text: g.title }), ...(g.rows === work ? [el("span", { class: "hr", text: words("Recents") })] : []), icon("down", "i tw"));
    head.addEventListener("click", (e) => { e.stopPropagation(); const shown = head.getAttribute("aria-expanded") !== "true"; head.setAttribute("aria-expanded", String(shown)); rows.hidden = !shown; });
    return [head, rows];
  });
  // The Messenger heading (window-frame-rooms.mjs): a row for each conversation its page says it has, in the order
  // and with the count its model answers. It shows only while a page has sent a list; a row pressed opens that conversation.
  const roomRows = el("div", { class: "kids", role: "group" });
  const roomCount = el("span", { class: "count", hidden: "" });
  const roomHead = el("button", { class: "head", type: "button", "aria-expanded": "true", hidden: "" }, words("Messenger"), roomCount, icon("down", "i tw"));
  roomHead.addEventListener("click", (e) => { e.stopPropagation(); const on = roomHead.getAttribute("aria-expanded") !== "true"; roomHead.setAttribute("aria-expanded", String(on)); roomRows.hidden = !on; });
  const drawRooms = () => {
    const v = talks.view();
    roomHead.hidden = v.rows.length === 0;
    roomRows.hidden = roomHead.hidden || roomHead.getAttribute("aria-expanded") !== "true";
    roomCount.hidden = v.total === 0; roomCount.textContent = String(v.total);
    roomRows.replaceChildren(...v.rows.map((r) => {
      const b = row(r.name, "chat", () => talks.open(r.id), r.unread > 0 ? [el("span", { class: "count", text: String(Math.min(99, r.unread)) })] : []);
      b.classList.add("room"); b.dataset.muted = String(r.muted); b.setAttribute("aria-current", String(v.open === r.id));
      return b;
    }));
  };
  const talks = qRooms({ ask: askRooms, onChange: () => drawRooms() });
  addEventListener("message", (event) => {
    if (event.data?.hologramFrame !== 1 || event.data.type !== "rooms") return;
    // The Messenger page, at its own origin, from the frame made for it; or a page of the shell's own origin.
    const theirs = fromMessenger(event, messengerFrame, messengerPlace?.origin);
    if (!theirs && event.origin !== location.origin) return;
    if (theirs && event.origin === "null") messengerNull = true;
    const list = readRooms(event.data), source = event.source;
    const to = theirs ? (message) => toMessenger(message) : (message) => source.postMessage(message, location.origin);
    if (list && source && source !== window) talks.notice(list, { to });
  });
  tree.unshift(roomHead, roomRows);
  // A row's "more" offers what is done to that row. Settings and the look are in the account menu and at the top right, once each.
  const item = (t, press, iconName = null) => { const r = row(words(t), iconName, press); r.setAttribute("role", "menuitem"); return r; };
  const rowItems = ["Rename", "Pin", "Archive"].map((t) => item(t, () => send(ON.close)));
  const rowMenu = el("div", { class: "menu", id: "moremenu", role: "menu", hidden: "" }, ...rowItems);
  const menu = el("div", { class: "menu", id: "acctmenu", role: "menu", hidden: "" });
  const acct = row(person || words("Account"), null, () => send(ON.account), [icon("down")]);
  acct.id = "acctbtn"; acct.setAttribute("aria-haspopup", "menu"); acct.prepend(el("span", { class: "av" }));
  // The person's letter, or a plain person when Hologram has no name for them.
  const letter = (who) => { const av = acct.querySelector(".av"); const first = [...who][0]; if (first) av.textContent = first; else av.replaceChildren(icon("person")); };
  letter(person);
  // On a phone the list is a drawer: "+ New chat" floats at its foot beside the person's letter, and a search sits at its top.
  const newPill = el("button", { class: "newpill", type: "button" }, icon("plus"), el("span", { text: words("New chat") }));
  newPill.addEventListener("click", (e) => { e.stopPropagation(); newChat(); });
  const drawerSearch = el("button", { class: "ib", id: "drawersearch", type: "button", "aria-label": words("Search"), title: words("Search") }, icon("search"));
  drawerSearch.addEventListener("click", (e) => { e.stopPropagation(); scope = ""; send(ON.palette); });
  // A new name (Settings) is shown at once: the column's row, its letter, and the greeting.
  let faceNow = () => {};
  const callMe = (name) => {
    person = name;
    const shown = person || words("Account");
    acct.title = shown; acct.querySelector(".tt").textContent = shown; letter(person);
    faceNow();
  };
  // The widgets the column holds (window-frame-dock.mjs): which, the model's dock word answers. A card is the widget's
  // name and what it plays, its controls, and a pin that keeps it here. Pressing the card goes to the widget's own page.
  const held = el("div", { id: "held", role: "group", "aria-label": words("Widgets"), hidden: "" });
  const pageKind = (page) => (view ? view.kinds.findIndex((k) => say(k) === page) + 1 : 0);
  // A widget's picture. The page that plays it is not copied and not restarted: the page itself is moved, whole and
  // as it is, into a small window of the frame (Element.moveBefore keeps a framed page alive across the move), and
  // shown through the rectangle the widget named, scaled to fit. It sits in the column above the widget's card, or
  // floats anywhere over the window, as the person chose. Where the browser cannot move a page alive, there is no picture.
  const CAN_MOVE = typeof Element === "function" && typeof Element.prototype.moveBefore === "function";
  const PICT_KEPT = "holo.dock.picture";
  let pictPref = { mode: "dock", x: 1, y: 1 };
  try { const k = JSON.parse(localStorage.getItem(PICT_KEPT) ?? "null"); if (k && ["dock", "float", "off"].includes(k.mode)) pictPref = { mode: k.mode, x: Math.min(1, Math.max(0, Number(k.x) || 0)), y: Math.min(1, Math.max(0, Number(k.y) || 0)), w: Math.min(1280, Math.max(240, Number(k.w) || 400)) }; } catch { /* no store: docked */ }
  const keepPict = () => { try { localStorage.setItem(PICT_KEPT, JSON.stringify(pictPref)); } catch { /* this visit only */ } };
  const pwin = el("div", { class: "pwin" });
  const pname = el("b", {});
  const pbtn = (word, iconName, press) => { const b = el("button", { class: "wb", type: "button", "aria-label": words(word), title: words(word) }, icon(iconName)); b.addEventListener("pointerdown", (e) => e.stopPropagation()); b.addEventListener("click", (e) => { e.stopPropagation(); press(); }); return b; };
  const pmode = pbtn("Float", "panel", () => { pictPref.mode = pictPref.mode === "float" ? "dock" : "float"; keepPict(); drawDock(); });
  const pbar = el("div", { class: "pbar" }, pname, pmode, pbtn("Picture", "x", () => { pictPref.mode = "off"; keepPict(); drawDock(); }));
  // The corner of the floating picture is dragged to size it; the size is kept with where it floats.
  const pgrip = el("span", { class: "pgrip", "aria-hidden": "true" });
  pgrip.addEventListener("pointerdown", (down) => {
    if (down.button !== 0 || pictPref.mode !== "float") return;
    down.preventDefault(); down.stopPropagation(); pgrip.setPointerCapture(down.pointerId);
    const from = pict.getBoundingClientRect();
    document.documentElement.dataset.taking = "size";
    const move = (m) => { pictPref.w = Math.round(Math.min(1280, Math.max(240, m.clientX - from.left))); placePict(); };
    const up = () => { pgrip.removeEventListener("pointermove", move); pgrip.removeEventListener("pointerup", up); pgrip.removeEventListener("pointercancel", up); delete document.documentElement.dataset.taking; keepPict(); };
    pgrip.addEventListener("pointermove", move); pgrip.addEventListener("pointerup", up); pgrip.addEventListener("pointercancel", up);
  });
  const pict = el("div", { id: "pict", hidden: "" }, pwin, pbar, pgrip);
  const sizes = new WeakMap();
  let pictured = null;
  const FLOAT_WIDE = 400, PAD = 12;
  const placePict = () => {
    if (!pictured) return;
    const [rx, ry, rw, rh] = pictured.w.rect, slot = held.querySelector(".wpict");
    const s = slot?.getBoundingClientRect(), docked = pictPref.mode === "dock" && s && s.width >= 120;
    let left, top, wide;
    if (docked) { left = Math.round(s.left); top = Math.round(s.top); wide = Math.round(s.width); }
    else { const room = root.getBoundingClientRect(); wide = Math.min(pictPref.w || FLOAT_WIDE, Math.max(200, room.width - 2 * PAD)); left = Math.round(room.left + PAD + pictPref.x * Math.max(0, room.width - wide - 2 * PAD)); top = Math.round(room.top + PAD + pictPref.y * Math.max(0, room.height - wide * rh / rw - 2 * PAD)); }
    const high = Math.round(wide * rh / rw), k = wide / rw, [pw, ph] = pictured.size;
    pict.dataset.mode = docked ? "dock" : "float";
    pict.style.left = `${left}px`; pict.style.top = `${top}px`; pict.style.width = `${wide}px`; pict.style.height = `${high}px`;
    pmode.title = words(docked ? "Float" : "Dock"); pmode.setAttribute("aria-label", pmode.title);
    pictured.page.style.cssText = `position:absolute;left:0;top:0;flex:none;width:${pw}px;height:${ph}px;transform-origin:0 0;transform:scale(${k.toFixed(5)}) translate(${-rx}px,${-ry}px)`;
  };
  const unpict = () => {
    if (!pictured) return;
    const page = pictured.page;
    pictured = null; pict.hidden = true;
    page.style.cssText = "";
    try { card.moveBefore(page, null); } catch { /* it stays where it is */ }
    page.hidden = page !== heldNow();
    tellInView();
  };
  const syncPict = (cards) => {
    const w = CAN_MOVE && pictPref.mode !== "off" ? cards.find((c) => c.rect && c.loaded && c.playing && pages.get(c.page)) ?? cards.find((c) => c.rect && c.loaded && pages.get(c.page)) : null;
    const page = w ? pages.get(w.page) : null;
    if (pictured && pictured.page !== page) unpict();
    if (!w) return;
    if (!pictured) {
      if (!pict.isConnected) root.append(pict);
      try { pwin.moveBefore(page, null); } catch { return; }
      page.hidden = false;
      pictured = { page, w, size: sizes.get(page) ?? [1280, 800] };
      pict.hidden = false;
      tellInView();
    }
    pictured.w = w; pname.textContent = w.title || w.name;
    placePict();
  };
  // The floating picture is moved by its top edge.
  pbar.addEventListener("pointerdown", (down) => {
    if (down.button !== 0 || pict.dataset.mode !== "float") return;
    const room = root.getBoundingClientRect(), box = pict.getBoundingClientRect(), dx = down.clientX - box.left, dy = down.clientY - box.top;
    const move = (e) => { pict.dataset.moving = "1"; pictPref.x = Math.min(1, Math.max(0, (e.clientX - dx - room.left - PAD) / Math.max(1, room.width - box.width - 2 * PAD))); pictPref.y = Math.min(1, Math.max(0, (e.clientY - dy - room.top - PAD) / Math.max(1, room.height - box.height - 2 * PAD))); placePict(); };
    const up = () => { pbar.removeEventListener("pointermove", move); pbar.removeEventListener("pointerup", up); pbar.removeEventListener("pointercancel", up); delete pict.dataset.moving; keepPict(); };
    try { pbar.setPointerCapture(down.pointerId); } catch { /* moves over the bar still count */ }
    pbar.addEventListener("pointermove", move); pbar.addEventListener("pointerup", up); pbar.addEventListener("pointercancel", up);
  });
  if (typeof ResizeObserver === "function") new ResizeObserver(placePict).observe(root);
  // One card may be searching: its words are typed in the card itself and asked of the widget's own page, and what
  // the page found is listed above the card. While that is open the card is left as it is, so the caret stays put.
  let seeking = null;
  const foundList = (w) => {
    const items = w.found?.items ?? [];
    const list = el("div", { class: "wfound", role: "listbox", "aria-label": words("Search") }, ...items.map((i) => {
      const row = el("button", { class: "wrow", type: "button", role: "option" }, i.art ? el("img", { class: "art", src: i.art, alt: "", draggable: "false" }) : el("span", { class: "art" }, icon("note")), el("span", { class: "tt" }, el("b", { text: i.title || i.id }), el("span", { text: i.by })));
      row.addEventListener("click", (e) => { e.stopPropagation(); dock.press(w.key, "pick", i.id); stopSeeking(); });
      return row;
    }));
    list.hidden = items.length === 0;
    return list;
  };
  const stopSeeking = () => { if (!seeking) return; dock.forget(seeking.key); seeking = null; drawDock(); };
  // A docked widget opened: the widget itself, working, in a small window beside the column. Once opened it stays
  // loaded while it is docked, so opening it again is at once.
  const pop = el("div", { id: "wpop", hidden: "" });
  document.body.append(pop);
  const popOf = new Map();
  let popKey = "";
  const closePop = () => { popKey = ""; pop.hidden = true; };
  // A widget anchored in the column is loaded out of sight when the page is idle, so its card can say what it has
  // to say (its own title, line and picture, from its notices) before it is ever opened.
  const loadPop = (w, offer) => {
    if (popOf.has(w.key)) return;
    const look = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    const f = el("iframe", { class: "wframe", title: w.name, hidden: "", src: `${offer.address}&theme=${look}&ground=${hex(TONE.card).slice(1)}` });
    f.addEventListener("load", () => f.contentWindow?.postMessage({ hologramFrame: 1, type: "widgets" }, location.origin));
    popOf.set(w.key, f); pop.append(f);
  };
  const idle = globalThis.requestIdleCallback ?? ((run) => setTimeout(run, 400));
  const openPop = (w, offer, from) => {
    if (popKey === w.key) return closePop();
    loadPop(w, offer);
    for (const [key, f] of popOf) f.hidden = key !== w.key;
    const r = from.getBoundingClientRect(), c = column.getBoundingClientRect();
    pop.style.left = `${Math.round(c.right + 8)}px`;
    pop.style.bottom = `${Math.max(12, Math.round(innerHeight - r.bottom))}px`;
    popKey = w.key; pop.hidden = false;
  };
  addEventListener("pointerdown", (e) => { if (popKey && !pop.contains(e.target) && !held.contains(e.target)) closePop(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && popKey) closePop(); });
  addEventListener("blur", () => setTimeout(() => { const on = document.activeElement; if (popKey && on?.tagName === "IFRAME" && !pop.contains(on)) closePop(); }, 0));
  const drawDock = () => {
    if (taking) return;
    const cards = dock.cards();
    if (seeking) {
      const w = cards.find((c) => c.key === seeking.key);
      if (w) { seeking.card.querySelector(".wfound")?.replaceWith(foundList(w)); syncPict(cards); return; }
      seeking = null;
    }
    held.hidden = cards.length === 0;
    for (const [key, f] of popOf) if (!cards.some((c) => c.key === key)) { if (popKey === key) closePop(); f.remove(); popOf.delete(key); }
    held.replaceChildren(...cards.map((w) => {
      // A widget that plays nothing (the page's list says which) has no play button: its card opens it.
      const offer = offered.find((o) => o.key === w.key), plays = offer ? offer.plays : true;
      const art = w.art ? el("img", { class: "art", src: w.art, alt: "", draggable: "false" }) : el("span", { class: "art" }, icon(plays ? "note" : "app"));
      const go = el("button", { class: "go", type: "button", title: w.name }, art, el("span", { class: "tt" }, el("b", { text: w.title || w.name }), el("span", { text: w.title ? (plays ? w.by || w.name : [w.name, w.by].filter(Boolean).join(" · ")) : plays ? words(w.playing ? "Pause" : "Play") : "" })));
      go.addEventListener("click", (e) => { e.stopPropagation(); if (offer?.address && !(w.loaded && plays && w.page !== "Dock")) return openPop(w, offer, card); const kind = pageKind(w.page); if (kind) openKind(kind); });
      const act = (word, iconName, press, on = false) => { const b = el("button", { class: "wb", type: "button", "aria-label": words(word), title: words(word), "aria-pressed": String(on) }, icon(iconName)); b.addEventListener("click", (e) => { e.stopPropagation(); press(); }); return b; };
      // Paused from its card, a widget is kept there, so the same press starts it again; the cross lets it go.
      const toggle = () => { if (w.playing && !w.anchored) dock.anchor(w.key); if (!dock.press(w.key, w.playing ? "pause" : "play")) { const kind = pageKind(w.page); if (kind) openKind(kind); } };
      // The line along the foot of the card is where the widget is in what it plays; pressed, it goes there.
      const line = w.length > 0 ? el("button", { class: "at", type: "button", tabindex: "-1", "aria-hidden": "true", style: `--at:${Math.min(1, w.at / w.length).toFixed(4)}` }) : null;
      line?.addEventListener("click", (e) => { e.stopPropagation(); const r = line.getBoundingClientRect(); dock.press(w.key, "seek", Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))) * w.length); });
      const card = el("div", { class: "wcard", "data-key": w.key, "data-playing": String(w.playing), "data-anchored": String(w.anchored) });
      const seek = () => {
        const box = el("input", { class: "wfind", type: "search", placeholder: words("Search"), "aria-label": words("Search"), maxlength: "80", autocomplete: "off", spellcheck: "false" });
        let typing = 0;
        box.addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(() => dock.press(w.key, "search", box.value), 180); });
        box.addEventListener("keydown", (e) => {
          e.stopPropagation();
          if (e.key === "Escape") { e.preventDefault(); stopSeeking(); }
          if (e.key === "Enter") { e.preventDefault(); const first = card.querySelector(".wrow"); if (first) first.click(); else dock.press(w.key, "search", box.value); }
          if (e.key === "ArrowDown") { e.preventDefault(); card.querySelector(".wrow")?.focus(); }
        });
        box.addEventListener("blur", () => setTimeout(() => { if (seeking && !card.contains(document.activeElement)) stopSeeking(); }, 120));
        seeking = { key: w.key, card };
        card.dataset.seeking = "1";
        card.replaceChildren(foundList(w), icon("search"), box);
        box.focus();
      };
      const slot = CAN_MOVE && w.rect && pictPref.mode === "dock" && pages.get(w.page) ? el("div", { class: "wpict", style: `aspect-ratio:${w.rect[2]} / ${w.rect[3]}` }) : null;
      const onHome = desk ? desk.where(w.key) > 0 : false;
      const homing = act(onHome ? "Remove from Home" : "Add to Home", "home", () => (onHome ? desk.remove(w.key) : desk.place({ key: w.key, name: w.name, page: w.page })), onHome);
      const showing = CAN_MOVE && w.rect ? act("Picture", "image", () => { pictPref.mode = pictPref.mode === "off" ? "dock" : "off"; keepPict(); drawDock(); }, pictPref.mode !== "off") : null;
      card.append(...[slot, go, el("span", { class: "wbs" }, w.search ? act("Search", "search", seek) : null, showing, homing, w.prev ? act("Back", "prev", () => dock.press(w.key, "prev")) : null, plays ? act(w.playing ? "Pause" : "Play", w.playing ? "pause" : "play", toggle) : null, w.next ? act("Next", "next", () => dock.press(w.key, "next")) : null,
        act(w.anchored ? "Let go" : "Keep here", w.anchored ? "x" : "pin", () => (w.anchored ? dock.unanchor(w.key) : dock.anchor(w.key)), w.anchored)), line].filter(Boolean));
      if (w.anchored && offer?.address && !w.loaded) idle(() => loadPop(w, offer));
      dragWidget(card, { key: w.key, name: w.name, page: w.page, anchored: w.anchored }, "dock");
      return card;
    }));
    syncPict(cards);
  };
  const dock = qDock({ ask: askDock, kept: keptAnchors((() => { try { return localStorage; } catch { return null; } })()), onChange: () => { drawDock(); drawDesk(); } });
  // The desktop's three views and the widgets placed on each (window-frame-home.mjs): which view is shown and what is
  // on it, the model's home word answers. The dots at the foot of the desktop are the views; a widget's card in the
  // column places it on the view shown, and its tile on the desktop takes it off again.
  const tiles = el("div", { class: "tiles" });
  const dotBtns = Array.from({ length: HOME_VIEWS }, (_, i) => {
    const b = el("button", { class: "dot", type: "button", role: "tab", "aria-label": `${words("Home")} ${i + 1}`, title: `${words("Home")} ${i + 1}` });
    b.addEventListener("click", (e) => { e.stopPropagation(); desk.go(i + 1); });
    b.addEventListener("keydown", (e) => { const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!step) return; e.preventDefault(); const to = Math.min(HOME_VIEWS, Math.max(1, i + 1 + step)); desk.go(to); dotBtns[to - 1].focus(); });
    return b;
  });
  const dots = el("div", { class: "views", role: "tablist", "aria-label": words("Home") }, ...dotBtns);
  // The widgets a page offers (its list, kept from the last visit): each has a κ label and an address where it shows
  // alone. One placed on the desktop is a tile holding the widget itself, working as on its page. A tile stays loaded
  // once shown, so going between the views does not start it again.
  // Taking a widget by hand: its card in the column, its tile on the desktop or its row in the list is dragged, and let
  // go over the desktop (placed on the view shown, or on the view of the dot it is let go on) or over the column (held).
  const ghost = el("div", { class: "wghost", hidden: "" });
  document.body.append(ghost);
  let taking = false, wasDragged = false;
  const within = (node, x, y) => { if (!node?.isConnected) return false; const r = node.getBoundingClientRect(); return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; };
  const dropAt = (x, y, from) => {
    const d = dotBtns.findIndex((b) => within(b, x, y));
    if (d >= 0) return { view: d + 1, node: dotBtns[d] };
    // A card taken inside the column is put before the card it is let go on, or last.
    if (from === "dock" && within(column, x, y)) {
      const rows = [...held.querySelectorAll(".wcard")].filter((c) => !c.dataset.taken && c.dataset.anchored === "true");
      const under = rows.find((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
      return under ? { before: under.dataset.key, node: under } : { before: "", node: rows.at(-1) ?? held, last: true };
    }
    if (from !== "dock" && within(column, x, y)) return { held: true, node: column };
    if (from !== "tile" && within(home, x, y)) return { view: 0, node: home };
    return null;
  };
  function dragWidget(node, w, from, handle = node) {
    handle.addEventListener("click", (e) => { if (wasDragged) { e.stopPropagation(); e.preventDefault(); } }, true);
    handle.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest(".wb, input, .at, .wfound")) return;
      const x0 = e.clientX, y0 = e.clientY;
      let zone = null;
      const move = (m) => {
        if (!taking) {
          if (Math.hypot(m.clientX - x0, m.clientY - y0) < 6) return;
          taking = true; try { handle.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ }
          ghost.textContent = w.name; ghost.hidden = false; document.documentElement.dataset.taking = from; node.dataset.taken = "1";
        }
        ghost.style.transform = `translate(${Math.round(m.clientX + 14)}px, ${Math.round(m.clientY + 12)}px)`;
        const z = dropAt(m.clientX, m.clientY, from);
        if (z?.node !== zone?.node || z?.last !== zone?.last) { zone?.node.removeAttribute("data-drop"); z?.node.setAttribute("data-drop", z.last ? "after" : "1"); }
        zone = z;
      };
      const up = (u) => {
        removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
        if (!taking) return;
        taking = false; wasDragged = true; setTimeout(() => { wasDragged = false; }, 0);
        ghost.hidden = true; delete document.documentElement.dataset.taking; delete node.dataset.taken; zone?.node.removeAttribute("data-drop");
        const it = { key: w.key, name: w.name, page: w.page || "Browser" };
        if (u.type === "pointerup" && zone) { if (zone.before !== undefined) { if (w.anchored) dock.move(w.key, zone.before); } else if (zone.held) dock.hold(it); else desk.place(it, zone.view || undefined); openPick(false); }
        // A card of the column let go outside it, on nothing, is let go of.
        else if (u.type === "pointerup" && from === "dock" && w.anchored && !within(column, u.clientX, u.clientY)) dock.unanchor(w.key);
        drawDock();
      };
      addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
    });
  }
  // A widget on the desktop is moved by the grip over its top and sized by its corner; where it is, is kept with the desktop.
  const shapes = new Map(), auto = new Set();
  // Widgets the person has not placed stand in three columns, each under the one above it with no gap to scroll past.
  const settle = () => {
    if (!desk) return;
    const room = home.getBoundingClientRect(), foot = home.querySelector(".quicks").getBoundingClientRect();
    const left0 = Math.max(16, Math.round((room.width - (3 * 300 + 24)) / 2)), top0 = Math.round(foot.bottom - room.top + 20), next = [top0, top0, top0];
    desk.view().widgets.filter((w) => auto.has(w.key)).forEach((w, i) => {
      const node = tileOf.get(w.key), col = i % 3;
      if (!node) return;
      const at = [left0 + col * 312, next[col], shapes.get(w.key)?.[2] ?? 300, 0];
      shapes.set(w.key, at); layTile(node, at);
      next[col] += Math.round(node.getBoundingClientRect().height) + 12;
    });
  };
  const layTile = (node, at) => {
    const room = home.getBoundingClientRect(), w = Math.min(Math.max(220, at[2]), Math.max(220, Math.round(room.width) - 8));
    node.style.left = `${Math.max(0, Math.min(at[0], Math.round(room.width) - w))}px`;
    node.style.top = `${Math.max(0, Math.min(at[1], Math.round(room.height) - 48))}px`;
    node.style.width = `${w}px`;
    if (at[3] > 0) node.style.height = `${at[3]}px`; else if (node.dataset.kind !== "live") node.style.height = ""; else if (!node.style.height) node.style.height = "320px";
  };
  let lifted = 10;
  function handTile(node, p, grab, size) {
    const hold = (handle, sizing) => handle.addEventListener("pointerdown", (down) => {
      if (down.button !== 0 || down.target.closest(".wb")) return;
      down.preventDefault(); down.stopPropagation(); handle.setPointerCapture(down.pointerId);
      const from = [...(shapes.get(p.key) ?? [0, 0, 300, 0])], box = node.getBoundingClientRect();
      if (sizing && from[3] === 0) from[3] = Math.round(box.height);
      from[0] = Math.round(box.left - home.getBoundingClientRect().left); from[1] = Math.round(box.top - home.getBoundingClientRect().top);
      node.style.zIndex = String(lifted += 1);
      document.documentElement.dataset.taking = sizing ? "size" : "tile";
      let zone = null, at = from;
      const move = (m) => {
        const dx = Math.round(m.clientX - down.clientX), dy = Math.round(m.clientY - down.clientY);
        at = sizing ? [from[0], from[1], Math.min(900, Math.max(220, from[2] + dx)), Math.min(800, Math.max(96, from[3] + dy))] : [Math.max(0, from[0] + dx), Math.max(0, from[1] + dy), from[2], from[3]];
        shapes.set(p.key, at); layTile(node, at);
        if (sizing) return;
        const d = dotBtns.findIndex((b) => within(b, m.clientX, m.clientY));
        const z = d >= 0 ? { view: d + 1, node: dotBtns[d] } : within(column, m.clientX, m.clientY) ? { held: true, node: column } : null;
        if (z?.node !== zone?.node) { zone?.node.removeAttribute("data-drop"); z?.node.setAttribute("data-drop", "1"); }
        zone = z;
      };
      const up = (u) => {
        handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", up); handle.removeEventListener("pointercancel", up);
        delete document.documentElement.dataset.taking; zone?.node.removeAttribute("data-drop");
        const it = { key: p.key, name: p.name, page: p.page || "Browser" };
        // Let go over the column it is docked there and stays where it was on the desktop; over a dot it goes to that view.
        if (u.type === "pointerup" && zone) { shapes.set(p.key, from); layTile(node, from); if (zone.held) dock.hold(it); else desk.place(it, zone.view); return; }
        const room = home.getBoundingClientRect(), done = [Math.min(at[0], Math.max(0, Math.round(room.width) - at[2])), Math.min(at[1], Math.max(0, Math.round(room.height) - 48)), at[2], at[3]];
        auto.delete(p.key); shapes.set(p.key, done); layTile(node, done); desk.shape(p.key, done); settle();
      };
      handle.addEventListener("pointermove", move); handle.addEventListener("pointerup", up); handle.addEventListener("pointercancel", up);
    });
    hold(grab, false);
    if (size) hold(size, true);
    else hold(node, false);
  }
  let offered = [];
  try { offered = readWidgets({ hologramFrame: 1, type: "widgets", items: JSON.parse(localStorage.getItem(WIDGETS_KEPT) ?? "[]") }, { origin: location.origin }) ?? []; } catch { /* none kept */ }
  const tileOf = new Map();
  const picker2 = el("div", { class: "wpick", role: "menu", "aria-label": words("Add to Home"), hidden: "" });
  const drawPick = () => {
    if (picker2.hidden) return;
    picker2.replaceChildren(...(offered.length ? offered.map((w) => {
      const at = desk.where(w.key);
      const row = el("button", { class: "prow", type: "button", role: "menuitemcheckbox", "aria-checked": String(at > 0) }, el("span", { text: w.name }), at > 0 ? icon("check") : icon("plus"));
      row.addEventListener("click", (e) => { e.stopPropagation(); if (at > 0) desk.remove(w.key); else desk.place({ key: w.key, name: w.name, page: "Browser" }); });
      dragWidget(row, { key: w.key, name: w.name, page: "Browser" }, "list");
      return row;
    }) : [el("span", { class: "prow wait", text: "…" })]));
  };
  const openPick = (on) => {
    picker2.hidden = !on; adder.setAttribute("aria-expanded", String(on));
    if (!on) return;
    // No list yet: the page that offers the widgets is loaded out of sight, and says what it has.
    if (!offered.length) { const page = pageOf("Browser"); if (page && !page.isConnected) { page.hidden = true; card.append(page); } }
    drawPick();
  };
  function drawDesk() {
    if (!desk) return;
    const { now, widgets } = desk.view(), live = new Map(dock.known().map((w) => [w.key, w])), placed = new Map(desk.state().places.map((p) => [p.key, p]));
    dotBtns.forEach((b, i) => { b.setAttribute("aria-selected", String(i + 1 === now)); b.tabIndex = i + 1 === now ? 0 : -1; });
    for (const [key, node] of tileOf) if (!placed.has(key)) { node.remove(); tileOf.delete(key); }
    const turned = tiles.dataset.view !== String(now);
    tiles.dataset.view = String(now);
    // Which desktop is shown is the model's number; the styles show that desktop's group of icons, and none on the first.
    home.dataset.view = String(now); home.parentElement?.setAttribute("data-view", String(now));
    for (const node of tileOf.values()) node.hidden = true;
    for (const p of widgets) {
      const offer = offered.find((o) => o.key === p.key), w = live.get(p.key) ?? { ...p, title: "", by: "", art: "", playing: false, next: false, loaded: false };
      let node = tileOf.get(p.key);
      const kind = offer?.address ? "live" : "card";
      if (node && node.dataset.kind !== kind) { node.remove(); node = null; }
      if (!node) {
        const off = el("button", { class: "wb", type: "button", "aria-label": words("Remove from Home"), title: words("Remove from Home") }, icon("x"));
        off.addEventListener("click", (e) => { e.stopPropagation(); desk.remove(p.key); });
        // No bar of its own: the widget names itself. A slim grip shows over its top on hover, to move it; a corner sizes it.
        const grab = el("div", { class: "wgrab", title: p.name }, el("span", { class: "bar" }), off);
        const size = el("span", { class: "wsize", "aria-hidden": "true" });
        if (kind === "live") {
          const look = document.documentElement.dataset.theme === "light" ? "light" : "dark";
          const frame = el("iframe", { class: "wframe", title: p.name, src: `${offer.address}&theme=${look}&ground=${hex(TONE.card).slice(1)}` });
          node = el("div", { class: "wtile", "data-kind": kind }, frame, grab, size);
          // Loaded, it is asked to say what it has again, so a notice sent before anything listened is not lost.
          frame.addEventListener("load", () => frame.contentWindow?.postMessage({ hologramFrame: 1, type: "widgets" }, location.origin));
          // As tall as the widget says it is (its notice's `tall`), unless the person sized it; until it says, a plain height.
          node.fit = (tall) => {
            const at = shapes.get(p.key);
            if (!at || at[3] !== 0) return;
            const to = `${Math.min(800, Math.max(96, tall || 320))}px`;
            if (node.style.height !== to) { node.style.height = to; settle(); }
          };
        } else node = el("div", { class: "wcard tile", "data-kind": kind });
        handTile(node, p, grab, kind === "live" ? size : null);
        tileOf.set(p.key, node);
      }
      if (kind === "card") {
        const sign = [w.title, w.by, w.playing, w.art?.length, w.next].join("|");
        if (node.dataset.sign !== sign) {
          node.dataset.sign = sign; node.dataset.playing = String(w.playing);
          const art = w.art ? el("img", { class: "art", src: w.art, alt: "", draggable: "false" }) : el("span", { class: "art" }, icon("note"));
          const open = () => { const k = pageKind(w.page); if (k) openKind(k); };
          const go = el("button", { class: "go", type: "button", title: w.name }, art, el("span", { class: "tt" }, el("b", { text: w.title || w.name }), el("span", { text: w.title ? w.by || w.name : words(w.playing ? "Pause" : "Play") })));
          go.addEventListener("click", (e) => { e.stopPropagation(); open(); });
          const act = (word, iconName, press) => { const b = el("button", { class: "wb", type: "button", "aria-label": words(word), title: words(word) }, icon(iconName)); b.addEventListener("click", (e) => { e.stopPropagation(); press(); }); return b; };
          node.dataset.drawn = "1"; node.replaceChildren(go, el("span", { class: "wbs" }, act(w.playing ? "Pause" : "Play", w.playing ? "pause" : "play", () => { if (!dock.press(w.key, w.playing ? "pause" : "play")) open(); }),
            w.next ? act("Next", "next", () => dock.press(w.key, "next")) : null, act("Remove from Home", "x", () => desk.remove(p.key))));
        }
      }
      node.hidden = false;
      node.classList.toggle("in", turned);
      // Where it sits: where the person put it, or the next free place in rows of three under the round buttons.
      const room = home.getBoundingClientRect(), foot = home.querySelector(".quicks").getBoundingClientRect();
      const i = widgets.indexOf(p), wide = kind === "live" ? 300 : 264, left0 = Math.max(16, Math.round((room.width - (3 * 300 + 24)) / 2));
      if (!p.at && !shapes.has(p.key)) auto.add(p.key);
      const at = p.at ?? shapes.get(p.key) ?? [left0 + (i % 3) * 312, Math.round(foot.bottom - room.top + 20) + Math.floor(i / 3) * 372, wide, 0];
      shapes.set(p.key, at);
      layTile(node, at);
      node.fit?.(live.get(p.key)?.tall);
      if (node.parentNode !== tiles) tiles.append(node);
    }
    tiles.dataset.some = String(widgets.length > 0);
    settle();
    drawPick();
  }
  let desk = null;
  desk = qHome({ ask: askHome, kept: keptHome({ local: (() => { try { return localStorage; } catch { return null; } })(), open: openMemory }), onChange: () => { drawDesk(); drawDock(); } });
  addEventListener("message", (event) => {
    if (event.origin !== location.origin || event.data?.hologramFrame !== 1) return;
    if (event.data.type === "widgets") {
      // A widget shown alone lists only itself: the list is a whole page's to give.
      if ([...tiles.querySelectorAll("iframe"), ...pop.querySelectorAll("iframe")].some((f) => f.contentWindow === event.source)) return;
      const list = readWidgets(event.data, { origin: location.origin });
      if (list?.length) { offered = list; try { localStorage.setItem(WIDGETS_KEPT, JSON.stringify(list)); } catch { /* this visit only */ } drawDesk(); }
      return;
    }
    if (event.data.type !== "widget") return;
    const n = readNotice(event.data, { origin: location.origin });
    if (!n) return;
    // Only a page held in a tab is heard, itself or a frame inside it.
    let page = "";
    for (const [name, f] of pages) { let w = event.source; for (let up = 0; up < 4 && w && w !== window; up += 1) { if (w === f.contentWindow) { page = name; break; } w = w.parent; } if (page) break; }
    // A widget shown alone in a tile of the desktop is heard too: its page is the desktop.
    if (!page) for (const f of [...tiles.querySelectorAll("iframe"), ...pop.querySelectorAll("iframe")]) { let w = event.source; for (let up = 0; up < 4 && f && w && w !== window; up += 1) { if (w === f.contentWindow) { page = pop.contains(f) ? "Dock" : "Home"; break; } w = w.parent; } if (page) break; }
    if (!page) return;
    const source = event.source;
    dock.notice(n, { page, from: source, to: (message) => source.postMessage(message, location.origin) });
  });
  const column = el("div", { id: "col" }, el("nav", { "aria-label": "Chats, projects and machines", role: "tree" }, ...entries, ...tree), menu, held, el("div", { id: "acct" }, acct, newPill), drawerSearch);

  // The desktop, drawn over the chat page while no chat is open: the time, the day, a greeting, and round buttons for
  // the views a person goes to most. Q's own box sits between them, in its page; nothing here covers it or takes a
  // press meant for it. The words are the model's; the time and day are the device's, in its own language.
  const clock = el("b", { class: "clock" }), day = el("span", { class: "day" }), greet = el("h1", { class: "greet" });
  // The ring is the day: it starts at the top at midnight and is whole at the next. Pressed, the dial says the share
  // of the day gone in place of the time; pressed again, the time. Which it says is kept on this device.
  const shape = (name, attrs) => { const n = document.createElementNS(SVG, name); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  const DAY = 1440, DIAL_KEPT = "holo.home.dial";
  const arc = shape("circle", { class: "arc", cx: "84", cy: "84", r: "82", pathLength: String(DAY), transform: "rotate(-90 84 84)" });
  const ring = shape("svg", { class: "ring", viewBox: "0 0 168 168", "aria-hidden": "true" });
  ring.append(shape("circle", { class: "track", cx: "84", cy: "84", r: "82" }), arc);
  const dial = el("button", { class: "dial", type: "button" }, ring, clock, day);
  let share = false;
  try { share = localStorage.getItem(DIAL_KEPT) === "share"; } catch { /* no store: the time */ }
  const face = () => {
    const now = new Date(), h = now.getHours(), gone = h * 60 + now.getMinutes();
    const time = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }), date = now.toLocaleDateString([], { month: "short", day: "numeric" });
    const part = `${Math.floor(gone * 100 / DAY)}%`, of = words("of the day");
    clock.textContent = share ? part : time;
    day.textContent = share ? of : date;
    arc.setAttribute("stroke-dasharray", `${gone} ${DAY}`);
    dial.title = share ? `${time}, ${date}` : `${part} ${of}`;
    dial.setAttribute("aria-label", share ? `${part} ${of}` : `${time}, ${date}`);
    dial.setAttribute("aria-pressed", String(share));
    greet.textContent = `${words(h < 5 || h >= 18 ? "Good evening" : h < 12 ? "Good morning" : "Good afternoon")}${person ? `, ${person}` : ""}.`;
    return now;
  };
  faceNow = face;
  const tick = () => { const now = face(); setTimeout(tick, 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 20); };
  tick();
  dial.addEventListener("click", (e) => { e.stopPropagation(); share = !share; try { localStorage.setItem(DIAL_KEPT, share ? "share" : "time"); } catch { /* this visit only */ } face(); });
  const quick = (label, press) => { const b = el("button", { class: "quick", type: "button", "aria-label": label, title: label }, icon(ICON_OF[label])); b.addEventListener("click", (e) => { e.stopPropagation(); press(); }); return b; };
  const home = el("div", { id: "home", hidden: "" },
    el("div", { class: "top" }, dial, greet),
    el("div", { class: "quicks" }), tiles, dots, el("div", { id: "deskicons" }));
  // The desktop's icons are the model's (ui/app/src/HomeDeskSurface.lex.tex), drawn by the one renderer.
  renderSurface(home.querySelector("#deskicons"), SURFACES.HomeDeskSurface, { onAction: (line) => carryOut(line) });
  for (const e of SURFACES.HomeDeskSurface) { const n = home.querySelector(`#${e.id}`); if (n && e.action) marked(n, e.text); }
  // Q's orb, on the desktop only: pressed, it puts the caret in Q's box. The person can drag it anywhere on the
  // desktop, and hide it with the small button that shows on it; hidden, a round button beside the others brings it
  // back. Where it is, and whether it is hidden, are kept on this device.
  const orb = el("button", { id: "orb", type: "button", "aria-label": words("Talk to Q"), title: words("Talk to Q"), }, el("img", { src: "./q/orb-512.webp", alt: "", draggable: "false" }), el("canvas", {}));
  let living = null;
  const liven = () => { try { const o = liveOrb(orb.querySelector("canvas")); const still = orb.querySelector("img"); o.onLevel = () => { still.style.opacity = "0"; }; if (o.mode === "webgl") setTimeout(() => { still.style.opacity = "0"; }, 400); return o; } catch { return {}; } };
  const ORB_KEPT = "holo.q.orb";
  let orbAt = null, orbGone = false, dragged = false;
  try { const k = JSON.parse(localStorage.getItem(ORB_KEPT) ?? "null"); if (k && typeof k === "object") { orbGone = k.hidden === true; if (Number.isFinite(k.x) && Number.isFinite(k.y)) orbAt = { x: Math.min(1, Math.max(0, k.x)), y: Math.min(1, Math.max(0, k.y)) }; } } catch { /* no store: the corner, shown */ }
  const keepOrb = () => { try { localStorage.setItem(ORB_KEPT, JSON.stringify({ ...(orbAt ?? {}), hidden: orbGone })); } catch { /* this visit only */ } };
  const orbHide = el("button", { class: "orbx", type: "button", "aria-label": words("Hide Q"), title: words("Hide Q") }, icon("x"));
  const orbBox = el("div", { id: "orbbox", hidden: "" }, orb, orbHide);
  const orbBack = quick(words("Show Q"), () => { orbGone = false; keepOrb(); draw(); });
  orbBack.replaceChildren(el("img", { src: "./q/orb-192.webp", alt: "", draggable: "false" }));
  orbBack.classList.add("qback");
  home.querySelector(".quicks").append(orbBack);
  // The round button that adds a widget to the view shown: it lists what the page offers.
  const adder = quick(words("Add to Home"), () => openPick(picker2.hidden));
  adder.setAttribute("aria-haspopup", "menu"); adder.setAttribute("aria-expanded", "false");
  const adding2 = el("span", { class: "adder" }, adder, picker2);
  home.querySelector(".quicks").insertBefore(adding2, orbBack);
  addEventListener("pointerdown", (e) => { if (!picker2.hidden && !adding2.contains(e.target)) openPick(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !picker2.hidden) openPick(false); });
  drawDesk();
  // Where the orb sits: its centre as a share of the room it may move in, so it keeps its place when the window changes.
  const placeOrb = () => {
    if (!orbAt) { orbBox.style.left = orbBox.style.top = ""; return; }
    const room = main.getBoundingClientRect(), size = orbBox.offsetWidth || 60, pad = 8;
    orbBox.style.left = `${Math.round(pad + orbAt.x * Math.max(0, room.width - size - 2 * pad))}px`;
    orbBox.style.top = `${Math.round(pad + orbAt.y * Math.max(0, room.height - size - 2 * pad))}px`;
  };
  orb.addEventListener("pointerdown", (down) => {
    if (down.button !== 0) return;
    const room = main.getBoundingClientRect(), box = orbBox.getBoundingClientRect(), size = box.width, pad = 8;
    const dx = down.clientX - box.left, dy = down.clientY - box.top;
    dragged = false;
    const move = (e) => {
      if (!dragged && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 5) return;
      dragged = true; orbBox.dataset.moving = "1";
      const w = Math.max(1, room.width - size - 2 * pad), h = Math.max(1, room.height - size - 2 * pad);
      orbAt = { x: Math.min(1, Math.max(0, (e.clientX - dx - room.left - pad) / w)), y: Math.min(1, Math.max(0, (e.clientY - dy - room.top - pad) / h)) };
      placeOrb();
    };
    const up = () => { orb.removeEventListener("pointermove", move); orb.removeEventListener("pointerup", up); orb.removeEventListener("pointercancel", up); delete orbBox.dataset.moving; if (dragged) keepOrb(); };
    try { orb.setPointerCapture(down.pointerId); } catch { /* no capture: moves over the orb still count */ }
    orb.addEventListener("pointermove", move); orb.addEventListener("pointerup", up); orb.addEventListener("pointercancel", up);
  });
  orb.addEventListener("click", (e) => { e.stopPropagation(); if (dragged) { dragged = false; return; } q?.focus(); q?.contentWindow?.postMessage({ hologramFrame: 1, type: "talk" }, location.origin); if (q && !begun) { begun = true; if (view) draw(); } });
  orbHide.addEventListener("click", (e) => { e.stopPropagation(); orbGone = true; keepOrb(); draw(); });
  // The orb attends: its light leans toward the pointer wherever that is on the desktop, and it wakes as the pointer
  // comes near, the living one by its own listening state. One frame at most per pointer move.
  let orbSees = 0, near = false;
  addEventListener("pointermove", (e) => {
    if (orbBox.hidden || orbSees) return;
    orbSees = requestAnimationFrame(() => {
      orbSees = 0;
      const r = orbBox.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), far = Math.hypot(dx, dy) || 1, pull = Math.min(1, far / 320);
      orbBox.style.setProperty("--lx", (dx / far * pull).toFixed(3)); orbBox.style.setProperty("--ly", (dy / far * pull).toFixed(3));
      const now = far < 140;
      if (now !== near) { near = now; orbBox.dataset.near = String(now); living?.signal?.({ mode: now ? "listening" : "idle", level: now ? 0.35 : -1 }); }
    });
  }, { passive: true });
  const talk = el("div", { id: "conv" }, q, home);
  // What Home shows at the window's size, and where Q's card sits, is its model's (QFit.lex.tex, the fit word): the
  // card's middle, the dial's size (0 is none), whether the greeting and the round buttons show. The card is told its
  // middle (agents-panel.css reads --card-middle), and the rows here are set around it: the greeting ends 127 above
  // the middle and the card ends 69 under it. Until the model answers the style sheet's own golden section stands.
  let fitAsked = "", middleNow = 0;
  const cardDoc = () => { try { return q?.contentDocument?.getElementById("chat")?.contentDocument ?? null; } catch { return null; } };
  // The panel says where its box is when its window is sized; moving the box is told to it the same way, so the two
  // pickers over the box follow it.
  const tellMiddle = () => { const d = cardDoc(); if (!middleNow || !d?.documentElement) return; d.documentElement.style.setProperty("--card-middle", `${middleNow}px`); try { d.defaultView.dispatchEvent(new d.defaultView.Event("resize")); } catch { /* no window yet */ } };
  const fitTo = (high, wide) => {
    const line = `${high} ${wide}`;
    if (line === fitAsked) return;
    fitAsked = line;
    Promise.resolve().then(() => askFit(line)).then((answer) => {
      const n = String(answer).trim().split(/\s+/).map(Number);
      if (fitAsked !== line || n.length !== 4 || n.some((x) => !Number.isInteger(x))) return;
      middleNow = n[0];
      // The dial's size and the greeting's line are the model's pair: drawn at those sizes, and what stands with them
      // (the dial's own words, the button under the box) is sized from the dial, so the whole keeps one proportion.
      Object.assign(home.dataset, { dial: String(n[1]), greet: String(n[2]), buttons: String(n[3]) });
      home.style.setProperty("--dial", String(n[1] || 144)); home.style.setProperty("--greet", String(n[2] || 55));
      home.style.gridTemplateRows = `${Math.max(0, n[0] - 127)}px 196px 1fr`;
      tellMiddle();
    }).catch(() => {
      // The model was not ready (its worker still opening): the same size is asked again shortly, not left unanswered.
      if (fitAsked === line) { fitAsked = ""; setTimeout(() => fitTo(high, wide), 400); }
    });
  };
  q?.addEventListener("load", () => { tellMiddle(); try { q.contentDocument?.getElementById("chat")?.addEventListener("load", tellMiddle); } catch { /* not ours to read */ } });
  // The desktop sits on whole pixels: a line drawn across half of one is a soft line.
  const snap = () => {
    const r = talk.getBoundingClientRect();
    if (!r.width) return;
    const dx = Math.ceil(r.left) - r.left, w = Math.floor(r.width - dx);
    home.style.left = `${dx}px`; home.style.width = `${w - (w % 2)}px`; home.style.height = `${Math.floor(r.height)}px`;
    fitTo(Math.floor(r.height), Math.floor(r.width));
  };
  if (typeof ResizeObserver === "function") new ResizeObserver(snap).observe(talk);
  // What is open beside the chat sits in a card of its own: a ground of its own, a line and round corners, a small
  // space all around it, so a page held there reads as a screen set into the window.
  const card = el("div", { id: "card" });
  const side = el("div", { id: "side" }, card);
  const main = el("div", { id: "main" }, talk, side, orbBox);
  if (typeof ResizeObserver === "function") new ResizeObserver(placeOrb).observe(main);
  const app = el("div", { id: "app" }, strip, column, main);
  // On a phone the tab bar carries New chat, Projects, Browser, Machines and More; the list marks its own rows of them
  // so the phone's sheet hides them there. The list's large title (iOS) is its tab's word.
  entries.forEach((b, i) => { b.dataset.entry = ENTRIES[i]; });
  column.querySelector("nav").dataset.large = words("Hologram");
  column.addEventListener("scroll", (e) => { root.toggleAttribute("data-scrolled", (e.target.scrollTop ?? 0) > 36); }, true);
  // The top line: Hologram's mark and name, then the menus. Which menu is open is the view's (one overlay at a time);
  // each entry is a word of the model and sends one of its events, so a menu does nothing the frame cannot do.
  const MENUS = [words("File"), words("Edit"), words("View"), words("Help")];
  const picker = themePanel({ el, icon, words, modes: [["immersive", "Immersive", "image"], ["dark", "Dark", "moon"], ["light", "Light", "sun"]], onMode: (name) => send(ON.theme, THEME[name]), held: wallHeld });
  const barMenu = el("div", { class: "menu", id: "barmenu", role: "menu", hidden: "" });
  const menuBtns = MENUS.map((t, i) => {
    const b = el("button", { class: "mb", type: "button", "aria-haspopup": "menu", "aria-expanded": "false" }, t);
    b.addEventListener("click", (e) => { e.stopPropagation(); send(ON.menu, i + 1); });
    b.addEventListener("pointerenter", () => { if (view && view.overlay > OVER.add && view.overlay < OVER.settings && view.overlay !== OVER.add + i + 1) send(ON.menu, i + 1); });
    return b;
  });
  // At the right of the top line: the theme (a fifth menu, the model's, which stays open while themes are tried) and
  // full screen, which is the window's own and asked of the browser.
  const themeBtn = el("button", { class: "ib", id: "themebtn", type: "button", "aria-label": words("Theme"), title: words("Theme"), "aria-haspopup": "menu", "aria-expanded": "false" }, icon("sun"));
  themeBtn.addEventListener("click", (e) => { e.stopPropagation(); send(ON.menu, MENUS.length + 1); });
  const fullBtn = el("button", { class: "ib", id: "fullbtn", type: "button", "aria-label": words("Full screen"), title: words("Full screen"), "aria-pressed": "false" }, icon("full"));
  fullBtn.addEventListener("click", (e) => { e.stopPropagation(); (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.(() => {}); });
  document.addEventListener("fullscreenchange", () => fullBtn.setAttribute("aria-pressed", String(Boolean(document.fullscreenElement))));
  const bar = el("div", { id: "bar", role: "menubar" }, el("span", { id: "mark", role: "img", "aria-label": words("Hologram") }), el("span", { id: "brand", text: words("Hologram") }), ...menuBtns, el("span", { class: "sp" }), themeBtn, fullBtn);
  menuBtns.push(themeBtn);
  // A new chat puts the person in the chat's box: the sign that it is new when nothing else on screen changes.
  const newChat = () => { wanted = 0; begun = false; send(ON.newChat); tell(""); q?.contentWindow?.postMessage({ hologramFrame: 1, type: "ask", text: "" }, location.origin); q?.focus(); };
  // Home is the view with no chat open and nothing beside it: the person's desktop. It is a state the model already
  // has (its welcome), reached by its own events.
  const goHome = () => { wanted = 0; begun = false; send(ON.home); tell(""); };
  const keys = qKeys({ ask: askKeys, apple });
  // A menu row says its keys, as this system writes them.
  const KEYS_OF = { "New chat": COMMAND.newChat, "Add a tab": COMMAND.addTab, "Close tab": COMMAND.closeTab, "Settings": COMMAND.settings, "Search": COMMAND.search, "Show or hide the panel": COMMAND.panel, "Keys and models": COMMAND.settings };
  const keysSaid = (label) => { const t = KEYS_OF[label] ? keys.label(KEYS_OF[label]) : ""; return t ? [el("span", { class: "kbd", text: t })] : []; };
  // The keys' sheet: every command the table lists, by name, with its keys as this system writes them. A small hint
  // at the foot of Home says the keys that open it; a press on the hint opens it too. It is not one of the model's
  // overlays: it only shows the table, and closes on Escape, on the same keys, or on a press outside it.
  const caps = (text) => (apple ? [...text] : text.split("+")).filter(Boolean).map((t) => el("kbd", { text: t }));
  const KEY_ROWS = [[COMMAND.search, "Search"], [COMMAND.qBox, "Ask Q"], [COMMAND.newChat, "New chat"], [COMMAND.home, "Home"], null, [COMMAND.addTab, "Add a tab"], [COMMAND.closeTab, "Close tab"], [COMMAND.tab, "Go to a tab"], [COMMAND.nextTab, "Next tab"], [COMMAND.prevTab, "Previous tab"], [COMMAND.back, "Back"], [COMMAND.forward, "Forward"], null, [COMMAND.column, "Show or hide the column"], [COMMAND.panel, "Show or hide the panel"], [COMMAND.settings, "Settings"], [COMMAND.keys, "Keyboard shortcuts"]];
  const keySheet = el("div", { id: "keys", role: "dialog", "aria-label": words("Keyboard shortcuts") });
  const keyVeil = el("div", { class: "veil", hidden: "" }, keySheet);
  const showKeys = (open = keyVeil.hidden) => {
    if (!open) { keyVeil.hidden = true; return; }
    keySheet.replaceChildren(el("h2", { text: words("Keyboard shortcuts") }), ...KEY_ROWS.map((r) => {
      if (!r) return el("hr", {});
      const t = keys.label(r[0], r[0] === COMMAND.tab ? 1 : 0);
      return t ? el("div", { class: "k" }, el("span", { text: words(r[1]) }), el("span", { class: "caps" }, ...caps(t), ...(r[0] === COMMAND.tab ? [el("span", { text: "\u2013" }), el("kbd", { text: "9" })] : []))) : null;
    }).filter(Boolean));
    keyVeil.hidden = false;
  };
  keyVeil.addEventListener("click", (e) => { if (e.target === keyVeil) showKeys(false); });
  const keysHint = el("button", { class: "keyshint", type: "button", hidden: "", "aria-label": words("Keyboard shortcuts"), title: words("Keyboard shortcuts") });
  keysHint.addEventListener("click", (e) => { e.stopPropagation(); showKeys(); });
  home.append(keysHint);
  keys.settled().then(() => { const t = keys.label(COMMAND.keys); if (!t) return; keysHint.replaceChildren(...caps(t), el("span", { text: words("Keyboard shortcuts") })); keysHint.hidden = false; });
  const menuItems = (n, v) => [
    [["New chat", newChat], ...(q ? [["New agent", newAgent], ["Editor", openEditor]] : []), ["Add a tab", () => send(ON.add)], ...(v.tab ? [["Close tab", () => send(ON.closeTab, v.tab)]] : []), null, ["Settings", () => send(ON.settings)]],
    [["Search", () => send(ON.palette)]],
    [["Full column", () => send(ON.column, 1)], ["Icons only", () => send(ON.column, 2)], ["Hide the column", () => send(ON.column, 3)], null, ["Show or hide the panel", () => send(ON.panel)], null, ...v.kinds.map((k, i) => [say(k), () => send(ON.addTab, i + 1), undefined, i + 1]).filter(([, , , k]) => offeredKind(k)).map(([t, press]) => [t, press]),
      ...(v.host === HOST.app ? [null, ["Alpine", () => tellLinux({ type: "linux.image", image: "alpine" }), linuxImage === "alpine"], ["Ubuntu", () => tellLinux({ type: "linux.image", image: "ubuntu" }), linuxImage === "ubuntu"], ["Sleep", () => tellLinux({ type: "linux.sleep" })], ["Connect an agent to Linux", () => tellLinux({ type: "linux.agent" })]] : [])],
    [["Keys and models", () => openKeys()], ...(v.host === HOST.browser ? [["Get Hologram", () => { send(ON.close); open(GET_APP, "_blank", "noopener"); }]] : [])],
    [["Immersive", () => send(ON.theme, THEME.immersive), v.theme === THEME.immersive], ["Dark", () => send(ON.theme, THEME.dark), v.theme === THEME.dark], ["Light", () => send(ON.theme, THEME.light), v.theme === THEME.light]],
  ][n - 1];

  const sections = SECTIONS.map((t, i) => row(t, ICON_OF[t] ?? "gear", () => send(ON.section, i + 1)));
  const sectionOrder = [sections[0], sections[1], ...SET_MORE.flatMap((m, i) => [...(m.starts ? [el("hr")] : []), sections[5 + i]]), sections[2], sections[3], sections[4], el("hr"), sections[SECTIONS.length - 1]];
  // The switches of Settings are their model's (QSet.lex.tex, the set word): a press is asked of it and its answer stands,
  // kept on this device. Each is told to Q's page and to every page held, by name, for its owner to act on; the frame
  // itself acts on one, less motion, which stops its transitions and animations.
  const SWITCH_OF = { "Reduce motion": "reduceMotion", "Ask before Q writes to your project": "askBeforeQWrites", "Ask before every command in a machine": "askBeforeEveryCommand", "Let agents read the Linux screen": "agentsReadLinuxScreen", "Size from this device": "sizeFromDevice", "Device biometrics": "deviceBiometrics" };
  const tellSet = (to) => { const note = { hologramFrame: 1, type: "settings", on: sets.view() }; for (const f of to ? [to] : [q, ...pages.values()]) f?.contentWindow?.postMessage(note, location.origin); };
  const sets = qSet({ ask: askSet, native: nativeSet, store: (() => { try { return localStorage; } catch { return null; } })(), onChange: () => {
    if (sets.on("reduceMotion")) document.documentElement.dataset.motion = "less"; else delete document.documentElement.dataset.motion;
    tellSet(); if (view) draw();
  } });
  const closeSet = btn(words("Close settings"), "x", ON.close);
  const pane = el("section", {});
  const set = el("div", { id: "set", role: "dialog", "aria-modal": "true", "aria-labelledby": "set-t" }, el("header", {}, el("span", { id: "set-t", text: words("Settings") }), el("span", { class: "sp" }), closeSet), el("aside", {}, ...sectionOrder), pane);
  const veil = el("div", { id: "veil", hidden: "" }, set);
  veil.addEventListener("click", (e) => { if (e.target === veil) send(ON.close); });
  // The palette: the frame's commands in one list. Choosing one closes the palette, then sends that command's event.
  const COMMANDS = [["New chat", ON.newChat, 0], ["Settings", ON.settings, 0], ["Show or hide the column", ON.column, 0], ["Show or hide the panel", ON.panel, 0], ...Object.entries(KIND).map(([, k]) => [null, ON.addTab, k]), ["Immersive", ON.theme, THEME.immersive], ["Dark", ON.theme, THEME.dark], ["Light", ON.theme, THEME.light]];
  // A kind of tab is offered only where pressing it shows something: a page held here, a view the chat page draws, a
  // view that runs only in the app (which says so), or the editor. What is not built is not on any list.
  const offeredKind = (k) => { const name = say(view.kinds[k - 1]); return Boolean(pages_[name] || REAL[name] || APP_ONLY[name] || name === words("Editor")); };
  const commands = () => [...COMMANDS.filter(([, kind, a]) => kind !== ON.addTab || offeredKind(a)).map(([t, kind, a]) => [t ?? say(view.kinds[a - 1]), kind, a]), [LISTEN.say, LISTEN.kind, LISTEN.a]];
  const find = el("input", { id: "find", type: "text", placeholder: words("Search"), "aria-label": words("Search") });
  const found = el("div", { id: "found", role: "listbox" });
  const choose = (kind, a) => { send(ON.close); send(kind, a); };
  // The search box is Q with no language model (window-frame-q.mjs): the words find the frame's own commands and the
  // facts the page in view handed over. A fact is that page's text and is only ever set as text. When the words find
  // nothing, every command is offered under them, and the one chosen is kept as a rule for those words. The rules are
  // their model's (QRules, the rules word): this page hands it the table and keeps the table it answers. Words that
  // are not a command at all go to Q's chat, the one place a language model answers.
  const match = qMatch({ ask: askMatch, commands: () => commands().map(([t, kind, a]) => ({ say: t, kind, a })), facts: () => facts, canon: (text) => means.canon(text) });
  const keptIn = (name) => keptTable((() => { try { return localStorage; } catch { return null; } })(), name);
  // That one word means another (QMeans.lex.tex): kept only at the person's own yes, and read before every match and rule.
  // Where the host gives a store, Q's memory is one object in it under one address (window-frame-memory.mjs), read
  // before the first ask. Tables kept by this page before then are carried into it once; with no store, or one that
  // does not open, the tables are kept by this page as before.
  const localRules = keptIn(), localMeans = keptIn("holo.q.means.1");
  const memory = openMemory ? qMemory({ open: openMemory }) : null;
  let inStore = false;
  const stored = memory ? memory.ready.then((found) => { inStore = true; if (!found) memory.keep({ rules: localRules.table, means: localMeans.table }); return found ? memory.state() : { rules: localRules.table, means: localMeans.table }; }, () => ({ rules: localRules.table, means: localMeans.table })) : null;
  const keptBy = (local, part) => (memory ? { from: stored.then((tables) => tables[part]), fresh: () => (inStore ? memory.renewed().then((now) => now[part]) : null), keep: (table) => (inStore ? memory.commit({ [part]: table }) : local.keep(table)) } : local);
  const means = qMeans({ ask: askMeans, ...keptBy(localMeans, "means") });
  const rules = qRules({ ask: askRules, ...keptBy(localRules, "rules"), canon: means.canon });
  // A pick that teaches keeps the phrase as a rule. Where the phrase and the command's own words differ by exactly one
  // word, the person is then asked once whether that word means the other from now on: the first row goes on with the
  // phrase alone, the second keeps the meaning, and lets the rule go since the meaning covers it.
  const askMeaning = (m, typed, o) => {
    listing += 1;
    const only = row(`Just “${typed.trim().slice(0, 40)}”`, ICON_OF[o.say] ?? "chev", () => choose(o.kind, o.a));
    const both = row(`“${m.x}” always means “${m.y}”`, "chev", () => { rules.undo(typed).then(() => means.learn(m.x, m.y)).then((kept) => (kept ? 0 : rules.learn(typed, o))).catch(() => {}); choose(o.kind, o.a); });
    both.dataset.means = `${m.x} ${m.y}`; only.dataset.means = "";
    found.replaceChildren(only, both);
  };
  const doRow = (o, typed, teaches) => { const r = row(o.say, ICON_OF[o.say] ?? "chev", () => { if (teaches) rules.learn(typed, o).catch(() => {}); const m = teaches && o.kind !== LISTEN.kind ? means.offer(typed, o) : null; if (m) askMeaning(m, typed, o); else choose(o.kind, o.a); }); if (o.from === "all" && typed) r.classList.add("other"); if (o.from === "rule") r.dataset.from = "rule"; return r; };
  // What the person says to Q is heard here first (agents.mjs asks before it sends the words to the agent): words
  // that are plainly one of the frame's commands are done at once, with no language model, and Q says the command's
  // own words back; words that plainly ask for the page in view are answered with its own lines, as text; anything
  // else is passed on to Q's chat as before.
  const ears = qHear({ match, rules, facts: () => facts });
  // Listening for Q's name (QWake.lex.tex): off until the person turns it on, by the command among the others; kept
  // on this device. While it is on, Q's page asks here whether each thing heard is for Q before anything is shown,
  // sent or kept. The microphone itself still opens only at the person's own press (the voice word's rule).
  const WAKE_KEY = "holo.q.wake";
  const wakes = qWake({ ask: askWake });
  let waking = false;
  try { waking = localStorage.getItem(WAKE_KEY) === "1"; } catch { /* no store: off */ }
  function tellWake(press) { q?.contentWindow?.postMessage({ hologramFrame: 1, type: "wake", on: waking, press: press === true }, location.origin); }
  function setWake(on) { waking = on === true; try { if (waking) localStorage.setItem(WAKE_KEY, "1"); else localStorage.removeItem(WAKE_KEY); } catch { /* not kept */ } tellWake(true); }
  addEventListener("message", (event) => {
    if (!q || event.source !== q.contentWindow || event.origin !== location.origin || event.data?.hologramFrame !== 1 || event.data.type !== "wake" || typeof event.data.text !== "string") return;
    const id = event.data.id;
    (waking ? wakes.heard(event.data.text.slice(0, 2000), event.data.attending === true) : Promise.resolve({ verdict: "yes", words: event.data.text })).then((got) => {
      q.contentWindow?.postMessage({ hologramFrame: 1, type: "wake", id, verdict: got.verdict, words: got.words }, location.origin);
    });
  });
  addEventListener("message", (event) => {
    if (!q || event.source !== q.contentWindow || event.origin !== location.origin || event.data?.hologramFrame !== 1 || event.data.type !== "heard" || typeof event.data.text !== "string") return;
    const id = event.data.id;
    ears.hear(event.data.text.slice(0, 400)).catch(() => null).then((c) => {
      if (c?.what === "do") send(c.kind, c.a);
      q.contentWindow?.postMessage({ hologramFrame: 1, type: "heard", id, say: c ? c.say : "" }, location.origin);
    });
  });
  let listing = 0, listed = Promise.resolve();
  const list = () => (listed = (async () => {
    const typed = find.value.trim(), turn = (listing += 1);
    find.placeholder = scope || words("Search");
    if (scope && !typed) {
            const rows = scope === words("Apps")
        ? [...(messengerAt(location.origin) ? [row(words("Messenger"), "chat", () => { send(ON.close); showMessenger(true); })] : []), ...Object.values(KIND).filter(offeredKind).map((k) => row(say(view.kinds[k - 1]), ICON_OF[say(view.kinds[k - 1])] ?? "app", () => choose(ON.addTab, k))),
          ...offered.map((w) => row(w.name, "app", () => { send(ON.close); goHome(); if (!(desk.where(w.key) > 0)) desk.place({ key: w.key, name: w.name, page: "Browser" }); }))]
        : [row(words("New chat"), "plus", () => { send(ON.close); newChat(); }), ...chats.map((p, i) => row(p.name, "folder", () => { send(ON.close); wanted = i + 1; send(ON.chat, i + 1); tell(p.id); }))];
      found.replaceChildren(...rows);
      return;
    }
    const ruled = typed ? await rules.find(typed).catch(() => 0) : 0;
    if (turn !== listing) return;
    const got = await match.answer(typed, ruled).catch(() => []);
    if (turn !== listing) return;
    const all = typed && got.length === 0 ? await match.answer("") : [];
    const does = got.filter((o) => o.what === "do");
    // Enter takes the first row. A command is first only when the words plainly are that command (a rule of the
    // person's, or every word that is not a small one names it), the same test as for words said aloud. A command
    // that some word of a sentence happens to name is still offered, under the row that puts the words to Q.
    const sure = typed && does.length ? await ears.plainly(typed).catch(() => null) : null;
    if (turn !== listing) return;
    const first = !typed || (sure && does[0].say === sure.say);
    const askRow = () => row(words("Ask Q"), "chat", () => { send(ON.close); if (aloneNow()) send(ON.assist, 1); askQ(typed); }, [el("span", { class: "said", text: typed })]);
    const rows = [];
    // The one address bar: what is typed may be gone to in the Browser tab. It is the first row when the words are
    // plainly an address (no space, and a dot or a scheme) or the Browser is the tab in view; under the others otherwise.
    const goRow = () => row(words("Browser"), "globe", () => goWeb(typed), [el("span", { class: "said", text: typed })]);
    // An app's own address, the label of its packaged file, opens that app in a tab.
    if (APP_LABEL.test(typed)) rows.push(row(words("App"), "cube", () => openAppTab(typed), [el("span", { class: "said", text: typed })]));
    const address = Boolean(typed) && !APP_LABEL.test(typed) && (browsingNow() || (!/\s/.test(typed) && /\.|:\/\//.test(typed)));
    if (address) rows.push(goRow());
    if (typed && !first) rows.push(askRow());
    rows.push(...does.map((o, i) => { const r = doRow(o, typed, Boolean(typed) && (i > 0 || !first)); if (typed && !first) r.classList.add("other"); return r; }));
    for (const o of got) if (o.what === "fact") rows.push(el("div", { class: "fact", text: o.text }));
    if (typed) {
      if (first) rows.push(askRow());
      if (!address) rows.push(goRow());
      rows.push(...all.map((o) => doRow(o, typed, true)));
    }
    found.replaceChildren(...rows);
  })());
  find.addEventListener("input", list);
  find.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); found.querySelector(".row")?.click(); } });
  const pal = el("div", { id: "pal", role: "dialog", "aria-modal": "true", "aria-label": words("Search") }, find, found);
  const palVeil = el("div", { id: "palveil", class: "veil", hidden: "" }, pal);
  palVeil.addEventListener("click", (e) => { if (e.target === palVeil) send(ON.close); });
  // The start is in the page itself, so it is drawn before this script runs; a page without one gets a plain one.
  const splash = document.getElementById("start") ?? el("div", { id: "start" });
  // The edge between the conversation and the panel is the person's to drag: the page says how wide the panel is
  // wanted, the model keeps it within its bounds, and the widths drawn are again the view's. A double press asks for
  // the model's own width. The pointer is held by the edge, so the frames under it do not take the drag.
  const grip = el("div", { id: "grip", role: "separator", "aria-orientation": "vertical", "aria-label": words("Show or hide the panel"), tabindex: "0", hidden: "" });
  let dragTo = 0, dragging = 0;
  const wantWide = (wide) => { dragTo = Math.max(1, Math.round(wide)); if (!dragging) dragging = requestAnimationFrame(() => { dragging = 0; send(ON.panelWide, dragTo); }); };
  grip.addEventListener("pointerdown", (e) => { if (e.button !== 0) return; e.preventDefault(); grip.setPointerCapture(e.pointerId); root.classList.add("dragging"); });
  grip.addEventListener("pointermove", (e) => { if (grip.hasPointerCapture(e.pointerId)) wantWide(root.getBoundingClientRect().right - e.clientX); });
  const drop = (e) => { if (grip.hasPointerCapture(e.pointerId)) grip.releasePointerCapture(e.pointerId); root.classList.remove("dragging"); };
  grip.addEventListener("pointerup", drop); grip.addEventListener("pointercancel", drop);
  grip.addEventListener("dblclick", () => send(ON.panelWide, 0));
  grip.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); send(ON.panelWide, Math.max(1, (view.panelMode === MODE.beside ? view.talkWide : view.panelWide) + (e.key === "ArrowLeft" ? 24 : -24))); } });
  // A phone's tab bar: five of the column's own entries, each sending the event its row sends. Which is current is
  // read from the view; the bar is drawn only where the model says compact.
  const TABBAR = [["Projects", "folder", () => send(ON.column, view?.columnMode === MODE.hidden ? 1 : 3)], ["New chat", "plus", () => newChat()], ["Browser", "globe", () => openKind(KIND.browser)], ["Machines", ICON_OF.Machines ?? "side", () => openKind(KIND.linux)], ["More", "more", () => send(ON.account)]];
  const tabBar = el("nav", { id: "tabbar", "aria-label": words("Hologram") }, ...TABBAR.map(([t, i, press]) => { const b = el("button", { class: "tb", type: "button", "data-tab": t }, el("span", { class: "pill" }, icon(i)), el("span", { class: "tl", text: words(t) })); b.addEventListener("click", (e) => { e.stopPropagation(); press(); }); return b; }));
  const currentTab = (v) => {
    if (v.overlay === OVER.account) return "More";
    if (v.columnMode !== MODE.hidden) return "Projects";
    const kind = v.panelMode !== MODE.hidden ? v.tabs[v.tab - 1] : 0;
    if (kind === KIND.browser) return "Browser";
    if (kind === KIND.linux) return "Machines";
    return v.welcome ? "New chat" : "";
  };
  // The system's back (Android's gesture, a browser's back) is the model's back while there is somewhere to go back to.
  // On a phone back always has a step: an open drawer closes first (the model's backsFromList), else a chat opens it.
  const canBack = (v) => Boolean(v.overlay) || v.panelMode !== MODE.hidden || (v.size === SIZE.compact && (v.columnMode !== MODE.hidden || !v.welcome));
  addEventListener("popstate", () => { if (view && view.size === SIZE.compact && canBack(view)) send(ON.back); });
  const feel = phoneFeel({ root, list: column, main, back: () => send(ON.back), close: () => send(ON.close), canBack: () => Boolean(view) && canBack(view) });
  const keepBack = (v) => { try { if (v.size === SIZE.compact && canBack(v) && history.state?.hologramBack !== 1) history.pushState({ hologramBack: 1 }, ""); } catch { /* no history here */ } };
  // The dimmed sliver beside the open drawer: a tap there closes it.
  const drawerVeil = el("div", { id: "drawerveil", hidden: "" });
  drawerVeil.addEventListener("click", (e) => { e.stopPropagation(); send(ON.column, 3); });
  // A swipe in from the left edge opens the drawer; a swipe left over it closes it.
  { let x0 = null, y0 = 0; addEventListener("touchstart", (e) => { const t = e.touches[0]; x0 = t ? t.clientX : null; y0 = t ? t.clientY : 0; }, { passive: true });
    addEventListener("touchend", (e) => { const t = e.changedTouches[0]; if (x0 === null || !t || view?.size !== SIZE.compact) return; const dx = t.clientX - x0, dy = Math.abs(t.clientY - y0); const open = view.columnMode !== MODE.hidden;
      if (!open && x0 < 24 && dx > 60 && dy < dx) send(ON.column, 1); else if (open && dx < -60 && dy < -dx) send(ON.column, 3); x0 = null; }, { passive: true }); }
  root.append(cards);
  root.append(splash, bar, app, tabBar, drawerVeil, grip, veil, palVeil, keyVeil, rowMenu, addMenu, barMenu, picker.node);
  root.before(picker.wall);
  // Arrow keys walk the column's rows, as in a tree.
  column.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const rows = [...column.querySelectorAll("nav > .row, nav .open, nav > .head")].filter((b) => b.offsetParent !== null);
    const i = rows.indexOf(document.activeElement.closest("nav > .row, .open, .head"));
    if (i < 0) return;
    e.preventDefault(); rows[Math.max(0, Math.min(rows.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))].focus();
  });

  // What a tab holds, where Hologram already has it as a page of this origin: the Linux tab is the machines page, the
  // Browser tab the projected home page (the HTML session's page, framed as its contract says: page/index.html?home&framed).
  // Each is framed once and kept, so going back to a tab shows it as it was left. A page this checkout does not have
  // is not framed: its tab says what will be there.
  const pages = new Map();
  const here = new Set();
  // Every message of the frame is one notice: centred, a title, one plain sentence saying what is so and why, the
  // step that resolves it where there is one, and always "Ask Q", which puts the matter to Q in the chat's box
  // for the person to send. The sentences are the model's words.
  // Keys, models, MCP servers and outside agents are the chat page's own settings (agents.mjs, Customize): asked of
  // that page, which shows them over itself. The frame's own dialog closes first.
  // While that page shows its settings, the home's clock and tiles are not drawn over them.
  let keysOpen = false;
  // The frame's tab kinds the chat page shows itself, by that page's own name for each.
  const REAL = { Changes: "changes", Files: "file", Terminal: "terminal", Session: "session", Preview: "preview" };
  // The chat page's own acts the frame offers by its words: the editor (that page's link to it) and a new agent.
  const openEditor = () => { send(ON.close); openKind(KIND.editor); };
  const newAgent = () => { send(ON.close); q?.contentWindow?.postMessage({ hologramFrame: 1, type: "newAgent" }, location.origin); q?.focus(); };
  // Linux, in the app: the Linux view page (linux-view.html) takes these words and says its state back. The tab is
  // opened first when it is not; the word is said once its page has loaded.
  let linuxImage = "", linuxSaid = "";
  const tellLinux = (note) => { send(ON.close); openKind(KIND.linux); const say_ = () => pages.get(words("Linux"))?.contentWindow?.postMessage({ hologramFrame: 1, ...note }, location.origin); const f = pages.get(words("Linux")); if (f && f.contentDocument?.readyState === "complete") say_(); else setTimeout(() => { const g = pages.get(words("Linux")); if (!g) return; if (g.contentDocument?.readyState === "complete") say_(); else g.addEventListener("load", say_, { once: true }); }, 60); };
  window.addEventListener("message", (event) => {
    const f = pages.get(words("Linux"));
    if (!f || event.source !== f.contentWindow || event.origin !== location.origin || event.data?.hologramFrame !== 1 || event.data.type !== "linux.state") return;
    const was = linuxImage + linuxSaid;
    linuxImage = event.data.image === "alpine" || event.data.image === "ubuntu" ? event.data.image : "";
    // What the Linux page says of itself, for someone finding a fault with no console: kept as the address's
    // description, not drawn. It is that page's text: numbers are read as numbers, words set as text and cut short.
    const d = event.data, st = d.stats && typeof d.stats === "object" ? d.stats : {}, n = (x) => (Number.isFinite(x) ? Math.trunc(x) : 0), t = (x, most) => (typeof x === "string" ? x.replace(/\s+/g, " ").slice(0, most) : "");
    linuxSaid = [t(d.phase, 24), t(st.backend, 16), `drawn ${n(st.frames)}`, `pushed ${n(d.pushed ?? st.pushed)}`, `looked ${n(d.looked ?? st.looks)}`, `late ${n(st.askedLate)}`, `failed ${n(d.failed ?? st.failures)}`, t(d.error || st.drawError || st.lookError || d.reason, 200)].filter(Boolean).join(" · ");
    if (was !== linuxImage + linuxSaid && view) draw();
  });
  let qReady = false, realTold = false, homeTold = false, shownReal = null;
  window.addEventListener("message", (event) => {
    if (!q || event.source !== q.contentWindow || event.origin !== location.origin || event.data?.hologramFrame !== 1 || (event.data.type !== "keys" && event.data.type !== "chats" && event.data.type !== "panel")) return;
    // The chat page's first word says it listens: what it should show is said again then.
    if (event.data.type === "chats") { if (!qReady) { qReady = true; if (view) draw(); } return; }
    // A view the chat page opened or closed by itself becomes, or stops being, the frame's current tab.
    if (event.data.type === "panel") {
      if (!view) return;
      const name = event.data.kind === "web" ? words("Browser") : Object.keys(REAL).find((k) => REAL[k] === event.data.kind);
      const k = name ? view.kinds.findIndex((w) => say(w) === words(name)) + 1 : 0;
      const now = view.tabs[view.tab - 1] ?? 0;
      if (k && (k !== now || view.panelMode === MODE.hidden)) openKind(k);
      else if (!event.data.kind && now && view.panelMode !== MODE.hidden && shownReal) send(ON.panel);
      return;
    }
    keysOpen = event.data.open === true; if (view) draw();
  });
  const openKeys = () => { send(ON.close); q?.contentWindow?.postMessage({ hologramFrame: 1, type: "keys" }, location.origin); q?.focus(); };
  // The address bar's entry goes to the Browser tab, opened if it is not; the chat page, which holds that tab, goes there.
  const goWeb = (text) => { send(ON.close); openKind(KIND.browser); chain.then(() => q?.contentWindow?.postMessage({ hologramFrame: 1, type: "go", text }, location.origin)); };
  // What the tab in view shows is said in the address bar; with no tab in view the bar says its own words.
  let whereNow = "", barSays = null;
  const sayWhere = () => {
    const ask = document.querySelector('#bar-host [data-surface-id="bar-ask"]'), text = ask && [...ask.childNodes].find((n) => n.nodeType === 3);
    if (!text) return;
    barSays ??= text.nodeValue;
    const appAt = view && view.tabs[view.tab - 1] === KIND.app ? `${appSays(view.apps[view.tab - 1])} · ${appAddress(view, view.tab - 1)}` : "";
    const shown = view && view.tab > 0 && view.panelMode !== MODE.hidden ? appAt || whereNow : "";
    text.nodeValue = shown || barSays; ask.classList.toggle("at", Boolean(shown));
  };
  addEventListener("message", (event) => {
    if (!q || event.source !== q.contentWindow || event.origin !== location.origin || event.data?.hologramFrame !== 1 || event.data.type !== "address" || typeof event.data.text !== "string") return;
    whereNow = event.data.text.slice(0, 2000); sayWhere();
  });
  const askQ = (text) => { q?.contentWindow?.postMessage({ hologramFrame: 1, type: "ask", text }, location.origin); q?.focus(); };
  const notice = (iconName, heading, text, actions = []) => {
    const fix = el("button", { class: "act", type: "button" }, icon("chat"), el("span", { text: words("Ask Q") }));
    fix.addEventListener("click", (e) => { e.stopPropagation(); askQ(`${words("Assess this in Hologram and fix it or tell me what to do")}: ${heading}. ${text}.`); });
    return el("div", { class: "empty", role: "status" }, icon(iconName), el("b", { text: heading }), el("span", { text: `${text}.` }), el("div", { class: "acts" }, ...actions, fix));
  };
  // Linux in a browser is the person's own computer's, streamed (window-frame-linux.mjs). The device code is loaded only
  // when the tab is first opened, by address, so the frame's own bundle does not carry it.
  const ACCOUNT_AT = "./account.mjs", DEVICES_AT = "./machine-devices.mjs", RUNTIME_AT = "./holospace.bundle.mjs", STORES_AT = "./stores.mjs", APP_AT = "./space.html";
  // ---- An app in a tab ----------------------------------------------------------------------------------------------
  // An app is named by the BLAKE3 label of its packaged file. The model holds where each app tab stands (FrameShell:
  // not verified, holo verified, verified, refused and why); this host holds only the address of each, in tab order,
  // asks today's verified path about the bytes (the launch verdict over the five facts, open.mjs) and tells the model
  // the answer. An app is drawn only when the model's view says so; a refused one never is, and nothing else is tried.
  const APP_LABEL = /^blake3:[0-9a-f]{64}$/, appAddr = [];
  const REASONS = ["malformed", "unsigned", "signer", "stale", "holo-kappa", "holo-unverified", "asks", "projection", "removed", "claims"].map(words);
  const appIndex = (tabs, i) => tabs.slice(0, i + 1).filter((k) => k === KIND.app).length - 1;
  const appAddress = (v, i) => (v.tabs[i] === KIND.app ? appAddr[appIndex(v.tabs, i)] ?? "" : "");
  const appSays = (a) => (a.state === 4 ? `${words("Refused")}: ${REASONS[a.reason - 1] ?? ""}` : a.state === 3 ? words("Verified: holo and claims") : a.state === 2 ? words("Holo verified, not yet admitted") : words("Not verified"));
  const appUnheld = new Set();
  const runtime = async () => { const [{ holospace }, { desktopLocks }] = await Promise.all([import(ACCOUNT_AT), import("./polite-locks.mjs")]); return holospace(() => import(RUNTIME_AT).then((m) => m.openHolospace({ reprove: "pinned", locks: desktopLocks }))); };
  // What the verified path says of the app at `address`: a verdict number for the model, or 0 when no bytes were found to judge.
  async function judgeApp(address) {
    const refusal = (name) => APP.refused + REASONS.indexOf(name);
    if (!APP_LABEL.test(address)) return refusal("malformed");
    const [h, { labelOf }, { learnedStores, pageStores, storeSync }] = await Promise.all([runtime(), import(RUNTIME_AT), import(STORES_AT)]);
    let bytes = await h.store.getBlob(address).catch(() => null);
    bytes ??= (await storeSync([...learnedStores(), ...(await pageStores(location.href))]).fetch(address))?.bytes ?? null;
    if (!bytes) return 0;
    if (labelOf(bytes) !== address) return refusal("holo-kappa");
    const opened = await h.open(bytes, { prove: false });
    return opened.verdict === "verified" ? APP.holo : refusal("holo-unverified");
  }
  async function openAppTab(address) {
    await send(ON.close);
    const had = view.tabs.filter((k) => k === KIND.app).length;
    appAddr.push(address);
    await send(ON.addTab, KIND.app);
    if (view.tabs.filter((k) => k === KIND.app).length !== had + 1) { appAddr.pop(); return; }
    const verdict = await judgeApp(address).catch(() => 0);
    // The tab may have moved or closed while the bytes were judged: the verdict goes to the tab that holds this address now.
    const nth = appAddr.indexOf(address);
    const at = nth < 0 ? 0 : view.tabs.findIndex((k, i) => k === KIND.app && appIndex(view.tabs, i) === nth) + 1;
    if (!at) return;
    if (verdict) await send(ON.verdict, at, verdict); else { appUnheld.add(address); side.dataset.kind = ""; draw(); }
  }
  const appPage = (v, i) => {
    const a = v.apps[i], address = appAddress(v, i), key = `app:${address}`;
    if (!address || (a.state !== 2 && a.state !== 3)) return null;
    if (!pages.has(key)) {
      const held = el("iframe", { class: "held", title: words("App"), src: `${APP_AT}#app=${address}&embed=1` });
      held.addEventListener("load", () => held.contentWindow?.postMessage({ holospaceHostTheme: document.documentElement.dataset.theme === "light" ? "light" : "dark" }, location.origin));
      pages.set(key, held);
    }
    return pages.get(key);
  };
  const appNotice = (v, i) => { const address = appAddress(v, i); return notice("cube", words("App"), `${appSays(v.apps[i])}${appUnheld.has(address) && v.apps[i].state === 1 ? `: ${words("No store asked holds this app")}` : ""}. ${address}`); };
  const linux = linuxStream({ rows: SURFACES.FrameLinuxSurface, el, carry: (line) => carryOut(line), notice: (text, acts) => notice(ICON_OF.Linux, words("Linux"), text, acts),
    load: async () => {
      const [{ machineDevices }, { holospace }, { desktopLocks }] = await Promise.all([import(DEVICES_AT), import(ACCOUNT_AT), import("./polite-locks.mjs")]);
      return machineDevices({ h: await holospace(() => import(RUNTIME_AT).then((m) => m.openHolospace({ reprove: "pinned", locks: desktopLocks }))) });
    } });
  const noticeFor = (name, v) => {
    // An app that runs only in the Hologram app says so in a browser, and its button says what pressing it gets: that app, running.
    if (v.host === HOST.browser && name === words("Linux")) { if (!linux.state()) linux.start(); return linux.node; }
    const needs = v.host === HOST.browser ? APP_ONLY[name] : null;
    if (needs) {
      const get = el("button", { class: "act main", type: "button" }, icon("download"), el("span", { text: words(needs.get) }));
      get.addEventListener("click", (e) => { e.stopPropagation(); open(GET_APP, "_blank", "noopener"); });
      return notice(ICON_OF[name], name, words(needs.why), [get]);
    }
    return notice(ICON_OF[name], name, words(tabPages?.[name] ? "This page could not be shown" : "This view is not built yet"));
  };
  const pageOf = (name) => {
    // The editor is the chat page's own link to it (the open project's, or a new one), framed and kept like any page.
    const src = name === words("Editor") ? q?.contentDocument?.getElementById("ide")?.href : pages_[name];
    if (!src || (name !== words("Editor") && !here.has(name))) return null;
    if (!pages.has(name)) {
      // A framed page is told the look in its address, so it draws right the first time, and again on each change.
      const look = document.documentElement.dataset.theme === "light" ? "light" : "dark";
      const held = el("iframe", { class: "held", title: name, src: src.includes("framed") ? `${src}&theme=${look}&ground=${hex(TONE.card).slice(1)}` : src });
      held.addEventListener("load", () => { tellTheme(); tellSet(held); if (view) draw(view); tellInView(held); tellName(held); });
      pages.set(name, held);
    }
    return pages.get(name);
  };
  // A framed page holds the keys while the person is in it: its Ctrl+K (Cmd+K) is posted here and opens the frame's
  // Search, as the key does anywhere else. Only a page this frame holds, of this origin, is heard.
  addEventListener("message", (event) => {
    if (event.data?.hologramFrame !== 1 || event.data.type !== "palette") return;
    // Nothing else of the post is read: it only opens the frame's own Search, empty.
    const ours = event.origin === location.origin && [q, ...pages.values()].some((f) => f && event.source === f.contentWindow);
    if (!ours && !fromMessenger(event, messengerFrame, messengerPlace?.origin)) return;
    scope = ""; send(ON.palette);
  });
  const pages_ = tabPages ?? {};
  for (const [name, src] of Object.entries(pages_)) fetch(src, { method: "HEAD" }).then((r) => { if (r.ok) { here.add(name); if (view) { side.dataset.kind = ""; draw(); } } }, () => {});

  // -- the view, drawn --
  const px = (n) => `${n}px`;
  for (const [k, v] of Object.entries(PX)) root.style.setProperty(`--px-${k.toLowerCase()}`, px(v));
  // The dark theme's grounds are the model's numbers too; the other themes' are the style sheet's.
  for (const [k, v] of Object.entries(TONE)) root.style.setProperty(`--tone-${k.toLowerCase()}`, hex(v));
  // Only what changed is drawn again. Each part of the frame that is built from the view (the tab strip, the address,
  // the settings pane, the marks on rows) is kept under the view's numbers it was built from, and is built again only
  // when those numbers differ; the numbers themselves are compared, so nothing is taken as the same that is not.
  let lastSaid = null;
  const drawnFrom = new Map(), drawn = { draws: 0, same: 0, built: 0, spared: 0 };
  const differs = (part, ...from) => { const key = from.join("|"); if (drawnFrom.get(part) === key) { drawn.spared += 1; return false; } drawnFrom.set(part, key); drawn.built += 1; return true; };
  function draw() {
    const v = view;
    drawn.draws += 1;
    const menuAt = v.overlay > OVER.add && v.overlay < OVER.settings ? v.overlay - OVER.add : 0;
    menuBtns.forEach((b, i) => b.setAttribute("aria-expanded", String(i + 1 === menuAt)));
    const picking = menuAt === MENUS.length + 1;
    barMenu.hidden = !menuAt || picking; bar.inert = v.modal;
    // The theme is the view's (FrameShell lookShown: the desktop's own look, or an app's, dark until chosen in it);
    // the page under the chat is told, and only the desktop's look is kept for the next start.
    const themeName = THEME_NAME[v.theme] ?? "dark";
    if (document.documentElement.dataset.theme !== themeName) { document.documentElement.dataset.theme = themeName; tellTheme(); if (!v.tab) try { localStorage.setItem(KEPT, themeName); } catch { /* not kept */ } }
    picker.show(themeName, picking);
    root.classList.toggle("overlaid", Boolean(v.overlay) && !v.modal);
    grip.hidden = v.panelMode !== MODE.docked && v.panelMode !== MODE.beside; grip.inert = v.modal; grip.style.right = px((v.panelMode === MODE.beside ? v.talkWide : v.panelWide) - 4);
    if (menuAt && !picking) {
      barMenu.replaceChildren(...menuItems(menuAt, v).map((it) => { if (!it) return el("hr", {}); const r = row(words(it[0]), ICON_OF[it[0]], it[1], keysSaid(it[0])); r.setAttribute("role", it.length > 2 ? "menuitemradio" : "menuitem"); if (it.length > 2) r.setAttribute("aria-checked", String(it[2])); return r; }));
      barMenu.style.left = px(Math.max(6, Math.min(menuBtns[menuAt - 1].getBoundingClientRect().left, root.clientWidth - 256)));
    }
    splash.classList.toggle("gone", !v.splash);
    if (v.splash) splash.hidden = false; else if (!splash.hidden) setTimeout(() => { if (!view.splash) splash.hidden = true; }, 320);
    app.dataset.column = String(v.columnMode); app.dataset.panel = String(v.panelMode);
    root.dataset.size = String(v.size); document.documentElement.dataset.size = String(v.size);
    tabBar.hidden = true; // A phone's places are in its drawer now, the owner's reference; the bar stays for nothing else.
    drawerVeil.hidden = !(v.size === SIZE.compact && v.columnMode !== MODE.hidden && !v.overlay);
    if (v.size === SIZE.compact) { const now = currentTab(v); for (const b of tabBar.children) b.setAttribute("aria-current", String(b.dataset.tab === now)); keepBack(v); }
    // A tab's own first screen (the welcome, nothing open over it) has no back chevron, as on either phone; the system
    // back gesture still returns to the list, as the model says.
    backBtn.disabled = v.size !== SIZE.compact || !canBack(v) || (v.welcome && !v.overlay && v.panelMode === MODE.hidden);
    root.style.setProperty("--col", px(v.columnWide)); root.style.setProperty("--side", px(v.panelWide)); root.style.setProperty("--talk", px(v.talkWide));
    column.hidden = v.columnMode === MODE.hidden; side.hidden = v.panelMode === MODE.hidden; talk.hidden = v.panelMode === MODE.instead;
    tabs.hidden = v.panelMode === MODE.hidden;
    const kindSay = (k) => say(v.kinds[k - 1]);
    if (differs("tabs", v.tabs, v.tab, v.kinds, v.apps.map((a) => `${a.state}.${a.reason}`), appAddr)) tabList.replaceChildren(...v.tabs.map((k, i) => {
      const t = kindSay(k);
      const b = marked(el("button", { class: "tab", role: "tab", type: "button", "aria-selected": String(i + 1 === v.tab) }, icon(ICON_OF[t]), el("span", { text: t })), t);
      b.addEventListener("click", (e) => { e.stopPropagation(); send(ON.tab, i + 1); });
      const x = el("button", { class: "tabx", type: "button", "aria-label": `${words("Close tab")}: ${t}` }, icon("x", "i sm"));
      x.addEventListener("click", (e) => { e.stopPropagation(); send(ON.closeTab, i + 1); });
      // An app tab says where the app stands and which app it is.
      if (k === KIND.app) { b.title = `${appSays(v.apps[i])} · ${appAddress(v, i)}`; b.dataset.app = String(v.apps[i].state); }
      return el("span", { class: "tabwrap" }, b, x);
    }));
    const launch = (k) => { const t = kindSay(k); const r = row(t, ICON_OF[t], () => send(ON.addTab, k)); r.setAttribute("role", "menuitem"); return r; };
    const adding = v.overlay === OVER.add;
    addMenu.hidden = !adding; addBtn.setAttribute("aria-expanded", String(adding));
    if (adding) { addMenu.replaceChildren(...v.kinds.map((_, i) => i + 1).filter(offeredKind).map(launch)); const at = addBtn.getBoundingClientRect(); addMenu.style.left = px(Math.max(6, Math.min(at.left, root.clientWidth - 236))); addMenu.style.top = px(at.bottom + 4); }
    // The panel's body: the current tab's, or with no tab the same list as launchers.
    const kind = v.tabs[v.tab - 1] ?? 0;
    const appNow = kind === KIND.app ? v.apps[v.tab - 1] : null;
    addr.hidden = outside.hidden = navs.hidden = !kind; app.classList.toggle("browsing", browsingNow()); const onLinux = Boolean(kind) && kindSay(kind) === words("Linux"); const place = !kind ? "" : onLinux ? (linuxImage === "ubuntu" ? words("Ubuntu") : linuxImage === "alpine" ? words("Alpine") : words("Linux")) : (SAMPLE.tabs[kindSay(kind)]?.address ?? kindSay(kind)), named = kind ? titleOf(heldNow()) : "";
    if (onLinux && linuxSaid) addr.title = linuxSaid; else addr.removeAttribute("title");
    if (differs("address", place, named)) addrText.replaceChildren(...(named && named.toLowerCase() !== place.toLowerCase() ? [el("span", { class: "site" }, `${place} / `), named] : [place]));
    tellSubject();
    // A tab whose view the chat page has for real (its changes, files and terminal) is shown by that page, beside the
    // chat or instead of it: the frame gives it the whole of the main region and says which kind.
    // The Browser tab is the projected home page where this checkout holds it, and the chat page's own browser until then.
    const realOf = (name) => (name === words("Browser") ? (here.has(name) ? null : "web") : REAL[name] ?? null);
    const real = q && kind && (v.panelMode !== MODE.beside || !here.has(kindSay(kind))) ? realOf(kindSay(kind)) : null;
    shownReal = real;
    // A view the chat page draws has its own address and its own way back: the frame does not show a second one.
    // So has an app: the one address bar says where it stands and which app it is.
    if (real || appNow) addr.hidden = outside.hidden = navs.hidden = true;
    // The editor is a whole workplace: it takes the main region, the chat a click away in its tab.
    app.toggleAttribute("data-fill", Boolean(kind) && kindSay(kind) === words("Editor") && v.panelMode !== MODE.hidden);
    app.toggleAttribute("data-real", Boolean(real));
    if (real) talk.hidden = false;
    if (q && (differs("real", real, v.panelMode) || !realTold)) { realTold = qReady; q.contentWindow?.postMessage({ hologramFrame: 1, type: "panel", kind: real, wide: v.panelMode === MODE.instead }, location.origin); }
    tellInView();
    reload.disabled = outside.disabled = askPage.disabled = !(kind && (appNow ? appPage(v, v.tab - 1) : pageOf(kindSay(kind))));
    askPage.hidden = !kind; askPage.classList.toggle("named", aloneNow()); askPage.setAttribute("aria-pressed", String(v.panelMode === MODE.beside));
    tabs.classList.toggle("tight", v.panelWide < 360);
    // An app tab is drawn again when where it stands changes: nothing of it is shown before the model says it may be.
    const bodyKey = appNow ? `${kind}:${v.tab}:${appAddress(v, v.tab - 1)}:${appNow.state}:${appNow.reason}` : String(kind);
    if (side.dataset.kind !== bodyKey || !kind) {
      side.dataset.kind = bodyKey;
      const held = !kind ? null : appNow ? appPage(v, v.tab - 1) : pageOf(kindSay(kind));
      // A held page stays in the card while its tab is open, hidden when another is in view: a frame taken out of the
      // document loads again when put back, and would lose where the person was. A closed tab's page is let go.
      const open = new Set([...v.tabs.map((k) => kindSay(k)), ...appAddr.map((a) => `app:${a}`)]);
      for (const [name, page] of pages) if (!open.has(name)) { page.remove(); pages.delete(name); }
      if (linux.state() && !open.has(words("Linux"))) linux.stop();
      for (const page of pages.values()) { if (page === pictured?.page) continue; if (page.parentNode !== card) card.append(page); page.hidden = page !== held; }
      for (const old of card.querySelectorAll(":scope > .empty, :scope > .launch")) old.remove();
      if (!held) card.prepend(...(appNow ? [appNotice(v, v.tab - 1)] : kind ? [noticeFor(kindSay(kind), v)] : [el("div", { class: "launch" }, ...v.kinds.map((_, i) => i + 1).filter(offeredKind).map(launch))]));
    }
    // On a phone the list is a screen of its own, named by its tab; the account menu, which sits in the column, rises
    // from the bottom of the screen instead, since the column is hidden there.
    const listShown = v.size === SIZE.compact && v.columnMode !== MODE.hidden && !v.overlay;
    title.textContent = listShown ? words("Projects") : v.welcome ? say(v.titleSay) : (chats[v.chat - 1]?.name ?? "");
    app.toggleAttribute("data-list", listShown);
    const menuHome = v.size === SIZE.compact ? root : column;
    if (menu.parentElement !== menuHome) { if (menuHome === column) column.insertBefore(menu, column.lastElementChild); else root.append(menu); }
    talk.classList.toggle("welcome", v.welcome);
    // The desktop is the whole view or it is not shown: with a page beside the chat there is no room for it.
    const atHome = v.welcome && !begun && v.panelMode === MODE.hidden;
    // A chat showing on a phone has the chat page's own floating header: the frame's top row gives way to it.
    document.documentElement.classList.toggle("chatting", begun && v.panelMode === MODE.hidden && !listShown && !v.overlay);
    home.hidden = !atHome || keysOpen; home.inert = v.modal;
    talk.classList.toggle("athome", atHome); sayWhere();
    // Home is the desktop, the model says (its desk): the icons on the backdrop, and no chat box before a chat.
    talk.classList.toggle("desk", atHome && v.desk); talk.dataset.view = home.dataset.view ?? "1";
    // The chat page is told when the home is drawn over it, so nothing of its own stands under the home's tiles.
    if (q && (differs("athome", atHome) || !homeTold)) { homeTold = qReady; q.contentWindow?.postMessage({ hologramFrame: 1, type: "home", on: atHome }, location.origin); }
    orbBox.hidden = !atHome || orbGone || keysOpen; orbBox.inert = v.modal;
    orbBack.hidden = !orbGone;
    if (!orbBox.hidden) placeOrb();
    if (liveOrb) { if (!orbBox.hidden && !living) living = liven(); if (orbBox.hidden) living?.pause?.(); else living?.resume?.(); }
    { const hp = heldNow(); if (hp && hp !== pictured?.page && !hp.hidden && hp.clientWidth > 0) sizes.set(hp, [hp.clientWidth, hp.clientHeight]); }
    const inView = v.panelMode !== MODE.hidden && heldNow() && !heldNow().hidden ? [...pages].find(([, f]) => f === heldNow())?.[0] ?? "" : "";
    dock.inView(atHome ? "Home" : inView);
    if (differs("chat", v.chat)) for (const [n, b] of chatRows) { if (n === v.chat) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); }
    // The account menu: exactly the entries the view lists, in its order, a line between its groups.
    const open = v.overlay === OVER.account;
    menu.hidden = !open; acct.setAttribute("aria-expanded", String(open));
    // Opened from the toolbar it drops from the toolbar's button; opened from the column it is where the column puts it.
    menu.style.cssText = open && barAt?.id === "bar-me" ? under(barAt, 256) : "";
    barAt = open ? barAt : null;
    barHost.querySelector("#bar-assist").setAttribute("aria-pressed", String(v.panelMode !== MODE.hidden));
    if (open) {
      const rows = [el("div", { class: "who", text: SAMPLE.person.identity })];
      // Of the entries the view lists, those a press does something for are shown, in the view's order, a line between its groups.
      const does = { [words("Settings")]: () => send(ON.settings), [words("Keys and models")]: () => openKeys(), [words("Get Hologram")]: () => { send(ON.close); open(GET_APP, "_blank", "noopener"); } };
      v.items.filter((item) => does[say(item.say)]).forEach((item, i, shown) => { if (i && item.group !== shown[i - 1].group) rows.push(el("hr")); const t = say(item.say); rows.push(row(t, ICON_OF[t], does[t])); });
      rows.forEach((r) => r.classList?.contains("row") && r.setAttribute("role", "menuitem"));
      menu.replaceChildren(...rows);
    }
    // The "more" menu: shown beside the button that asked, wherever that was.
    const moreOpen = v.overlay === OVER.more;
    if (moreOpen) { const at = (moreAt?.isConnected ? moreAt : moreStrip).getBoundingClientRect(); rowMenu.style.left = px(Math.max(6, Math.min(at.left, root.clientWidth - 196))); rowMenu.style.top = px(Math.min(at.bottom + 4, root.clientHeight - 120)); }
    rowMenu.hidden = !moreOpen;
    if (differs("more", moreOpen)) for (const b of column.querySelectorAll(".mo")) b.setAttribute("aria-expanded", String(moreOpen && b === moreAt));
    veil.hidden = v.overlay !== OVER.settings;
    const searching = v.overlay === OVER.palette;
    if (searching && palVeil.hidden) { find.value = ""; list(); }
    palVeil.hidden = !searching;
    // The list drops from the address bar itself, the same width, as a browser's does.
    const ar = barHost.querySelector("#bar-ask").getBoundingClientRect(), wide = Math.min(innerWidth - 16, Math.max(ar.width, 420));
    pal.style.cssText = searching && ar.width ? `position:fixed;margin:0;max-width:none;left:${px(Math.max(8, Math.min(ar.left, innerWidth - wide - 8)))};top:${px(ar.bottom + 6)};width:${px(wide)}` : "";
    if (!searching) scope = "";
    app.inert = v.modal;
    // A section is listed only when it holds something to set.
    if (differs("section", v.section)) sections.forEach((s, i) => { s.hidden = !(i === 0 || i >= 5 || (i === 1 && q) || (SAMPLE.settings[SECTIONS[i]] ?? []).some((o) => ACTED_ON.has(o.label))); if (i + 1 === v.section) s.setAttribute("aria-current", "true"); else s.removeAttribute("aria-current"); });
    const paneNew = differs("pane", `${v.section} ${v.theme} ${JSON.stringify(sets.view())}`);
    // The paired agents are asked for each time Settings opens on General, so the list is the page's as it is now.
    if (differs("agents", `${v.modal} ${v.section}`) && v.modal && v.section === 1 && q) askAgents();
    if (paneNew) pane.replaceChildren(el("h3", { text: SECTIONS[v.section - 1] ?? "" }),
      // The look is the model's (the theme event), so it is set here as anywhere else.
      // What Hologram calls the person: their own words, kept on this device only; the greeting and the column follow.
      ...(v.section === 1 ? [el("div", { class: "opt" }, el("label", { for: "callme", text: words("What should Hologram call you?") }), (() => {
        const box = el("input", { id: "callme", class: "callme", type: "text", maxlength: "40", autocomplete: "nickname", spellcheck: "false", placeholder: words("Your name") });
        box.value = person;
        const keep = () => { const name = box.value.trim().replace(/\s+/g, " ").slice(0, 40); try { if (name) localStorage.setItem(CALL_ME, name); else localStorage.removeItem(CALL_ME); } catch { /* this visit only */ } callMe(personNow()); };
        box.addEventListener("change", keep);
        box.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); keep(); box.blur(); } });
        return box;
      })())] : []),
      ...(v.section === 1 && q ? [bridgeRow, agentsBox] : []),
      ...(v.section === 1 ? [el("div", { class: "opt" }, el("div", {}, words("Theme")), el("div", { class: "seg", role: "radiogroup", "aria-label": words("Theme") }, ...["Immersive", "Dark", "Light"].map((t) => { const b = el("button", { type: "button", role: "radio", "aria-checked": String(v.theme === THEME[t.toLowerCase()]), text: words(t) }); // The model takes no look while a sheet is open, so the sheet is closed, the look set, and the sheet opened again where it was.
        b.addEventListener("click", () => { send(ON.close); send(ON.theme, THEME[t.toLowerCase()]); send(ON.settings); send(ON.section, 1); }); return b; })))] : []),
      // "Q and models": the keys and models are kept by the chat page; this row opens them there.
      ...(SAMPLE.settings[SECTIONS[v.section - 1]] ?? []).filter((o) => ACTED_ON.has(o.label)).map((o) => {
        const name = SWITCH_OF[o.label], on = name ? sets.on(name) : Boolean(o.on);
        const sw = el("button", { class: `sw${on ? " on" : ""}`, type: "button", role: "switch", "aria-checked": String(on), "aria-label": o.label });
        // Only a press the browser says a person made is put as the person's; the model takes no other.
        if (name) sw.addEventListener("click", (e) => sets.flip(name, { byPerson: e.isTrusted === true })); else sw.disabled = true;
        return el("div", { class: "opt" }, el("div", {}, o.label, el("small", { text: o.hint })), sw);
      }));
    if (paneNew && SECTIONS[v.section - 1] === REGISTER_NAME) {
      const host = el("div", { class: "setrows register" });
      renderSurface(host, REGISTER.filter((e) => e.id !== "feat-t"), {});
      pane.append(host);
    }
    // A section of FrameSettingsSurface: its rows are the model's, drawn by the one surface renderer; a press is a line.
    if (paneNew && SET_CARDS.some((c) => c.name === SECTIONS[v.section - 1])) {
      const root = SET_CARDS.find((c) => c.name === SECTIONS[v.section - 1]).id, all = SURFACES.FrameSettingsSurface, under = new Set([root]);
      for (const e of all) if (under.has(e.parent)) under.add(e.id);
      const host = el("div", { class: "setrows" });
      renderSurface(host, all.filter((e) => under.has(e.id) && e.id !== `${root}-t`).map((e) => (e.id === root ? { ...e, parent: "" } : e)), { onAction: (line) => { send(ON.close); carryOut(line); } });
      pane.append(host);
    }
    // Focus moves only when the model asks.
    if (v.effect === DO.focusBack) (before?.isConnected ? before : acct).focus();
    if (v.effect === DO.focusPrompt) q?.focus();
    if (v.overlay === OVER.settings && !set.contains(document.activeElement)) closeSet.focus();
    if (searching && !pal.contains(document.activeElement)) find.focus();
    // Last, once every layer is shown or hidden: the phone's motion from the screen that was to this one.
    const sheetOpen = [menu, rowMenu, addMenu, barMenu].find((m) => !m.hidden) ?? null;
    const fullOpen = v.overlay === OVER.settings ? set : v.overlay === OVER.palette ? pal : null;
    feel.drawn({ compact: v.size === SIZE.compact, screen: listShown ? "list" : v.welcome ? "home" : `${v.chat}:${currentTab(v)}`, sheet: sheetOpen, full: fullOpen });
  }

  function send(kind, a = 0, b = 0) {
    if (kind === LISTEN.kind) { setWake(!waking); return chain; }
    if (kind === ON.settings || kind === ON.account || kind === ON.palette) { const at = document.activeElement; if (at && at !== document.body && !menu.contains(at) && !pal.contains(at) && !set.contains(at)) before = at; }
    chain = chain.then(async () => {
      const began = performance.now();
      const asking = `${kind} ${a} ${b}${state ? ` ${state}` : ""}`;
      kept.asked += 1;
      let said = keptAnswers.get(asking);
      if (said === undefined) {
        said = await ask(asking); kept.fromModel += 1; timings.push(performance.now() - began);
        keptAnswers.set(asking, said); if (keptAnswers.size > KEPT_MOST) keptAnswers.delete(keptAnswers.keys().next().value);
      } else kept.fromKept += 1;
      const closing = kind === ON.closeTab && view?.tabs[a - 1] === KIND.app ? appIndex(view.tabs, a - 1) : -1, tabsWere = view?.tabs.length ?? 0;
      const answer = readFrameAnswer(said);
      // A closed app tab lets go of its address, so the addresses stay in tab order.
      if (closing >= 0 && answer.view.tabs.length < tabsWere) appAddr.splice(closing, 1);
      if (said === lastSaid && answer.view.effect === 0) { drawn.same += 1; state = answer.state; view = answer.view; named(); return; }
      lastSaid = said;
      state = answer.state; view = answer.view; named();
      draw();
    });
    chain.catch((error) => { root.dataset.error = String(error?.message ?? error); });
    return chain;
  }

  // Pressing anywhere outside an open menu closes it, as on a desktop: on the press, before whatever was pressed acts.
  // The buttons that open a menu are left to toggle it themselves. While a menu is open the framed pages take no
  // presses (the style sheet's .overlaid), so a press over the chat or a tab's page lands here too; leaving the
  // window closes it as well.
  const inMenu = (t) => [menu, rowMenu, addMenu, barMenu, picker.node].some((m) => m.contains(t));
  document.addEventListener("pointerdown", (e) => { if (view && view.overlay && !view.modal && !inMenu(e.target) && !e.target.closest?.("[aria-haspopup], .mo")) send(ON.close); }, true);
  addEventListener("blur", () => { if (view && view.overlay && !view.modal) send(ON.close); });
  // The keys: which do which command is their model's table for this system (QKeys.lex.tex; window-frame-keys.mjs).
  // A press the table lists is done and goes no further; every other press is left alone. They are heard in the
  // frame and in Q's page; inside a page held in a tab the keys are that page's own, so Linux keeps Control with W.
  const stepTab = (by) => { const n = view?.tabs.length ?? 0; if (!n) return; send(ON.tab, ((view.tab || (by > 0 ? 0 : 1)) - 1 + by + n) % n + 1); };
  const DO = {
    [COMMAND.search]: () => send(ON.palette), [COMMAND.settings]: () => send(ON.settings), [COMMAND.column]: () => send(ON.column),
    [COMMAND.newChat]: () => newChat(), [COMMAND.addTab]: () => send(ON.add), [COMMAND.closeTab]: () => { if (view?.tab) send(ON.closeTab, view.tab); },
    [COMMAND.tab]: (n) => { if (n <= (view?.tabs.length ?? 0)) send(ON.tab, n); }, [COMMAND.nextTab]: () => stepTab(1), [COMMAND.prevTab]: () => stepTab(-1),
    [COMMAND.home]: () => goHome(), [COMMAND.back]: () => { if (heldNow()) navs.children[0].click(); else send(ON.back); }, [COMMAND.forward]: () => { if (heldNow()) navs.children[1].click(); },
    [COMMAND.qBox]: () => { q?.focus(); askQ(""); }, [COMMAND.panel]: () => send(ON.panel), [COMMAND.keys]: () => showKeys(),
  };
  const onKey = (e) => { const k = keys.does(e); if (!k || !DO[k.command]) return false; if (!keyVeil.hidden && k.command !== COMMAND.keys) showKeys(false); e.preventDefault(); e.stopPropagation(); DO[k.command](k.argument); return true; };
  const hearIn = (frame) => {
    const hear = () => { try { const w = frame.contentWindow; w.addEventListener("keydown", onKey, true); w.document.querySelectorAll("iframe").forEach(hearIn); } catch { /* another's page: its keys are its own */ } };
    frame.addEventListener("load", hear); hear();
  };
  if (q) hearIn(q);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !keyVeil.hidden) { e.preventDefault(); showKeys(false); return; }
    if (onKey(e)) return;
    if (e.key === "Escape" && view?.overlay) { e.preventDefault(); send(ON.close); }
    else if (e.key === "Tab" && view?.modal) { const f = [...(view.overlay === OVER.palette ? pal : set).querySelectorAll("button:not([disabled]), input")]; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length]?.focus(); }
  });
  // The window's width is the model's to judge: sent when it settles into a frame, the latest only.
  let sizing = 0;
  const sized = () => { cancelAnimationFrame(sizing); sizing = requestAnimationFrame(() => send(ON.sized, Math.round(width()), host)); };
  addEventListener("resize", sized);

  send(ON.sized, Math.round(width()), host);
  // The look a person chose is kept on this device and restored. Until they choose, the model's own start holds
  // (FrameShell initialFrame: Immersive, the moving backdrop, owner 2026-12-13).
  let keptTheme = null;
  try { keptTheme = localStorage.getItem(KEPT); } catch { /* no store: the model's start */ }
  if (THEME[keptTheme]) send(ON.theme, THEME[keptTheme]);
  return { send, keys, fit: () => ({ middle: middleNow, ...home.dataset }), settings: () => sets.view(), settled: () => chain, state: () => state, kappa: () => stateKappa, view: () => view, drawn: () => ({ ...drawn }), q: { match, rules, means, memory, ears, wakes, waking: () => waking, listed: () => listed }, timings, kept: () => ({ ...kept, held: keptAnswers.size }), facts: () => facts, started: () => send(ON.started) };
}
