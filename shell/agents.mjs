// The agent-first home (docs/HOLO-BUILD-PLAN.md, step 1.18; the owner's answer to Q22): the page a person lands on to
// build an app by asking. A sidebar of projects and their chats, the agent in the middle, and the editor behind the
// IDE link at the top right. It is the shell's own page: the agent's session lives here, as it always has, and now its
// drawing does too, so nothing waits on an editor.
//
// "Start from scratch" is the Prism SDK's own beginning: the person's first message makes a project of its own and
// runs `init` in it, which writes prism-code's template byte for byte (the pinned toolchain's write, toolchain-init.mjs).
// The agent then works on that project's LexLean model, on a branch, and what it writes is the person's to keep.
//
// The page decides nothing. Whether a new project may begin is the start word's (HK-16); every model call, tool call
// and write is decided inside the agent's session by the agent kernel, as in the editor (ide-bridge.mjs `answer`, the
// same door the editor's extension uses). The chat is the editor extension's own panel (ide-extension/media/panel.js),
// framed from this origin (agents-panel.html) and served here as extension.js serves it there.
import { openHolospace, labelOf } from "./holospace.mjs";
import { callSentence } from "./agent-summary.mjs";
import { pageAgent } from "./agent-host.mjs";
import { prismExec } from "./agent-prism.mjs";
import { answer } from "./ide-bridge.mjs";
import { readSettings, trustSetter, writeSettings } from "./agent-grants.mjs";
import { effectiveSettings } from "./agent-policy.mjs";
import { secrets as secretsOf } from "./agent-secrets.mjs";
import { scriptURL } from "./trusted-types.mjs";
import { walk } from "./workspace.mjs";
import { followLink, linkAdders, parseLink, projectCommands } from "./agent-link.mjs";
import { aside } from "./agents-aside.mjs";
import { drawSideChrome, sideProjects } from "./agents-side.mjs";
// Q's names page (names.html, this origin): kept out of sight, since the Browser tab shows only Hologram's home page or
// the site itself. Made on Q's first ask and reused; sandboxed as the Browser tab's frames are.
function namesFrame() {
  if (document.querySelector("iframe.q-names")) return;
  const frame = document.createElement("iframe");
  frame.className = "q-names"; frame.title = "Q's names page"; frame.setAttribute("aria-hidden", "true"); frame.tabIndex = -1;
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:800px;height:600px;border:0;visibility:hidden";
  frame.src = new URL("./names.html", location.href).href;
  document.body.append(frame);
}
import { namesHands, withWebTools } from "./agent-web-tools.mjs";
import { phraseBook , fixedWords } from "./agent-phrases.mjs";
import { openSkills, skillSettings, withSkills } from "./q-skills.mjs";
import { labelOf as skillLabelOf } from "./store.mjs";
import { openPairs } from "./agent-pairs.mjs";
import { finder } from "./agents-find.mjs";
import { editorCheck, editorSnapshot, latestOnly } from "./agent-lexlean.mjs";
import { surfacesOf } from "./projection.mjs";
import { filesOf } from "./agent-branch.mjs";
import { isSurface } from "./surface.mjs";
import { decideDoor } from "./door.mjs";
import { SELF, readSelf, selfKeep } from "./self-source.mjs";
import { projectIn } from "./toolchain.mjs";
import { openPlugins } from "./agent-plugins.mjs";
import { addSkill, openCatalogue } from "./agent-catalogue.mjs";
import { ask as askWord } from "./agent-kernel.mjs";
// Q's desk (docs/Q-BOT-PHASE1.md): named agents, who holds the terminal and the app, one plain line per step, the Library.
import { agentsSide } from "./agents-roster.mjs";
import { classWithin, pathOf, readAgent } from "./agent-roster.mjs";
import { openHold, withHold } from "./agent-hold.mjs";
import { withDriveTools } from "./agent-drive.mjs";
import { openLibrary } from "./agent-library.mjs";
import { storedBudget } from "./agent-budget.mjs";
import { sayWith } from "./desk-words.mjs";
import { conversationsOf } from "./agent-session.mjs";
import { DESK } from "./ui-surfaces.mjs";
import { bridgeLink } from "./agent-bridge.mjs";
import { withFrameTools } from "./agent-frame-tools.mjs";
import { frameMachines } from "./linux-machines.mjs";

const $ = (id) => document.getElementById(id);
// The sidebar's chrome is drawn from its model before anything here binds its buttons by id.
drawSideChrome($("side"));
// The person's sections of projects, each project with its chats nested beneath it (agents-side.mjs).
const side = sideProjects({
  root: $("projects"),
  choose: (id) => choose(id),
  ageOf: (at) => ageOf(at),
  forget: (id) => forgetProject(id),
});
const enc = new TextEncoder();
/** The settings a person gives on this page, before any project: a new project begins with them, on the person's own start. */
export const HOME = labelOf(enc.encode("holospace/home/1"));
const PROJECTS = "holospace-home-projects";
const PROJECT_ID = /^[0-9a-f]{64}$/;
const say = (text) => { $("status").textContent = text; };
// Words paired with the person's own Browser opens (agent-pairs.mjs): one record for the person, in this browser's store.
const pairsOf = (h) => (state.pairs ??= openPairs({ store: h.store, kernels: h.kernels, where: () => (panel.isOpen() ? panel.tabs().find((t) => t.active && t.kind === "web")?.url ?? null : null) }));
// The status line with an Undo for a pair just made.
const sayPaired = (h, event) => {
  const host = (() => { try { return new URL(event.action.url).host; } catch { return event.action.url; } })();
  const undo = document.createElement("button");
  undo.type = "button";
  undo.className = "status-undo";
  undo.textContent = "Undo";
  undo.addEventListener("click", async () => { await pairsOf(h).remove(event.words); say(`"${event.words}" no longer opens ${host}.`); });
  $("status").replaceChildren(document.createTextNode(`"${event.words}" now opens ${host}. `), undo);
};
const newId = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
/** A project's name from the person's first words: what `init --name` takes (lowercase letters, digits, dashes). */
export const nameOf = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").split("-").filter(Boolean).slice(0, 4).join("-").slice(0, 40) || "app";
const ageOf = (at) => { const m = Math.max(0, Math.round((Date.now() - at) / 60000)); return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };

/** What this browser remembers of the projects begun here: [{ id, name, at, chats: [{ title, at }] }], newest first. */
function remembered() {
  try { const list = JSON.parse(localStorage.getItem(PROJECTS) ?? "[]"); return Array.isArray(list) ? list.filter((p) => PROJECT_ID.test(p?.id ?? "")) : []; } catch { return []; }
}
const remember = (list) => { try { localStorage.setItem(PROJECTS, JSON.stringify(list.slice(0, 50))); } catch { /* not remembered */ } };

const state = { unread: new Set(), changed: new Map(), HOME, h: null, opening: null, toolchain: null, vault: null, open: null, voice: null, plugins: null, catalogue: null, sent: 0, ready: false, working: new Set(), visited: [""], at: 0 };
// The page's state is not offered as a global: the chat's frame is a page of this same origin, and a global would
// put the vault and the store one property away from any script that ever ran there. A test on a loopback address
// is given it, to read what the page did.
if (/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname)) globalThis.holospaceHome = state;

// Inside Hologram's window frame (window-frame.html frames this page as agents.html?framed): the frame draws the
// column and the strip, so this page shows the chat alone, tells the frame which projects this browser remembers and
// which is open, and opens the one the frame names. Only the page that frames it, of this same origin, is told or
// heard, and it may name only a project remembered here, or none (a new chat).
const FRAMED = window.parent !== window && new URLSearchParams(location.search).has("framed");
if (FRAMED) document.body.classList.add("framed");
// A chat begun by a message is named, for a person, by that first message's first words (to 40 characters, cut at a
// word, with an ellipsis); a project not begun so keeps its own name. The id stays the project's own.
function readableName(p) {
  const first = String((p.chats ?? []).at(-1)?.title ?? "").replace(/\s+/g, " ").trim();
  // Only a project named from its first message (its name that message as a slug) is renamed; any other keeps its own.
  const bare = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, "");
  const name = bare(p.name ?? "");
  if (!first || !name || !bare(first).startsWith(name)) return String(p.name ?? "");
  if (first.length <= 40) return first;
  const cut = first.slice(0, 40); const at = cut.lastIndexOf(" ");
  return `${(at > 20 ? cut.slice(0, at) : cut).replace(/[\s,.;:!?]+$/, "")}…`;
}
const tellFrame = () => {
  if (!FRAMED) return;
  window.parent.postMessage({ hologramFrame: 1, type: "chats", current: state.open?.id ?? "", list: remembered().map((p) => ({ id: p.id, name: readableName(p), agent: Boolean(p.agent), chats: (p.chats ?? []).length, changed: Number(state.changed.get(p.id) ?? 0), working: state.working.has(p.id), unread: state.unread.has(p.id) })) }, location.origin);
};
let subject = { name: "", text: "", beside: false, hint: "" };
const showSubject = () => {
  const inner = $("chat").contentDocument, box = inner?.querySelector(".composer");
  // Beside a page being browsed the chat is that page's assistant: its box at the foot, the page named over it.
  document.documentElement.classList.toggle("beside", subject.beside);
  inner?.documentElement?.classList.toggle("beside", subject.beside);
  if (!box) return;
  const words = box.querySelector("textarea");
  // The panel writes its own hint in the box as its mode changes: beside a page the frame's hint is kept over it.
  if (words) {
    const hint = () => { const want = subject.beside && subject.hint ? subject.hint : (words.dataset.own ?? words.placeholder); if (words.placeholder !== want) { if (!subject.beside) return; words.dataset.own = words.placeholder; words.placeholder = want; } };
    if (subject.beside) hint(); else if (words.dataset.own !== undefined && words.placeholder === subject.hint) words.placeholder = words.dataset.own;
    if (!words.dataset.watched) { words.dataset.watched = "1"; new inner.defaultView.MutationObserver(hint).observe(words, { attributes: true, attributeFilter: ["placeholder"] }); }
  }
  let chip = box.querySelector(":scope > .subject");
  if (!chip) {
    chip = inner.createElement("button"); chip.type = "button"; chip.className = "subject";
    chip.addEventListener("click", () => { const t = box.querySelector("textarea"); if (t && subject.text) { t.value = subject.text; t.dispatchEvent(new Event("input", { bubbles: true })); t.focus(); } });
    box.append(chip);
  }
  chip.hidden = !subject.name; chip.textContent = subject.name; chip.title = subject.text;
};
let atHome = false;
// Says again what the conversation shows, changed or not: the frame asks for a new chat or Home and may have guessed.
let retell = () => {};
// The frame draws Home over this page only while the conversation shows nothing: it is told whenever that changes,
// whatever put something there (a message, the talk card, an approval).
if (FRAMED) $("chat").addEventListener("load", () => {
  const thread = $("chat").contentDocument?.querySelector(".thread");
  if (!thread) return;
  let was = null;
  const tell = () => { const some = thread.childElementCount > 0; document.documentElement.classList.toggle("chatting", some); if (phone) showPhone(); if (some === was) return; was = some; window.parent.postMessage({ hologramFrame: 1, type: some ? "begun" : "empty" }, location.origin); };
  new MutationObserver(tell).observe(thread, { childList: true });
  retell = () => { was = null; tell(); };
  tell();
});
// The frame's "over" height, kept for a reload of the chat (below, the frame's messages).
let overTop = null;
// On a phone the page draws its own floating header (agents.html #phone-head), so it knows how far it floats over the
// chat and tells the chat that, in place of the frame's "over".
let phone = false;
const phoneOver = () => `${Math.max(0, Math.round($("phone-head").getBoundingClientRect().bottom - $("chat").getBoundingClientRect().top))}px`;
function showPhone() {
  document.documentElement.classList.toggle("phone", phone);
  const inner = $("chat").contentDocument?.documentElement;
  inner?.classList.toggle("phone", phone);
  // The header's height is measured only while it is drawn; until then the chat keeps its own phone default (56px).
  const drawn = phone && getComputedStyle($("phone-head")).display !== "none";
  const top = drawn ? phoneOver() : phone ? null : overTop;
  if (top) inner?.style.setProperty("--chat-over-top", top); else inner?.style.removeProperty("--chat-over-top");
}
if (FRAMED) $("chat").addEventListener("load", showPhone);
if (FRAMED) window.addEventListener("resize", () => { if (phone) showPhone(); });
// The left button opens the frame's side drawer (chats and the menu), as in the owner's reference; its badge counts unread chats.
if (FRAMED) $("ph-menu-open").addEventListener("click", () => window.parent.postMessage({ hologramFrame: 1, type: "menu" }, location.origin));
if (FRAMED) $("ph-menu").addEventListener("click", () => find.open());
if (FRAMED) $("chat").addEventListener("load", () => { showSubject(); $("chat").contentDocument?.documentElement?.classList.toggle("athome", atHome); });
// ---- one bridge, to Q ------------------------------------------------------------------------------------------------
// In the frame, an outside agent on this computer pairs with Q here: this page holds the bridge's one socket and serves
// the tools of the open chat's session (agent-bridge.mjs, agent-mcp.mjs), every call decided by Q's rules. The frame
// holds no socket: it shows the one pairing card and each per-call yes, and answers with the person's press. Nothing
// here decides; the person's answer, given in the frame, is passed to the tab as its approve and confirm.
let bridge = null, frameAsks = 0;
// The frame's actions, as Q's tools: one act per call the tool word allowed, answered by the frame. At most 16 wait,
// as the frame takes; one unanswered in a minute is given up.
let acts = 0;
// The frame says it answers acts ({ type: "acts", version: 1 }); until then its tools are neither listed nor posted.
let frameActs = false;
const actWaits = new Map();
function frameAct(name, input) {
  if (actWaits.size >= 16) return Promise.resolve({ ok: false, error: "too many frame actions are waiting" });
  const id = `act-${++acts}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => { actWaits.delete(id); resolve({ ok: false, error: "the frame did not answer within 60 s" }); }, 60000);
    actWaits.set(id, { resolve, timer });
    window.parent.postMessage({ hologramFrame: 1, type: "act", id, name, input }, location.origin);
  });
}
const frameWaits = new Map(); // id -> { resolve, type }
function askFrame(type, body) {
  const id = `bridge-${++frameAsks}`;
  return new Promise((resolve) => { frameWaits.set(id, { resolve, type }); window.parent.postMessage({ hologramFrame: 1, type, id, ...body }, location.origin); });
}
/** Every card still waiting is taken away and answered no: the bridge left, or the page let it go. */
function dropFrameAsks() {
  for (const [id, w] of frameWaits) { frameWaits.delete(id); window.parent.postMessage({ hologramFrame: 1, type: w.type, id, done: true }, location.origin); w.resolve({ ok: false }); }
}
const BRIDGE_CLASSES = new Set(["read", "write", "network"]);
/** What a call does, as text for the person: a command as written, else its arguments; at most 300 characters. */
// The words of "Always allow" rules, as the card and Settings → Agents show them.
const RULE_WORDS = { "machine.type": "typing in Linux", "machine.key": "key presses in Linux", "machine.point": "clicks and pointing in Linux" };
const scopeOf = (rules) => `for ${rules.map((r) => RULE_WORDS[r.tool] ?? `'${String(r.prefix ?? r.tool).slice(0, 40)}' commands${r.tool === "machine.run" ? " in Linux" : ""}`).join(", ")} from this agent`.slice(0, 120);
// The bridge's link, made once: its state is told to the frame (the card, Settings → Agents, the Connect button).
function bridgeOf() {
  bridge ??= (() => {
    const link = bridgeLink({ kernels: state.h.kernels, tools: () => state.open?.ai?.tools ?? null, skill: () => state.toolchain?.skill?.().catch(() => null) ?? null });
    link.onState((s) => {
      if (s.at !== "pairing" && s.at !== "paired") dropFrameAsks();
      window.parent.postMessage({ hologramFrame: 1, type: "bridge", at: s.at, ...(s.allowed ? { allowed: s.allowed } : {}), ...(s.reason ? { reason: String(s.reason).slice(0, 200) } : {}) }, location.origin);
    });
    return link;
  })();
  return bridge;
}
// The card is told what "Always allow" would keep (its words, as scope), or once: true when it may not be offered;
// the rules themselves are kept by the tab on the pairing (agent-mcp.mjs), never by the frame.
async function bridgeConfirm(fp, call) {
  const always = Array.isArray(call?.always) && call.always.length > 0;
  const answer = await askFrame("confirm", { tool: String(call?.tool ?? ""), summary: callSentence(call), ...(always ? { scope: scopeOf(call.always) } : { once: true }) });
  return answer.ok === true ? { ok: true, always: always && answer.always === true } : false;
}
// The project an agent works in: the open one, else the one used last; with none at all the person is told to start a
// chat, in words the frame shows.
async function bridgeProject() {
  if (state.open) return;
  const last = remembered().find((p) => !p.agent);
  if (!last) throw Object.assign(new Error("Start a chat first: an agent works in a chat's project, and there is none yet."), { code: "bridge.agent" });
  await choose(last.id);
  if (!state.open) throw Object.assign(new Error(`The project ${readableName(last)} did not open, so there is nothing for an agent to work in.`), { code: "bridge.agent" });
}
async function connectBridge(port) {
  await bridgeProject();
  await bridgeOf().connect(port, {
    approve: async (fp) => {
      const answer = await askFrame("pair", { name: "An agent on this computer", fingerprint: String(fp) });
      // Control and "without asking" are only ever the person's ticks on that card; anything else is no.
      return answer.ok === true && BRIDGE_CLASSES.has(answer.allowed) ? { allowed: answer.allowed, controls: answer.controls === true, unasked: answer.unasked === true } : null;
    },
    confirm: bridgeConfirm,
  });
}
// After a reload the agent the person paired is connected again with no press: keep() dials the remembered pairing
// (and again, with backoff, whenever the link ends) and never asks; a key not paired is refused with no card. It gives
// false when nothing is remembered. The project it works in is opened only when there is a pairing to keep.
async function keepBridge() {
  await library();
  const link = bridgeOf();
  if (typeof link.keep !== "function") return false;
  if (!link.keep(undefined, { confirm: bridgeConfirm })) return false;
  await bridgeProject().catch(() => {});
  return true;
}
if (FRAMED) window.addEventListener("message", (event) => {
  if (event.source !== window.parent || event.origin !== location.origin || event.data?.hologramFrame !== 1) return;
  // The person's answer on the frame's card, for the one card it names.
  if (event.data.type === "paired" || event.data.type === "confirmed") {
    const w = frameWaits.get(event.data.id);
    if (w && w.type === (event.data.type === "paired" ? "pair" : "confirm")) { frameWaits.delete(event.data.id); w.resolve({ ok: event.data.ok === true, always: event.data.always === true, allowed: event.data.allowed, controls: event.data.controls === true, unasked: event.data.unasked === true }); }
    return;
  }
  if (event.data.type === "acts") { frameActs = event.data.version === 1; return; }
  // Settings → Agents: the pairings kept on this device and their "Always allow" rules; Disconnect drops a pairing
  // with its rules, and a rule taken back asks again for calls of its kind. Only the person's frame sends these.
  if (event.data.type === "agents" || event.data.type === "unrule" || event.data.type === "agentForget") {
    (async () => {
      if (event.data.type === "unrule") await bridge?.unrule?.(String(event.data.fp ?? ""), String(event.data.id ?? ""));
      if (event.data.type === "agentForget") bridge?.forget?.(String(event.data.fp ?? ""));
      const list = (bridge?.pairings?.() ?? []).filter((p) => p.live).map((p) => ({ fp: p.fp, allowed: p.allowed, controls: p.controls, unasked: p.unasked, rules: p.rules.map((r) => ({ id: `${r.tool} ${r.prefix ?? ""}`.trim(), tool: r.tool, scope: scopeOf([r]) })) }));
      window.parent.postMessage({ hologramFrame: 1, type: "agents", list }, location.origin);
    })().catch(() => {});
    return;
  }
  // The frame's answer to one act Q's session decided (agent-frame-tools.mjs).
  if (event.data.type === "acted") {
    const w = actWaits.get(event.data.id);
    if (w) { actWaits.delete(event.data.id); clearTimeout(w.timer); w.resolve(event.data.ok === true ? { ok: true, result: event.data.result ?? null } : { ok: false, error: String(event.data.error ?? "refused") }); }
    return;
  }
  // The frame's "Connect an agent" (a port on this computer) and its "Disconnect".
  if (event.data.type === "connect") {
    if (event.data.on === false) { bridge?.close(); return; }
    const port = Number(event.data.port ?? 7358);
    connectBridge(port).catch((error) => window.parent.postMessage({ hologramFrame: 1, type: "bridge", at: "unreachable", reason: String(error?.message ?? error).slice(0, 200) }, location.origin));
    return;
  }
  // The frame's theme: this page and the chat it frames take its name; their style sheets have the colours.
  if (event.data.type === "theme" && /^(dark|light|immersive)$/.test(event.data.theme)) { document.documentElement.dataset.theme = event.data.theme; kept = event.data; paint(document.documentElement); const inner = $("chat").contentDocument?.documentElement; if (inner) { inner.dataset.theme = event.data.theme; paint(inner); } return; }
  // "Keys and models" in the frame: this page's own settings (keys, models, MCP servers, outside agents), which the
  // frame cannot reach by the Customize button, since the column that holds it is not shown when framed.
  if (event.data.type === "keys") { $("customize").click(); return; }
  // Q's mark pressed in the frame: the person's own press, so the panel presses its microphone button as they would.
  // How far the frame's own controls float over the top of this chat, in CSS pixels: the thread fades out under them
  // (agents-panel.css, phones). A number from 0 to 200 only.
  if (event.data.type === "over") {
    const top = Number(event.data.top);
    if (Number.isFinite(top) && top >= 0 && top <= 200) { overTop = `${Math.round(top)}px`; showPhone(); }
    return;
  }
  // The frame's size class: on a phone this page draws its floating header and the chat its phone look.
  if (event.data.type === "phone") { phone = event.data.on === true; showPhone(); return; }
  // How many chats are unread, from the rows this page posts: the back button's badge, drawn only above 0.
  if (event.data.type === "unread") {
    const n = Number(event.data.count), badge = $("ph-unread");
    const shown = Number.isInteger(n) && n > 0;
    badge.hidden = !shown; badge.textContent = shown ? (n > 99 ? "99+" : String(n)) : "";
    return;
  }
  if (event.data.type === "talk") { post({ type: "talk" }); return; }
  if (event.data.type === "home") {
    atHome = event.data.on === true;
    document.documentElement.classList.toggle("athome", atHome); // the phone's floating header is not drawn on Home
    // Going Home closes the voice's card, as Not now does; nothing else in the chat is touched.
    if (atHome) post({ type: "dismiss" });
    $("chat").contentDocument?.documentElement?.classList.toggle("athome", atHome); retell(); return;
  }
  if (event.data.type === "newAgent") { $("new-agent")?.click(); return; }
  // A tab of the frame whose view this page has (changes, files, the terminal): this page's own panel shows it
  // beside the chat, or instead of it; no kind, and the panel is put away. The frame's strip is the one tab strip.
  if (event.data.type === "panel") { const kind = event.data.kind; frameKind = ["changes", "file", "terminal", "session", "preview", "web"].includes(kind) ? kind : null; if (["changes", "file", "terminal", "session", "preview", "web"].includes(kind)) panel.showKind(kind, event.data.wide === true); else panel.hide(); return; }
  // The frame's address bar is the one address bar: what was typed there is gone to in the Browser tab.
  if (event.data.type === "nav" && typeof event.data.what === "string") { panel.nav(event.data.what); return; }
  if (event.data.type === "go" && typeof event.data.text === "string") { frameKind = "web"; panel.go(event.data.text.slice(0, 2000)); return; }
  // "Ask Q" in the frame: the matter is put in the chat's box, for the person to read and send. Text only, bounded.
  if (event.data.type === "ask" && typeof event.data.text === "string") {
    const box = $("chat").contentDocument?.querySelector(".composer textarea");
    if (box) { box.value = event.data.text.slice(0, 600); box.dispatchEvent(new Event("input", { bubbles: true })); box.focus(); }
    retell();
    return;
  }
  // The page in view beside the chat: named on a chip over the box, which puts the ask about it in the box when
  // pressed. The name is that page's own text: set as text, never as markup, and bounded.
  if (event.data.type === "subject" && typeof event.data.name === "string" && typeof event.data.text === "string") { subject = { name: event.data.name.slice(0, 120), text: event.data.text.slice(0, 600), beside: event.data.beside === true, hint: String(event.data.hint ?? "").slice(0, 60) }; showSubject(); return; }
  if (event.data.type !== "open") return;
  const id = String(event.data.id ?? "");
  if (id === "" || remembered().some((p) => p.id === id)) choose(id).catch(() => {});
});

async function library() {
  // One opening, however many ask at once: two would each open the store, and the second would be left read only.
  state.opening ??= openHolospace({ reprove: "pinned" });
  state.h ??= await state.opening;
  state.toolchain ??= state.h.toolchain();
  if (!state.vault) {
    const secrets = secretsOf(new Worker(scriptURL("./secret-worker.bundle.mjs"), { type: "module" }));
    state.vault = { send: (name, url, init, options) => secrets.send(name, url, init, options), secrets };
  }
  return state.h;
}

/** The settings an agent in `space` works under: the person's own for it, with each team policy applied (HK-35). */
async function settingsFor(h, space) {
  let own = await readSettings(h.store, space);
  // A project with no settings of its own (one opened before the person granted anything: Hologram itself, say) works
  // under the person's own, as given on this page, with no trust in its files: its skills are asked about as ever.
  // Before, such a project had none, and a model granted in Customize was never called there.
  if (!own && space !== HOME) { const home = await readSettings(h.store, HOME); own = home ? { ...home, trust: undefined } : null; }
  if (!own) return null;
  // The models and keys the person grants in Customize are theirs everywhere: a project, which kept a copy of them when
  // it began, also has every one granted since (and keeps its own).
  if (space !== HOME) {
    const home = await readSettings(h.store, HOME);
    const union = (a = [], b = [], key = (x) => x) => [...new Map([...b, ...a].map((x) => [key(x), x])).values()];
    if (home) own = { ...own, models: union(own.models, home.models, (m) => m.model), secrets: union(own.secrets, home.secrets) };
  }
  return (await effectiveSettings({ kernels: h.kernels, store: h.store, space, settings: own, verify: async () => { throw new Error("no Prism ID"); }, origin: location.origin })).settings;
}

/**
 * The person's plugins (agent-plugins.mjs), one registry for this page: kept in the settings given on this page, so
 * every project has them, as it has the models granted here. Each is installed by the extend word on the person's yes.
 */
/** The catalogue (agent-catalogue.mjs), read from this site when first searched. */
const catalogueOf = () => (state.catalogue ??= openCatalogue({ load: () => fetch(new URL("./catalogue.json", import.meta.url)).then((r) => r.json()) }));

/** The skills the person added (AI settings, Skills): each one's text, from the store by its label, for every session. */
async function skillsOf(h) {
  const own = await readSettings(h.store, HOME);
  const out = [];
  for (const k of own?.skills ?? []) {
    const bytes = await h.store.getBlob(k.label);
    if (bytes && labelOf(bytes) === k.label) out.push({ name: k.name, description: k.description ?? "", text: new TextDecoder().decode(bytes) });
  }
  return out;
}

/** The person's Add on a catalogue skill: fetched at its pin and decided by the kernel's words (agent-catalogue.mjs). */
async function addSkillNamed(h, name) {
  const record = await catalogueOf().find("skill", name);
  if (!record) return { answer: "missing", why: `${name} is not in the catalogue` };
  const own = await readSettings(h.store, HOME);
  return addSkill({ kernels: h.kernels, store: h.store, record, privacy: own?.privacy ?? "open", ask: askWord });
}

async function pluginsOf(h) {
  return (state.plugins ??= (async () => {
    const own = await readSettings(h.store, HOME);
    return openPlugins({ kernels: h.kernels, store: h.store, records: own?.plugins ?? [],
      settings: async () => { const s = await readSettings(h.store, HOME); return { allowed: s?.allowed ?? "write", hosts: s?.web?.hosts ?? [], trust: "granted" }; },
      onChange: async (records) => { const s = await readSettings(h.store, HOME); if (s) await writeSettings(h.store, HOME, { ...s, plugins: records }); } });
  })());
}

// ---- Q's desk ----------------------------------------------------------------------------------------------------------
/** The person's day, stored (agent-budget.mjs): one for every project of this page. */
const budgetOf = (h) => (state.budget ??= storedBudget({ kernels: h.kernels, store: h.store, key: "person", settings: () => readSettings(h.store, HOME) }));
/** What the measurements of docs/Q-BOT-PHASE1.md read: milliseconds, each written once when it happens. */
state.timings = {};
const holdWatchers = new Set();
/**
 * One project's desk: who holds its terminal and its app (the hold word decides), the step the agent is on said in
 * one plain line, and the project's built app for the App tab.
 */
function deskOf(h) {
  const hold = openHold({ kernels: h.kernels });
  const desk = { hold, built: null, frame: null, driven: null, stopView: null,
    /** The mounted View, for the agent's view tools, or null when none is on screen. */
    view: () => (desk.driven && desk.frame?.isConnected && !desk.frame.hidden ? desk.driven : null),
    step(id, step) {
      if (state.open?.id !== id) return;
      panel.follow(step);
      const what = String(step.input?.path ?? step.input?.command ?? step.input?.dir ?? step.input?.name ?? "").slice(0, 80);
      // A step refused because the person holds the surface is said as waiting, in the desk's words.
      const held = step.phase === "done" && step.surface && /^held:/.test(String(step.answer));
      if (state.streaming != null && (step.phase === "start" || held)) post({ type: "stream", stream: state.streaming, kind: "progress", text: held ? sayWith(DESK, "step.held", { what: step.surface === "view" ? "app" : "terminal" }) : sayWith(DESK, DESK[`step.${step.name}`] ? `step.${step.name}` : "step.other", { what: what || step.name }) });
    } };
  hold.watch((surface, holder, { ms }) => { if (holder === "person") state.timings.takeover = ms; for (const f of holdWatchers) f(surface, holder); });
  return desk;
}
/** The open project's hold, as the panel takes it: with no project open the agent holds, and nothing is asked. */
const holdNow = Object.freeze({
  holder: (surface) => state.open?.desk.hold.holder(surface) ?? "agent",
  take: (surface) => state.open?.desk.hold.take(surface),
  handBack: (surface) => state.open?.desk.hold.handBack(surface),
  personInput: (surface) => state.open?.desk.hold.personInput(surface),
  watch: (f) => { holdWatchers.add(f); return () => holdWatchers.delete(f); },
});
/**
 * The open project's built app, mounted in the App tab's frame: the newest holo Q built (else the person's own
 * build), opened by the launch verdict as every app is, and shown only when it verifies. Its View is sealed off as
 * every View is (view.mjs), and its requests are answered by the verified app.
 */
async function mountApp(frame) {
  const project = state.open;
  if (!project) return { shown: false, why: "none" };
  const holo = /(^|\/)\.prism\/build\/[^/]+\.holo$/;
  let bytes = null;
  for (const workspace of [project.desk.built, project.space.workspace]) {
    if (!workspace || bytes) continue;
    const found = (await walk(workspace, { path: "", limit: 4000 }).catch(() => [])).filter((e) => !e.dir && holo.test(e.path));
    if (found.length) bytes = await workspace.readFile(found[0].path).catch(() => null);
  }
  if (!bytes) return { shown: false, why: "none" };
  const opened = await state.h.open(new Uint8Array(bytes));
  if (opened.verdict !== "verified") return { shown: false, why: "blocked" };
  if (!opened.view) return { shown: false, why: "none" };
  const { driveView, mountView, serveIntents, serveTouched, viewDocument, viewFiles } = await import("./view.mjs");
  const runner = state.h.run(opened);
  project.desk.stopView?.();
  const stops = [serveIntents(frame, async (request) => (await runner.step(request)).at(-1) ?? ""),
    // The person's own press or key in the app takes it (the hold word decides): Q's next input there is refused.
    serveTouched(frame, () => { if (project.desk.hold.holder("view") !== "person") project.desk.hold.personInput("view"); })];
  project.desk.stopView = () => { for (const stop of stops) stop?.(); };
  await mountView(frame, viewDocument(viewFiles(opened.view), { local: {} }));
  project.desk.frame = frame;
  project.desk.driven = driveView(frame);
  return { shown: true };
}
/** What the agent produced in the open project (agent-library.mjs): what is on its branch, then what was kept. */
async function libraryNow() {
  const project = state.open;
  if (!project) return [];
  const changed = await door("ai.review", {}).catch(() => []);
  return project.library.list(changed.map((f) => ({ path: f.path, deleted: f.change === "deleted" })));
}
/** A file as it is on the agent's branch, when the branch holds one the person has not kept; else null. */
async function branchFile(path) {
  const project = state.open;
  if (!project) return null;
  const changed = await door("ai.review", {}).catch(() => []);
  if (!changed.some((f) => f.path === path)) return null;
  try { const bytes = project.ai.branch.vfs.fs.readFile(`/workspace/${path}`); return typeof bytes === "string" ? enc.encode(bytes) : bytes; } catch { return null; }
}
/** What is kept of a project is removed from this browser: its files, its conversation, its Library, its place in the list. */
async function forgetProject(id) {
  const h = await library();
  const space = await h.blank({ id }).catch(() => null);
  if (space) for (const e of await walk(space.workspace, { path: "", limit: 20000 }).catch(() => [])) if (!e.dir) await space.workspace.delete(e.path).catch(() => null);
  await h.store.deleteTag?.(`agent/${transcriptOf(id)}`, "head").catch?.(() => null);
  await openLibrary({ store: h.store, key: id }).clear().catch(() => null);
  remember(remembered().filter((p) => p.id !== id));
  if (localStorage.getItem(LAST) === id) localStorage.removeItem(LAST);
}
/** The agent last open here: opened again after a reload, with its conversation. */
const LAST = "holospace-home-agent";
/** The transcript chain a project's conversation is kept in. */
const transcriptOf = (id) => `home-${String(id).slice(0, 40)}`;

/** A project of the person's, begun here (id given: one begun before) and, when new, started with prism-code's init. */
async function projectFor(id, firstWords) {
  const h = await library();
  const fresh = id === "";
  if (fresh) {
    // Whether a new project begins is the start word's: asked as the start page asks it.
    const word = String(await h.kernels.start.decide("nothing shown new"));
    if (word !== "project") throw Object.assign(new Error(`the start word answered ${word}`), { code: "home.start" });
    id = newId();
  }
  const space = await h.blank({ id });
  let name = remembered().find((p) => p.id === id)?.name ?? nameOf(firstWords);
  if (fresh) {
    say("Starting a new app…");
    const out = [];
    const told = (bytes) => out.push(new TextDecoder().decode(bytes));
    const ran = await space.shell({ toolchain: state.toolchain }).run(`init . --name ${name}`, { out: told, err: told });
    if (ran.status !== 0) throw Object.assign(new Error(`init did not finish: ${out.join("").slice(-300)}`), { code: "home.init" });
    // A new project begins with the settings the person gave on this page: their own grants, on their own start.
    const mine = await readSettings(h.store, HOME);
    // Begun here by init from the person's own words, the project's files are the person's: trusted.
    if (mine && !(await readSettings(h.store, space.id))) await writeSettings(h.store, space.id, { ...mine, trust: "granted" });
    remember([{ id, name, at: Date.now(), chats: [] }, ...remembered().filter((p) => p.id !== id)]);
  }
  // The agent's verbs run in a project holospace of its own, never in the person's workspace (agent-host.mjs execFor).
  // Each branch has one of its own (Q's and each helper's), so one branch's files never reach another's verbs.
  const desk = deskOf(h);
  const execFor = async (branch) => {
    const own = labelOf(enc.encode(`holospace/agent-project/1 ${space.id}${branch.repository === "agent/ide" ? "" : ` ${branch.repository}`}`)).slice("blake3:".length);
    const project = await h.project({ files: { "prism.project": enc.encode(`id = "${own}"\n`) } });
    // Where Q's own builds are written: the App tab shows the newest build that verifies (mountApp).
    if (branch.repository === "agent/ide") desk.built = project.workspace;
    return prismExec({ project, shell: project.shell({ toolchain: state.toolchain }), branch });
  };
  // A named agent (agent-roster.mjs) is this project's own module: its name is who answers, and its class only narrows Q's.
  const entry = remembered().find((p) => p.id === id);
  const named = entry?.agent ? await space.workspace.readFile(pathOf(entry.name)).then((bytes) => readAgent(new TextDecoder().decode(bytes)), () => null) : null;
  // Read from the project each time it is asked: a change of the agent's details counts from its next request.
  const box = { agent: named };
  // Q's phrase book (agent-phrases.mjs): asked only while the Browser tab is in front, with the person's taught phrases
  // read from their home settings at each run, so a phrase taught anywhere holds in every project at once.
  // Paired phrases (agent-pairs.mjs) join the taught ones; a miss, a model's tool use and each use are reported to it.
  const pairs = pairsOf(h);
  // The person's skills on this device (q-skills.mjs): one list for every project, kept in this device's store.
  const toolNames = { now: new Set() };
  const skills = skillsKept(h, () => toolNames.now);
  // A fresh device has no saved settings: its phrases and skills still answer, with no model (the model alone needs a grant).
  const phrased = (s) => ({ ...(s ?? {}), browserInView: () => panel.isOpen() && panel.tabs().some((t) => t.active && t.kind === "web"),
    phrases: async () => phraseBook([...((await readSettings(h.store, HOME))?.phrases ?? []), ...(await pairs.records())]),
    missed: (words) => pairs.missed(words), acted: () => pairs.acted(), used: (words, ok) => pairs.used(words, ok).catch(() => null), keptSkills: skillSettings(skills) });
  const settingsNow = async () => { const s = await settingsFor(h, space.id); const a = box.agent; return phrased(s && a ? { ...s, allowed: classWithin(a, s.allowed ?? "write"), agentName: a.name, agentRole: a.role } : s); };
  // LexLean on the person's own files as they stand (agent-lexlean.mjs), as the editor has it: for the File tab of
  // the right panel, and for Tab's check where an editor is attached. The project is the folder that holds a model.
  const projectOf = async (path) => {
    const parts = String(path).split("/").slice(0, -1);
    for (let n = parts.length; n >= 0; n -= 1) { const dir = parts.slice(0, n).join("/"); if (!(await projectIn(space.workspace, dir)).error) return dir; }
    return null;
  };
  const check = editorCheck({ lexlean: (o) => state.toolchain.lexlean({ workspace: space.workspace, ...o }), explain: (codes) => state.toolchain.explain(codes), projectOf });
  const setTrust = trustSetter(h, space);
  const { ai: agent, live } = await pageAgent({ kernels: h.kernels, store: h.store, workspace: space.workspace, vault: state.vault, settings: settingsNow, execFor, check,
    // Each project's conversation is a chain of its own, so it is found again after a reload (agent-session.mjs restore).
    transcript: transcriptOf(id),
    // The day's budget is the person's, stored once for every project (the budget word, HK-98).
    budget: budgetOf(h),
    // The app's Linux machines, as Q's tools (linux-machines.mjs): an agent paired with Q runs and looks through them.
    machines: frameMachines(),
    // The app's View and who holds the input (the hold word, HK-97): each step is also told to the panel, which follows it.
    // In the frame, its tabs and Browser are Q's tools too (agent-frame-tools.mjs), each decided by the tool word first;
    // they sit inside the skills, so a skill may name them.
    wrap: (tools, settings) => withSkillNames(withSkills(((t) => (FRAMED ? withFrameTools(t, { act: frameAct, kernels: h.kernels, offline: () => navigator.onLine === false, ready: () => frameActs }) : t))(withWebTools(withHold(withDriveTools(tools, { view: () => desk.view(), mode: () => settings?.runMode ?? "ask", allowlist: () => settings?.allowlist ?? [] }), desk.hold, { onStep: (step) => desk.step(id, step) }),
      // The Browser tab, Q's to open, read and rewrite (agent-web-tools.mjs): hosts the person granted or opened.
      { web: panel.web, hands: panel.hands, names: namesHands({ frame: () => document.querySelector("iframe.q-names"), open: namesFrame }), granted: () => [...(settings?.web?.hosts ?? []), ...panel.web.hosts()], mode: () => settings?.runMode ?? "ask", allowlist: () => settings?.allowlist ?? [] })), { skills }), toolNames),
    plugins: await pluginsOf(h), catalogue: catalogueOf(), skills: () => skillsOf(h), onHelpers: (helpers) => { if (state.open?.id === id) post({ type: "helpers", helpers }); } });
  const ai = Object.freeze({ ...agent, setTrust });
  // A project open is where a check is about to be asked: what the first one needs (LexLean compiled, Lean's kernel
  // and its library opened) is made ready now, out of sight, as space.mjs does once the editor is drawn. Without it
  // the first check of a visit paid for all of it: 4.3 s in Chromium, 16.8 s in Firefox (docs/SELF-EDIT-STRESS.md).
  setTimeout(() => { Promise.resolve().then(() => state.toolchain.warm?.()).catch(() => {}); }, 0);
  return { id, name, space, ai, live, desk, library: openLibrary({ store: h.store, key: id }), get agent() { return box.agent; }, set agent(a) { box.agent = a; } };
}

// ---- Hologram itself, as a project -----------------------------------------------------------------------------------
// Hologram is written as LexLean models, so building Hologram inside Hologram begins with that model open as a
// project (docs/SELF-EDIT-STRESS.md; self-source.mjs says what the model is and how the site names it by content).
// The frozen core among its files stays the door word's: an agent reads it and never writes it. It is read once;
// after that the project is the person's, opened like any other.
export const SELF_ID = labelOf(enc.encode("holospace/self/1")).slice("blake3:".length);

// Hologram's own screens follow their model (docs/AGENTS-INSIDE.md section 8, "the projection on save rather than by a
// command"). The settings screen is drawn from the projection built into the shell (ui-surfaces.mjs); once the person
// has kept a change to its model in their own Hologram project, the running screen is drawn from the model as they
// kept it, in this browser, with no build and no release. Who may do this is not decided here:
//   - only the project opened as Hologram itself (SELF_ID), which holds the model this site published by content,
//     and what the person has since kept in it: a project is not Hologram's by naming itself so;
//   - only what is in the person's stored project, which an agent reaches only through their Keep (the apply word);
//   - only a module LexLean accepts, drawn as LexLean checked it (its snapshot's term, projection.mjs), never read from its text;
//   - only when the door word (HK-92) says go: drawing is a two-way door, since the panel keeps the last version
//     that held, probes each new one, puts the last back when a form or a region is missing, and never draws again
//     a version that failed (agent-panel.mjs: the health window, and a quarantine that survives a reload).
// A model not changed since it was last drawn is not read or checked again: it is known by its label.
const SELF_SCREENS = Object.freeze({ "ui/app/src/AiSettingsSurface.lex.tex": () => settingsOpened });
const selfDrawn = new Map(); // path -> the label of the model last put to the screen
async function followSelf(consent = "none") {
  if (!remembered().some((p) => p.id === SELF_ID)) return [];
  const h = await library();
  const mine = state.open?.id === SELF_ID ? state.open.space : await h.blank({ id: SELF_ID });
  const out = [];
  for (const [path, screenOf] of Object.entries(SELF_SCREENS)) {
    const screen = await screenOf();
    if (!screen || typeof screen.surface !== "function") continue; // the screen is not open: it is drawn when it opens
    const bytes = await mine.workspace.readFile(path).catch(() => null);
    if (bytes === null) continue;
    const label = labelOf(bytes);
    if (selfDrawn.get(path) === label) continue;
    const text = new TextDecoder().decode(bytes);
    // LexLean's own word on the module, where it stands in the person's project (agent-lexlean.mjs).
    const projectOf = async (at) => { const parts = String(at).split("/").slice(0, -1); for (let n = parts.length; n >= 0; n -= 1) { const dir = parts.slice(0, n).join("/"); if (!(await projectIn(mine.workspace, dir)).error) return dir; } return null; };
    // The model as LexLean checked it: its word and its elements in one run (agent-lexlean.mjs editorSnapshot). What
    // is drawn is the surface's checked term (projection.mjs), never a reading of the module's text.
    const snapshot = await editorSnapshot({ lexlean: (o) => state.toolchain.lexlean({ workspace: mine.workspace, ...o }), projectOf, modelOf: async (dir) => (await projectIn(mine.workspace, dir)).model ?? null })({ path }).catch(() => null);
    const module = path.split("/").pop().replace(/\.lex\.tex$/, "");
    let projected = null;
    try { projected = snapshot ? surfacesOf(snapshot).find((s) => s.module === module) ?? null : null; } catch { projected = null; }
    const accepted = projected !== null;
    const said = accepted && isSurface(text) ? await decideDoor(h.kernels, { reversible: "yes", core: "no", principal: "person", consent, checks: "passed", alternative: "offered" }) : "refuse";
    if (said !== "go") { out.push({ path, label, drawn: false, why: accepted ? `the door word answered ${said}` : "LexLean does not accept the model as it is kept" }); say(`Hologram's own screen stays as it is: ${out.at(-1).why}.`); continue; }
    let drew = null;
    try { drew = await screen.surface(projected.elements); } catch (error) { drew = { refused: String(error?.message ?? error) }; }
    selfDrawn.set(path, label);
    out.push({ path, label, drawn: !drew?.refused, ...(drew?.refused ? { why: drew.refused } : {}) });
  }
  state.selfScreens = out;
  return out;
}
let openingSelf = null;
const openSelf = () => (openingSelf ??= (async () => {
  if (remembered().some((p) => p.id === SELF_ID)) return choose(SELF_ID);
  const h = await library();
  say("Reading Hologram's own model…");
  // From this site, by content (self-source.mjs): the index names each file's label, each label is fetched once from
  // this origin and held to itself. A site that publishes no index (a build made without git) has the model read
  // from its repository instead, each file held to its git id (github.mjs).
  // (On this machine a test names where GitHub's two addresses are answered from; nowhere else is that read.)
  const { repository: fromRepository = false, ...github } = state.selfFrom ?? {};
  let read = fromRepository ? null : await readSelf({ labelOf });
  const from = read ? "site" : "repository";
  if (!read) {
    const { readRepository } = await import("./github.mjs");
    read = await readRepository(SELF.repository, { ref: SELF.ref, store: h.store, keep: selfKeep, ...github });
  }
  const space = await h.blank({ id: SELF_ID });
  // A project already here (this browser forgot its list and kept its store) is the person's as it stands: nothing
  // of it is written over.
  if ((await space.workspace.readDirectory("").catch(() => [])).length === 0) {
    say(`Writing ${read.files.length} files of Hologram${read.commit ? ` at ${read.commit.slice(0, 7)}` : ""}…`);
    await space.workspace.writeFiles(read.files.map(([path, bytes]) => [path, bytes]));
  }
  // The person's own grants, as a project they begin has them. Its skills and custom agents are asked of the person
  // before they load, as any project's that the person did not write here are: no trust is given for them.
  const mine = await readSettings(h.store, HOME);
  if (mine && !(await readSettings(h.store, space.id))) await writeSettings(h.store, space.id, { ...mine });
  remember([{ id: SELF_ID, name: SELF.name, at: Date.now(), chats: [], source: { repository: SELF.repository, commit: read.commit, files: read.files.length, fetched: read.fetched, fromStore: read.fromStore, ms: read.ms } }, ...remembered().filter((p) => p.id !== SELF_ID)]);
  state.self = { from, commit: read.commit, files: read.files.length, fetched: read.fetched, fromStore: read.fromStore ?? 0, fetchMs: read.ms };
  return choose(SELF_ID);
})().catch((error) => { say(`Hologram's own model was not opened: ${error?.message ?? error}`); }).finally(() => { openingSelf = null; }));

// ---- the panel, served as the editor's extension serves it ----------------------------------------------------------
const frame = () => $("chat").contentWindow;
const post = (message) => frame().postMessage(message, location.origin);
// (With no project open, a call is refused as a promise is, so whoever asked can catch it: while one project is being
// left for another there is a moment with none.)
const door = (call, args) => (!state.open ? Promise.reject(Object.assign(new Error("no project is open"), { code: "home.project" })) : answer({ kernels: state.h.kernels, walled: true, space: { workspace: state.open.space.workspace, storage: state.open.space.storage }, build: {}, ai: state.open.ai, voice: state.voice, notify: (value) => { post({ type: "stream", ...value }); followSurfaces(value); } }, call, [args]));

// A surface module (an interface as LexLean data, surface.mjs) of the open project as the agent's branch has it: the
// one named, else the project's first by path. What the right panel's Preview draws (agents-aside.mjs).
function surfaceOf(path = null) {
  const open = state.open;
  if (!open?.ai?.branch?.vfs) return null;
  const text = (vfs, rel) => { try { const bytes = vfs.fs.readFile(`/workspace/${rel}`); return typeof bytes === "string" ? bytes : new TextDecoder().decode(bytes); } catch { return null; } };
  const found = (rel) => { const mine = text(open.ai.branch.vfs, rel); return mine !== null && isSurface(mine) ? { path: rel, text: mine, source: mine === text(open.live, rel) ? "project" : "branch" } : null; };
  if (path) return found(String(path).replace(/^\/+/, ""));
  for (const rel of [...filesOf(open.ai.branch.vfs, "/workspace").keys()].filter((p) => p.endsWith(".lex.tex") && !p.split("/").includes(".prism")).sort()) { const surface = found(rel); if (surface) return surface; }
  return null;
}
// Q's changes to a surface, as each lands on its branch: the Preview draws the branch's module at once, before its
// check and before it is kept, as the editor's preview does (ide-extension/extension.js followSurfaces).
function followSurfaces(value) {
  if (value?.kind !== "calls") return;
  for (const c of value.calls ?? []) {
    const path = c?.answer === "ok" && typeof c.result?.written === "string" ? c.result.written : null;
    if (path?.endsWith(".lex.tex") && surfaceOf(path)) panel.surfaceChanged(path).catch(() => {});
  }
}

// Talking to the agent (ide-voice.mjs; docs/SPEECH-TO-SPEECH.md): the panel's one microphone button. This page holds
// the microphone, the speech engines and the speaker, as space.html does for the editor, and they are loaded only at
// the person's first press: the address is not a literal, so the home's bundle does not carry them. The press goes
// through the same door (ai.voice), which the voice word decides; it needs no project, since the first thing said
// begins one, as the first thing typed does.
// What was said is offered to the window frame first (window-frame.mjs, its `heard`): it answers the words of the
// command it did, or none. Alone in a tab there is no frame, and a frame that does not answer in time did nothing.
let heardSay = "", heardN = 0;
const heardWaiting = new Map();
const HEARD_WAIT_MS = 800;
function heardByFrame(text) {
  heardSay = "";
  if (window.parent === window || !text.trim()) return Promise.resolve(false);
  const id = (heardN += 1);
  return new Promise((resolve) => {
    const done = (say) => { if (!heardWaiting.delete(id)) return; heardSay = say; resolve(Boolean(say)); };
    heardWaiting.set(id, done);
    setTimeout(() => done(""), HEARD_WAIT_MS);
    window.parent.postMessage({ hologramFrame: 1, type: "heard", id, text: text.slice(0, 400) }, location.origin);
  });
}
addEventListener("message", (event) => {
  if (event.source !== window.parent || event.origin !== location.origin || event.data?.hologramFrame !== 1 || event.data.type !== "heard") return;
  heardWaiting.get(event.data.id)?.(typeof event.data.say === "string" ? event.data.say.slice(0, 600) : "");
});
// Listening for Q's name (window-frame.mjs, QWake.lex.tex): the frame says when the person turned it on. While it is
// on, what the loop heard is put to the frame before the panel is told: only words that are for Q are shown and
// sent; the rest is let go here, and the loop goes back to listening. After Q was spoken to it attends for a little
// while, so the next thing said needs no name. With no frame, or no answer from it in time, nothing is for Q.
const ATTEND_MS = 8000;
const wake = { on: false, listening: false, until: 0, spoken: false, n: 0, waiting: new Map() };
function forQ(text) {
  const id = (wake.n += 1);
  return new Promise((resolve) => {
    const done = (got) => { if (wake.waiting.delete(id)) resolve(got); };
    wake.waiting.set(id, done);
    setTimeout(() => done({ verdict: "no", words: "" }), HEARD_WAIT_MS);
    window.parent.postMessage({ hologramFrame: 1, type: "wake", id, text: String(text).slice(0, 2000), attending: Date.now() < wake.until }, location.origin);
  });
}
addEventListener("message", (event) => {
  if (event.source !== window.parent || window.parent === window || event.origin !== location.origin || event.data?.hologramFrame !== 1 || event.data.type !== "wake") return;
  const d = event.data;
  if (typeof d.on === "boolean") {
    wake.on = d.on; wake.until = 0;
    // Turned on or off by the person just now: the panel presses its own microphone button, as they would.
    if (d.press === true && wake.on !== wake.listening) post({ type: "talk" });
    return;
  }
  wake.waiting.get(d.id)?.({ verdict: d.verdict === "yes" || d.verdict === "attend" ? d.verdict : "no", words: typeof d.words === "string" ? d.words.slice(0, 2000) : "" });
});
// What the voice loop tells, on its way to the panel.
function voiceTold(value) {
  if (value?.kind !== "voice" || !wake.on) return post({ type: "stream", ...value });
  if (value.event === "partial") return; // words not yet known to be for Q are not shown
  if (value.event === "state" && value.state === "listening" && wake.spoken) { wake.spoken = false; wake.until = Date.now() + ATTEND_MS; }
  if (value.event !== "heard") return post({ type: "stream", ...value });
  forQ(value.text).then((got) => {
    if (got.verdict === "yes") { wake.spoken = true; wake.until = Date.now() + ATTEND_MS; return post({ type: "stream", ...value, text: got.words }); }
    if (got.verdict === "attend") {
      wake.until = Date.now() + ATTEND_MS; wake.spoken = true;
      const out = state.voice?.speak({ mark: "voice" });
      if (out) { out.text("Yes?"); out.done(); return; }
    }
    state.voice?.call({ action: "hush" }).catch(() => {});
  });
}
let voiceOpening = null;
const voiceOf = () => (voiceOpening ??= (async () => {
  const h = await library();
  const { ideVoice } = await import(new URL("./ide-voice.mjs", import.meta.url).href);
  return (state.voice = ideVoice({ kernels: h.kernels, store: h.store }));
})().catch((error) => { voiceOpening = null; throw error; }));
const talk = async (args) => answer({ kernels: state.h.kernels, walled: true, space: { workspace: state.open?.space.workspace ?? null, storage: state.open?.space.storage ?? null }, build: {}, ai: state.open?.ai ?? {}, voice: await voiceOf(), notify: voiceTold }, "ai.voice", [args]);

async function review() {
  panel.refresh(); // what the agent's kept changes left in the project
  const files = await door("ai.review", {}).catch(() => []);
  state.changes = files.map((f) => ({ path: f.path, added: f.added, removed: f.removed }));
  if (state.open) state.changed.set(state.open.id, files.length);
  post({ type: "review", files: files.map((f) => ({ path: f.path, added: f.added, removed: f.removed, hunks: f.hunks.length })) });
  panel.refresh();
  return files;
}
function shown() {
  const project = state.open;
  // A new chat says nothing at the top; a project's chat is named by its project.
  $("title").textContent = project ? readableName(remembered().find((p) => p.id === project.id) ?? project) : "";
  $("ide").href = project ? `./space.html#new=${project.id}` : "./space.html#new";
  $("new-chat").setAttribute("aria-current", project ? "false" : "true");
  const list = remembered();
  const start = $("start");
  start.replaceChildren(new Option("Start from scratch", ""), ...list.map((p) => new Option(readableName(p), p.id)));
  start.value = project?.id ?? "";
  $("start-name").textContent = project ? (list.find((p) => p.id === project.id) ? readableName(list.find((p) => p.id === project.id)) : "This project") : "Start from scratch";
  // The person's named agents have their own list above (agents-roster.mjs); a project here is one that is not an agent's.
  agentsList.draw();
  side.draw({ list: list.filter((p) => !p.agent), current: project?.id ?? null, working: state.working, unread: state.unread, changes: state.changed });
  commands();
  panel.refresh();
  tellFrame();
  $("side-back").disabled = state.at <= 0;
  $("side-forward").disabled = state.at >= state.visited.length - 1;
  if (state.ready) post({ type: "history", chats: (list.find((p) => p.id === project?.id)?.chats ?? []).map((c) => ({ note: c.title, at: c.at })) });
}
async function choose(id, { visit = true } = {}) {
  if ((state.open?.id ?? "") === id) return;
  // Back and forward walk the chats visited, as a browser does: a new visit drops what was ahead.
  if (visit) { state.visited = [...state.visited.slice(0, state.at + 1), id].slice(-50); state.at = state.visited.length - 1; }
  state.open = null;
  state.changes = []; state.task = null; state.since = null;
  state.unread.delete(id);
  if (id !== "") {
    say("Opening the project…");
    state.choosing = projectFor(id, "");
    try {
      state.open = await state.choosing; say(""); offerModels().catch(() => {});
      // What Q's branch already holds is in the Session tab from the start (the chat shows it once asked).
      const opened = state.open;
      door("ai.review", {}).then((files) => { if (state.open === opened) { state.changes = files.map((f) => ({ path: f.path, added: f.added, removed: f.removed })); panel.refresh(); } }, () => {});
    } catch (error) { say(`Not opened: ${error?.message ?? error}`); } finally { state.choosing = null; }
  } else say("");
  // With no project open, a project's own view (its changes, files or terminal) has nothing to show: it is closed, and the
  // frame told (tellPanel, through onChange), whoever opened it, so Home is never split beside "No project".
  if (!state.open && ["changes", "file", "terminal"].includes(panel.kind())) panel.hide();
  // A reopened agent's conversation may already be on screen (state.early): it is not cleared for a new chat.
  if (state.early !== id) post({ type: "new" });
  shown();
  // The agent last open is the one a reload comes back to; "New chat" is Q's, and comes back to nothing.
  try { if (id !== "" && remembered().find((p) => p.id === id)?.agent) localStorage.setItem(LAST, id); else localStorage.removeItem(LAST); } catch { /* not remembered */ }
  await restoreChats();
}
/**
 * The open project's conversation, read back from its stored transcript chain (agent-session.mjs restore) and shown
 * in the panel as it was. Nothing is asked of a model, and nothing is sent anywhere.
 */
async function restoreChats() {
  const project = state.open;
  if (!project?.ai.restore || !state.ready) return;
  const t0 = performance.now();
  const chats = await project.ai.restore().catch(() => []);
  if (state.open !== project) return;
  // Shown already, read straight from the store while the project opened: the session now holds the same chats, so a
  // follow-up is sent with them, and nothing is drawn again.
  if (state.early === project.id) { state.early = null; return; }
  state.early = null;
  state.restoring = { t0, chats: chats.length };
  post({ type: "restore", chats: chats.filter((c) => c.chat), note: DESK["restore.note"], stopped: DESK["restore.stopped"], replace: true });
}

// A question handed over in the address (#ask=…): the desktop's Q sends what it cannot do itself here. It is put to
// the agent as if typed, once, and the address is cleared so a reload does not ask it again.
function askFromAddress() {
  const asked = new URLSearchParams(location.hash.slice(1)).get("ask");
  if (!asked?.trim() || !state.ready) return;
  history.replaceState(null, "", location.pathname + location.search);
  post({ type: "new", prompt: asked.trim().slice(0, 4000) });
}
window.addEventListener("hashchange", askFromAddress);

/** The open project's own commands (.cursor/commands), told to the panel for its / menu. */
async function commands() {
  const list = state.open ? await projectCommands(state.open.space.workspace).catch(() => []) : [];
  if (state.ready) post({ type: "commands", commands: list });
  // Its skills and custom agents that the extend word let load (agent-extend.mjs), by name; and its hooks, said
  // once: they are listed and never run.
  const found = state.open ? await door("ai.extensions", {}).catch(() => null) : null;
  const loaded = (list) => (list ?? []).filter((e) => e.state === "loaded").map(({ name, description }) => ({ name, description }));
  if (state.ready) post({ type: "extensions", skills: loaded(found?.skills), agents: loaded(found?.agents), asked: [...(found?.skills ?? []), ...(found?.agents ?? [])].filter((e) => e.state === "asked").length, servers: (found?.servers ?? []).filter((e) => e.state === "asked").length });
  if (found?.hooks?.length && state.hooksSaid !== state.open.id) { state.hooksSaid = state.open.id; say(`This project has ${found.hooks.length} hook${found.hooks.length === 1 ? "" : "s"}. Hooks are not run here: state one as a rule, or as a guarantee of the model.`); }
}

// Where the panel says an empty chat's composer is: the pickers are put just above it, and back in their row once
// something has been said.
// The chat's frame moves when the window is sized though the composer inside it does not: the pickers are placed again.
let placed = null;
window.addEventListener("resize", () => { if (placed) place(placed); });
function place(m) {
  placed = m;
  const where = $("where");
  const floating = m.fresh === true && Number.isFinite(m.top) && Number.isFinite(m.left);
  where.classList.toggle("floating", floating);
  if (!floating) { where.style.top = where.style.left = where.style.width = ""; return; }
  const frame = $("chat").getBoundingClientRect(), within = $("main").getBoundingClientRect();
  where.style.left = `${frame.left - within.left + m.left}px`;
  where.style.width = `${Math.max(0, frame.width - 2 * m.left)}px`;
  where.style.top = `${Math.max(0, frame.top - within.top + m.top - where.offsetHeight - 4)}px`;
}

// Cursor's model picker: Auto, then every model granted in the AI settings, offered when the panel is ready and again
// when the settings close (a model granted a moment ago is there). The one picked goes with each request; the session
// calls it with its own key, or refuses a name it has no grant for.
// A named agent with a model of its own (B11) uses it when the picker says Auto; a model picked for one request wins.
const picked = (m) => (typeof m.model === "string" && m.model !== "Auto" ? { model: m.model } : state.open?.agent?.model ? { model: state.open.agent.model } : {});
async function offerModels() {
  // In a project, the models its own session may call (what the menu offers is what a request reaches); before one is
  // open, the person's own grants.
  const models = state.open?.ai?.models ? await state.open.ai.models().catch(() => [])
    : ((await settingsFor(await library(), HOME).catch(() => null))?.models ?? []);
  post({ type: "models", models: models.map((x) => x.model) });
}

async function fromPanel(m) {
  if (m.type === "layout") { place(m); return; }
  try {
    if (m.type === "ready") {
      state.ready = true;
      state.timings.ready ??= performance.now();
      shown();
      askFromAddress();
      await offerModels();
      // After a reload, the agent that was open is opened again, with its conversation.
      const last = (() => { try { return localStorage.getItem(LAST); } catch { return null; } })();
      if (last && !state.open && !location.hash && remembered().some((p) => p.id === last && p.agent)) {
        state.reopened = true;
        // The conversation is read from the store as soon as the store is open, and shown while the project itself is
        // still being opened (its files mirrored, its branch opened): reading it needs no session (conversationsOf).
        state.early = last;
        $("start").value = last;
        { const p = remembered().find((x) => x.id === last); $("title").textContent = p ? readableName(p) : ""; }
        library().then(async (h) => {
          const t0 = performance.now();
          const chats = await conversationsOf(h.store, transcriptOf(last)).catch(() => []);
          if (state.early !== last || state.open) return;
          state.restoring = { t0, chats: chats.length };
          post({ type: "restore", chats: chats.filter((c) => c.chat), note: DESK["restore.note"], stopped: DESK["restore.stopped"], replace: true });
        }).catch(() => {});
        await choose(last);
      }
    } else if (m.type === "restored") {
      // The panel has drawn the conversation it was given: how long that took, and since the page began when it was the reload's own.
      if (state.restoring) { state.timings.restore = performance.now() - state.restoring.t0; if (state.reopened) { state.timings.restoredSinceLoad ??= performance.now(); } state.restoring = null; }
    } else if (m.type === "send" && m.voice === true && (await heardByFrame(String(m.text ?? "")))) {
      // Said, and plainly one of the frame's commands: the frame has done it, with no language model and no project
      // begun. Q says the command's own words back, where the loop is waiting for an answer, and the panel shows them.
      const said = `${heardSay}.`;
      const out = state.voice?.speak({ mark: "voice" });
      out?.text(said); out?.done();
      post({ type: "answer", id: m.id, result: { answer: said, calls: [] } });
    } else if (m.type === "send") {
      state.sent += 1;
      // A first message begins a conversation before its project is made: the frame is told at once, so it takes Home away now.
      if (FRAMED && !state.open) window.parent.postMessage({ hologramFrame: 1, type: "begun" }, location.origin);
      // The person's first message begins the project: from scratch, a new Prism app by init; else the one chosen.
      // (A project begun by the first message is where this visit now is, for back and forward.)
      // A project being opened (a reopened agent) is waited for: what is typed into its conversation is its own.
      if (!state.open && state.choosing) await state.choosing.catch(() => {});
      if (!state.open) {
        // With no model chosen at all, nothing could be sent, so no project is begun for it: a first question that
        // cannot be answered leaves nothing behind. Which model may answer is still the model word's, at the request.
        const granted = (await settingsFor(await library(), HOME).catch(() => null))?.models ?? [];
        if (granted.length === 0) throw Object.assign(new Error("No model is chosen yet, so nothing was sent. Choose one (the model that runs in this tab needs no key), then send this again."), { code: "agent.model", need: "model" });
        state.open = await projectFor($("start").value, m.text); state.visited[state.at] = state.open.id; shown(); offerModels().catch(() => {});
      }
      const project = state.open;
      say("");
      const files = (m.context ?? []).filter((c) => typeof c === "string");
      const mentions = (m.context ?? []).filter((c) => c && typeof c === "object" && !c.problems);
      const point = await door("ai.checkpoint", { note: String(m.text).slice(0, 80) }).catch(() => null);
      const list = remembered();
      const mine = list.find((p) => p.id === project.id);
      if (mine) { mine.chats = [{ title: String(m.text).slice(0, 80), at: Date.now() }, ...(mine.chats ?? [])].slice(0, 20); remember(list); shown(); }
      state.working.add(project.id); state.task = String(m.text).slice(0, 80); state.since = Date.now(); state.model = typeof m.model === "string" ? m.model : state.model; shown(); panel.refresh();
      state.streaming = m.id;
      const result = await (m.mode === "ask"
        ? door("ai.chat", { question: m.text, files, context: mentions, stream: m.id, voice: m.voice === true, ...(m.steer === "queue" || m.steer === "now" ? { steer: m.steer } : {}), ...(typeof m.chat === "string" ? { chat: m.chat } : {}), ...(Array.isArray(m.use) ? { use: m.use } : {}), ...picked(m) })
        : door("ai.run", { goal: m.text, files, context: mentions, mode: m.mode, stream: m.id, voice: m.voice === true, ...(m.steer === "queue" || m.steer === "now" ? { steer: m.steer } : {}), ...(typeof m.chat === "string" ? { chat: m.chat } : {}), ...(Array.isArray(m.use) ? { use: m.use } : {}), ...picked(m) })).finally(() => { state.working.delete(project.id); if (state.streaming === m.id) state.streaming = null; if (state.open?.id !== project.id) state.unread.add(project.id); shown(); panel.refresh(); });
      // A message sent now was handed to the run under way: it has no answer of its own.
      if (result?.steered === true) { post({ type: "steered", id: m.id }); return; }
      post({ type: "answer", id: m.id, result, checkpoint: point?.n ?? null });
      await review();
      shown();
    } else if (m.type === "call") {
      // One tool the person named (a slash command): called directly, judged by the tool word, with no model.
      // Like a first message, a first command begins the project (needing no model, as the call needs none).
      if (!state.open && state.choosing) await state.choosing.catch(() => {});
      if (!state.open) {
        try { state.open = await projectFor($("start").value, String(m.tool ?? "")); } catch (error) { post({ type: "error", id: m.id, message: String(error?.message ?? error) }); return; }
        state.visited[state.at] = state.open.id; shown();
      }
      const r = await door("ai.call", { tool: String(m.tool ?? ""), input: m.input ?? {}, mode: m.mode, stream: m.id }).catch((error) => ({ name: m.tool, answer: "refused", reason: String(error?.message ?? error) }));
      post({ type: "answer", id: m.id, result: { answer: directText(r), calls: [r] } });
      await review();
      shown();
    } else if (m.type === "voice") {
      // The answer to a press is told to the panel even when it is a refusal, so its button never stays waiting.
      const result = await talk({ action: m.action, approval: m.approval === true }).catch((error) => ({ answer: "refuse", message: String(error?.message ?? error) }));
      if (result?.answer === "listening") wake.listening = true; else if (result?.answer === "stopped") wake.listening = false;
      post({ type: "voice", result });
    } else if (m.type === "files") {
      if (!state.open) { post({ type: "files", files: [] }); return; }
      const skip = new Set(["node_modules", ".git", ".prism", ".claude", ".agents"]);
      const entries = await walk(state.open.space.workspace, { path: "", limit: 2000 });
      post({ type: "files", files: entries.filter((e) => !e.dir && !e.path.split("/").some((part) => skip.has(part))).map((e) => e.path) });
    } else if (m.type === "review") await review();
    else if (m.type === "keepAll" || m.type === "undoAll") {
      const files = await door("ai.review", {});
      // Keeping is a two-way door: the live files are kept by their label before the first is accepted, so Undo puts
      // back exactly what was there.
      const before = m.type === "keepAll" ? (await door("ai.snapshotLive", {}).catch(() => null))?.undo ?? null : null;
      for (const f of files) await door("ai.file", { path: f.path, action: m.type === "keepAll" ? "accept" : "reject" });
      // What the person kept goes to their own stored project, where the editor behind the IDE link and the panel's
      // File tab read it. Keeping a file puts it in the session's live tree (agent-review.mjs); the stored project is
      // the person's, so it is written here, as the person, file by file: what is there now, or its removal.
      if (m.type === "keepAll") {
        const project = state.open;
        for (const f of files) {
          let bytes = null;
          try { bytes = project.live.fs.readFile(`/workspace/${f.path}`); } catch { bytes = null; }
          if (bytes === null) await project.space.workspace.delete(f.path).catch(() => null);
          else await project.space.workspace.writeFile(f.path, typeof bytes === "string" ? enc.encode(bytes) : bytes);
        }
        await door("ai.promote", { accept: true }).catch(() => null);
        // What was kept is listed in the project's Library (agent-library.mjs), and what was removed leaves it.
        const gone = (f) => { try { project.live.fs.readFile(`/workspace/${f.path}`); return false; } catch { return true; } };
        await project.library.keep(files.filter((f) => !gone(f)).map((f) => f.path)).catch(() => null);
        await project.library.drop(files.filter(gone).map((f) => f.path)).catch(() => null);
        state.keptNow = files.map((f) => f.path);
        state.undo = before;
        post({ type: "kept", undo: Boolean(state.undo) });
        followSelf("fresh").catch(() => {});
      }
      await review();
    } else if (m.type === "undoKeep") {
      // The person's Undo after Keep all: the live tree, and their stored project, back to the snapshot taken before.
      const undo = state.undo; state.undo = null;
      if (undo) await door("ai.undoPromote", { undo, accept: true }).catch(() => null);
      if (undo && state.open && state.keptNow) await state.open.library.drop(state.keptNow).catch(() => null);
      state.keptNow = null;
      post({ type: "kept", undo: false });
      followSelf("fresh").catch(() => {});
      await review();
    } else if (m.type === "trust") { if (state.open) { await door("ai.trustProject", { trust: m.answer === true }).catch(() => null); await commands(); } }
    else if (m.type === "stop") await door("ai.stop", {}).catch(() => null);
    else if (m.type === "fork") { if (state.open) await door("ai.fork", { from: m.from, to: m.to, turns: m.turns }).catch(() => null); }
    else if (m.type === "forget") { if (state.open) await door("ai.forget", { chat: m.chat }).catch(() => null); }
    else if (m.type === "consent") await door("ai.consent", { stream: m.stream, ids: m.ids ?? [] });
    // Q's helpers, as Cursor shows background agents: kept (merged into Q's branch) or undone (discarded) by the person.
    else if (m.type === "helper") { if (state.open) { const result = await door("ai.helpers", { action: m.action === "merge" ? "merge" : "discard", id: m.id }); post({ type: "helpers", helpers: await door("ai.helpers", {}), result }); await review(); } }
    // "Save as skill": Q proposes one from the last run that finished; the person's yes keeps it (after its checks pass).
    else if (m.type === "helpers") { if (state.open) post({ type: "helpers", helpers: await door("ai.helpers", {}) }); }
    else if (m.type === "learn") { if (state.open) post({ type: "skill", proposal: await door("ai.learn", { model: m.model }) }); }
    else if (m.type === "adopt") { if (state.open) post({ type: "skill", adopted: await door("ai.adopt", { consent: m.consent === true }) }); }
    else if (m.type === "restore") { await door("ai.restore", { n: m.n }); await review(); }
    else if (m.type === "chooseModel") $("customize").click(); // the models and keys, where the frame's Keys and models also opens
    else if (m.type === "open" && state.open) window.open(`./space.html#new=${state.open.id}`, "_blank", "noopener");
  } catch (error) {
    // No model chosen: the thread says so with one button to choose one, and the status line does not say it again.
    const needsModel = error?.code === "agent.model" && error?.need === "model";
    post({ type: "error", id: m.id, message: String(error?.message ?? error), ...(needsModel ? { action: { label: "Choose a model", type: "chooseModel" } } : {}) });
    if (!needsModel) say(String(error?.message ?? error));
  }
}

// ---- the page --------------------------------------------------------------------------------------------------------
window.addEventListener("message", (event) => {
  if (event.source !== frame() || event.origin !== location.origin || event.data?.holospacePanel !== 1) return;
  fromPanel(event.data.message ?? {});
});
// The panel is loaded only now, with the listener above in place: its first word, "ready", is heard.
$("chat").src = FRAMED ? "./agents-panel.html?framed" : "./agents-panel.html";
if (FRAMED) $("chat").addEventListener("load", () => { const inner = $("chat").contentDocument?.documentElement; if (inner && document.documentElement.dataset.theme) { inner.dataset.theme = document.documentElement.dataset.theme; paint(inner); } });
// The frame's dark grounds, as it sent them: only six-digit colours are taken.
let kept = null;
function paint(rootEl) { for (const [k, v] of Object.entries(kept?.tones ?? {})) if (/^[a-z]{1,12}$/.test(k) && /^#[0-9a-f]{6}$/.test(String(v))) rootEl.style.setProperty(`--tone-${k}`, v); }
// Ctrl/Cmd+Shift+Space talks, as in the editor (the extension's holospace.talk), when the page itself has the keys.
window.addEventListener("keydown", (event) => { if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.code === "Space") { event.preventDefault(); post({ type: "talk" }); } });
$("new-chat").addEventListener("click", () => choose(""));
// The right panel: the open project's files (with LexLean's word on a model), its shell, and the way to its app.
// Framed, the frame's strip is the one tab strip: a view this page opens or closes by itself (a link in the chat, a
// tile) is told to the frame, which makes it its tab. What the frame asked for is never told back.
let frameKind = null;
function tellPanel() {
  if (!document.body.classList.contains("framed") || globalThis.parent === globalThis) return;
  const now = panel.kind();
  if (now === frameKind || now === "new") return;
  // A project's own view that this page opened by itself (a skill's run) with no project open is closed again, not told:
  // in the frame it would stand beside Home saying "No project". What the frame asked for is left as it asked.
  if (!state.open && ["changes", "file", "terminal"].includes(now)) { panel.hide(); return; }
  frameKind = now;
  globalThis.parent.postMessage({ hologramFrame: 1, type: "panel", kind: now }, location.origin);
}
const panel = aside({
  onAddress: (text) => { if (FRAMED) window.parent.postMessage({ hologramFrame: 1, type: "address", text: String(text).slice(0, 2000) }, location.origin); },
  root: $("aside"),
  // The person's own open in the Browser: noted after command words that matched no phrase; the second time, the words
  // are paired with that page, and the status line says so with an Undo.
  onPersonDid: async (action) => {
    const h = await library().catch(() => null);
    const event = h && await pairsOf(h).personDid(action).catch(() => null);
    if (event?.kind === "pair") sayPaired(h, event);
  },
  project: () => state.open,
  toolchain: () => state.toolchain,
  check: (path) => door("ai.check", { path }),
  projection: (path) => door("ai.projection", { path }),
  surface: (path) => surfaceOf(path),
  // The model as LexLean checks it with the branch's module laid over the project (agent-lexlean.mjs editorSnapshot):
  // what the Preview draws (projection.mjs), null when LexLean refuses the edit, so the last good drawing stays.
  // Only the latest edit is asked, of its own module, and never in front of a verb that waits (latestOnly).
  snapshot: latestOnly(async ({ path, text }) => {
    const space = state.open?.space;
    if (!space?.workspace || !state.toolchain) return undefined;
    const projectOf = async (at) => { const parts = String(at).split("/").slice(0, -1); for (let n = parts.length; n >= 0; n -= 1) { const dir = parts.slice(0, n).join("/"); if (!(await projectIn(space.workspace, dir)).error) return dir; } return null; };
    return editorSnapshot({ lexlean: (o) => state.toolchain.lexlean({ workspace: space.workspace, ...o }), projectOf, modelOf: async (dir) => (await projectIn(space.workspace, dir)).model ?? null })({ path, text });
  }, { busy: () => state.toolchain?.busy?.() ?? false, settled: async () => { await state.toolchain?.settled?.(); } }),
  // The Session tab: this chat's project, where it runs, its model, Q's changes and what runs now.
  session: () => (!state.open ? null : { project: state.open.name, where: state.open.id === SELF_ID ? "Hologram itself" : null, runOn: "This tab", model: state.model ?? "Auto", changes: state.changes ?? [], working: state.working.has(state.open.id), task: state.task ?? null, since: state.since ?? null }),
  ideLink: () => $("ide").href,
  walk: (workspace) => walk(workspace, { path: "", limit: 2000 }),
  // An element pointed at in the preview: its module as a pill, and a line naming the element by its id in the model.
  // Marks on the preview (point, draw, box, note): each names elements of the model by id, all said in one line.
  onPick: ({ path, id, slot, text, marks }) => {
    // A mark on a web page names the page (an @Web pill), not a file.
    if (path) post({ type: "pills", pills: [/^https?:\/\//.test(path) ? { web: path } : { path }] });
    const said = marks?.length ? marks.join("; ") : `the ${slot} \`${id}\`${text ? ` ("${text}")` : ""}`;
    post({ type: "fill", text: `In ${path ?? "the interface"}, ${said}: ` });
  },
  // The Changes tab: Q's branch hunk by hunk; its Keep all and Undo all are the chat's, the person's own.
  changes: () => door("ai.review", {}),
  // The Browser tab reads a site that refuses a page through the router extension, when the person has it: its id
  // from the address (?router=…), kept for the next visit. Each page's bytes are kept in the store by their label.
  extension: () => { try { const id = new URLSearchParams(location.search).get("router"); if (id) localStorage.setItem("holospace.router", id); return id ?? localStorage.getItem("holospace.router"); } catch { return null; } },
  keepPage: async (bytes) => { if (state.h?.store) await state.h.store.putBlob(bytes); },
  onKeep: (keep) => fromPanel({ type: keep ? "keepAll" : "undoAll" }),
  desk: DESK,
  hold: holdNow,
  library: () => libraryNow(),
  agentFile: (path) => branchFile(path),
  appView: { mount: (frame) => mountApp(frame) },
  onChange: () => { tellPanel(); $("aside-toggle").setAttribute("aria-pressed", String(panel.isOpen())); $("aside-toggle").setAttribute("aria-label", panel.isOpen() ? "Hide the panel" : "Show the panel"); },
});
$("aside-toggle").addEventListener("click", () => panel.toggle());
// The agents (agents-roster.mjs): Q first, then the person's named agents. Each act is the roster word's to decide.
const agentsList = agentsSide({
  list: $("agents"), card: $("agent-card"),
  kernels: () => state.h.kernels,
  remembered, remember,
  open: () => state.open,
  choose: (id) => choose(id),
  // A new agent begins as a project does, by init, under its own name; it is listed as an agent, not as a project.
  begin: async (name) => { await library(); const made = await projectFor("", name); remember(remembered().map((p) => (p.id === made.id ? { ...p, name, agent: { pinned: false } } : p))); return made; },
  project: async (id) => (state.open?.id === id ? state.open : projectFor(id, "")),
  q: async () => { const s = await settingsFor(await library(), HOME).catch(() => null); return { allowed: s?.allowed ?? "write", hosts: s?.web?.hosts ?? [], models: (s?.models ?? []).map((m) => m.model) }; },
  forget: (id) => forgetProject(id),
  menu: (button, groups) => openPick(button, { groups }),
  working: (id) => state.working.has(id),
  say,
  changed: () => shown(),
});

// The sidebar's icons: hide it, search, and back and forward between the chats visited.
const sideHidden = (on) => { document.body.classList.toggle("side-hidden", on); $("side-show").hidden = !on; };
$("side-hide").addEventListener("click", () => sideHidden(true));
$("side-show").addEventListener("click", () => sideHidden(false));
const step = (by) => { const to = state.at + by; if (to < 0 || to >= state.visited.length) return; state.at = to; choose(state.visited[to], { visit: false }).then(shown); };
$("side-back").addEventListener("click", () => step(-1));
$("side-forward").addEventListener("click", () => step(1));
const find = finder({
  root: $("find"),
  sources: () => ({
    projects: remembered().map((p) => ({ name: readableName(p), age: ageOf(p.at), chats: (p.chats ?? []).map((c) => c.title), open: () => choose(p.id) })),
    files: async () => {
      if (!state.open) return [];
      const skip = new Set(["node_modules", ".git", ".prism", ".claude", ".agents", "target"]);
      return (await walk(state.open.space.workspace, { path: "", limit: 2000 })).filter((e) => !e.dir && !e.path.split("/").some((part) => skip.has(part))).map((e) => ({ path: e.path, open: () => panel.openFile(e.path) }));
    },
    actions: [
      { name: "New chat", hint: "", run: () => choose("") },
      { name: "Customize", hint: "keys, models, MCP servers", run: () => $("customize").click() },
      { name: panel.isOpen() ? "Hide the panel" : "Show the panel", hint: "files, terminal, app", run: () => panel.toggle() },
      { name: "Open a terminal", hint: "in the panel", run: () => panel.open("terminal") },
      { name: "Open in the editor", hint: "IDE ↗", run: () => globalThis.open($("ide").href, "_blank", "noopener") },
      ...[["plan", "Plan mode"], ["agent", "Agent mode"], ["debug", "Debug mode"], ["ask", "Ask mode"]].map(([id, name]) => ({ name, hint: "mode", run: () => { if (state.ready) post({ type: "mode", id }); } })),
    ],
  }),
});
$("side-find").addEventListener("click", () => find.open());
$("side-search").addEventListener("click", () => find.open());
$("side-new-section").addEventListener("click", () => side.newSection());
$("start").addEventListener("change", () => choose($("start").value));

// The pickers (docs/GROK-BUILD-OBSERVED.md): each opens a small panel under itself, with a search over what it lists.
// What is chosen is kept in the page's two selects, as before; the panel is only how a person chooses.
const SVG = "http://www.w3.org/2000/svg";
const glyph = (d) => { const s = document.createElementNS(SVG, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); const p = document.createElementNS(SVG, "path"); p.setAttribute("d", d); s.append(p); return s; };
const TICK = "M5 12.5l4.5 4.5L19 7.5", PLUS = "M12 5v14M5 12h14", FOLDER = "M4 7h6l2 2h8v9H4z", LAPTOP = "M5 6h14v9H5zM3 18h18";
let picking = null;
function closePick() {
  if (!picking) return;
  $("pick").hidden = true;
  $("pick-back").hidden = true;
  picking.setAttribute("aria-expanded", "false");
  picking = null;
}
function openPick(button, { placeholder = null, groups }) {
  if (picking === button) return closePick();
  closePick();
  picking = button;
  button.setAttribute("aria-expanded", "true");
  const search = $("pick-search");
  search.hidden = placeholder === null;
  search.placeholder = placeholder ?? "";
  search.value = "";
  const draw = () => {
    const wanted = search.value.trim().toLowerCase();
    const rows = [];
    for (const group of groups()) {
      const options = group.options.filter((o) => wanted === "" || o.name.toLowerCase().includes(wanted));
      if (!options.length) continue;
      rows.push(Object.assign(document.createElement("h4"), { textContent: group.title }));
      for (const o of options) {
        const row = Object.assign(document.createElement("button"), { type: "button", className: "opt" });
        row.setAttribute("role", "option");
        row.setAttribute("aria-selected", String(o.chosen === true));
        row.append(glyph(o.icon), Object.assign(document.createElement("span"), { className: "name", textContent: o.name }));
        if (o.age) row.append(Object.assign(document.createElement("span"), { className: "age", textContent: o.age }));
        if (o.chosen) row.append(glyph(TICK));
        row.addEventListener("click", () => { closePick(); o.pick(); });
        rows.push(row);
      }
    }
    $("pick-list").replaceChildren(...(rows.length ? rows : [Object.assign(document.createElement("div"), { className: "none", textContent: "Nothing by that name." })]));
  };
  search.oninput = draw;
  draw();
  const pick = $("pick");
  pick.hidden = false;
  $("pick-back").hidden = false; // over the chat's frame, so a press there closes the panel and is not lost in the frame
  const at = button.getBoundingClientRect(), within = $("main").getBoundingClientRect();
  pick.style.left = `${Math.max(8, Math.min(at.left - within.left, within.width - pick.offsetWidth - 8))}px`;
  pick.style.top = `${at.bottom - within.top + 6}px`;
  (search.hidden ? pick.querySelector(".opt") : search)?.focus({ preventScroll: true });
}
$("start-pick").addEventListener("click", () => openPick($("start-pick"), {
  placeholder: "Search projects…",
  groups: () => [
    { title: "Recents", options: [{ name: "Start from scratch", icon: PLUS, chosen: !state.open, pick: () => choose("") },
      // Hologram's own model, read from its repository once; listed with the projects after that.
      ...(remembered().some((p) => p.id === SELF_ID) ? [] : [{ name: "Hologram itself", icon: FOLDER, chosen: false, pick: () => openSelf() }])] },
    // A narrow window has no sidebar: the agents are chosen, and one is made, from here too.
    { title: DESK["agents.title"], options: agentsList.options() },
    { title: "Projects", options: remembered().filter((p) => !p.agent).map((p) => ({ name: readableName(p), icon: FOLDER, age: ageOf(p.at), chosen: state.open?.id === p.id, pick: () => choose(p.id) })) },
  ],
}));
$("run-pick").addEventListener("click", () => openPick($("run-pick"), { groups: () => [{ title: "Run on", options: [{ name: "This tab", icon: LAPTOP, chosen: true, pick: () => {} }] }] }));
// Escape closes it. Focus is not held on the button: in Firefox a button of this page that keeps the focus stops the
// next press on the chat's message box from focusing it, and the message box is where a person goes next.
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && picking) { event.preventDefault(); const was = picking; closePick(); was.blur(); } });
document.addEventListener("pointerdown", (event) => { if (picking && !event.target.closest("#pick, .picker")) closePick(); });
$("pick-back").addEventListener("pointerdown", closePick);
// What one direct call gave, as the chat shows it: the tool, and its result or the kernel's answer, in plain words.
function directText(r) {
  const name = String(r?.name ?? "the tool");
  if (r?.answer === "ok") {
    const out = r.result;
    if (out && typeof out === "object" && typeof out.error === "string") return `${name} refused: ${out.message ?? out.error}`;
    const text = typeof out === "string" ? out : JSON.stringify(out, null, 2);
    return `${name} ran.\n\n\`\`\`\n${String(text ?? "").slice(0, 8000)}\n\`\`\``;
  }
  if (r?.answer === "ask") return `${name} did not run: it needs your yes, and none was given.`;
  return `${name} did not run: the kernel answered ${r?.answer ?? "no"}${r?.reason ? `: ${r.reason}` : ""}.`;
}

// Customize: this page's own AI settings (keys, models, what an agent may do), which a new project begins with.
let settingsOpened = null;
// Framed, the frame is told while the settings are shown, so nothing of its own is drawn over them.
const tellSettings = (open) => { if (FRAMED) window.parent.postMessage({ hologramFrame: 1, type: "keys", open }, location.origin); };
$("customize").addEventListener("click", async () => {
  $("settings").hidden = false; tellSettings(true);
  settingsOpened ??= (async () => {
    const h = await library();
    const { agentPanel } = await import("./agent-panel.mjs");
    return agentPanel({ root: $("settings-root"), secrets: state.vault.secrets, store: h.store, space: HOME, pairs: pairsOf(h), plugins: await pluginsOf(h), kit: () => fetch(new URL("./plugins/surface-kit.holo", import.meta.url)).then((r) => r.arrayBuffer()), catalogue: catalogueOf(), addSkill: (name) => addSkillNamed(h, name) });
  })().catch((error) => { settingsOpened = null; say(`The settings could not open: ${error?.message ?? error}`); });
  // The screen as the person's own Hologram has it now, where they have kept a change to its model (followSelf).
  followSelf("none").catch(() => {});
});
$("settings-close").addEventListener("click", () => { $("settings").hidden = true; tellSettings(false); offerModels().catch(() => {}); });
// A deeplink in this page's own address (agent-link.mjs): read once, taken out of the address so a reload does not
// ask again, and followed only after the person says yes on the card. A prompt fills the message box; nothing is sent.
const linked = parseLink(location.hash);
if (linked) {
  history.replaceState(null, "", location.pathname + location.search);
  const consent = (link, words) => new Promise((answer) => {
    $("link-title").textContent = words.title;
    $("link-detail").textContent = words.detail;
    $("link-note").textContent = words.note;
    const done = (yes) => { $("link").hidden = true; $("link-yes").onclick = null; $("link-no").onclick = null; answer(yes); };
    $("link-yes").onclick = () => done(true);
    $("link-no").onclick = () => done(false);
    $("link").hidden = false;
    $("link-no").focus();
  });
  const whenReady = () => new Promise((go) => { const look = () => (state.ready ? go() : setTimeout(look, 50)); look(); });
  const add = linkAdders({
    fill: async (text) => { await whenReady(); post({ type: "fill", text }); },
    // A rule or a command is the open project's own file, written as the person.
    workspace: () => state.open?.space.workspace ?? null,
    // A server goes to the open project's settings, or to the person's own when no project is open.
    settings: {
      read: async () => readSettings((await library()).store, state.open?.id ?? HOME),
      write: async (next) => writeSettings((await library()).store, state.open?.id ?? HOME, next),
      empty: { schema: "holospace/agent-settings/1", models: [], privacy: "private", allowed: "write", budget: { perDay: 200000 }, mcp: [], secrets: [] },
    },
    changed: async (kind) => { if (kind === "command") await commands(); },
  });
  state.link = followLink({ link: linked, source: "address", consent, add }).then((done) => {
    if (done.outcome === "added" && done.kind !== "prompt") say(done.kind === "server" ? "The server was added with no permission. Open Customize to give it a key and class its tools." : `The ${done.kind} was added to this project.`);
    else if (done.outcome === "refused") say(`This link was not followed: ${done.why}.`);
    else if (done.outcome === "invalid") say(`This link could not be read: ${done.why}.`);
    else if (done.outcome === "unsupported") say(`A link that adds a ${done.kind} is not followed here yet.`);
    return done;
  }, (error) => { say(`Not added: ${error?.message ?? error}.`); return { outcome: "failed", code: error?.code ?? null }; });
}
shown();
// The library is opened ahead, so the first message does not wait for it.
library().then(() => { if (!linked) say(""); }, (error) => say(`This page could not start: ${error?.message ?? error}`));
// In the frame, a pairing the person made before this load is connected again.
if (FRAMED) keepBridge().catch(() => {});

// The person's skills, one store for the device, opened once (q-skills.mjs).
const SKILLS = new WeakMap();
function skillsKept(h, names) {
  if (!SKILLS.has(h)) SKILLS.set(h, openSkills({ store: h.store, labelOf: skillLabelOf, tools: names, fixed: fixedWords }));
  return SKILLS.get(h);
}
// Keeps the names of the tools Q has now, for a skill to be checked against.
function withSkillNames(tools, into) { into.now = new Set(tools.list().map((t) => t.name)); return tools; }
