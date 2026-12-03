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
import { pageAgent } from "./agent-host.mjs";
import { prismExec } from "./agent-prism.mjs";
import { answer } from "./ide-bridge.mjs";
import { readSettings, writeSettings } from "./agent-grants.mjs";
import { effectiveSettings } from "./agent-policy.mjs";
import { secrets as secretsOf } from "./agent-secrets.mjs";
import { scriptURL } from "./trusted-types.mjs";
import { walk } from "./workspace.mjs";
import { followLink, linkAdders, parseLink, projectCommands } from "./agent-link.mjs";

const $ = (id) => document.getElementById(id);
const enc = new TextEncoder();
/** The settings a person gives on this page, before any project: a new project begins with them, on the person's own start. */
export const HOME = labelOf(enc.encode("holospace/home/1"));
const PROJECTS = "holospace-home-projects";
const PROJECT_ID = /^[0-9a-f]{64}$/;
const say = (text) => { $("status").textContent = text; };
const newId = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
/** A project's name from the person's first words: what `init --name` takes (lowercase letters, digits, dashes). */
export const nameOf = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").split("-").filter(Boolean).slice(0, 4).join("-").slice(0, 40) || "app";
const ageOf = (at) => { const m = Math.max(0, Math.round((Date.now() - at) / 60000)); return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };

/** What this browser remembers of the projects begun here: [{ id, name, at, chats: [{ title, at }] }], newest first. */
function remembered() {
  try { const list = JSON.parse(localStorage.getItem(PROJECTS) ?? "[]"); return Array.isArray(list) ? list.filter((p) => PROJECT_ID.test(p?.id ?? "")) : []; } catch { return []; }
}
const remember = (list) => { try { localStorage.setItem(PROJECTS, JSON.stringify(list.slice(0, 50))); } catch { /* not remembered */ } };

const state = { HOME, h: null, toolchain: null, vault: null, open: null, sent: 0, ready: false };
globalThis.holospaceHome = state;

async function library() {
  state.h ??= await openHolospace({ reprove: "pinned" });
  state.toolchain ??= state.h.toolchain();
  if (!state.vault) {
    const secrets = secretsOf(new Worker(scriptURL("./secret-worker.bundle.mjs"), { type: "module" }));
    state.vault = { send: (name, url, init, options) => secrets.send(name, url, init, options), secrets };
  }
  return state.h;
}

/** The settings an agent in `space` works under: the person's own for it, with each team policy applied (HK-35). */
async function settingsFor(h, space) {
  const own = await readSettings(h.store, space);
  if (!own) return null;
  return (await effectiveSettings({ kernels: h.kernels, store: h.store, space, settings: own, verify: async () => { throw new Error("no Prism ID"); }, origin: location.origin })).settings;
}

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
    if (mine && !(await readSettings(h.store, space.id))) await writeSettings(h.store, space.id, mine);
    remember([{ id, name, at: Date.now(), chats: [] }, ...remembered().filter((p) => p.id !== id)]);
  }
  // The agent's verbs run in a project holospace of its own, never in the person's workspace (agent-host.mjs execFor).
  const execFor = async (branch) => {
    const own = labelOf(enc.encode(`holospace/agent-project/1 ${space.id}`)).slice("blake3:".length);
    const project = await h.project({ files: { "prism.project": enc.encode(`id = "${own}"\n`) } });
    return prismExec({ project, shell: project.shell({ toolchain: state.toolchain }), branch });
  };
  const { ai } = await pageAgent({ kernels: h.kernels, store: h.store, workspace: space.workspace, vault: state.vault, settings: () => settingsFor(h, space.id), execFor });
  return { id, name, space, ai };
}

// ---- the panel, served as the editor's extension serves it ----------------------------------------------------------
const frame = () => $("chat").contentWindow;
const post = (message) => frame().postMessage(message, location.origin);
const door = (call, args) => answer({ kernels: state.h.kernels, walled: true, space: { workspace: state.open.space.workspace, storage: state.open.space.storage }, build: {}, ai: state.open.ai, notify: (value) => post({ type: "stream", ...value }) }, call, [args]);

async function review() {
  const files = await door("ai.review", {}).catch(() => []);
  post({ type: "review", files: files.map((f) => ({ path: f.path, added: f.added, removed: f.removed, hunks: f.hunks.length })) });
  return files;
}
function shown() {
  const project = state.open;
  $("title").textContent = project ? project.name : "New chat";
  $("ide").href = project ? `./space.html#new=${project.id}` : "./space.html#new";
  $("new-chat").setAttribute("aria-current", project ? "false" : "true");
  const list = remembered();
  const start = $("start");
  start.replaceChildren(new Option("Start from scratch", ""), ...list.map((p) => new Option(p.name, p.id)));
  start.value = project?.id ?? "";
  $("projects").replaceChildren(...list.flatMap((p) => {
    const row = Object.assign(document.createElement("button"), { type: "button", className: "row" });
    row.dataset.project = p.id;
    if (project?.id === p.id) row.setAttribute("aria-current", "true");
    row.append(Object.assign(document.createElement("span"), { className: "name", textContent: p.name }), Object.assign(document.createElement("span"), { className: "age", textContent: ageOf(p.at) }));
    row.addEventListener("click", () => choose(p.id));
    return [row, ...(p.chats ?? []).slice(0, 5).map((c) => {
      const chat = Object.assign(document.createElement("div"), { className: "row chat" });
      chat.append(Object.assign(document.createElement("span"), { className: "name", textContent: c.title }), Object.assign(document.createElement("span"), { className: "age", textContent: ageOf(c.at) }));
      return chat;
    })];
  }));
  commands();
  if (state.ready) post({ type: "history", chats: (list.find((p) => p.id === project?.id)?.chats ?? []).map((c) => ({ note: c.title, at: c.at })) });
}
async function choose(id) {
  if ((state.open?.id ?? "") === id) return;
  state.open = null;
  if (id !== "") {
    say("Opening the project…");
    try { state.open = await projectFor(id, ""); say(""); } catch (error) { say(`Not opened: ${error?.message ?? error}`); }
  } else say("");
  post({ type: "new" });
  shown();
}

/** The open project's own commands (.cursor/commands), told to the panel for its / menu. */
async function commands() {
  const list = state.open ? await projectCommands(state.open.space.workspace).catch(() => []) : [];
  if (state.ready) post({ type: "commands", commands: list });
}

async function fromPanel(m) {
  try {
    if (m.type === "ready") {
      state.ready = true;
      shown();
      const mine = state.h ? await settingsFor(state.h, state.open?.id ?? HOME).catch(() => null) : null;
      if (mine?.models?.length) post({ type: "models", models: mine.models.map((x) => x.model) });
    } else if (m.type === "send") {
      state.sent += 1;
      // The person's first message begins the project: from scratch, a new Prism app by init; else the one chosen.
      if (!state.open) { state.open = await projectFor($("start").value, m.text); shown(); }
      const project = state.open;
      say("");
      const files = (m.context ?? []).filter((c) => typeof c === "string");
      const mentions = (m.context ?? []).filter((c) => c && typeof c === "object" && !c.problems);
      const point = await door("ai.checkpoint", { note: String(m.text).slice(0, 80) }).catch(() => null);
      const list = remembered();
      const mine = list.find((p) => p.id === project.id);
      if (mine) { mine.chats = [{ title: String(m.text).slice(0, 80), at: Date.now() }, ...(mine.chats ?? [])].slice(0, 20); remember(list); shown(); }
      const result = m.mode === "ask"
        ? await door("ai.chat", { question: m.text, files, context: mentions, stream: m.id, ...(m.steer === "queue" || m.steer === "now" ? { steer: m.steer } : {}), ...(typeof m.chat === "string" ? { chat: m.chat } : {}) })
        : await door("ai.run", { goal: m.text, files, context: mentions, mode: m.mode, stream: m.id, ...(m.steer === "queue" || m.steer === "now" ? { steer: m.steer } : {}), ...(typeof m.chat === "string" ? { chat: m.chat } : {}) });
      // A message sent now was handed to the run under way: it has no answer of its own.
      if (result?.steered === true) { post({ type: "steered", id: m.id }); return; }
      post({ type: "answer", id: m.id, result, checkpoint: point?.n ?? null });
      await review();
      shown();
    } else if (m.type === "files") {
      if (!state.open) { post({ type: "files", files: [] }); return; }
      const skip = new Set(["node_modules", ".git", ".prism", ".claude", ".agents"]);
      const entries = await walk(state.open.space.workspace, { path: "", limit: 2000 });
      post({ type: "files", files: entries.filter((e) => !e.dir && !e.path.split("/").some((part) => skip.has(part))).map((e) => e.path) });
    } else if (m.type === "review") await review();
    else if (m.type === "keepAll" || m.type === "undoAll") {
      for (const f of await door("ai.review", {})) await door("ai.file", { path: f.path, action: m.type === "keepAll" ? "accept" : "reject" });
      // What the person kept goes to their workspace, where the editor behind the IDE link shows it.
      if (m.type === "keepAll") await door("ai.promote", { accept: true });
      await review();
    } else if (m.type === "stop") await door("ai.stop", {}).catch(() => null);
    else if (m.type === "fork") { if (state.open) await door("ai.fork", { from: m.from, to: m.to, turns: m.turns }).catch(() => null); }
    else if (m.type === "forget") { if (state.open) await door("ai.forget", { chat: m.chat }).catch(() => null); }
    else if (m.type === "consent") await door("ai.consent", { stream: m.stream, ids: m.ids ?? [] });
    else if (m.type === "restore") { await door("ai.restore", { n: m.n }); await review(); }
    else if (m.type === "open" && state.open) window.open(`./space.html#new=${state.open.id}`, "_blank", "noopener");
  } catch (error) {
    post({ type: "error", id: m.id, message: String(error?.message ?? error) });
    say(String(error?.message ?? error));
  }
}

// ---- the page --------------------------------------------------------------------------------------------------------
window.addEventListener("message", (event) => {
  if (event.source !== frame() || event.origin !== location.origin || event.data?.holospacePanel !== 1) return;
  fromPanel(event.data.message ?? {});
});
// The panel is loaded only now, with the listener above in place: its first word, "ready", is heard.
$("chat").src = "./agents-panel.html";
$("new-chat").addEventListener("click", () => choose(""));
$("start").addEventListener("change", () => choose($("start").value));
// Customize: this page's own AI settings (keys, models, what an agent may do), which a new project begins with.
let settingsOpened = null;
$("customize").addEventListener("click", async () => {
  $("settings").hidden = false;
  settingsOpened ??= (async () => {
    const h = await library();
    const { agentPanel } = await import("./agent-panel.mjs");
    return agentPanel({ root: $("settings-root"), secrets: state.vault.secrets, store: h.store, space: HOME });
  })().catch((error) => { settingsOpened = null; say(`The settings could not open: ${error?.message ?? error}`); });
});
$("settings-close").addEventListener("click", () => { $("settings").hidden = true; });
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
