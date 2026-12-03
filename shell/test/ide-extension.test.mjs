// The Holospace Agent extension against a stand-in of the VS Code API, its one channel wired to a real agent session
// through ide-bridge.mjs (holospace-ide/1, a walled frame): Tab shows ghost text only when the ghost word says so; the
// review opens a diff with Keep / Undo on every hunk; Keep writes the live tree, Undo the branch; the panel's send
// runs the agent with a checkpoint first.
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
    EventEmitter: Emitter, Range, Uri, ThemeColor: class { constructor(id) { this.id = id; } },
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
    languages: { registerCodeLensProvider: (s, p) => { providers.lens = p; return {}; }, registerInlineCompletionItemProvider: (s, p) => { providers.inline = p; return {}; },
      getDiagnostics: (uri) => { const d = { range: { start: { line: 1 } }, severity: 0, message: "b is never read" }; return uri ? [d] : [[{ scheme: "file", path: "/workspace/app/Main.lex.tex" }, [d]]]; } },
    window: {
      activeTextEditor: editor, registerWebviewViewProvider: (id, p) => { providers.view = p; return {}; },
      createStatusBarItem: () => ({ show() {}, hide() {} }), createTextEditorDecorationType: () => ({}), showWarningMessage: (m) => shown.push({ warning: m }), showErrorMessage: (m) => shown.push({ error: m }),
      showInputBox: async () => "say hello", withProgress: (_o, f) => f(), showTextDocument: async () => {},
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
  assert.deepEqual(streamed.map((m) => m.kind), ["tool", "calls", "text"], "the tool call, its result, then the answer's text, as they happened");
  assert.ok(posted.indexOf(streamed[0]) < posted.findIndex((m) => m.type === "answer"), "progress arrives before the answer");
  const done = posted.find((m) => m.type === "answer");
  assert.equal(done.result.answer, "Changed a and c.");
  assert.equal(done.checkpoint, 0, "a checkpoint was kept before the request");
  assert.equal(w.context.get("holospace.reviewing"), true);
  assert.ok(w.shown.some((x) => x.diff && /holospace-branch:\/workspace\/app\/Main.lex.tex/.test(x.diff[1])), "the diff is opened");
  const lenses = w.providers.lens.provideCodeLenses({ uri: { scheme: "holospace-branch", path: "/workspace/app/Main.lex.tex" } });
  assert.deepEqual(lenses.map((l) => l.command.title), ["Keep ⌃⇧Y", "Undo ⌃N", "Keep ⌃⇧Y", "Undo ⌃N"]);
  await w.commands.get("holospace.keepHunk")(...lenses[0].command.arguments);
  assert.equal(dec.decode(w.live.fs.readFile("/workspace/app/Main.lex.tex")), "const a = 10;\nconst b = 2;\nconst c = 3;\n");
  const again = w.providers.lens.provideCodeLenses({ uri: { scheme: "holospace-branch", path: "/workspace/app/Main.lex.tex" } });
  await w.commands.get("holospace.undoHunk")(...again[1].command.arguments);
  assert.equal(dec.decode(w.branch.vfs.fs.readFile("/workspace/app/Main.lex.tex")), "const a = 10;\nconst b = 2;\nconst c = 3;\n");
  assert.equal(w.context.get("holospace.reviewing"), false, "nothing left to review");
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
