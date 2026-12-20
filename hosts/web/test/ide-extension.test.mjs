// The Holospace Agent extension against a stand-in of the VS Code API, its one channel wired to a real agent session
// through ide-bridge.mjs (holospace-ide/1, a walled frame): Tab shows ghost text only when the ghost word says so; the
// review opens a diff with Keep / Undo on every hunk; Keep writes the live tree, Undo the branch; the panel's send
// runs the agent with a checkpoint first.
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { anthropic } from "../agent-providers.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { createMemo } from "../agent-memo.mjs";
import { agentSession } from "../agent-session.mjs";
import { answer } from "../ide-bridge.mjs";
import { kernels } from "./helpers.mjs";

const require = createRequire(import.meta.url);
const dec = new TextDecoder();
const sse = (events) => events.map((d) => `event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`).join("");
const text = (t) => sse([{ type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 0 } } }, { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: t } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 2 } }]);
const tool = (id, name, input) => sse([{ type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 0 } } }, { type: "content_block_start", index: 0, content_block: { type: "tool_use", id, name: name.replace(/\./g, "__") } }, { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 2 } }]);

/** Just enough of the VS Code API for the extension, recording what it registers and shows. */
function fakeVscode(channel) {
  const commands = new Map(), providers = {}, shown = [], context = new Map();
  class Emitter { constructor() { this.fns = []; this.event = (f) => this.fns.push(f); } fire(x) { for (const f of this.fns) f(x); } }
  class Range { constructor(a, b, c, d) { this.start = { line: a, character: b }; this.end = { line: c, character: d }; } }
  const Uri = { from: ({ scheme, path }) => ({ scheme, path, toString: () => `${scheme}:${path}` }), joinPath: (b, ...p) => ({ path: [b.path, ...p].join("/") }) };
  const editor = { document: null, selection: { active: { line: 0 }, start: { line: 0 }, end: { line: 0 }, isEmpty: true }, marks: [], edits: [],
    setDecorations: (_t, ranges) => { editor.marks = ranges; }, revealRange: () => {}, edit: async (f) => { f({ replace: (range, text) => editor.edits.push({ range, text }) }); return true; } };
  const changes = new Emitter();
  const vscode = {
    EventEmitter: Emitter, Range, Uri, ViewColumn: { One: 1, Beside: -2 }, ThemeColor: class { constructor(id) { this.id = id; } },
    Position: class { constructor(line, character) { this.line = line; this.character = character; } },
    Selection: class { constructor(a, b) { this.anchor = a; this.active = b; this.start = a; this.end = b; this.isEmpty = true; } },
    CodeLens: class { constructor(range, command) { this.range = range; this.command = command; } },
    InlineCompletionItem: class { constructor(insertText, range) { this.insertText = insertText; this.range = range; } },
    StatusBarAlignment: { Right: 2 }, ProgressLocation: { Notification: 15 },
    commands: {
      registerCommand: (id, f) => { commands.set(id, f); return { dispose() {} }; },
      executeCommand: async (id, ...args) => {
        if (id === "holospace.call") return channel(args[0], args[1]);
        if (id === "setContext") { context.set(args[0], args[1]); return; }
        if (id === "vscode.diff") { shown.push({ diff: args.map((a) => a?.toString?.() ?? a) }); return; }
        if (commands.has(id)) return commands.get(id)(...args);
      },
    },
    workspace: { registerTextDocumentContentProvider: (s, p) => { providers.content = p; return {}; }, getConfiguration: () => ({ get: (k, d) => (k === "tab.nextEditMs" ? 0 : d) }), findFiles: async () => [], onDidChangeTextDocument: (f) => { changes.event(f); return {}; } },
    Diagnostic: class { constructor(range, message, severity) { this.range = range; this.message = message; this.severity = severity; } },
    DiagnosticSeverity: { Error: 0, Warning: 1 },
    languages: { registerCodeLensProvider: (s, p) => { providers.lens = p; return {}; }, registerInlineCompletionItemProvider: (s, p) => { providers.inline = p; return {}; },
      createDiagnosticCollection: () => { const held = new Map(); providers.problems = held; return { set: (uri, items) => held.set(uri.path, items), delete: (uri) => held.delete(uri.path), dispose() {} }; },
      getDiagnostics: (uri) => { const d = { range: { start: { line: 1 } }, severity: 0, message: "b is never read" }; return uri ? [d] : [[{ scheme: "file", path: "/workspace/app/Main.lex.tex" }, [d]]]; } },
    window: {
      activeTextEditor: editor, registerWebviewViewProvider: (id, p) => { providers.view = p; return {}; },
      onDidChangeActiveTextEditor: (f) => { (providers.active ??= []).push(f); return {}; },
      createStatusBarItem: () => { const item = { text: "", shown: false, show() { item.shown = true; }, hide() { item.shown = false; } }; (providers.status ??= []).push(item); return item; }, createTextEditorDecorationType: () => ({}), showWarningMessage: (m) => shown.push({ warning: m }), showErrorMessage: (m) => shown.push({ error: m }),
      showInputBox: async () => "say hello", withProgress: (_o, f) => f(), showTextDocument: async (doc) => { editor.document = doc; return editor; },
      createWebviewPanel: (type, title, column, options) => {
        const panel = { type, title, column, options, posted: [], disposed: [], onDidDispose: (f) => panel.disposed.push(f),
          webview: { cspSource: "vscode-resource:", asWebviewUri: (u) => ({ toString: () => u.path }), postMessage: (m) => { panel.posted.push(m); return Promise.resolve(true); }, onDidReceiveMessage: (f) => { panel.receive = f; } } };
        (providers.panels ??= []).push(panel);
        return panel;
      },
    },
  };
  return { vscode, commands, providers, shown, context, editor, changes };
}

async function world(replies) {
  const sent = [];
  const fetch = async (url, init) => { sent.push(new TextDecoder().decode(init.body)); return new Response(replies.shift() ?? text("(done)")); };
  const vault = createVault({ kernels, storage: memoryStorage(), fetch });
  await vault.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test" });
  const live = createVfs();
  live.fs.mkdir("/workspace/app", { recursive: true });
  // The person's manifest: a Prism project, where an agent writes LexLean modules and nothing else (HK-71).
  live.fs.writeFile("/workspace/prism.toml", "[app]\nname = \"app\"\n");
  live.fs.writeFile("/workspace/app/Main.lex.tex", "const a = 1;\nconst b = 2;\nconst c = 3;\n");
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "ext" });
  const s = agentSession({ kernels, vault, store, live, branch, tools: agentTools({ kernels, branch, store }), memo: createMemo({ kernels }), session: "ext", model: { provider: anthropic, grant: { model: "m", secret: "anthropic", providerClass: "standard" } } });
  let fake;
  // As the IDE host does: { event: "ai", value } from the holospace goes to the extension's holospace.event command.
  const channel = (call, args) => answer({ kernels, walled: true, space: {}, build: {}, ai: s, notify: (value) => fake.commands.get("holospace.event")?.(value) }, call, args);
  fake = fakeVscode(channel);
  delete require.cache[require.resolve("../ide-extension/extension.js")]; // each world its own vscode
  const Module = require("node:module");
  const original = Module._load;
  Module._load = function (request, ...rest) { return request === "vscode" ? fake.vscode : original.call(this, request, ...rest); };
  const extension = require("../ide-extension/extension.js");
  Module._load = original;
  globalThis.crypto ??= (await import("node:crypto")).webcrypto;
  const api = extension.activate({ subscriptions: [], extensionUri: { path: "/ext" }, globalState: { get: (k, d) => d, update: async () => {} } });
  return { ...fake, live, branch, s, api, sent };
}

test("Tab: ghost text when the document and cursor are where they were; nothing when the document moved", async () => {
  const w = await world([text("4;"), text("5;")]);
  const doc = { uri: { scheme: "file", path: "/workspace/app/Main.lex.tex" }, version: 1, getText: () => "const d = ", offsetAt: () => 10 };
  w.editor.document = doc; w.editor.selection = { active: { line: 0 } };
  const token = { isCancellationRequested: false };
  const items = await w.providers.inline.provideInlineCompletionItems(doc, { line: 0, character: 10 }, {}, token);
  assert.equal(items[0].insertText, "4;");
  const moving = { ...doc, getText: () => "const e = " };
  const late = { get version() { return 1; } };
  let v = 1; const doc2 = { ...moving, get version() { return v++; } };
  w.editor.document = doc2;
  assert.deepEqual(await w.providers.inline.provideInlineCompletionItems(doc2, { line: 0, character: 10 }, {}, token), [], "a suggestion for a version that moved is dropped");
  assert.ok(late);
});

test("review: the panel's send runs the agent with a checkpoint first; Keep and Undo per hunk reach the live tree and the branch", async () => {
  const w = await world([tool("t1", "write_file", { path: "app/Main.lex.tex", content: "const a = 10;\nconst b = 2;\nconst c = 30;\n" }), text("Changed a and c.")]);
  const posted = [];
  const webview = { options: {}, cspSource: "vscode-resource:", asWebviewUri: (u) => ({ toString: () => u.path }), postMessage: (m) => posted.push(m), onDidReceiveMessage: (f) => { webview.receive = f; } };
  w.providers.view.resolveWebviewView({ webview });
  assert.match(webview.html, /Content-Security-Policy/);
  assert.match(webview.html, /script-src 'nonce-[0-9a-f]{32}'/);
  await webview.receive({ type: "send", id: 1, text: "Make a and c bigger", mode: "agent", context: ["app/Main.lex.tex"] });
  const streamed = posted.filter((m) => m.type === "stream");
  // After each request to the model, how full its window was (the context ring) is told too.
  assert.deepEqual(streamed.map((m) => m.kind), ["tool", "context", "calls", "text", "context"], "the tool call, its result, then the answer's text, as they happened");
  assert.ok(posted.indexOf(streamed[0]) < posted.findIndex((m) => m.type === "answer"), "progress arrives before the answer");
  const done = posted.find((m) => m.type === "answer");
  assert.equal(done.result.answer, "Changed a and c.");
  assert.equal(done.checkpoint, 0, "a checkpoint was kept before the request");
  assert.equal(w.context.get("holospace.reviewing"), true);
  assert.ok(w.shown.some((x) => x.diff && /holospace-branch:\/workspace\/app\/Main.lex.tex/.test(x.diff[1])), "the diff is opened");
  const lenses = w.providers.lens.provideCodeLenses({ uri: { scheme: "holospace-branch", path: "/workspace/app/Main.lex.tex" } });
  assert.deepEqual(lenses.map((l) => l.command.title), ["Keep ⌃⇧Y", "Undo ⌃N", "Keep ⌃⇧Y", "Undo ⌃N"]);
  await w.commands.get("holospace.undoHunk")(...lenses[3].command.arguments);
  assert.equal(dec.decode(w.branch.vfs.fs.readFile("/workspace/app/Main.lex.tex")), "const a = 10;\nconst b = 2;\nconst c = 3;\n");
  await w.branch.judged("", async () => ({ status: 0 })); // the project's check passed, on what is left to keep
  const again = w.providers.lens.provideCodeLenses({ uri: { scheme: "holospace-branch", path: "/workspace/app/Main.lex.tex" } });
  await w.commands.get("holospace.keepHunk")(...again[0].command.arguments);
  assert.equal(dec.decode(w.live.fs.readFile("/workspace/app/Main.lex.tex")), "const a = 10;\nconst b = 2;\nconst c = 3;\n");
  assert.equal(w.context.get("holospace.reviewing"), false, "nothing left to review");
});

test("Keep all and Keep file in the editor send what was shown: a save and a new look right after the comparison refuse it, and the review is drawn anew", async () => {
  for (const id of ["keepAll", "holospace.keepFile"]) {
    const w = await world([]);
    const webview = { options: {}, cspSource: "x", asWebviewUri: (u) => ({ toString: () => u.path }), postMessage: () => {}, onDidReceiveMessage: (f) => { webview.receive = f; } };
    w.providers.view.resolveWebviewView({ webview });
    const MAIN = "/workspace/app/Main.lex.tex", text = () => dec.decode(w.live.fs.readFile(MAIN));
    w.branch.vfs.fs.writeFile(MAIN, "const a = 10;\nconst b = 2;\nconst c = 3;\n");
    await w.branch.judged("", async () => ({ status: 0 }));
    await webview.receive({ type: "review" });
    w.editor.document = { uri: { scheme: "holospace-branch", path: MAIN } };
    // The person saves once the editor has compared, and something looks at the files again.
    const set = w.context.set.bind(w.context); let once = false;
    w.context.set = (...given) => { if (!once) { once = true; w.live.fs.writeFile(MAIN, "const a = 1;\nconst b = 2;\nconst c = 33;\n"); w.s.review.rebase(); } return set(...given); };
    const press = id === "keepAll" ? webview.receive({ type: "keepAll" }) : w.commands.get(id)();
    await Promise.resolve(press).catch(() => {});
    assert.ok(once);
    assert.equal(text(), "const a = 1;\nconst b = 2;\nconst c = 33;\n", id);
  }
});

test("Ask mode answers without touching any file", async () => {
  const w = await world([text("It sets a, b and c.")]);
  const posted = [];
  const webview = { options: {}, cspSource: "x", asWebviewUri: (u) => ({ toString: () => u.path }), postMessage: (m) => posted.push(m), onDidReceiveMessage: (f) => { webview.receive = f; } };
  w.providers.view.resolveWebviewView({ webview });
  await webview.receive({ type: "send", id: 1, text: "What does Main.lex.tex do?", mode: "ask", context: ["app/Main.lex.tex"] });
  assert.equal(posted.find((m) => m.type === "answer").result.answer, "It sets a, b and c.");
  assert.deepEqual(w.branch.diff(), []);
});

test("the extension is one file: it requires nothing but vscode, and makes the panel's document as panel-html.js does", async () => {
  const { readFile } = await import("node:fs/promises");
  const text = await readFile(new URL("../ide-extension/extension.js", import.meta.url), "utf8");
  assert.deepEqual([...text.matchAll(/require\(([^)]*)\)/g)].map((m) => m[1]), ['"vscode"']);
  const fromFile = (await readFile(new URL("../ide-extension/media/panel-html.js", import.meta.url), "utf8")).match(/function panelHtml[\s\S]*?\n}\n/)[0];
  assert.ok(text.includes(fromFile.trim()), "the two panelHtml functions are the same text");
});

test("@ mentions from the panel: lines of a file and the IDE's problems reach the prompt; a folder's lines go through the word", async () => {
  const w = await world([text("b is unused.")]);
  w.live.fs.writeFile("/workspace/app/.env", "TOKEN=sk-live-x\n");
  const posted = [];
  const webview = { options: {}, cspSource: "x", asWebviewUri: (u) => ({ toString: () => u.path }), postMessage: (m) => posted.push(m), onDidReceiveMessage: (f) => { webview.receive = f; } };
  w.providers.view.resolveWebviewView({ webview });
  await webview.receive({ type: "send", id: 1, text: "Why the warning?", mode: "ask", context: [{ file: "app/Main.lex.tex", lines: [2, 2] }, { problems: true }, { folder: "app" }] });
  assert.equal(posted.find((m) => m.type === "answer")?.result.answer, "b is unused.", JSON.stringify(posted.filter((m) => m.type === "error")));
  const prompt = w.sent.join("");
  assert.match(prompt, /app\/Main\.lex\.tex:2-2/);
  assert.match(prompt, /app\/Main\.lex\.tex:2: error: b is never read/);
  assert.ok(!prompt.includes("sk-live"), "the folder's .env never reaches the prompt");
});

/** A document as the editor holds it: its text, version and lines. */
function docOf(text, version = 1) {
  const doc = {
    uri: { scheme: "file", path: "/workspace/app/Main.lex.tex" }, version, text,
    get lineCount() { return doc.text.split("\n").length; },
    lineAt: (n) => ({ text: doc.text.split("\n")[n] }),
    getText: (range) => {
      if (!range) return doc.text;
      const lines = doc.text.split("\n").slice(range.start.line, range.end.line + 1);
      lines[lines.length - 1] = lines[lines.length - 1].slice(0, range.end.character);
      lines[0] = lines[0].slice(range.start.character);
      return lines.join("\n");
    },
  };
  return doc;
}
const settle = async (w, until) => { for (let i = 0; i < 200 && !until(); i += 1) await new Promise((r) => setTimeout(r, 5)); };

test("Tab's next edit: after an edit, Tab jumps to where the same change goes next, and Tab again takes it", async () => {
  const w = await world([text('{"line": 3, "old": "const c = 3;", "new": "const c = 30;"}')]);
  const doc = docOf("const a = 10;\nconst b = 2;\nconst c = 3;\n");
  w.editor.document = doc; w.editor.selection = { active: { line: 0, character: 12 } };
  w.changes.fire({ document: doc, contentChanges: [{ range: new w.vscode.Range(0, 10, 0, 11), rangeLength: 1, text: "10" }] });
  await settle(w, () => w.context.get("holospace.nextEdit") === true);
  assert.equal(w.context.get("holospace.nextEdit"), true, "a next edit is offered");
  assert.equal(w.editor.marks[0].start.line, 2, "marked at line 3");
  await w.commands.get("holospace.acceptNext")();
  assert.equal(w.editor.selection.active.line, 2, "the first Tab jumps");
  assert.deepEqual(w.editor.edits, [], "and takes nothing yet");
  await w.commands.get("holospace.acceptNext")();
  assert.equal(w.editor.edits.length, 1);
  assert.equal(w.editor.edits[0].text, "const c = 30;");
  assert.equal(w.context.get("holospace.nextEdit"), false);
});

test("a next edit that names text not in the file, or arrives after the document moved, is never shown", async () => {
  const w = await world([text('{"line": 3, "old": "const z = 9;", "new": "const z = 90;"}'), text('{"line": 3, "old": "const c = 3;", "new": "const c = 30;"}')]);
  const doc = docOf("const a = 10;\nconst b = 2;\nconst c = 3;\n");
  w.editor.document = doc; w.editor.selection = { active: { line: 0, character: 12 } };
  w.changes.fire({ document: doc, contentChanges: [{ range: new w.vscode.Range(0, 10, 0, 11), rangeLength: 1, text: "10" }] });
  await new Promise((r) => setTimeout(r, 150));
  assert.notEqual(w.context.get("holospace.nextEdit"), true, "a suggestion for text that is not there is dropped");
  // The document moves while the second is asked: the ghost word refuses to show it.
  const moving = docOf("const a = 10;\nconst b = 2;\nconst c = 3;\n");
  let v = 1; Object.defineProperty(moving, "version", { get: () => v++ });
  w.editor.document = moving;
  w.changes.fire({ document: moving, contentChanges: [{ range: new w.vscode.Range(0, 10, 0, 11), rangeLength: 1, text: "10" }] });
  await new Promise((r) => setTimeout(r, 150));
  assert.notEqual(w.context.get("holospace.nextEdit"), true, "a suggestion for a version that moved is dropped");
});

test("an ignored file gets no next edit: the context word refuses it before anything is sent", async () => {
  const w = await world([text('{"line": 1, "old": "TOKEN=1", "new": "TOKEN=2"}')]);
  const out = await w.s.next({ path: ".env", text: "TOKEN=1\n", cursor: { line: 1, character: 0 } });
  assert.equal(out, null);
  assert.equal(w.sent.length, 0, "nothing was sent");
});

test("holospace.newAgent with { prompt }: held until the panel is ready, then sent as the first message; without one, a fresh chat", async () => {
  const w = await world([text("Started.")]);
  const posted = [];
  const webview = { options: {}, cspSource: "x", asWebviewUri: (u) => ({ toString: () => u.path }), postMessage: (m) => posted.push(m), onDidReceiveMessage: (f) => { webview.receive = f; } };
  w.providers.view.resolveWebviewView({ webview });
  await w.commands.get("holospace.newAgent")({ prompt: "A tic-tac-toe app" });
  assert.equal(posted.filter((m) => m.type === "new").length, 0, "held: the panel has not said ready");
  await webview.receive({ type: "ready" });
  assert.deepEqual(posted.find((m) => m.type === "new"), { type: "new", prompt: "A tic-tac-toe app" });
  await w.commands.get("holospace.newAgent")();
  assert.deepEqual(posted.filter((m) => m.type === "new").at(-1), { type: "new" });
});

// LexLean as the person types (docs/HOLO-BUILD-PLAN.md, step 1.5): the editor's text, saved or not, is read by the
// pinned LexLean through the holospace (ai.check), and what it refuses is drawn where the editor draws any problem,
// with what the code means. The real toolchain, the real extension, a stand-in VS Code API. Needs test/.toolchain.
async function lexWorld(t) {
  const { readFile, mkdtemp, rm } = await import("node:fs/promises");
  const { fileURLToPath } = await import("node:url");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const { openHolospace } = await import("../holospace.mjs");
  const { inProcessHost } = await import("../toolchain.mjs");
  const { mirrored } = await import("./toolchain-mirror.mjs");
  const { editorCheck } = await import("../agent-lexlean.mjs");
  const disk = await mkdtemp(join(tmpdir(), "editor-lexlean-"));
  t.after(() => rm(disk, { recursive: true, force: true }));
  const root = new URL("../", import.meta.url);
  const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
  const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
  const toolchain = h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs"), keep: true }) }); // LexLean kept open between checks, as the page's worker keeps it
  const p = await h.project({ files: { "prism.project": new TextEncoder().encode(`id = "${"a9".repeat(32)}"\n`) } });
  assert.equal((await p.shell({ toolchain }).run("init . --name editor", { out: () => {}, err: () => {} })).status, 0);
  const asked = [];
  const check = editorCheck({
    lexlean: (o) => { asked.push(o.overlay.map(([path]) => path)); return toolchain.lexlean({ workspace: p.workspace, ...o }); },
    explain: (codes) => toolchain.explain(codes),
    projectOf: async (path) => ((await p.workspace.stat("prism.toml").catch(() => null)) && !path.startsWith("elsewhere/") ? "" : null),
  });
  let fake;
  const channel = (call, args) => answer({ kernels, walled: true, space: {}, build: {}, ai: { check } }, call, args);
  fake = fakeVscode(channel);
  delete require.cache[require.resolve("../ide-extension/extension.js")];
  const Module = require("node:module");
  const original = Module._load;
  Module._load = function (request, ...rest) { return request === "vscode" ? fake.vscode : original.call(this, request, ...rest); };
  const extension = require("../ide-extension/extension.js");
  Module._load = original;
  extension.activate({ subscriptions: [], extensionUri: { path: "/ext" }, globalState: { get: (k, d) => d, update: async () => {} } });
  const MODEL = "app/src/App.lex.tex";
  const saved = dec.decode(await p.workspace.readFile(MODEL));
  const docOf = (text, version = 1) => ({ uri: { scheme: "file", path: `/workspace/${MODEL}` }, version, getText: () => text });
  const typed = async (doc) => { fake.changes.fire({ document: doc, contentChanges: [{ range: new fake.vscode.Range(0, 0, 0, 0), rangeLength: 0, text: "x" }] }); const before = asked.length; for (let i = 0; i < 400 && !(asked.length > before && settled()); i += 1) await new Promise((r) => setTimeout(r, 25)); };
  const lexItem = () => fake.providers.status.find((item) => item.text.includes("LexLean"));
  const settled = () => { const item = lexItem(); return item && !item.text.includes("sync~spin"); };
  return { fake, p, toolchain, check, channel, asked, MODEL, saved, docOf, typed, lexItem };
}

test("LexLean as you type: an unsaved module it refuses is drawn where it is wrong, with the code's meaning; fixed, it clears", { skip: process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false, timeout: 600_000 }, async (t) => {
  const w = await lexWorld(t);
  const broken = w.saved.replace("\\end{semanticmodule}", "\\endx{semanticmodule}");
  assert.notEqual(broken, w.saved);
  await w.typed(w.docOf(broken));
  const problems = w.fake.providers.problems.get(`/workspace/${w.MODEL}`);
  assert.equal(problems?.length, 1, JSON.stringify([...w.fake.providers.problems]));
  assert.match(problems[0].code, /^LL[A-Z][0-9]{4}$/);
  assert.equal(problems[0].source, "LexLean");
  assert.equal(problems[0].severity, 0);
  assert.ok(problems[0].range.start.line > 0 && problems[0].range.end.line >= problems[0].range.start.line, "at LexLean's own place in the file");
  assert.ok(problems[0].message.split("\n").length === 2, `LexLean's message, then what the code means: ${problems[0].message}`);
  assert.equal(w.lexItem().text, "$(error) LexLean: 1");
  // The editor's text was read, not the workspace's: the file on disk is as it was, and it is the one overlaid.
  assert.equal(dec.decode(await w.p.workspace.readFile(w.MODEL)), w.saved);
  assert.deepEqual(w.asked.at(-1), [w.MODEL]);

  await w.typed(w.docOf(w.saved, 2));
  assert.equal(w.fake.providers.problems.size, 0, "a module LexLean takes has no problem left");
  assert.equal(w.lexItem().text, "$(check) LexLean");
  assert.match(w.lexItem().tooltip, /proves nothing/, "LexLean's word is not a proof, and the editor says so");
});

test("LexLean as you type: an answer for a document that moved is dropped; other files are not asked about; a path outside is refused", { skip: process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false, timeout: 600_000 }, async (t) => {
  const w = await lexWorld(t);
  const broken = w.saved.replace("\\end{semanticmodule}", "\\endx{semanticmodule}");
  // The document's version moves while LexLean reads it: what comes back is about text the person no longer has.
  let version = 1;
  const moving = { uri: { scheme: "file", path: `/workspace/${w.MODEL}` }, get version() { return version; }, getText: () => { version += 1; return broken; } };
  w.fake.changes.fire({ document: moving, contentChanges: [{ range: new w.fake.vscode.Range(0, 0, 0, 0), rangeLength: 0, text: "x" }] });
  for (let i = 0; i < 200 && w.asked.length === 0; i += 1) await new Promise((r) => setTimeout(r, 25));
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal(w.asked.length, 1, "LexLean was asked");
  assert.equal(w.fake.providers.problems.size, 0, "and its answer for the moved document was not drawn");

  const before = w.asked.length;
  w.fake.changes.fire({ document: { uri: { scheme: "file", path: "/workspace/app/view/app.js" }, version: 1, getText: () => "let x" }, contentChanges: [{ range: new w.fake.vscode.Range(0, 0, 0, 0), rangeLength: 0, text: "x" }] });
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(w.asked.length, before, "a file that is not a LexLean module is never sent");

  assert.deepEqual(await w.channel("ai.check", [{ path: "../outside.lex.tex", text: "" }]), { checked: false, reason: "a path inside the workspace" });
  assert.equal((await w.channel("ai.check", [{ path: "elsewhere/x.lex.tex", text: "" }])).checked, false);
  const direct = await w.check({ path: w.MODEL, text: broken });
  assert.equal(direct.checked, true);
  assert.equal(direct.ok, false);
  assert.equal(direct.diagnostics[0].path, w.MODEL);
  assert.equal(typeof direct.diagnostics[0].explanation, "string");
  // Measured, never asserted: one keystroke's check through the holospace, LexLean alone and kept open, in Node.
  // (With LexLean compiled again for every check, as a host that keeps nothing does, the same check took 255 to 278 ms.)
  const times = [];
  for (let i = 0; i < 7; i += 1) { const at = performance.now(); await w.check({ path: w.MODEL, text: w.saved + " ".repeat(i) }); times.push(performance.now() - at); }
  t.diagnostic(`a keystroke's LexLean check: median ${Math.round([...times].sort((x, y) => x - y)[3])} ms of 7 (Node, the template app, LexLean kept open)`);
});

test("LexLean on a saved file: the draft the Preview drew and the person kept is not read again; a refused one says what it said", { skip: process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false, timeout: 600_000 }, async (t) => {
  const w = await lexWorld(t);
  const { editorCheck, editorSnapshot } = await import("../agent-lexlean.mjs");
  const { LEXLEAN_ASKED } = await import("../toolchain.mjs");
  const ran = () => performance.getEntriesByName(LEXLEAN_ASKED).filter((m) => !m.detail.reused).length;
  const projectOf = async () => "";
  const lexlean = (o) => w.toolchain.lexlean({ workspace: w.p.workspace, ...o });
  const check = editorCheck({ lexlean, explain: (codes) => w.toolchain.explain(codes), projectOf });
  const draft = w.saved.replace("A Prism application.", "An editor application.");
  assert.notEqual(draft, w.saved);

  // The Preview draws Q's draft; the person keeps it; the File tab then asks about the file as it is saved.
  assert.ok((await editorSnapshot({ lexlean, projectOf })({ path: w.MODEL, text: draft })).modules.length > 0);
  await w.p.workspace.writeFile(w.MODEL, new TextEncoder().encode(draft));
  const before = ran();
  const saved = await check({ path: w.MODEL });
  assert.equal(ran(), before, "LexLean started no job: its answer for these files was held");
  assert.deepEqual(saved, await check({ path: w.MODEL, text: draft }), "the same word its own check gives");
  assert.equal(ran(), before + 1, "text being typed is checked, as before");

  // A saved model LexLean refuses, and a path no project holds: what is said is what was said before.
  const broken = draft.replace("\\end{semanticmodule}", "\\endx{semanticmodule}");
  await w.p.workspace.writeFile(w.MODEL, new TextEncoder().encode(broken));
  const refused = await check({ path: w.MODEL });
  assert.equal(refused.ok, false);
  assert.equal(refused.diagnostics.length, 1);
  assert.deepEqual(refused, await check({ path: w.MODEL, text: broken }));

  // LexLean accepting a model and saying something beside it is not read as silence: its check is asked.
  const asked = [];
  await editorCheck({ projectOf, lexlean: async ({ args }) => { asked.push(args.at(-2)); return { code: 0, stdout: "{}", stderr: "a warning" }; } })({ path: w.MODEL });
  assert.deepEqual(asked, ["snapshot", "check"]);
});

// Cursor's keys (docs/HOLO-BUILD-PLAN.md, step 1.12), read from its keyboard-shortcuts reference on 2026-12-03: what
// each key runs here, and what each command does. The keys a browser keeps for itself (new chat, chat tabs) and the
// ones that need a queue or a layout are not here; the manifest test below names every row that is.
test("Cursor's keys: the selection to a new chat or the open one, cancel, the next mode, and the settings in the shell's page", async () => {
  const w = await world([]);
  const posted = [];
  const webview = { options: {}, cspSource: "x", asWebviewUri: (u) => ({ toString: () => u.path }), postMessage: (m) => posted.push(m), onDidReceiveMessage: (f) => { webview.receive = f; } };
  w.providers.view.resolveWebviewView({ webview });
  await webview.receive({ type: "ready" });
  w.editor.document = { uri: { scheme: "file", path: "/workspace/app/main.js" }, version: 1, getText: () => "" };
  w.editor.selection = { active: { line: 1 }, start: { line: 1 }, end: { line: 2 }, isEmpty: false };

  // Ctrl+L: a new chat, then the selection in it, in that order.
  posted.length = 0;
  await w.commands.get("holospace.addToNewChat")();
  const kinds = posted.filter((m) => m.type === "new" || m.type === "pills");
  assert.deepEqual(kinds, [{ type: "new" }, { type: "pills", pills: [{ path: "app/main.js", lines: [2, 3] }] }]);
  // Ctrl+Shift+L: the selection into the chat that is open; no new chat.
  posted.length = 0;
  await w.commands.get("holospace.addToChat")();
  assert.deepEqual(posted.filter((m) => m.type === "new"), []);
  assert.deepEqual(posted.find((m) => m.type === "pills"), { type: "pills", pills: [{ path: "app/main.js", lines: [2, 3] }] });
  // Ctrl+Shift+Backspace and Ctrl+. are the panel's to carry out: it is told, and decides nothing by it.
  posted.length = 0;
  await w.commands.get("holospace.stop")();
  await w.commands.get("holospace.nextMode")();
  assert.deepEqual(posted.filter((m) => m.type === "stop" || m.type === "cycle"), [{ type: "stop" }, { type: "cycle", what: "mode" }]);

  // Ctrl+Shift+J: the settings are the shell's page. A holospace that shows none says so, and the person is told.
  await w.commands.get("holospace.settings")();
  assert.ok(w.shown.some((x) => /AI settings/.test(x.warning ?? "")), JSON.stringify(w.shown));
  let shown = 0;
  assert.equal(await answer({ kernels, walled: true, space: {}, build: {}, ai: {}, showSettings: () => { shown += 1; } }, "ai.settings", [{}]), true);
  assert.equal(shown, 1, "the shell's own page was asked to show its settings");
  await assert.rejects(answer({ kernels, walled: true, space: {}, build: {}, ai: {} }, "ai.settings", [{}]), { code: "ide.refused" });
  await assert.rejects(answer({ kernels, walled: false, space: {}, build: {}, ai: {}, showSettings: () => { shown += 1; } }, "ai.settings", [{}]), { code: "ide.refused" }, "an IDE that is not walled is answered nothing");
  assert.equal(shown, 1);
});

test("Cursor's keys: every key the manifest binds runs a command the extension registers, with Cursor's key for it", async () => {
  const w = await world([]);
  const manifest = require("../ide-extension/package.json");
  const declared = new Set(manifest.contributes.commands.map((c) => c.command));
  for (const binding of manifest.contributes.keybindings) {
    assert.ok(w.commands.has(binding.command), `${binding.command} is registered`);
    assert.ok(declared.has(binding.command), `${binding.command} is declared`);
  }
  const keysOf = (command) => manifest.contributes.keybindings.filter((b) => b.command === command).map((b) => [b.key, b.mac ?? b.key]);
  // Cursor's reference, the rows carried here: action -> [Windows and Linux, Mac].
  const CURSOR = {
    "holospace.toggleAgent": [["ctrl+i", "cmd+i"], ["ctrl+l", "cmd+l"]],
    "holospace.addToNewChat": [["ctrl+l", "cmd+l"]],
    "holospace.addToChat": [["ctrl+shift+l", "cmd+shift+l"]],
    "holospace.stop": [["ctrl+shift+backspace", "cmd+shift+backspace"]],
    "holospace.nextMode": [["ctrl+.", "cmd+."]],
    "holospace.settings": [["ctrl+shift+j", "cmd+shift+j"]],
    "holospace.keepFile": [["ctrl+enter", "cmd+enter"]],
    "holospace.undoFile": [["ctrl+shift+backspace", "cmd+shift+backspace"]],
  };
  for (const [command, keys] of Object.entries(CURSOR)) assert.deepEqual(keysOf(command).sort(), keys.sort(), command);
  // One key, two meanings, told apart as Cursor tells them: by whether there is a selection, or a review open.
  const when = (command, key) => manifest.contributes.keybindings.find((b) => b.command === command && b.key === key)?.when ?? "";
  assert.match(when("holospace.addToNewChat", "ctrl+l"), /editorHasSelection/);
  assert.match(when("holospace.toggleAgent", "ctrl+l"), /!editorHasSelection/);
  assert.match(when("holospace.stop", "ctrl+shift+backspace"), /!holospace\.reviewing/);
  assert.match(when("holospace.undoFile", "ctrl+shift+backspace"), /holospace\.reviewing/);
});

test("a file derived from the model opens read only, and the editor says why (step 1.9)", async () => {
  // The editor's own read-only state, for every file under a .prism/ folder: the lock, and its refusal to type.
  const manifest = JSON.parse(await readFile(new URL("../ide-extension/package.json", import.meta.url), "utf8"));
  assert.deepEqual(manifest.contributes.configurationDefaults["files.readonlyInclude"], { "**/.prism/**": true });
  // And beside the lock, why: shown for a derived file, hidden for the model and for any other file.
  const w = await world([]);
  const item = () => w.providers.status.find((x) => /Derived/.test(x.text ?? ""));
  const open = (path) => { for (const f of w.providers.active) f({ document: { uri: { scheme: "file", path } } }); };
  assert.equal(item(), undefined, "nothing is said before a derived file is opened");
  open("/workspace/app/.prism/generated/rust/lib.rs");
  assert.equal(item().shown, true);
  assert.match(item().tooltip, /change the model/);
  // What it may be called is asked of the holospace (agent-project.mjs): with nothing established, not projected.
  for (let i = 0; i < 50 && !/not projected/.test(item().text); i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.equal(item().text, "$(lock) Derived: not projected");
  assert.match(item().tooltip, /by the toolchain\. Not projected: nothing here has established that it is\./);
  open("/workspace/app/src/App.lex.tex");
  assert.equal(item().shown, false, "the model is the person's and the agent's to change");
  open("/workspace/app/.prism/site/app.holo.json");
  assert.equal(item().shown, true);
  for (const f of w.providers.active) f(undefined);
  assert.equal(item().shown, false, "no editor, nothing said");
  // The write itself is refused by the holospace, whatever the editor shows (ide-bridge.mjs, the source word).
  assert.match(await readFile(new URL("../ide-bridge.mjs", import.meta.url), "utf8"), /ask\(kernels, "source", \{ path: "derived", principal: "person", mode: "modelfirst" \}\)/);
});

// Surfaces in the editor (docs/AGENTS-INSIDE.md section 8), as Markdown's preview is: the preview's renderer is the
// shell's own, byte for byte; Q's patch opens it beside and draws Q's branch; Open Preview to the Side draws the
// person's module and every keystroke redraws it; a click on an element selects its record in the module.
test("surfaces: Q's patch opens a live preview of its branch; the person's module previews as they type; a click selects the record", async () => {
  for (const f of ["surface.mjs", "surface-render.mjs"]) {
    assert.equal(await readFile(new URL(`../ide-extension/media/${f}`, import.meta.url), "utf8"), await readFile(new URL(`../${f}`, import.meta.url), "utf8"), `media/${f} is the shell's own`);
  }
  const { writeSurface } = await import("../surface.mjs");
  const E = (id, parent, slot, t = "", variant = "", action = "") => ({ id, parent, slot, text: t, variant, action });
  const w = await world([
    tool("t1", "surface.patch", { path: "app/src/HomeSurface.lex.tex", module: "HomeSurface", patches: [{ add: E("home", "", "page") }, { add: E("title", "home", "heading", "Habits") }, { add: E("add", "home", "button", "Add habit", "brand", "habit add") }] }),
    text("Your home screen has a title and an add button."),
  ]);
  const posted = [];
  const webview = { options: {}, cspSource: "x", asWebviewUri: (u) => ({ toString: () => u.path }), postMessage: (m) => posted.push(m), onDidReceiveMessage: (f) => { webview.receive = f; } };
  w.providers.view.resolveWebviewView({ webview });
  await webview.receive({ type: "send", id: 1, text: "Make me a home screen for my habits", mode: "agent", context: [] });
  await new Promise((r) => setTimeout(r, 0));
  const [panel] = w.providers.panels ?? [];
  assert.ok(panel, "Q's patch opened the preview");
  assert.equal(panel.title, "Preview HomeSurface");
  assert.equal(panel.column.viewColumn, -2, "beside the editor");
  assert.equal(panel.column.preserveFocus, true, "the person's focus stays where it was");
  assert.match(panel.webview.html, /script-src 'nonce-[0-9a-f]{32}' vscode-resource:/);
  assert.match(panel.webview.html, /surface-preview\.mjs/);
  assert.deepEqual(panel.posted, [], "nothing is sent before the page says it is ready");
  await panel.receive({ type: "ready" });
  assert.equal(panel.posted.at(-1).source, "q");
  const branchText = dec.decode(w.branch.vfs.fs.readFile("/workspace/app/src/HomeSurface.lex.tex"));
  assert.equal(panel.posted.at(-1).text, branchText, "the preview draws Q's branch");
  assert.equal(w.live.fs.exists("/workspace/app/src/HomeSurface.lex.tex"), false, "the live tree waits for the person");

  // The person's own module: Open Preview to the Side, and each keystroke after.
  let current = writeSurface({ module: "HomeSurface", elements: [E("home", "", "page"), E("title", "home", "heading", "Habits"), E("add", "home", "button", "Add habit", "outline", "habit add")] });
  const doc = { uri: { scheme: "file", path: "/workspace/app/src/HomeSurface.lex.tex" }, version: 1, getText: () => current,
    positionAt: (offset) => { const before = current.slice(0, offset).split("\n"); return { line: before.length - 1, character: before.at(-1).length }; } };
  w.editor.document = doc;
  for (const f of w.providers.active ?? []) f(w.editor);
  assert.equal(w.context.get("holospace.surface"), true, "the editor knows a surface module is open: its title shows the preview button");
  await w.commands.get("holospace.surfacePreview")();
  assert.equal((w.providers.panels ?? []).length, 1, "one preview per module");
  assert.deepEqual([panel.posted.at(-1).source, panel.posted.at(-1).text], ["editor", current]);
  current = current.replace('"Habits"', '"My habits"');
  w.changes.fire({ document: doc, contentChanges: [{ text: "My ", range: new w.vscode.Range(0, 0, 0, 0), rangeLength: 0, rangeOffset: 0 }] });
  assert.equal(panel.posted.at(-1).text, current, "a keystroke redraws it, saved or not");

  // A click on the add button selects its record, ready for Ctrl/Cmd+L.
  await panel.receive({ type: "select", id: "add" });
  const sel = w.editor.selection;
  const picked = current.split("\n")[sel.start.line].slice(sel.start.character, sel.end.line === sel.start.line ? sel.end.character : undefined);
  assert.ok(picked.startsWith('(record SurfaceElement {id := "add",') && picked.endsWith("})"), picked);
  // A module that is not a surface gets no preview.
  const plain = { ...doc, uri: { scheme: "file", path: "/workspace/app/src/Rules.lex.tex" }, getText: () => "definition{name: rule, parameters: [], result: Nat, body: 0}" };
  w.editor.document = plain;
  for (const f of w.providers.active ?? []) f(w.editor);
  assert.equal(w.context.get("holospace.surface"), false);
});
