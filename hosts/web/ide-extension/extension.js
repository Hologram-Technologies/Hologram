// Holospace Agent: the holospace's AI in Prism IDE (docs/CURSOR-PARITY.md, D12: a Holospace-owned extension).
//
// It draws; it decides nothing. Every action goes to the holospace over holospace-ide/1 through one command the IDE
// host provides, `holospace.call(call, args)` (the loading contract, README.md beside this file), and is decided there
// by the agent kernel: the model word for each call, the tool word for each tool, the hunk word for each keep or
// undo (only the person; this extension is refused as a principal), the ghost word for each Tab suggestion. No key,
// grant or reveal is reachable from here: the channel carries none.
//
// What it gives, as Cursor gives it: the Agent panel (modes, models, @ context, / commands, past chats, tool cards,
// Restore Checkpoint, Keep All / Undo All), Tab ghost text, Edit Selection (Ctrl/Cmd+K), Add to Chat (Ctrl/Cmd+L), and
// the review of an agent's change in the editor: a diff per file, Keep / Undo on every hunk, Keep File / Undo File and
// a file counter in the editor's title, with the same keys.
const vscode = require("vscode");
const AGENT = "Q"; // the agent's name (agent-name.mjs; held to it by test/agent-name.test.mjs)
// A browser extension host loads only the `vscode` module, so this file is the whole extension: the panel's document
// is made here (media/panel-html.js holds the same function for the panel's own tests, and a test holds them equal).
function panelHtml({ nonce, cspSource, css, js }) {
  const policy = `default-src 'none'; style-src ${cspSource}; script-src 'nonce-${nonce}'; img-src ${cspSource} data:; font-src ${cspSource};`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${css}">
<title>Q</title>
</head>
<body>
<div id="app" class="app"></div>
<script nonce="${nonce}" src="${js}"></script>
</body>
</html>`;
}

const BRANCH = "holospace-branch";
const ROOT = "/workspace/";

/** One call to the holospace. A host without the command leaves the agent unavailable, and says so. */
async function call(name, args) {
  try { return await vscode.commands.executeCommand("holospace.call", name, [args]); }
  catch (error) { throw new Error(/not found|unknown/i.test(String(error?.message)) ? `This IDE is not open on a holospace, so ${AGENT} is not here.` : String(error?.message ?? error)); }
}
const relOf = (uri) => (uri.path.startsWith(ROOT) ? uri.path.slice(ROOT.length) : null);
const liveUri = (path) => vscode.Uri.from({ scheme: "file", path: `${ROOT}${path}` });
const branchUri = (path) => vscode.Uri.from({ scheme: BRANCH, path: `${ROOT}${path}` });

function activate(context) {
  const sub = (d) => context.subscriptions.push(d);
  let review = [];          // ai.review's files: [{ path, hunks: [{ id, from, to, removed, added }], added, removed }]
  let reviewAt = 0;         // which file the editor is on
  const changed = new vscode.EventEmitter();
  let view = null;
  let panelReady = false;   // the panel's script said "ready": a message posted before that is held, not lost
  let heldNew = null;

  // ---- the branch, as documents the editor can diff against the live file -------------------------------------
  sub(vscode.workspace.registerTextDocumentContentProvider(BRANCH, {
    onDidChange: changed.event,
    provideTextDocumentContent: async (uri) => (await call("ai.read", { path: relOf(uri) })) ?? "",
  }));

  async function refreshReview({ open = false } = {}) {
    review = (await call("ai.review", {})) ?? [];
    await vscode.commands.executeCommand("setContext", "holospace.reviewing", review.length > 0);
    for (const f of review) changed.fire(branchUri(f.path));
    codeLens.fire();
    view?.webview.postMessage({ type: "review", files: review.map(({ path, added, removed, hunks }) => ({ path, added, removed, hunks: hunks.length })) });
    status.text = review.length ? `$(diff) ${review.length} file${review.length === 1 ? "" : "s"} to review` : "";
    status.tooltip = `Review ${AGENT}'s changes`; status.command = "holospace.review";
    review.length ? status.show() : status.hide();
    if (open && review.length) await showFile(Math.min(reviewAt, review.length - 1));
  }
  async function showFile(i) {
    if (!review.length) return;
    reviewAt = (i + review.length) % review.length;
    const f = review[reviewAt];
    await vscode.commands.executeCommand("vscode.diff", liveUri(f.path), branchUri(f.path), `${f.path} · ${reviewAt + 1} of ${review.length} · Agent`, { preview: true });
  }

  // Keep / Undo on every hunk, above it, in the agent's side of the diff.
  const codeLens = new vscode.EventEmitter();
  sub(vscode.languages.registerCodeLensProvider({ scheme: BRANCH }, {
    onDidChangeCodeLenses: codeLens.event,
    provideCodeLenses: (doc) => {
      const f = review.find((x) => x.path === relOf(doc.uri));
      if (!f) return [];
      return f.hunks.flatMap((h) => {
        const range = new vscode.Range(h.to[0], 0, h.to[0], 0);
        return [
          new vscode.CodeLens(range, { title: "Keep ⌃⇧Y", command: "holospace.keepHunk", arguments: [f.path, h.id] }),
          new vscode.CodeLens(range, { title: "Undo ⌃N", command: "holospace.undoHunk", arguments: [f.path, h.id] }),
        ];
      });
    },
  }));
  const current = () => {
    const uri = vscode.window.activeTextEditor?.document.uri;
    const path = uri?.scheme === BRANCH ? relOf(uri) : review[reviewAt]?.path;
    return review.find((f) => f.path === path) ?? null;
  };
  const hunkAtCursor = (f) => {
    const line = vscode.window.activeTextEditor?.selection.active.line ?? 0;
    return f.hunks.find((h) => line >= h.to[0] - 1 && line <= Math.max(h.to[1], h.to[0] + 1)) ?? f.hunks[0];
  };
  // A file is kept or undone only as it was shown: the person or the agent may have written in it since.
  async function asShown() {
    const shown = JSON.stringify(review);
    await refreshReview();
    if (JSON.stringify(review) !== shown) throw new Error("Nothing was kept or undone: the files changed after this was shown. Look at the change again.");
    return shown;
  }
  // What was shown goes with the press and is compared again where it is saved; whatever came of it, the review is drawn anew.
  async function decide(path, action, open) {
    const shown = await asShown();
    try { await call("ai.file", { path, action, shown }); } finally { await refreshReview({ open }); }
  }
  async function decideHunk(action, path, id) {
    const f = path ? review.find((x) => x.path === path) : current();
    if (!f) return;
    const h = id ? f.hunks.find((x) => x.id === id) : hunkAtCursor(f);
    if (!h) return;
    const answer = await call("ai.hunk", { path: f.path, id: h.id, action }).catch(async (error) => { await refreshReview({ open: true }); throw error; });
    if (answer === "conflict") vscode.window.showWarningMessage(`${f.path} changed since ${AGENT} wrote it, so this hunk was not kept. Undo it, or ask ${AGENT} again.`);
    else if (!["accepted", "rejected", "pending"].includes(answer)) vscode.window.showErrorMessage(`The holospace answered ${answer}.`);
    await refreshReview({ open: true });
  }
  async function decideFile(action) {
    const f = current();
    if (!f) return;
    await decide(f.path, action, true);
  }

  // ---- Tab: ghost text, shown only when the ghost word says so --------------------------------------------------
  let tabOn = vscode.workspace.getConfiguration("holospace").get("tab.enabled", true);
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  const tabItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 99);
  const paintTab = () => { tabItem.text = tabOn ? "Holo Tab" : "$(circle-slash) Holo Tab"; tabItem.tooltip = tabOn ? "Tab is on: click to snooze" : "Tab is off: click to turn on"; tabItem.command = "holospace.toggleTab"; tabItem.show(); };
  paintTab();
  sub(status); sub(tabItem);
  sub(vscode.languages.registerInlineCompletionItemProvider({ pattern: "**" }, {
    provideInlineCompletionItems: async (doc, position, _ctx, token) => {
      if (!tabOn || doc.uri.scheme !== "file" || relOf(doc.uri) === null) return [];
      const wait = vscode.workspace.getConfiguration("holospace").get("tab.debounceMs", 90);
      await new Promise((r) => setTimeout(r, wait));
      if (token.isCancellationRequested) return [];
      const version = doc.version, offset = doc.offsetAt(position);
      const text = doc.getText();
      // In a LexLean module the whole text goes too, so the holospace can put the suggestion to LexLean before it is shown.
      const whole = doc.uri.path.endsWith(".lex.tex") ? { text, offset } : {};
      const suggestion = await call("ai.complete", { path: relOf(doc.uri), prefix: text.slice(Math.max(0, offset - 6000), offset), suffix: text.slice(offset, offset + 2000), ...whole }).catch(() => "");
      if (!suggestion) return [];
      const editor = vscode.window.activeTextEditor;
      const now = editor?.document === doc ? doc.offsetAt(editor.selection.active) : offset;
      const answer = await call("ai.ghost", { version: doc.version === version, cursor: now === offset, cancelled: token.isCancellationRequested });
      return answer === "show" ? [new vscode.InlineCompletionItem(suggestion, new vscode.Range(position, position))] : [];
    },
  }));

  // ---- Tab's next edit (Cursor's jump): after an edit, where the next one is; Tab jumps there, Tab again takes it --
  const recent = [];
  let pending = null; // { doc, version, line, old, new }
  let nextTimer = null;
  const jumpMark = vscode.window.createTextEditorDecorationType({ isWholeLine: true, after: { contentText: "  ⇥ Tab to jump", color: new vscode.ThemeColor("editorGhostText.foreground") } });
  const clearNext = () => {
    pending = null;
    vscode.window.activeTextEditor?.setDecorations(jumpMark, []);
    vscode.commands.executeCommand("setContext", "holospace.nextEdit", false);
  };
  sub(vscode.workspace.onDidChangeTextDocument((ev) => {
    const doc = ev.document, path = relOf(doc.uri);
    if (pending) clearNext(); // the document moved: a suggestion for the old one is never shown
    if (!tabOn || path === null || !ev.contentChanges.length) return;
    for (const c of ev.contentChanges) {
      const line = c.range.start.line;
      recent.push({ path, line: line + 1, before: c.rangeLength ? `(${c.rangeLength} characters replaced)` : "", after: line < doc.lineCount ? doc.lineAt(line).text : c.text });
    }
    recent.splice(0, Math.max(0, recent.length - 5));
    clearTimeout(nextTimer);
    nextTimer = setTimeout(() => askNext(doc).catch(() => {}), vscode.workspace.getConfiguration("holospace").get("tab.nextEditMs", 300));
  }));
  // ---- LexLean, as the person types -----------------------------------------------------------------------------
  // What LexLean says of a module is asked of the holospace (ai.check) a moment after the last keystroke, with the
  // text as the editor has it, and drawn as the editor draws any problem. The latest answer wins: one for a document
  // that moved while LexLean read it is dropped. Nothing is decided here, and no model is called.
  const lexProblems = vscode.languages.createDiagnosticCollection?.("lexlean") ?? null;
  const lexItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 98);
  sub(lexItem);
  if (lexProblems) sub(lexProblems);
  const isLex = (doc) => relOf(doc.uri) !== null && doc.uri.path.endsWith(".lex.tex");
  let lexTimer = null;
  let lexShown = [];
  const paintLex = (state, n = 0) => {
    lexItem.text = state === "checking" ? "$(sync~spin) LexLean" : state === "ok" ? "$(check) LexLean" : state === "problems" ? `$(error) LexLean: ${n}` : "$(circle-slash) LexLean";
    lexItem.tooltip = state === "ok" ? "LexLean reads this model without complaint. It proves nothing: Lean's kernel proves on check and build."
      : state === "problems" ? `LexLean refuses this model in ${n} place${n === 1 ? "" : "s"}: see Problems.`
      : state === "checking" ? "LexLean is reading the model…" : "LexLean is not here for this file.";
    lexItem.show();
  };
  async function checkLex(doc) {
    if (!lexProblems || !isLex(doc)) return;
    const version = doc.version;
    paintLex("checking");
    let out;
    try { out = await call("ai.check", { path: relOf(doc.uri), text: doc.getText() }); } catch { out = { checked: false }; }
    if (doc.version !== version) return;
    for (const uri of lexShown) lexProblems.delete(uri);
    lexShown = [];
    if (!out?.checked) { paintLex("none"); return; }
    const byPath = new Map();
    for (const d of out.diagnostics) {
      const from = [d.line - 1, d.column - 1];
      const to = d.endLine === d.line && d.endColumn <= d.column ? [d.line - 1, d.column] : [d.endLine - 1, d.endColumn - 1];
      // The code's own entry, without its heading: one line under LexLean's message, so the squiggle says what it means.
      const meaning = d.explanation ? d.explanation.split("\n").map((line) => line.trim()).find((line) => line !== "" && !line.startsWith("#")) : null;
      const item = new vscode.Diagnostic(new vscode.Range(from[0], from[1], to[0], to[1]), meaning && meaning !== d.message ? `${d.message}\n${meaning}` : d.message, d.severity === "warning" ? vscode.DiagnosticSeverity.Warning : vscode.DiagnosticSeverity.Error);
      item.source = "LexLean";
      item.code = d.code;
      byPath.set(d.path, [...(byPath.get(d.path) ?? []), item]);
    }
    for (const [path, items] of byPath) { const uri = liveUri(path); lexProblems.set(uri, items); lexShown.push(uri); }
    paintLex(out.diagnostics.length ? "problems" : "ok", out.diagnostics.length);
  }
  const lexSoon = (doc) => { clearTimeout(lexTimer); lexTimer = setTimeout(() => checkLex(doc).catch(() => {}), vscode.workspace.getConfiguration("holospace").get("lexlean.checkMs", 150)); };
  sub(vscode.workspace.onDidChangeTextDocument((ev) => { if (isLex(ev.document) && ev.contentChanges.length) lexSoon(ev.document); }));
  if (vscode.workspace.onDidOpenTextDocument) sub(vscode.workspace.onDidOpenTextDocument((doc) => { if (isLex(doc)) lexSoon(doc); }));
  if (vscode.window.onDidChangeActiveTextEditor) sub(vscode.window.onDidChangeActiveTextEditor((editor) => { if (editor && isLex(editor.document)) lexSoon(editor.document); else lexItem.hide(); }));

  // A file derived from the model (under a .prism/ folder: builds, generated code, receipts) is written only by the
  // toolchain (HK-71 source; the holospace refuses any other write, ide-bridge.mjs). The editor opens it read only
  // (package.json's files.readonlyInclude) and says why here, so the lock is not a puzzle. Nothing is decided here.
  const derivedItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 97);
  sub(derivedItem);
  let derivedFor = null;
  const isDerived = (doc) => Boolean(doc?.uri) && (relOf(doc.uri) ?? "").split("/").includes(".prism");
  const showDerived = (editor) => {
    if (!editor || !isDerived(editor.document)) { derivedFor = null; derivedItem.hide(); return; }
    derivedFor = editor.document;
    derivedItem.text = "$(lock) Derived from the model";
    derivedItem.tooltip = "This file is derived from the LexLean model and is written only by the toolchain. It is read only here: change the model, and it is derived again.";
    derivedItem.show();
    // What it may be called is the holospace's to say (agent-project.mjs): projected, intact, bindings, or not projected.
    const doc = editor.document;
    call("ai.projection", { path: relOf(doc.uri) }).then((said) => {
      if (!said?.derived || derivedFor !== doc) return; // the editor has moved to another file since
      derivedItem.text = `$(lock) Derived: ${said.label}`;
      derivedItem.tooltip = `${said.says} It is read only here: change the model, and it is derived again.`;
    }, () => {});
  };
  showDerived(vscode.window.activeTextEditor);
  if (vscode.window.onDidChangeActiveTextEditor) sub(vscode.window.onDidChangeActiveTextEditor(showDerived));

  async function askNext(doc) {
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document !== doc) return;
    const version = doc.version, at = editor.selection.active;
    const problems = (vscode.languages.getDiagnostics?.(doc.uri) ?? []).map((d) => ({ line: d.range.start.line + 1, message: String(d.message) }));
    const e = await call("ai.next", { path: relOf(doc.uri), text: doc.getText(), cursor: { line: at.line + 1, character: at.character }, recent: recent.slice(), diagnostics: problems });
    if (!e || e.line > doc.lineCount) return;
    const now = editor.selection.active;
    const answer = await call("ai.ghost", { version: doc.version === version, cursor: now.line === at.line && now.character === at.character, cancelled: false });
    if (answer !== "show") return;
    pending = { doc, version, ...e };
    editor.setDecorations(jumpMark, [new vscode.Range(e.line - 1, 0, e.line - 1, 0)]);
    await vscode.commands.executeCommand("setContext", "holospace.nextEdit", true);
  }
  sub(vscode.commands.registerCommand("holospace.acceptNext", async () => {
    const editor = vscode.window.activeTextEditor;
    if (!pending || !editor || editor.document !== pending.doc || pending.doc.version !== pending.version) return clearNext();
    const start = pending.line - 1, span = pending.old.split("\n").length;
    if (editor.selection.active.line !== start) {
      // First Tab: jump to the edit and show what it will be.
      const there = new vscode.Position(start, 0);
      editor.selection = new vscode.Selection(there, there);
      editor.revealRange(new vscode.Range(start, 0, start, 0));
      return;
    }
    // Second Tab: take it. The lines are exactly what the suggestion named, or nothing changes.
    const range = new vscode.Range(start, 0, start + span - 1, pending.doc.lineAt(start + span - 1).text.length);
    if (pending.doc.getText(range) !== pending.old) return clearNext();
    const replacement = pending.new;
    clearNext();
    await editor.edit((b) => b.replace(range, replacement));
  }));
  sub(vscode.commands.registerCommand("holospace.dismissNext", clearNext));

  // ---- the Agent panel -------------------------------------------------------------------------------------------
  const pills = [];
  // Cursor's model picker: Auto, then each model the person granted in the holospace's AI settings (Claude,
  // Featherless's open models, any other), by name. The one picked goes with each request; the holospace calls it with
  // its own key, in the secret worker, or refuses a name it has no grant for. Asked again whenever the panel shows,
  // so a model granted a moment ago is there.
  const pick = (m) => (typeof m.model === "string" && m.model !== "Auto" ? { model: m.model } : {});
  const offerModels = async () => {
    const list = await call("ai.models", {}).catch(() => []);
    view?.webview.postMessage({ type: "models", models: (Array.isArray(list) ? list : []).map((x) => String(x.model)) });
  };
  sub(vscode.window.registerWebviewViewProvider("holospace.agent", {
    resolveWebviewView(webviewView) {
      view = webviewView;
      panelReady = false; // a new webview says ready again
      webviewView.onDidChangeVisibility?.(() => { if (webviewView.visible) offerModels(); });
      const { webview } = webviewView;
      webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, "media")] };
      const nonce = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
      webview.html = panelHtml({ nonce, cspSource: webview.cspSource, css: webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri, "media", "panel.css")).toString(), js: webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri, "media", "panel.js")).toString() });
      webview.onDidReceiveMessage(async (m) => {
        try {
          if (m.type === "ready") { panelReady = true; offerModels(); if (heldNew) { webview.postMessage(heldNew); heldNew = null; } webview.postMessage({ type: "pills", pills }); pills.length = 0; webview.postMessage({ type: "history", chats: context.globalState.get("holospace.chats", []) }); await refreshReview(); }
          else if (m.type === "send") {
            // A file named alone is one of `files`; any other @ mention goes as `context` (agent-mentions.mjs).
            // Problems are the IDE's own diagnostics, read here; the terminal's output is the holospace's, not ours.
            const files = (m.context ?? []).filter((c) => typeof c === "string");
            const mentions = (m.context ?? []).filter((c) => c && typeof c === "object").map((c) => (c.problems ? { diagnostics: problems() } : c));
            // A checkpoint before every request, so Restore Checkpoint puts the files back as they were.
            const point = await call("ai.checkpoint", { note: String(m.text).slice(0, 80) }).catch(() => null);
            const chats = [{ note: String(m.text).slice(0, 80), at: Date.now() }, ...context.globalState.get("holospace.chats", [])].slice(0, 20);
            await context.globalState.update("holospace.chats", chats);
            // A message the person spoke (voice) has its answer spoken too, by the holospace.
            const voice = m.voice === true;
            const result = m.mode === "ask"
              ? await call("ai.chat", { question: m.text, files, context: mentions, stream: m.id, voice, ...(m.steer === "queue" || m.steer === "now" ? { steer: m.steer } : {}), ...(typeof m.chat === "string" ? { chat: m.chat } : {}), ...(Array.isArray(m.use) ? { use: m.use } : {}), ...pick(m) })
              : await call("ai.run", { goal: m.text, files, context: mentions, mode: m.mode, stream: m.id, voice, ...(m.steer === "queue" || m.steer === "now" ? { steer: m.steer } : {}), ...(typeof m.chat === "string" ? { chat: m.chat } : {}), ...(Array.isArray(m.use) ? { use: m.use } : {}), ...pick(m) });
            // A message sent now was handed to the run under way: it has no answer of its own.
            if (result?.steered === true) { webview.postMessage({ type: "steered", id: m.id }); return; }
            webview.postMessage({ type: "answer", id: m.id, result, checkpoint: point?.n ?? null });
            await refreshReview({ open: m.mode !== "ask" });
          }
          else if (m.type === "files") {
            webview.postMessage({ type: "files", files: (await vscode.workspace.findFiles("**/*", "**/{node_modules,.git,.prism}/**", 2000)).map(relOf).filter(Boolean) });
            webview.postMessage({ type: "docs", docs: await call("ai.docs", {}).catch(() => []) });
            // The project's skills and custom agents the holospace let load, for the / menu.
            const found = await call("ai.extensions", {}).catch(() => null);
            const loaded = (list) => (list ?? []).filter((e) => e.state === "loaded").map(({ name, description }) => ({ name, description }));
            webview.postMessage({ type: "extensions", skills: loaded(found?.skills), agents: loaded(found?.agents), asked: [...(found?.skills ?? []), ...(found?.agents ?? [])].filter((e) => e.state === "asked").length, servers: (found?.servers ?? []).filter((e) => e.state === "asked").length });
          }
          else if (m.type === "open") await vscode.window.showTextDocument(liveUri(m.path));
          else if (m.type === "review") await refreshReview({ open: true });
          else if (m.type === "keepAll" || m.type === "undoAll") await decide("", m.type === "keepAll" ? "accept" : "reject", false);
          else if (m.type === "trust") { await call("ai.trustProject", { trust: m.answer === true }).catch(() => null); webview.postMessage({ type: "trusted" }); }
          else if (m.type === "stop") await call("ai.stop", {}).catch(() => null);
          else if (m.type === "fork") await call("ai.fork", { from: m.from, to: m.to, turns: m.turns }).catch(() => null);
          else if (m.type === "forget") await call("ai.forget", { chat: m.chat }).catch(() => null);
          else if (m.type === "consent") await call("ai.consent", { stream: m.stream, ids: m.ids ?? [] });
          // Q's helpers (kept or undone here, listed again after) and "Save as skill", as on the home page (agents.mjs).
          else if (m.type === "helper") { const result = await call("ai.helpers", { action: m.action === "merge" ? "merge" : "discard", id: m.id }); webview.postMessage({ type: "helpers", helpers: await call("ai.helpers", {}), result }); await refreshReview(); }
          else if (m.type === "helpers") webview.postMessage({ type: "helpers", helpers: await call("ai.helpers", {}).catch(() => []) });
          else if (m.type === "learn") webview.postMessage({ type: "skill", proposal: await call("ai.learn", { model: m.model }) });
          else if (m.type === "adopt") webview.postMessage({ type: "skill", adopted: await call("ai.adopt", { consent: m.consent === true }) });
          // The microphone button: the holospace listens, and what it hears comes back as a "heard" event.
          else if (m.type === "voice") webview.postMessage({ type: "voice", result: await call("ai.voice", { action: m.action, approval: m.approval === true }) });
          else if (m.type === "restore") { await call("ai.restore", { n: m.n }); await refreshReview({ open: true }); }
        } catch (error) { webview.postMessage({ type: "error", id: m.id, message: String(error?.message ?? error) }); }
      });
    },
  }, { webviewOptions: { retainContextWhenHidden: true } }));

  const SEVERITY = ["error", "warning", "info", "hint"];
  const problems = () => (vscode.languages.getDiagnostics?.() ?? []).flatMap(([uri, list]) => {
    const path = relOf(uri);
    return path ? list.map((d) => ({ path, line: d.range.start.line + 1, severity: SEVERITY[d.severity] ?? "error", message: String(d.message) })) : [];
  }).slice(0, 500);
  const focusAgent = () => vscode.commands.executeCommand("holospace.agent.focus");
  const selectionPill = () => {
    const e = vscode.window.activeTextEditor;
    const path = e && relOf(e.document.uri);
    if (!path) return null;
    const s = e.selection;
    return s.isEmpty ? { path } : { path, lines: [s.start.line + 1, s.end.line + 1] };
  };
  const reg = (id, fn) => sub(vscode.commands.registerCommand(id, fn));
  // A new chat; with { prompt }, the prompt is sent at once, as the person's own first message (Prism IDE's start view
  // calls it from "Ask the agent", the person's click being the request).
  reg("holospace.newAgent", async (arg) => {
    await focusAgent();
    const prompt = typeof arg?.prompt === "string" && arg.prompt.trim() ? arg.prompt.slice(0, 8000) : null;
    const message = prompt ? { type: "new", prompt } : { type: "new" };
    if (view && panelReady) view.webview.postMessage(message); else heldNew = message;
  });
  reg("holospace.toggleAgent", () => focusAgent());
  // Talk to the agent (Ctrl/Cmd+Shift+Space): the panel's microphone button, from anywhere in the editor.
  reg("holospace.talk", async () => { await focusAgent(); if (view && panelReady) view.webview.postMessage({ type: "talk" }); });
  // Cursor's keys (its keyboard-shortcuts reference): Ctrl/Cmd+L puts the selection in a new chat, Ctrl/Cmd+Shift+L
  // adds it to the chat that is open, Ctrl/Cmd+Shift+Backspace cancels what is running, Ctrl/Cmd+. moves to the next
  // mode, and Ctrl/Cmd+Shift+J opens the AI settings, which are the shell's own page: no key is ever typed in the IDE.
  reg("holospace.addToNewChat", async () => {
    const p = selectionPill();
    await focusAgent();
    const messages = [{ type: "new" }, ...(p ? [{ type: "pills", pills: [p] }] : [])];
    if (p) pills.push(p);
    if (view && panelReady) for (const m of messages) view.webview.postMessage(m); else heldNew = messages[0];
  });
  reg("holospace.stop", () => { view?.webview.postMessage({ type: "stop" }); });
  reg("holospace.nextMode", async () => { await focusAgent(); view?.webview.postMessage({ type: "cycle", what: "mode" }); });
  reg("holospace.settings", async () => {
    try { await call("ai.settings", {}); }
    catch (error) { vscode.window.showWarningMessage(`The AI settings are the holospace's own page: ${error?.message ?? error}`); }
  });
  reg("holospace.addToChat", async () => { const p = selectionPill(); if (p) { pills.push(p); view?.webview.postMessage({ type: "pills", pills: [p] }); } await focusAgent(); });
  reg("holospace.inlineEdit", async () => {
    const e = vscode.window.activeTextEditor; const path = e && relOf(e.document.uri);
    if (!path) return;
    const instruction = await vscode.window.showInputBox({ title: "Edit selection", prompt: `Describe the change. It lands on ${AGENT}'s branch for you to review.`, placeHolder: "e.g. make this a pure function", ignoreFocusOut: true });
    if (!instruction) return;
    await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Editing…" }, () => call("ai.edit", { path, from: e.selection.start.line, to: e.selection.end.line + 1, instruction }));
    await refreshReview({ open: true });
  });
  reg("holospace.review", () => refreshReview({ open: true }));
  reg("holospace.keepHunk", (path, id) => decideHunk("accept", path, id));
  reg("holospace.undoHunk", (path, id) => decideHunk("reject", path, id));
  reg("holospace.keepFile", () => decideFile("accept"));
  reg("holospace.undoFile", () => decideFile("reject"));
  reg("holospace.nextFile", () => showFile(reviewAt + 1));
  reg("holospace.previousFile", () => showFile(reviewAt - 1));
  reg("holospace.toggleTab", () => { tabOn = !tabOn; paintTab(); });
  // Agents on the person's other devices (docs/CURSOR-PARITY.md 3.1, 3.9): send a task from the branch as it stands,
  // and act on what arrived; the holospace decides each by the delegate word, and runs nothing without this choice.
  reg("holospace.delegate", async () => {
    const task = await vscode.window.showInputBox({ title: "Run in the background on another device", prompt: `The task. Your other device starts from ${AGENT}'s branch as it is now, and sends back a branch for you to keep.`, ignoreFocusOut: true });
    if (!task) return;
    const allowed = (await vscode.window.showQuickPick([{ label: "May edit files", value: "write" }, { label: "Read only", value: "read" }], { title: "What may it do?" }))?.value;
    if (!allowed) return;
    try { await call("ai.delegate", { task, allowed }); vscode.window.showInformationMessage(`Sent, signed, to your other devices. Its result appears in Holospace: ${AGENT}'s Inbox.`); }
    catch (error) { vscode.window.showErrorMessage(`Not sent: ${error?.message ?? error}`); }
  });
  // Open on another device (the net kernel decides the session, its path and what is given; nothing here does). One
  // act each side: offer here, pick there. Nothing names a port, an address or a protocol; a device is "direct" or "relayed".
  reg("holospace.openElsewhere", async () => {
    try {
      const devices = await call("ai.devices", {});
      const name = vscode.workspace.name ?? "project";
      const out = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Offering this project to your other devices…" }, () => call("ai.openElsewhere", { name }));
      const reached = devices.filter((d) => d.path === "direct" || d.path === "relayed");
      vscode.window.showInformationMessage(reached.length
        ? `Offered to ${reached.map((d) => `${d.name} (${d.path})`).join(", ")}: ${out.files} files. There, run Holospace: Open from Another Device.`
        : `Offered: ${out.files} files. No other device of yours is here now; it appears on one when that device opens Holo Build. To add a device, use Your devices in the holospace's frame: it shows a link and a QR code.`);
    } catch (error) { vscode.window.showErrorMessage(`Not offered: ${error?.message ?? error}`); }
  });
  reg("holospace.openFromDevice", async () => {
    let offers;
    try { offers = await call("ai.projects", {}); } catch (error) { return vscode.window.showErrorMessage(`Your devices could not be asked: ${error?.message ?? error}`); }
    if (!offers.length) return vscode.window.showInformationMessage("No project offered by your other devices. On the device that has it, run Holospace: Open on Another Device.");
    const picked = await vscode.window.showQuickPick(offers.slice().reverse().map((o) => ({ label: o.name, description: `${o.files} files, from ${o.from}`, detail: new Date(o.at).toLocaleString(), offer: o })), { title: "Open from another device" });
    if (!picked) return;
    try {
      const out = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Opening ${picked.offer.name}…` }, () => call("ai.openProject", { label: picked.offer.label }));
      vscode.window.showInformationMessage(`Opened in ${out.folder}: ${out.files} files, each checked against its label. Review it on ${AGENT}'s branch before promoting.`);
    } catch (error) { vscode.window.showErrorMessage(`Not opened: ${error?.message ?? error}`); }
  });
  // Share (the net kernel decides what a guest gets; nothing here does). The link is the whole of it: whoever opens it
  // sees the project, read only, until Stop Sharing. Cursor has no counterpart, so these are commands with no key.
  reg("holospace.share", async () => {
    try {
      const out = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Making a link…" }, () => call("ai.share", { name: vscode.workspace.name ?? "project" }));
      await vscode.env.clipboard.writeText(out.link);
      vscode.window.showInformationMessage(`${out.already ? "This project is already shared" : "Shared"}. The link is copied: whoever opens it sees the project, read only, until you stop sharing. It works once, and anyone you pass it to can use it.`);
      paintNetwork();
    } catch (error) { vscode.window.showErrorMessage(`Not shared: ${error?.message ?? error}`); }
  });
  reg("holospace.stopSharing", async () => {
    try { const out = await call("ai.shareStop", {}); vscode.window.showInformationMessage(out.stopped ? "Sharing stopped. The link no longer opens anything." : "This project is not shared."); paintNetwork(); }
    catch (error) { vscode.window.showErrorMessage(`Not stopped: ${error?.message ?? error}`); }
  });
  // The remote item, at the status bar's far left where an editor's remote indicator sits: your devices and a share,
  // each "direct" or "relayed". Its menu holds the four acts.
  const network = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 1000);
  network.command = "holospace.network";
  network.name = "Holospace: Devices and Sharing";
  async function paintNetwork() {
    let told = null;
    try { told = await call("ai.network", {}); } catch { told = null; }
    const reached = (told?.devices ?? []).filter((d) => d.path === "direct" || d.path === "relayed");
    const guests = told?.share?.guests ?? [];
    const parts = [];
    if (reached.length) parts.push(reached.length === 1 ? `${reached[0].name} ${reached[0].path}` : `${reached.length} devices`);
    if (told?.share) parts.push(guests.length ? `shared, ${guests[0].path}` : "shared");
    network.text = `$(remote) ${parts.join(" · ") || "This device"}`;
    network.tooltip = [...reached.map((d) => `Your device ${d.name}: ${d.path}`), ...(told?.share ? [guests.length ? `A guest is viewing this project: ${guests[0].path}` : "Shared by link: no one has opened it yet"] : []), "Devices and Sharing"].join("\n");
    network.show();
  }
  paintNetwork();
  // Repainted now and then, since a device comes and goes by itself; the timer never keeps the extension's host alive.
  const networkTimer = setInterval(paintNetwork, 5000);
  networkTimer.unref?.();
  sub(network);
  sub({ dispose: () => clearInterval(networkTimer) });
  reg("holospace.network", async () => {
    let told = null;
    try { told = await call("ai.network", {}); } catch { told = null; }
    const picked = await vscode.window.showQuickPick([
      { label: "Open on Another Device", run: "holospace.openElsewhere" },
      { label: "Open from Another Device", run: "holospace.openFromDevice" },
      told?.share ? { label: "Stop Sharing", description: "the link stops working", run: "holospace.stopSharing" } : { label: "Share Project", description: "a link for someone else, read only", run: "holospace.share" },
      { label: "Run in the Background on Another Device", run: "holospace.delegate" },
    ], { title: "Devices and Sharing" });
    if (picked) await vscode.commands.executeCommand(picked.run);
  });
  reg("holospace.inbox", async () => {
    let items;
    try { items = await call("ai.inbox", {}); } catch (error) { return vscode.window.showErrorMessage(`The inbox could not be read: ${error?.message ?? error}`); }
    if (!items.length) return vscode.window.showInformationMessage("Nothing from your other devices.");
    const verb = { task: "Run", result: "Keep as a branch", session: "Resume" };
    const picked = await vscode.window.showQuickPick(items.map((i) => ({ label: `${verb[i.kind]}: ${String(i.task ?? i.answer ?? i.goal ?? "").split("\n")[0].slice(0, 80)}`, description: i.label.slice(7, 19), item: i })), { title: `${AGENT}'s Inbox` });
    if (!picked) return;
    const op = { task: "ai.inboxRun", result: "ai.inboxKeep", session: "ai.inboxResume" }[picked.item.kind];
    try {
      const out = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `${verb[picked.item.kind]}…` }, () => call(op, { label: picked.item.label }));
      vscode.window.showInformationMessage(picked.item.kind === "result" ? `Kept as a branch: ${out.changed.length} files changed. Review it before promoting.` : `Done: ${String(out.answer ?? "").slice(0, 120)}`);
    } catch (error) { vscode.window.showErrorMessage(`Not done: ${error?.message ?? error}`); }
  });
  // ---- Surfaces: an interface as LexLean data, previewed live beside its module (docs/AGENTS-INSIDE.md section 8) --
  // As Markdown's preview: Open Preview to the Side (Ctrl/Cmd+K V, or the editor title's button) on a surface module
  // draws it in a panel beside the editor, again at every keystroke, saved or not, with the one renderer every surface
  // is drawn by (media/surface-render.mjs, the shell's own, held equal by a test). When Q changes a surface, the
  // preview follows Q's branch as each patch lands (and opens beside, the first time), marked as not yet kept. A click
  // on an element selects its record in the module, so Ctrl/Cmd+L puts that element in a chat with Q.
  const SURFACE = /\n {2}name: surface,\n {2}parameters: \[\],\n {2}result: \(List SurfaceElement\),\n/;
  const isSurfaceDoc = (doc) => Boolean(doc?.uri) && typeof doc.getText === "function" && isLex(doc) && SURFACE.test(doc.getText().replace(/\r\n/g, "\n"));
  const previews = new Map(); // path -> { panel, source }
  const paintSurfaceContext = (editor) => vscode.commands.executeCommand("setContext", "holospace.surface", isSurfaceDoc(editor?.document));
  if (vscode.window.onDidChangeActiveTextEditor) sub(vscode.window.onDidChangeActiveTextEditor(paintSurfaceContext));
  paintSurfaceContext(vscode.window.activeTextEditor);
  const docOf = (path) => vscode.workspace.textDocuments?.find((d) => relOf(d.uri) === path) ?? (relOf(vscode.window.activeTextEditor?.document.uri ?? {}) === path ? vscode.window.activeTextEditor.document : null);
  function surfaceHtml(webview, nonce) {
    const media = (f) => webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri, "media", f)).toString();
    const policy = `default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}' ${webview.cspSource}; img-src ${webview.cspSource} data:; font-src ${webview.cspSource};`;
    return `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${policy}">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<link rel="stylesheet" href="${media("surface-preview.css")}">\n<title>Preview</title>\n</head>\n<body>\n<header id="bar" class="bar" role="status"></header>\n<div id="surface" class="surface"></div>\n<script type="module" nonce="${nonce}" src="${media("surface-preview.mjs")}"></script>\n</body>\n</html>`;
  }
  function openPreview(path, { focus = false } = {}) {
    let p = previews.get(path);
    if (!p) {
      const name = path.split("/").pop().replace(/\.lex\.tex$/, "");
      const panel = vscode.window.createWebviewPanel("holospace.surface", `Preview ${name}`, { viewColumn: vscode.ViewColumn?.Beside ?? -2, preserveFocus: !focus },
        { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, "media")] });
      const nonce = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
      panel.webview.html = surfaceHtml(panel.webview, nonce);
      p = { panel, source: "editor", text: null, ready: false };
      previews.set(path, p);
      panel.onDidDispose?.(() => previews.delete(path));
      panel.webview.onDidReceiveMessage(async (m) => {
        if (m?.type === "ready") { p.ready = true; if (p.text !== null) panel.webview.postMessage({ type: "surface", text: p.text, source: p.source }); return; }
        if (m?.type === "select" && typeof m.id === "string") await selectRecord(path, m.id);
      });
    }
    return p;
  }
  const show = (path, text, source) => {
    const p = previews.get(path);
    if (!p) return;
    p.text = text; p.source = source;
    if (p.ready) p.panel.webview.postMessage({ type: "surface", text, source });
  };
  // The element's record in the module, selected and shown: what Ctrl/Cmd+L then adds to a chat.
  async function selectRecord(path, id) {
    const doc = docOf(path);
    if (!doc) return;
    const text = doc.getText();
    const at = text.indexOf(`(record SurfaceElement {id := ${JSON.stringify(id)},`);
    if (at < 0) return;
    const end = text.indexOf("})", at) + 2;
    const editor = await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn?.One ?? 1, preserveFocus: false });
    const from = doc.positionAt(at), to = doc.positionAt(end);
    editor.selection = new vscode.Selection(from, to);
    editor.revealRange(new vscode.Range(from.line, from.character, to.line, to.character));
  }
  reg("holospace.surfacePreview", (uri) => {
    const doc = uri ? docOf(relOf(uri)) : vscode.window.activeTextEditor?.document;
    if (!isSurfaceDoc(doc)) { vscode.window.showInformationMessage("Open a surface module (a LexLean module whose definition is surface) to preview it."); return; }
    const path = relOf(doc.uri);
    openPreview(path, { focus: false });
    show(path, doc.getText(), "editor");
  });
  // Every keystroke in a previewed module redraws it: the renderer changes only what changed, so it keeps up.
  sub(vscode.workspace.onDidChangeTextDocument((ev) => {
    const path = relOf(ev.document.uri);
    if (path !== null && previews.has(path) && ev.contentChanges.length) show(path, ev.document.getText(), "editor");
    if (ev.document === vscode.window.activeTextEditor?.document) paintSurfaceContext(vscode.window.activeTextEditor);
  }));
  // Q's patches, as they land on its branch: the preview draws the branch's module, marked as Q's and not yet kept.
  async function followSurfaces(calls) {
    for (const c of calls ?? []) {
      if (c?.name !== "surface.patch" || c.answer !== "ok" || typeof c.result?.written !== "string") continue;
      const path = c.result.written;
      const text = await call("ai.read", { path }).catch(() => null);
      if (typeof text !== "string") continue;
      openPreview(path);
      show(path, text, "q");
    }
  }

  // Progress from the holospace (the IDE host forwards { event: "ai", value } to this command): text as it streams and
  // each tool call as it happens, drawn at once in the panel.
  reg("holospace.event", (value) => {
    if (value && Number.isSafeInteger(value.stream)) view?.webview.postMessage({ type: "stream", ...value });
    if (value?.kind === "calls") return followSurfaces(value.calls);
  });
  return { call, refreshReview };
}

function deactivate() {}
module.exports = { activate, deactivate };
