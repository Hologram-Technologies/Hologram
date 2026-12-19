// Electron apps in a tab, the parts that need no browser: the one decision (electron/decide.mjs) and its request
// lines, the window page's policy held to its one script, the quick-start fixture held to upstream's bytes, .asar
// packing, and an app's main process on holonode in Node, with every unsupported feature refused by name and every
// write that would leave the container decided. The windows themselves are test/electron.browser.test.mjs's.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { APIS, appAnswers, decisionOf, DISPATCH, factsOf, grantOf, MINIMAL_FACTS, MINIMAL_GRANT, REASONS, REQUESTS, SELF, WORD_LINES, wordLineOf } from "../electron/decide.mjs";
import { launchElectron, mountApp, readAsar, storeApp, writeAsar } from "../electron/host.mjs";
import { decisionTable } from "../resolve.mjs";
import { createVfs } from "../vfs.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";

const table = await decisionTable((line) => kernels.resolve.decide(line), (line) => kernels.format.decide(line));
// The decision is the pinned runtime kernel's seven words (HK-984 to HK-990), asked once for every request they have.
const answers = await appAnswers((word, line) => kernels[word].decide(line));
const decideFull = decisionOf(answers);
// What a decision answers, without the word's line it was asked on.
const decide = (...args) => { const { line: _line, ...answer } = decideFull(...args); return answer; };
const at = (path) => new URL(`../${path}`, import.meta.url);

// LexLean's contract for the `app` word, as executable statements the proved word will carry as theorems.
const FULL = grantOf({ hologram: { roots: ["/Documents"], origins: ["https://api.example.org"], channels: ["save"], dialogs: true, external: true, windows: 2 } });
const EMPTY = Object.freeze({ roots: [], origins: [], channels: [], dialogs: false, external: false, windows: 0 });
const SAMPLE = [
  { kind: "windowOpen", origin: SELF }, { kind: "windowOpen", origin: "https://api.example.org" }, { kind: "dialogOpen" }, { kind: "dialogSave" },
  { kind: "fsRead", path: "/Documents/a.md" }, { kind: "fsWrite", path: "/Documents/sub/b.md" }, { kind: "fsWrite", path: "/Documents/../etc/x" }, { kind: "fsRead", path: "/elsewhere" },
  { kind: "netFetch", origin: "https://api.example.org" }, { kind: "netFetch", origin: "https://other.example" }, { kind: "shellOpenExternal", url: "https://example.org/" },
  { kind: "ipc", channel: "save" }, { kind: "ipc", channel: "other" }, ...Object.keys(APIS).map((api) => ({ kind: "notSupported", api })),
];

test("the grant: a package.json block parsed, a missing one minimal, a malformed one refused before launch", () => {
  assert.deepEqual(FULL, { roots: ["/Documents"], origins: ["app://self", "https://api.example.org"], channels: ["save"], dialogs: true, external: true, windows: 2 });
  assert.equal(grantOf({}), MINIMAL_GRANT);
  assert.deepEqual(MINIMAL_GRANT.origins, [SELF]);
  for (const bad of [[], "x", { windows: -1 }, { roots: ["relative"] }, { origins: ["not a url"] }, { dialogs: "yes" }, { files: ["open"] }]) assert.throws(() => grantOf({ hologram: bad }), { code: "ERR_HOLOSPACE_GRANT" }, JSON.stringify(bad));
});

const TAURI = Object.freeze({ ...FULL, denyRoots: ["/Documents/secret"], windowChannels: { main: ["save"], settings: [] } });
test("decide gives each answer of the contract", () => {
  const cases = [
    [FULL, 0, { kind: "windowOpen", origin: SELF }, null], [FULL, 2, { kind: "windowOpen", origin: SELF }, "tooManyWindows"], [FULL, 0, { kind: "windowOpen", origin: "https://x.example" }, "undeclaredOrigin"],
    [FULL, 0, { kind: "dialogOpen" }, null], [MINIMAL_GRANT, 0, { kind: "dialogSave" }, "dialogsNotDeclared"],
    [FULL, 0, { kind: "fsRead", path: "/Documents/a.md" }, null], [FULL, 0, { kind: "fsWrite", path: "/Documents" }, null], [FULL, 0, { kind: "fsWrite", path: "/Documentsx/a" }, "undeclaredRoot"],
    [FULL, 0, { kind: "fsWrite", path: "/Documents/../etc/passwd" }, "pathEscapesRoot"], [FULL, 0, { kind: "fsRead", path: "/../x" }, "pathEscapesRoot"], [FULL, 0, { kind: "fsRead", path: "/Documents/./sub/../a" }, null],
    [FULL, 0, { kind: "netFetch", origin: "https://api.example.org" }, null], [FULL, 0, { kind: "netFetch", origin: SELF }, "undeclaredOrigin"], [MINIMAL_GRANT, 0, { kind: "netFetch", origin: "https://api.example.org" }, "undeclaredOrigin"],
    [FULL, 0, { kind: "shellOpenExternal", url: "https://example.org/" }, null], [MINIMAL_GRANT, 0, { kind: "shellOpenExternal", url: "https://example.org/" }, "externalNotDeclared"],
    [FULL, 0, { kind: "ipc", channel: "save" }, null], [FULL, 0, { kind: "ipc", channel: "other" }, "undeclaredChannel"],
    [FULL, 0, { kind: "exec" }, "notSupported(exec)"], [FULL, 0, null, "notSupported(unknown)"],
    // A Tauri app's grant (hosts/web/app/tauri-grant.mjs): a denied scope holds before its root, and a channel its
    // capabilities give another window only is refused to this one.
    [TAURI, 0, { kind: "fsRead", path: "/Documents/secret/key" }, "deniedRoot"], [TAURI, 0, { kind: "fsRead", path: "/Documents/notes" }, null],
    [TAURI, 0, { kind: "ipc", channel: "save", window: "settings" }, "notGrantedToWindow"], [TAURI, 0, { kind: "ipc", channel: "save", window: "main" }, null],
  ];
  const reached = new Set();
  for (const [grant, open, request, reason] of cases) {
    assert.deepEqual(decide(grant, [], open, request), reason ? { allow: false, reason } : { allow: true }, JSON.stringify(request));
    if (reason) reached.add(reason);
  }
  for (const api of Object.keys(APIS)) { assert.deepEqual(decide(FULL, [], 0, { kind: "notSupported", api }), { allow: false, reason: `notSupported(${api})` }); reached.add(`notSupported(${api})`); }
  assert.deepEqual([...reached].filter((r) => r in REASONS).sort(), Object.keys(REASONS).sort(), "every reason is reachable");
});

test("theorem: an empty grant refuses every request", () => {
  for (const request of SAMPLE) assert.equal(decide(EMPTY, [], 0, request).allow, false, JSON.stringify(request));
});

test("theorem: fsRead and fsWrite are allowed only for a path that lies under a granted root once normalised", () => {
  for (const path of ["/Documents/a", "/Documents/x/../b", "/Documents", "/Docs", "/Documents/../../x", "/a/../Documents/c", "/", "/Documentsy"]) {
    const answer = decide(FULL, [], 0, { kind: "fsWrite", path });
    const parts = []; let escaped = false;
    for (const p of path.split("/")) { if (!p || p === ".") continue; if (p === "..") { if (!parts.length) escaped = true; parts.pop(); } else parts.push(p); }
    const n = `/${parts.join("/")}`;
    assert.equal(answer.allow, !escaped && (n === "/Documents" || n.startsWith("/Documents/")), path);
  }
});

test("theorem: fsRead and fsWrite are allowed for a path the person picked, and only that path", () => {
  const picks = ["/Downloads/a.md", "/Projects/"];
  assert.equal(decide(MINIMAL_GRANT, picks, 0, { kind: "fsWrite", path: "/Downloads/a.md" }).allow, true);
  assert.equal(decide(MINIMAL_GRANT, picks, 0, { kind: "fsRead", path: "/Downloads/b.md" }).allow, false, "a pick is not its folder");
  assert.equal(decide(MINIMAL_GRANT, picks, 0, { kind: "fsRead", path: "/Projects/x/y.md" }).allow, true, "a folder picker's pick covers what is under it");
  assert.equal(decide(MINIMAL_GRANT, picks, 0, { kind: "fsRead", path: "/Downloads/../Downloads/a.md" }).allow, true);
});

test("theorem: the minimal grant allows no fsRead, fsWrite, netFetch, shellOpenExternal, dialog or ipc", () => {
  for (const request of SAMPLE) {
    const answer = decide(MINIMAL_GRANT, [], 0, request);
    if (request.kind === "windowOpen" && request.origin === SELF) assert.equal(answer.allow, true);
    else assert.equal(answer.allow, false, JSON.stringify(request));
  }
});

test("theorem: decide never allows a request whose capability the grant lacks", () => {
  const without = (key, value) => ({ ...FULL, [key]: value });
  const needs = { windowOpen: ["origins", []], dialogOpen: ["dialogs", false], dialogSave: ["dialogs", false], fsRead: ["roots", []], fsWrite: ["roots", []], netFetch: ["origins", [SELF]], shellOpenExternal: ["external", false], ipc: ["channels", []] };
  for (const request of SAMPLE) {
    const need = needs[request.kind];
    if (need) assert.equal(decide(without(...need), [], 0, request).allow, false, JSON.stringify(request));
  }
  assert.equal(decide({ ...FULL, windows: 0 }, [], 0, { kind: "windowOpen", origin: SELF }).allow, false);
});

test("the host's dispatch is the one table app_specs.py checks, and every word's request is answered by the kernel", async () => {
  const spec = JSON.parse(await readFile(new URL("./specs/app-dispatch.json", import.meta.url), "utf8"));
  assert.deepEqual(DISPATCH, spec.dispatch, "DISPATCH is app-dispatch.json's");
  assert.deepEqual(MINIMAL_FACTS, spec.minimal, "and so are the minimal grant's labels");
  assert.equal(WORD_LINES.length, 49, "every request of the seven words' domains");
  assert.equal(answers.size, 49);
  for (const [line, answer] of answers) assert.ok(answer === "allow" || answer === "notSupported" || Object.hasOwn(REASONS, answer), `${line} -> ${answer}`);
  assert.deepEqual(wordLineOf(factsOf(MINIMAL_GRANT, [], 0, { kind: "windowOpen", origin: SELF })), ["appwindow", "self yes"]);
  assert.deepEqual(wordLineOf(factsOf(MINIMAL_GRANT, ["/a.md"], 0, { kind: "fsWrite", path: "/a.md" })), ["appfile", "write pick"]);
  assert.equal(factsOf(MINIMAL_GRANT, [], 0, { kind: "exec" }), null, "a request outside the list has no word");
  assert.deepEqual(Object.keys(REQUESTS).sort(), ["dialogOpen", "dialogSave", "fsRead", "fsWrite", "ipc", "netFetch", "notSupported", "shellOpenExternal", "windowOpen"]);
});

test("the window page's policy admits its one script by hash, and nothing from the shell's origin", async () => {
  const page = await readFile(at("electron/window.html"), "utf8");
  const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  const hash = `sha256-${createHash("sha256").update(scripts[0][1]).digest("base64")}`;
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(page)[1];
  assert.match(csp, new RegExp(`script-src '${hash.replace(/[+/=]/g, "\\$&")}' blob:;`));
  assert.ok(!csp.includes("'self'"), "the sandboxed window reaches nothing of the shell's origin");
  assert.match(csp, /connect-src 'none'/);
});

test("the quick-start fixture is electron/electron-quick-start's files, byte for byte", async () => {
  const source = JSON.parse(await readFile(at("test/electron-apps/quick-start.source.json"), "utf8"));
  const names = (await readdir(at("test/electron-apps/quick-start"))).sort();
  assert.deepEqual(names, Object.keys(source.files).sort());
  for (const name of names) assert.equal(`sha256:${createHash("sha256").update(await readFile(at(`test/electron-apps/quick-start/${name}`))).digest("hex")}`, source.files[name], name);
});

test("an app is mounted from the store by one κ label, as a folder or as an .asar", async () => {
  const store = openStore(memoryBacking(), kernels);
  const files = { "package.json": "{\"main\":\"main.js\"}", "main.js": "1", "lib/deep/a.txt": new Uint8Array([0, 1, 2]) };
  const folder = await storeApp(store, files);
  const packed = (await store.putBlob(writeAsar(files))).label;
  for (const label of [folder, packed]) {
    const mounted = await mountApp(store, label);
    assert.deepEqual([...mounted.keys()].sort(), ["/lib/deep/a.txt", "/main.js", "/package.json"]);
    assert.deepEqual([...mounted.get("/lib/deep/a.txt")], [0, 1, 2]);
  }
  // The same files are the same label: storing an app twice stores nothing new.
  assert.equal(await storeApp(store, files), folder);
  assert.deepEqual([...readAsar(writeAsar(files)).keys()].sort(), ["/lib/deep/a.txt", "/main.js", "/package.json"]);
  await assert.rejects(mountApp(store, `blake3:${"0".repeat(64)}`), { code: "electron.mount" });
});

const run = async (main, { hologram, userFiles = createVfs().fs, extra = {} } = {}) => {
  let out = "";
  const app = await launchElectron({ files: { "package.json": JSON.stringify({ name: "t", main: "main.js", ...(hologram ? { hologram } : {}) }), "main.js": main, ...extra }, table, answers, userFiles, onOutput: (_fd, text) => { out += text; } });
  const code = await app.exit;
  return { code, out, refusals: app.refusals.map((r) => r.refusal), app };
};

test("in the main process, each feature a browser cannot give throws its named refusal", async () => {
  const { code, out, refusals } = await run(`
const { app, Tray, globalShortcut, Menu, protocol, autoUpdater } = require('electron');
const tryIt = (name, f) => { try { f(); console.log(name, 'not refused'); } catch (e) { console.log(name, e.refusal, e.code); } };
app.whenReady().then(() => {
  console.log('ready', process.versions.electron);
  tryIt('tray', () => new Tray('x.png'));
  tryIt('shortcut', () => globalShortcut.register('A', () => {}));
  tryIt('menu', () => Menu.buildFromTemplate([]));
  Menu.setApplicationMenu(null);
  tryIt('protocol', () => protocol.registerSchemesAsPrivileged([]));
  tryIt('updater', () => autoUpdater.setFeedURL({ url: 'x' }));
  tryIt('single', () => app.requestSingleInstanceLock());
  tryIt('addon', () => require('./addon.node'));
  app.quit();
});`, { extra: { "addon.node": "\x7fELF" } });
  assert.equal(code, 0, out);
  assert.match(out, /^ready 45\.5\.0$/m);
  for (const line of ["tray notSupported(tray) ERR_HOLOSPACE_REFUSED", "shortcut notSupported(globalShortcut) ERR_HOLOSPACE_REFUSED", "menu notSupported(menu) ERR_HOLOSPACE_REFUSED", "protocol notSupported(protocol) ERR_HOLOSPACE_REFUSED", "updater notSupported(autoUpdater) ERR_HOLOSPACE_REFUSED", "single notSupported(singleInstance) ERR_HOLOSPACE_REFUSED", "addon notSupported(nativeAddon) ERR_DLOPEN_FAILED"]) assert.ok(out.includes(line), `${line}\n${out}`);
  assert.deepEqual(refusals, ["notSupported(tray)", "notSupported(globalShortcut)", "notSupported(menu)", "notSupported(protocol)", "notSupported(autoUpdater)", "notSupported(singleInstance)"]);
});

test("the app's own files are read-only, and the person's files are written only under a granted root", async () => {
  const userFiles = createVfs().fs;
  userFiles.writeFile("/kept.md", "the person's");
  const { code, out, refusals, app } = await run(`
const fs = require('fs');
fs.writeFileSync('/app/main.js', 'changed');
fs.mkdirSync('/files', { recursive: true });
fs.writeFileSync('/files/kept.md', 'overwritten without a dialog');
fs.mkdirSync('/files/notes', { recursive: true });
fs.writeFileSync('/files/notes/new.md', 'under a declared root');
fs.writeFileSync('/tmp/scratch.txt', 'the container is the app\\'s own');
setTimeout(() => require('electron').app.quit(), 20);`, { userFiles, hologram: { roots: ["/notes"] } });
  assert.equal(code, 0, out);
  assert.deepEqual(refusals, ["EROFS", "undeclaredRoot"]);
  assert.equal(userFiles.readFile("/notes/new.md", "utf8"), "under a declared root");
  assert.equal(userFiles.readFile("/kept.md", "utf8"), "the person's");
  assert.equal(app.vfs.fs.readFile("/app/main.js", "utf8").includes("writeFileSync"), true, "the live tree keeps the app's own main.js");
  assert.equal(app.vfs.fs.readFile("/tmp/scratch.txt", "utf8"), "the container is the app's own");
});

test("a window, a dialog, the network and openExternal are refused by name to an app whose grant lacks them", async () => {
  const { code, out, refusals } = await run(`
const { app, BrowserWindow, dialog, shell, net } = require('electron');
const named = (p) => p.then(() => 'allowed', (e) => e.refusal);
app.whenReady().then(async () => {
  console.log('open', await named(dialog.showOpenDialog({})));
  console.log('save', await named(dialog.showSaveDialog({})));
  console.log('fetch', await named(net.fetch('https://example.org/')));
  console.log('external', await named(shell.openExternal('https://example.org/')));
  const win = new BrowserWindow({ show: false });
  console.log('window', await named(win.loadFile('index.html')));
  app.exit(0);
});`, { hologram: { windows: 0 } });
  assert.equal(code, 0, out);
  for (const line of ["open dialogsNotDeclared", "save dialogsNotDeclared", "fetch undeclaredOrigin", "external externalNotDeclared", "window tooManyWindows"]) assert.ok(out.includes(line), `${line}\n${out}`);
  assert.deepEqual(refusals, ["dialogsNotDeclared", "dialogsNotDeclared", "undeclaredOrigin", "externalNotDeclared", "tooManyWindows"]);
});
