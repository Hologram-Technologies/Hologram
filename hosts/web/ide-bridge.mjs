// Prism IDE behind a wall (holospace-ide/1, A1). The IDE is framed from its own published origin, so the browser
// keeps it out of this page, its storage, its caches and its service worker. What it needs from the app's holospace
// crosses one MessageChannel, and each call is answered only when the Holospace kernel's IDE boundary (HK-09)
// allows it: a walled frame, this holospace, its files, a build or the IDE's own settings. A call it refuses
// never reaches the files. A call it allows is made through the holospace's gated workspace and storage, which
// ask the capability gate (HK-04) for every path, so a path the gate denies is refused there: together, a call is
// answered only when both kernels allow it. Nothing else of this page is reachable from the frame.
import { steering } from "./agent-steer.mjs";
import { projectionOf } from "./agent-project.mjs";
import { ask, settle } from "./agent-kernel.mjs";
export const PROTOCOL = "holospace-ide/1";

/** The IDE's own settings live under this folder of the holospace's storage, and nothing else of it is offered. */
export const SETTINGS = "/prism-ide/";

/** What each call asks for, in HK-09's words. Every other call is refused before the kernel is asked. */
export const RESOURCE = Object.freeze({
  "workspace.stat": "files", "workspace.readDirectory": "files", "workspace.readFile": "files", "workspace.writeFile": "files",
  "workspace.writeFiles": "files", "workspace.createDirectory": "files", "workspace.delete": "files", "workspace.rename": "files",
  "workspace.label": "files",
  "storage.readFile": "settings", "storage.writeFile": "settings",
  "replace": "build", "run.open": "build", "run.dispatch": "build", "run.close": "build",
  "terminal.open": "terminal", "terminal.input": "terminal", "terminal.resize": "terminal", "terminal.close": "terminal",
  // The agent surface (docs/CURSOR-PARITY.md 1.5 to 1.9): the IDE draws chat, inline edit, Tab and the diff review;
  // the holospace's agent session decides and does the work. No key, grant or reveal crosses this channel.
  "ai.chat": "ai", "ai.edit": "ai", "ai.complete": "ai", "ai.next": "ai", "ai.docs": "ai", "ai.diff": "ai", "ai.checkpoints": "ai", "ai.restore": "ai", "ai.promote": "ai", "ai.undoPromote": "ai", "ai.snapshotLive": "ai",
  "ai.run": "ai", "ai.call": "ai", "ai.review": "ai", "ai.hunk": "ai", "ai.file": "ai", "ai.ghost": "ai", "ai.read": "ai", "ai.transcript": "ai", "ai.checkpoint": "ai", "ai.consent": "ai", "ai.trust": "ai", "ai.models": "ai", "ai.check": "ai", "ai.settings": "ai", "ai.stop": "ai", "ai.fork": "ai", "ai.forget": "ai", "ai.extensions": "ai", "ai.projection": "ai", "ai.trustProject": "ai", "ai.helpers": "ai", "ai.learn": "ai", "ai.adopt": "ai", "ai.skills": "ai",
  // Agents on the person's other devices (3.1, 3.9; agent-inbox.mjs): what arrived, sending a task, and the person's
  // run, keep or resume of something listed. Each is decided inside by the delegate word.
  "ai.inbox": "ai", "ai.delegate": "ai", "ai.inboxRun": "ai", "ai.inboxKeep": "ai", "ai.inboxResume": "ai",
  // Talking to the agent (ide-voice.mjs): the person's press starts and stops listening; this page holds the
  // microphone and the engines, and the voice word opens the microphone only on that press.
  "ai.voice": "ai",
  // Open on another device (open-elsewhere.mjs): offer the project as it stands, see what the other devices offered,
  // open one here. The net kernel decides the session, the path and what is given; the IDE only asks.
  "ai.devices": "ai", "ai.openElsewhere": "ai", "ai.projects": "ai", "ai.openProject": "ai",
  // Share (share-link.mjs): a link for someone else, read only and live, until it is stopped. One at a time.
  "ai.share": "ai", "ai.shareState": "ai", "ai.shareUpdate": "ai", "ai.shareStop": "ai", "ai.network": "ai",
});

/**
 * What a call's resource is put to the kernel as. HK-09 knows files, settings and a build. A terminal is the
 * holospace's own shell, which reads and writes the files and builds: it is answered only when the kernel allows this
 * frame both, and it reaches nothing the two do not.
 */
const ASKED = Object.freeze({ files: ["files"], settings: ["settings"], build: ["build"], terminal: ["files", "build"], ai: ["files"] });

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const settingsPath = (path) => (typeof path === "string" && path.startsWith(SETTINGS) && !path.split("/").includes("..") ? path : refuse("ide.refused", `${JSON.stringify(path)} is not under the IDE's settings, ${SETTINGS}`));

/**
 * Answer one call from the IDE. `walled` is whether the frame cannot reach this page (another origin). `space` is
 * the holospace the IDE was opened on, `{ workspace, storage }`; `build` is `{ replace, open, dispatch, close }`.
 * Gives the call's value, or throws its typed error.
 */
/**
 * Tab in a LexLean module (docs/HOLO-BUILD-PLAN.md, step 1.10): whether a suggestion may be shown, by LexLean's own
 * word on the file with the suggestion laid over it. A person's half-typed module is often already refused, so the
 * measure is not "LexLean accepts it" but "the suggestion adds nothing LexLean refuses": shown when the file with it
 * is accepted, or has no more errors than the file without it. A file that is not a LexLean module, a holospace that
 * gave the editor no LexLean, or a check that could not be made is not judged here (the ghost word's `check: skipped`).
 * Nothing is written and no model is called.
 */
async function lexleanKeeps(ai, path, before, after) {
  if (typeof ai?.check !== "function" || !path.endsWith(".lex.tex")) return true;
  const errorsIn = (result) => result.diagnostics.filter((d) => d.severity === "error").length;
  try {
    const now = await ai.check({ path, text: after });
    if (!now?.checked) return true;
    if (now.ok) return true;
    const was = await ai.check({ path, text: before });
    if (!was?.checked) return true;
    return errorsIn(now) <= errorsIn(was);
  } catch { return true; }
}

export async function answer({ kernels, walled, space, build, terminal = null, ai = null, voice = null, notify = null, showSettings = null }, call, args = []) {
  // A secret is never the IDE's or an extension's (3.6; HK-24 secret): a call that asks for one (ai.secret.*, secret.*)
  // is put to the secret word as the principal it comes from, which holds no secret, and refused with its answer. Keys
  // stay sealed in the secret worker; an extension reaches a model only through the agent session's own calls.
  if (typeof call === "string" && /^(ai\.)?secrets?\./.test(call)) {
    const principal = args[0]?.from === "extension" ? "extension" : "ide";
    const said = await ask(kernels, "secret", { principal, action: /reveal|read|get|list/.test(call) ? "reveal" : "attach", host: "other", consent: "none" });
    refuse("ide.refused", `the secret word answered ${said} for the ${principal}'s ${call}`);
  }
  const resource = typeof call === "string" && Object.hasOwn(RESOURCE, call) ? RESOURCE[call] : refuse("ide.refused", `${JSON.stringify(call)} is not a call of ${PROTOCOL}`);
  for (const each of ASKED[resource]) {
    const decided = await kernels.ideBoundary.decide(`own ${walled ? "sandboxed" : "shared"} ${each} allow`);
    if (decided !== "allow") refuse("ide.refused", `the IDE boundary answered ${decided} for ${each} from a ${walled ? "walled" : "shared"} frame`);
  }
  const [first, ...rest] = args;
  if (call.startsWith("workspace.")) {
    const method = call.slice("workspace.".length);
    // What is derived from the model (under .prism/) is written only by the toolchain (HK-71 source): the IDE's edit,
    // the person's, is refused, with the source word's answer. Change the model; it is derived again on save.
    if (["writeFile", "writeFiles", "delete", "rename"].includes(method)) {
      const paths = method === "writeFiles" ? Object.keys(first ?? {}) : method === "rename" ? [first, rest[0]] : [first];
      for (const path of paths) {
        if (!String(path ?? "").split("/").includes(".prism")) continue;
        const said = await ask(kernels, "source", { path: "derived", principal: "person", mode: "modelfirst" });
        await settle(said, ["write"], () => ["ide.refused", `${path} is derived from the model and is never edited by hand (the source word answered ${said}): change the model, and it is derived again`]);
      }
    }
    if (method === "label") return space.workspace.label ? space.workspace.label() : null;
    // The protocol's entries are [name, type], with type as the editor's file-type bits (1 a file, 2 a folder).
    if (method === "readDirectory") return (await space.workspace.readDirectory(first)).map((entry) => [entry.name, entry.dir ? 2 : 1]);
    // And a stat as { type, size, mtime, ctime } (the holospace's own is { dir, size, label }). Without `type` the IDE
    // took the workspace's root for a file, and its Explorer showed no folder. The holospace keeps no times; the IDE
    // tells a changed file by its content.
    if (method === "stat") { const found = await space.workspace.stat(first); return { type: found.dir ? 2 : 1, size: found.size ?? 0, mtime: 0, ctime: 0, label: found.label ?? null }; }
    return space.workspace[method](first, ...rest);
  }
  if (resource === "ai") {
    // The agent session's own calls: each is decided again inside it by the agent kernel (context, model, egress,
    // secret, tool, apply). Accepting a promote here gives the IDE nothing it lacks: it may already write the files.
    if (!ai) refuse("ide.refused", "this holospace offers its IDE no agent");
    const o = first ?? {};
    // Progress as it happens (text as it streams, each tool call as it is decided and done), for the request the IDE
    // named by `stream`: sent as { event: "ai", value: { stream, kind, ... } } on the same channel. It reports what the
    // session did; it grants nothing.
    const stream = Number.isSafeInteger(o.stream) ? o.stream : null;
    const tell = (value) => { if (stream !== null && notify) notify({ stream, ...value }); };
    if (call === "ai.voice") { if (!voice) refuse("ide.refused", "this holospace offers its IDE no voice"); return voice.call(o, notify); }
    // A request the person spoke (voice: true): its text is also spoken, as it streams.
    const spoken = (call === "ai.chat" || call === "ai.run") ? voice?.speak({ mark: o.voice === true ? "voice" : "typed" }) ?? null : null;
    const onEvent = (e) => { if (e.type === "text") { tell({ kind: "text", text: e.text }); spoken?.text(e.text); } else if (e.type === "tool") tell({ kind: "tool", id: e.id, name: e.name, input: e.input ?? {} }); };
    const onCalls = (calls) => tell({ kind: "calls", calls: calls.map(({ id, name, answer, result }) => ({ id, name, answer, result })) });
    // Cursor's @ mentions, as plain data; @terminal is the holospace's own terminal's last output, never the IDE's text.
    const context = mentionsOf(o.context, terminal);
    // A spoken request's answer is spoken until the request is answered (a queued one, until its own run ends).
    const said = (asked) => (spoken ? Promise.resolve(asked).finally(() => spoken.done()) : asked);
    if (call === "ai.chat") {
      const chat = () => ai.chat(String(o.question ?? ""), { files: Array.isArray(o.files) ? o.files.map(String) : [], context, onEvent, ...chatOf(o), ...useOf(o), ...modelOf(o) });
      return said(o.steer === "queue" || o.steer === "now" ? steered(ai, String(o.question ?? ""), o.steer, chat) : chat());
    }
    // A chat's conversation is the session's (agent-session.mjs): the editor names a chat, and may ask for one to be
    // continued under another name (a fork, a side chat) or forgotten. It never hands a conversation over.
    // What the project carries to extend the agent, by name and state; a skill's or an agent's text does not cross.
    if (call === "ai.extensions") {
      if (typeof ai.extensions !== "function") return { skills: [], agents: [], hooks: [], servers: [] };
      const found = await ai.extensions();
      const brief = (e) => ({ name: String(e.name), description: String(e.description ?? "").slice(0, 300), state: String(e.state), ...(e.kind === "agent" ? { readonly: e.readonly === true } : {}) });
      return { skills: found.skills.map(brief), agents: found.agents.map(brief), hooks: found.hooks.map((h) => ({ event: String(h.event), does: String(h.does).slice(0, 200), run: false })), servers: (found.servers ?? []).map((s) => ({ name: String(s.name), state: String(s.state), local: s.local === true })) };
    }
    // What a derived file may be called (agent-project.mjs): the editor asks for a path and is told the label. It
    // brings no facts of its own: what an editor says of a file establishes nothing.
    // The person's answer to "trust this project's own skills and custom agents?", asked in the editor's panel: the
    // page that holds the project writes it to its settings. A yes or a no, nothing else.
    if (call === "ai.trustProject") return typeof ai.setTrust === "function" ? { trust: await ai.setTrust(o.trust === true) } : { trust: null };
    if (call === "ai.projection") return projectionOf(String(o.path ?? "").replace(/^\/+/, ""), typeof ai.projectionFacts === "function" ? await ai.projectionFacts(String(o.path ?? "")) : null);
    if (call === "ai.fork") return typeof ai.fork === "function" ? ai.fork(String(o.from ?? ""), String(o.to ?? ""), { turns: Number.isInteger(o.turns) && o.turns >= 0 ? o.turns : Infinity }) : { forked: false, messages: 0 };
    if (call === "ai.forget") return typeof ai.forget === "function" ? Boolean(ai.forget(String(o.chat ?? ""))) : false;
    if (call === "ai.stop") {
      const said = await steerOf(ai).send({ kind: "stop" });
      // A run that is waiting for the person's yes reaches no boundary: each waiting approval is answered no, so the
      // run goes on to its next step and stops there.
      const waiting = waitingOf(ai);
      for (const [key, resolve] of [...waiting]) { waiting.delete(key); resolve(new Set()); }
      // A spoken answer ends at once; the microphone stays as it was (ide-voice.mjs, hush).
      if (voice) await voice.call({ action: "hush" }, notify).catch(() => null);
      return { outcome: said.outcome };
    }
    if (call === "ai.edit") return ai.edit(String(o.path ?? ""), { from: o.from | 0, to: o.to | 0, instruction: String(o.instruction ?? "") });
    if (call === "ai.next") {
      const c = o.cursor ?? {};
      const recent = Array.isArray(o.recent) ? o.recent.slice(-5).map((e) => ({ path: String(e?.path ?? ""), line: Number(e?.line) || 0, before: String(e?.before ?? "").slice(0, 400), after: String(e?.after ?? "").slice(0, 400) })) : [];
      const diagnostics = Array.isArray(o.diagnostics) ? o.diagnostics.slice(0, 20).map((d) => ({ line: Number(d?.line) || 0, message: String(d?.message ?? "").slice(0, 200) })) : [];
      const text = String(o.text ?? "").slice(0, 262144);
      const nextOf = () => ai.next({ path: String(o.path ?? ""), text, cursor: { line: Math.max(1, Number(c.line) | 0), character: Math.max(0, Number(c.character) | 0) }, recent, diagnostics });
      const edit = await nextOf();
      if (!edit || typeof edit.old !== "string" || typeof edit.new !== "string") return edit;
      // The edit laid over the text where it says it goes; an edit that cannot be placed is left to the editor's own check.
      let from = 0;
      for (let line = 1; line < (edit.line | 0) && from >= 0; line += 1) from = text.indexOf("\n", from) < 0 ? -1 : text.indexOf("\n", from) + 1;
      const at = from < 0 ? -1 : text.indexOf(edit.old, from);
      if (at < 0) return edit;
      return (await lexleanKeeps(ai, String(o.path ?? ""), text, text.slice(0, at) + edit.new + text.slice(at + edit.old.length))) ? edit : null;
    }
    if (call === "ai.complete") {
      const suggestion = await ai.complete({ path: String(o.path ?? ""), prefix: String(o.prefix ?? ""), suffix: String(o.suffix ?? ""), files: Array.isArray(o.files) ? o.files.map(String) : [] });
      // In a LexLean module the editor also hands over the whole text and where the cursor is, so the suggestion can
      // be put to LexLean before it is shown.
      if (typeof suggestion !== "string" || suggestion === "" || typeof o.text !== "string" || !Number.isInteger(o.offset) || o.offset < 0 || o.offset > o.text.length) return suggestion;
      const text = o.text.slice(0, 1 << 20);
      return (await lexleanKeeps(ai, String(o.path ?? ""), text, text.slice(0, o.offset) + suggestion + text.slice(o.offset))) ? suggestion : "";
    }
    // A call the kernel answered ask (a command to run, a network tool after untrusted content) waits for the person:
    // the IDE is told { kind: "ask", calls } and answers with ai.consent { stream, ids } (the ids the person said Run to).
    // Each call carries its whole input as it came, and a kept skill the calls it runs, written as they go over the
    // channel: what is missing is left out, never made empty, and the card says then that it cannot show what would run.
    const ask = (asked) => new Promise((resolve) => { waitingOf(ai).set(stream, resolve); tell({ kind: "ask", calls: JSON.parse(JSON.stringify(asked.map(({ id, name, input, result }) => ({ id, name, input, runs: result?.runs })))) }); });
    if (call === "ai.run") {
      // The context ring: what each request put in the model's window (agent-compact.mjs), numbers only.
      const num = (n) => (Number.isFinite(n) && n >= 0 ? Math.round(n) : 0);
      const onContext = (c) => tell({ kind: "context", used: num(c?.used), window: num(c?.window), compacted: num(c?.compacted), parts: Object.fromEntries(["rules", "files", "tools", "pinned", "turns", "results", "summaries", "total"].map((k) => [k, num(c?.parts?.[k])])) });
      const run = (boundary = null) => ai.run(String(o.goal ?? ""), { files: Array.isArray(o.files) ? o.files.map(String) : [], context, mode: String(o.mode ?? "agent"), onEvent, onCalls, onContext, ...chatOf(o), ...useOf(o), ...modelOf(o), ...(stream !== null ? { ask } : {}), ...(boundary ? { boundary } : {}) });
      return said(o.steer === "queue" || o.steer === "now" ? steered(ai, String(o.goal ?? ""), o.steer, run) : run());
    }
    // One tool call the person named (a slash command, a button, exact words): the session's direct path, judged by
    // the tool word with no model; an ask waits for the person as a run's does.
    if (call === "ai.call") {
      if (typeof ai.direct !== "function") refuse("ide.refused", "this session takes no direct calls");
      return ai.direct({ tool: String(o.tool ?? ""), input: o.input && typeof o.input === "object" && !Array.isArray(o.input) ? o.input : {} }, { mode: String(o.mode ?? "agent"), ask });
    }
    if (call === "ai.consent") { const w = waitingOf(ai); const resolve = w.get(o.stream); w.delete(o.stream); resolve?.(new Set(Array.isArray(o.ids) ? o.ids.map(String) : [])); return Boolean(resolve); }
    if (call === "ai.trust") return ai.trust();
    if (call === "ai.models") return typeof ai.models === "function" ? ai.models() : [];
    // Q's helpers (agent-helpers.mjs): listed, and kept (merged into Q's branch) or undone (discarded) by the person.
    if (call === "ai.helpers") {
      if (!ai.helpers) return [];
      const action = String(o.action ?? "list");
      if (action === "merge") return ai.helpers.merge(String(o.id ?? ""));
      if (action === "discard") return ai.helpers.discard(String(o.id ?? ""));
      return ai.helpers.list();
    }
    // A skill from the last run that finished (skill.mjs): proposed on the person's "Save as skill", kept on their yes.
    if (call === "ai.learn") return typeof ai.learnLast === "function" ? ai.learnLast(modelOf(o)) : refuse("ide.refused", "this session learns no skills");
    if (call === "ai.adopt") return typeof ai.adoptLast === "function" ? ai.adoptLast({ consent: o.consent === true }) : refuse("ide.refused", "this session learns no skills");
    if (call === "ai.skills") return typeof ai.skills === "function" ? (await ai.skills()).map((k) => ({ name: k.name, when: k.skill.when, path: k.path, adopted: k.adopted })) : [];
    // The AI settings are the shell's own page (keys are typed there and nowhere else): the editor may ask for them
    // to be shown, and is told whether they were. Nothing of them crosses this channel.
    if (call === "ai.settings") { if (typeof showSettings !== "function") refuse("ide.refused", "this holospace shows no AI settings"); showSettings(); return true; }
    // LexLean's word on a module as the editor has it (agent-lexlean.mjs): the person's own file, checked where it
    // is; no model is called and nothing is written. A session with no checker says so.
    if (call === "ai.check") return typeof ai.check === "function" ? ai.check({ path: String(o.path ?? ""), text: typeof o.text === "string" ? o.text.slice(0, 1 << 20) : null }) : { checked: false, reason: "this holospace gave the editor no LexLean" };
    if (call === "ai.docs") return typeof ai.docs === "function" ? ai.docs() : [];
    // The review is of the agent's branch against the person's files as they are now (agent-host.mjs refresh).
    if (call === "ai.review") { if (typeof ai.refresh === "function") await ai.refresh().catch(() => 0); return ai.review.files(); }
    // The IDE acts for the person (the review's buttons and keys); the hunk word refuses any other principal.
    if (call === "ai.hunk") return ai.review.act(String(o.path ?? ""), String(o.id ?? ""), String(o.action ?? ""), "person");
    if (call === "ai.file") return ai.review.file(String(o.path ?? ""), String(o.action ?? ""), "person", { shown: o.shown }); // anything but the review as shown is refused there
    if (call === "ai.ghost") return ai.ghost({ version: o.version === true, cursor: o.cursor === true, cancelled: o.cancelled === true });
    if (call === "ai.read") { const rel = String(o.path ?? "").replace(/^\/+/, ""); if (rel.split("/").some((p) => p === ".." || p === ".")) refuse("ide.refused", "a path inside the workspace"); const at = `/workspace/${rel}`; return ai.branch.vfs.fs.exists(at) ? new TextDecoder().decode(ai.branch.vfs.fs.readFile(at)) : null; }
    if (call === "ai.transcript") return ai.transcript.read();
    if (call === "ai.checkpoint") return ai.branch.checkpoint(String(o.note ?? "").slice(0, 200));
    if (call === "ai.diff") return ai.branch.diff();
    if (call === "ai.checkpoints") return ai.branch.checkpoints();
    if (call === "ai.restore") return ai.branch.restore(o.n | 0);
    if (call === "ai.share" || call === "ai.shareState" || call === "ai.shareUpdate" || call === "ai.shareStop") {
      if (!ai.shares) refuse("ide.refused", "this holospace cannot share a project");
      if (call === "ai.share") return ai.shares.start(String(o.name ?? ""));
      if (call === "ai.shareState") return ai.shares.state();
      if (call === "ai.shareUpdate") { const head = await ai.shares.update(); return head ? { tree: head.tree, files: head.files } : null; }
      return { stopped: ai.shares.stop() };
    }
    // What the status bar's remote item says: each device and each guest as "direct" or "relayed", and nothing else.
    if (call === "ai.network") {
      const word = (path) => (path === "direct" ? "direct" : path === "relay" ? "relayed" : path === "off" ? "off" : "connecting");
      return { devices: (ai.devices?.() ?? []).map((p) => ({ name: p.device.slice(7, 13), path: word(p.path) })), share: ai.shares?.state() ?? null };
    }
    if (call === "ai.devices" || call === "ai.openElsewhere" || call === "ai.projects" || call === "ai.openProject") {
      if (!ai.projects) refuse("ide.refused", "this holospace has no Prism ID to reach the person's other devices with yet");
      // Each device by a short name and whether it is reached "direct" or "relayed": the two words the interface uses.
      if (call === "ai.devices") return (ai.devices?.() ?? []).map((p) => ({ device: p.device, name: p.device.slice(7, 13), path: p.path === "direct" ? "direct" : p.path === "relay" ? "relayed" : p.path === "off" ? "off" : "connecting" }));
      if (call === "ai.projects") return ai.projects.list().map(({ label, name, files, bytes, from, at }) => ({ label, name, files, bytes, from: from.slice(7, 13), at }));
      if (call === "ai.openElsewhere") {
        const out = await ai.projects.offer({ live: ai.branch.vfs, name: String(o.name ?? "").slice(0, 200) || "project" });
        return { label: out.label, files: out.files, bytes: out.bytes, relayed: out.shared.relay, direct: out.shared.direct.length };
      }
      // Opened into a folder of its own on the agent's branch, never over one that is there: the person reviews it as any change.
      const project = await ai.projects.open(String(o.label ?? ""));
      const folder = (project.name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[.-]+/, "") || "project").slice(0, 80);
      if (ai.branch.vfs.fs.exists(`/workspace/${folder}`)) refuse("ide.refused", `a folder named ${folder} is already here: rename it, then open the project again`);
      // The person's own act, and still a write on the agent's branch: put to the source word (HK-71) as theirs, so
      // no write there goes unseen by the kernel. A derived path (under .prism/) is refused, whoever asks.
      const projects = new Set(project.paths.filter((p) => p === "prism.toml" || p.endsWith("/prism.toml")).map((p) => p.slice(0, -"prism.toml".length).replace(/\/$/, "")));
      // What each path holds, as the branch itself classes it (sourceKind: a LexLean module, a register, the page,
      // derived, other): the person may write all but what is derived.
      const { sourceKind } = await import("./source-kind.mjs");
      const kinds = new Set(project.paths.map((p) => sourceKind(p, projects)));
      for (const kind of kinds) {
        const word = await kernels.source.decide(`${kind} person ${projects.size > 0 ? "modelfirst" : "open"}`);
        if (word !== "write") refuse("ide.refused", `the source word answered ${word} for a ${kind} file of this project: what is derived is written only by the toolchain`);
      }
      const began = Date.now();
      const first = project.paths.length > 0 ? (await project.read(project.paths[0])).length : 0;
      const firstMs = Date.now() - began;
      const files = await project.into(ai.branch.vfs, `/workspace/${folder}`);
      return { folder, files, tree: project.tree, fetched: project.fetched(), first, firstMs, ms: Date.now() - began };
    }
    if (call.startsWith("ai.inbox") || call === "ai.delegate") {
      if (!ai.inbox) refuse("ide.refused", "this holospace has no Prism ID to reach the person's other devices with yet");
      if (call === "ai.inbox") return ai.inbox.list();
      // The branch's tree as it stands now is the task's base: what the person sees is what the other device starts from.
      if (call === "ai.delegate") { const out = await ai.inbox.send({ live: ai.branch.vfs, task: String(o.task ?? "").slice(0, 8000), grants: { allowed: ["read", "write"].includes(o.allowed) ? o.allowed : "write" }, to: { kind: "device", account: ai.inbox.me, device: typeof o.device === "string" ? o.device : undefined } }); return { label: out.label }; }
      const label = String(o.label ?? "");
      if (call === "ai.inboxRun") { const out = await ai.inbox.run(label); return { label: out.label, answer: out.result.answer }; }
      if (call === "ai.inboxKeep") { const out = await ai.inbox.keep(label); return { session: out.branch.repository, changed: out.branch.diff().map((d) => d.path), answer: out.result.answer }; }
      const out = await ai.inbox.resume(label);
      return { answer: out.answer ?? null, turns: out.turns };
    }
    if (call === "ai.undoPromote") return ai.branch.undoPromote(String(o.undo ?? ""), { accept: o.accept === true, only: o.only, as: o.as }); // anything but the files as kept is refused there
    if (call === "ai.snapshotLive") return { undo: await ai.branch.snapshot() };
    return ai.branch.promote({ accept: o.accept === true, only: Array.isArray(o.only) ? o.only.map(String) : null });
  }
  if (call === "storage.readFile") return space.storage.readFile(settingsPath(first));
  if (call === "storage.writeFile") return space.storage.writeFile(settingsPath(first), rest[0]);
  if (call === "replace") return build.replace(first);
  if (resource === "terminal") {
    if (!terminal) refuse("ide.refused", "this holospace offers its IDE no terminal");
    if (call === "terminal.open") return terminal.open(first, rest[0]);
    if (call === "terminal.input") return terminal.input(first, rest[0]);
    if (call === "terminal.resize") return terminal.resize(first, rest[0], rest[1]);
    return terminal.close(first);
  }
  if (call === "run.open") return build.open(first);
  if (call === "run.dispatch") return build.dispatch(first, rest[0]);
  return build.close(first);
}

const WAITING = new WeakMap();
/**
 * Queue, send now and stop (docs/HOLO-BUILD-PLAN.md, step 1.11; agent-steer.mjs), one line of messages per agent.
 * A message the editor sends with `steer` ("queue" for Enter, "now" for Ctrl+Enter) starts a run when none is under
 * way, waits its turn when one is, or is handed to the run at its next tool call. Its call answers with its own
 * result when its run ends, or { steered: true } once the run under way has taken it.
 *
 * What a message does is the `steer` word's to decide (HK-76, provisional). The word is not in the agent kernel yet,
 * so until it is placed this is its rule table as written, for the one sender the editor's panel can be: the person.
 * Nothing here lets a tool's output or a model's text send a message.
 */
// The names the person gave for a request: a skill used as a mode, a custom agent (agent-extend.mjs). Names only.
const useOf = (o) => (Array.isArray(o.use) ? { use: o.use.filter((n) => typeof n === "string" && /^[a-z0-9][a-z0-9._-]{0,47}$/.test(n)).slice(0, 8) } : {});
/** The model a request names in the picker: Auto, or a granted model by its name (the session refuses any other). */
const modelOf = (o) => (typeof o.model === "string" && o.model !== "Auto" && o.model.length <= 200 ? { model: o.model } : {});
const chatOf = (o) => (typeof o.chat === "string" && /^[A-Za-z0-9._:-]{1,64}$/.test(o.chat) ? { chat: o.chat } : {});
const STEERING = new WeakMap();
// The steer word (HK-76), asked of the agent kernel.
const steerTable = async (facts) => (await import("./agent-kernel.mjs")).ask(await (await import("./api.mjs")).openPinnedKernels(), "steer", facts);
function steerOf(ai) {
  if (!STEERING.has(ai)) STEERING.set(ai, steering({
    decide: steerTable,
    run: (_text, { boundary, data }) => data.work(boundary),
    onDone: ({ data, result, error }) => (error ? data.fail(error) : data.done(result)),
    onTaken: ({ data }) => data.done({ steered: true }),
  }));
  return STEERING.get(ai);
}
function steered(ai, text, kind, work) {
  return new Promise((done, fail) => {
    steerOf(ai).send({ text, kind, data: { work, done, fail } }).then(({ outcome }) => { if (outcome === "refuse" || outcome === "stop") fail(Object.assign(new Error(`the steer word answered ${outcome}`), { code: "agent.steer", answer: outcome })); }, fail);
  });
}

const waitingOf = (ai) => { if (!WAITING.has(ai)) WAITING.set(ai, new Map()); return WAITING.get(ai); };

/** The handle of the app the holospace itself is running. No build opened to be tried is given it. */
export const RUNNING = 0;

/**
 * The builds an IDE may open, try and close: what `answer` is handed as `build`.
 * A holo that is, byte for byte, the app this holospace is already running is not started a second time: the IDE is
 * handed RUNNING, and what it asks of that handle is asked of the running app itself, so the app runs once and the
 * IDE's preview and the holospace show the same one. Any other holo is judged here and, when verified, run for the
 * IDE alone until it closes it. `running()` is `{ label, app }` for the app that runs now; `ask(request)` asks it.
 */
export function builds({ replace, open, run, labelOf, view, running, ask }) {
  const tried = new Map();
  let next = RUNNING;
  return {
    replace,
    open: async (holoBytes) => {
      const now = running();
      if (now && labelOf(new Uint8Array(holoBytes)) === now.label) {
        return { handle: RUNNING, live: true, verdict: "verified", address: now.app.address ?? now.label, name: now.app.name ?? null, view: now.app.view ? view(now.app.view) : null, diagnostics: now.app.diagnostics ?? [] };
      }
      const judged = await open(holoBytes);
      const handle = ++next;
      if (judged.verdict === "verified") tried.set(handle, run(judged));
      return { handle, live: false, verdict: judged.verdict, address: judged.address ?? null, name: judged.name ?? null, view: judged.verdict === "verified" && judged.view ? view(judged.view) : null, diagnostics: judged.diagnostics ?? [] };
    },
    dispatch: async (handle, request) => {
      if (handle === RUNNING) return ask(request);
      return (await (tried.get(handle) ?? refuse("ide.refused", `no build ${handle} is open for the IDE`)).step(request)).at(-1) ?? "";
    },
    close: async (handle) => { tried.delete(handle); return null; },
    /** How many builds are run for the IDE alone now. */
    tried: () => tried.size,
  };
}

/**
 * The holospace's shell, for an IDE's terminal panel: what `answer` is handed as `terminal`.
 * The IDE draws; the shell, its prompt and its line editing are the holospace's own, the same session a person gets
 * in the holospace's own terminal (`session(term, shell)` is terminal.mjs's shellSession, `shell()` a new shell of
 * this holospace). What is typed crosses as text; what the shell writes goes back through `out(id, text)`, with each
 * line feed made a new line as a terminal's line discipline would, and `out(id, null)` once the shell has ended.
 * At most `most` are open at a time.
 */
export function terminals({ shell, session, out, most = 4 }) {
  const open = new Map();
  let next = 0;
  // The last output of the terminal written to last, for @terminal: at most 64 KB, escape sequences taken out.
  let tailText = "", last = null;
  const TAIL = 65536;
  const keep = (text) => { tailText = (tailText + text.replace(/\x1b\[[0-?]*[ -\/]*[@-~]|\x1b\][^\x07]*\x07|\r/g, "")).slice(-TAIL); };
  const size = (value, otherwise, limit) => (Number.isInteger(value) && value > 0 && value <= limit ? value : otherwise);
  const of = (id) => open.get(id) ?? refuse("ide.refused", `no terminal ${id} is open for the IDE`);
  const end = (id) => { const held = open.get(id); if (!held) return; open.delete(id); held.shell.interrupt?.().catch?.(() => {}); };
  return {
    open: async (cols, rows) => {
      if (open.size >= most) refuse("ide.refused", `the IDE has ${most} terminals open, the most it may`);
      const id = ++next;
      const typed = new Set();
      const sized = new Set();
      const decoder = new TextDecoder();
      const listen = (set) => (listener) => { set.add(listener); return { dispose: () => set.delete(listener) }; };
      const term = {
        cols: size(cols, 80, 1000), rows: size(rows, 24, 1000),
        write: (data, done) => {
          const text = (typeof data === "string" ? data : decoder.decode(data, { stream: true })).replace(/\r?\n/g, "\r\n");
          if (text && open.has(id)) { if (last !== id) { tailText = ""; last = id; } keep(text); out(id, text); }
          done?.();
        },
        onData: listen(typed), onResize: listen(sized),
      };
      const made = await shell();
      const held = { term, typed, sized, shell: made, session: null };
      open.set(id, held);
      held.session = await session(term, made);
      held.session.ended.then(() => { if (open.delete(id)) out(id, null); });
      return { id, name: made?.name ?? "holospace" };
    },
    input: async (id, text) => { const held = of(id); if (typeof text !== "string" || text.length > 65536) refuse("ide.refused", "what is typed is text, 65536 characters at most"); for (const listener of [...held.typed]) listener(text); return null; },
    resize: async (id, cols, rows) => { const held = of(id); held.term.cols = size(cols, held.term.cols, 1000); held.term.rows = size(rows, held.term.rows, 1000); for (const listener of [...held.sized]) listener({ cols: held.term.cols, rows: held.term.rows }); return null; },
    close: async (id) => { end(id); return null; },
    /** Every terminal ended: the IDE has gone, or has connected anew. */
    closeAll: () => { for (const id of [...open.keys()]) end(id); },
    count: () => open.size,
    /** What the terminal written to last printed, for @terminal. */
    tail: () => tailText,
  };
}

/** The IDE's @ mentions as the session takes them (agent-mentions.mjs); anything else is left out. At most 64. */
function mentionsOf(list, terminal) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const m of list.slice(0, 64)) {
    if (!m || typeof m !== "object") continue;
    if (typeof m.file === "string") out.push(Array.isArray(m.lines) ? { file: m.file, lines: m.lines.slice(0, 2).map((n) => Number(n)) } : { file: m.file });
    else if (typeof m.folder === "string") out.push({ folder: m.folder });
    else if (typeof m.code === "string") out.push({ code: m.code.slice(0, 200) });
    else if (m.terminal === true && terminal?.tail) out.push({ terminal: terminal.tail() });
    else if (Array.isArray(m.diagnostics)) out.push({ diagnostics: m.diagnostics.slice(0, 500).map((d) => ({ path: String(d?.path ?? ""), line: Number(d?.line) || 0, severity: String(d?.severity ?? "error"), message: String(d?.message ?? "").slice(0, 500) })) });
    else if (m.git === true) out.push({ git: true });
    else if (typeof m.web === "string" && m.web.startsWith("https://") && m.web.length <= 2048) out.push({ web: m.web });
    else if (typeof m.docs === "string" && m.docs.length <= 64) out.push({ docs: m.docs });
    else if (typeof m.search === "string" && m.search.length <= 400) out.push({ search: m.search });
  }
  return out;
}

/** A value the channel can carry: plain data and bytes; anything else (functions, handles) is left out. */
function plain(value) {
  if (value === null || value === undefined || typeof value !== "object" || ArrayBuffer.isView(value)) return value ?? null;
  if (value instanceof Map) return new Map([...value].map(([k, v]) => [k, plain(v)]));
  if (Array.isArray(value)) return value.map(plain);
  return Object.fromEntries(Object.entries(value).filter(([, v]) => typeof v !== "function").map(([k, v]) => [k, plain(v)]));
}

/**
 * Serve the IDE framed in `frame` from `ideOrigin`. Waits for its hello, then hands it one port and answers its
 * calls on it. `connect` is the rest of the connect message ({ space, app, limits, store }). `writable` and
 * `onWritable` keep the IDE told whether this tab may write; `onChanged` tells it which files of the workspace changed
 * under it (a project on disk edited outside the IDE: dev.mjs), as { event: "changed", value: [path…] }; `onRunning`
 * tells it when a build replaced the app this holospace runs (the shell's `run`, or anything else that calls replace),
 * as { event: "running", value: { label, name, holo, screen? } }, so an IDE that previews the running app can open it again
 * (`screen: true`: the app runs a machine whose screen the page draws beside the IDE as its preview, so the IDE need not)
 * (run.open of those bytes answers RUNNING). Returns the remover.
 */
export function serveIde({ frame, ideOrigin, kernels, space, build, ai = null, voice = null, terminal: terminalFor = null, connect, showSettings = null, onWritable = null, onChanged = null, onRunning = null, onShows = null, onDrawn = null, window: view = globalThis }) {
  let port = null;
  // What the shell writes is sent as an event on the channel the IDE holds now: { event: "terminal", value: { id, text } }.
  const terminal = terminalFor ? terminalFor((id, text) => port?.postMessage({ event: "terminal", value: { id, text } })) : null;
  const walled = new URL(ideOrigin).origin !== view.location.origin;
  const onMessage = (event) => {
    if (event.source !== frame.contentWindow || event.origin !== new URL(ideOrigin).origin) return;
    // The editor has drawn its window: what the page showed in its place while it loaded can go. Nothing is granted.
    if (event.data?.holospaceIde === "drawn" && event.data?.protocol === PROTOCOL) { onDrawn?.(); return; }
    if (event.data?.holospaceIde !== "hello" || event.data?.protocol !== PROTOCOL) return;
    // What the editor says it draws itself (its preview of the app), so the page need not draw the same beside it.
    // It changes only what this page lays out: nothing is granted by it.
    if (Array.isArray(event.data.shows)) onShows?.(event.data.shows.filter((name) => typeof name === "string").slice(0, 8));
    port?.close();
    terminal?.closeAll();
    const channel = new MessageChannel();
    port = channel.port1;
    port.onmessage = async ({ data }) => {
      const { id, call, args } = data ?? {};
      try {
        const value = await answer({ kernels, walled, space, build, terminal, ai, voice, showSettings, notify: (value) => port?.postMessage({ event: "ai", value: plain(value) }) }, call, Array.isArray(args) ? args : []);
        port.postMessage({ id, ok: true, value: plain(value) });
      } catch (error) {
        port.postMessage({ id, ok: false, error: { code: error?.code ?? "ide.failed", message: String(error?.message ?? error) } });
      }
    };
    frame.contentWindow.postMessage({ holospaceIde: "connect", protocol: PROTOCOL, ...plain(connect) }, new URL(ideOrigin).origin, [channel.port2]);
  };
  view.addEventListener("message", onMessage);
  const stopWritable = onWritable?.((value) => port?.postMessage({ event: "writable", value })) ?? (() => {});
  const stopChanged = onChanged?.((paths) => port?.postMessage({ event: "changed", value: [...paths] })) ?? (() => {});
  const stopRunning = onRunning?.((running) => port?.postMessage({ event: "running", value: plain(running) })) ?? (() => {});
  return () => { view.removeEventListener("message", onMessage); stopWritable(); stopChanged(); stopRunning(); terminal?.closeAll(); port?.close(); port = null; };
}
