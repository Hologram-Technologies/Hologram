// Electron apps in a tab, the parts that need no browser: the one decision (electron/decide.mjs) and its request
// lines, the window page's policy held to its one script, the quick-start fixture held to upstream's bytes, .asar
// packing, and an app's main process on holonode in Node, with every unsupported feature refused by name and every
// write that would leave the container decided. The windows themselves are test/electron.browser.test.mjs's.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { capabilitiesOf, decide, DEFAULT_CAPABILITIES, lineOf, REFUSALS, REQUESTS } from "../electron/decide.mjs";
import { launchElectron, mountApp, readAsar, storeApp, writeAsar } from "../electron/host.mjs";
import { decisionTable } from "../resolve.mjs";
import { createVfs } from "../vfs.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";

const table = await decisionTable((line) => kernels.resolve.decide(line));
const at = (path) => new URL(`../${path}`, import.meta.url);

test("decide answers every request kind, and every refusal it names is one it can give", () => {
  const caps = capabilitiesOf({ hologram: { windows: 1, files: ["open", "save"], network: ["https://api.example.org/x"], external: ["https://example.org"] } });
  assert.deepEqual(caps, { windows: 1, files: ["open", "save"], network: ["https://api.example.org"], external: ["https://example.org"] });
  assert.deepEqual(capabilitiesOf({}), DEFAULT_CAPABILITIES);
  const given = new Set();
  const cases = [
    [{ kind: "window.open", open: 0 }, caps, null], [{ kind: "window.open", open: 1 }, caps, "window.limit"],
    [{ kind: "window.load", target: "app" }, caps, null], [{ kind: "window.load", target: "outside" }, caps, "window.outside"], [{ kind: "window.load", target: "remote" }, caps, "window.remote"],
    [{ kind: "file.open" }, caps, null], [{ kind: "file.open" }, DEFAULT_CAPABILITIES, "file.not-granted"],
    [{ kind: "file.save" }, caps, null], [{ kind: "file.save" }, DEFAULT_CAPABILITIES, "file.not-granted"],
    [{ kind: "file.write", granted: true }, caps, null], [{ kind: "file.write", granted: false }, caps, "file.not-picked"], [{ kind: "file.write", granted: true }, DEFAULT_CAPABILITIES, "file.not-granted"],
    [{ kind: "file.app" }, caps, "file.read-only"],
    [{ kind: "network.fetch", listed: true }, caps, null], [{ kind: "network.fetch", listed: false }, caps, "network.not-granted"],
    [{ kind: "external.open", listed: true }, caps, null], [{ kind: "external.open", listed: false }, caps, "external.not-granted"],
    [{ kind: "ipc.sync" }, caps, "unsupported.sync-ipc"], [{ kind: "protocol.custom" }, caps, "unsupported.protocol"], [{ kind: "updater.auto" }, caps, "unsupported.auto-updater"],
    [{ kind: "tray" }, caps, "unsupported.tray"], [{ kind: "shortcut.global" }, caps, "unsupported.global-shortcut"], [{ kind: "menu.native" }, caps, "unsupported.native-menu"], [{ kind: "addon.native" }, caps, "unsupported.native-addon"],
    [{ kind: "exec" }, caps, "request.unknown"], [null, caps, "request.unknown"],
  ];
  for (const [request, c, refusal] of cases) {
    const answer = decide(request, c);
    assert.deepEqual(answer, refusal ? { allow: false, refusal } : { allow: true }, JSON.stringify(request));
    if (refusal) given.add(refusal);
    if (request?.kind in REQUESTS) given.add(`kind:${request.kind}`);
  }
  assert.deepEqual([...given].filter((g) => !g.startsWith("kind:")).sort(), Object.keys(REFUSALS).sort(), "every refusal is reachable, and none is given that is not named");
  for (const kind of Object.keys(REQUESTS)) assert.ok(given.has(`kind:${kind}`), `${kind} is decided above`);
});

test("each request is one kernel line, field for field, so the kernel word can take decide's place", () => {
  assert.equal(lineOf({ kind: "window.open", open: 3 }), "window.open 3");
  assert.equal(lineOf({ kind: "window.load", target: "remote" }), "window.load remote");
  assert.equal(lineOf({ kind: "file.write", granted: false }), "file.write no");
  assert.equal(lineOf({ kind: "network.fetch" }), "network.fetch ?");
  assert.equal(lineOf({ kind: "tray" }), "tray");
  assert.equal(lineOf({ kind: "exec" }), "?");
  // Distinct requests are distinct lines.
  const lines = new Set(Object.entries(REQUESTS).map(([kind, facts]) => lineOf({ kind, ...Object.fromEntries(facts.map((f) => [f, true])) })));
  assert.equal(lines.size, Object.keys(REQUESTS).length);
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
  const source = JSON.parse(await readFile(at("fixtures/electron/quick-start.source.json"), "utf8"));
  const names = (await readdir(at("fixtures/electron/quick-start"))).sort();
  assert.deepEqual(names, Object.keys(source.files).sort());
  for (const name of names) assert.equal(`sha256:${createHash("sha256").update(await readFile(at(`fixtures/electron/quick-start/${name}`))).digest("hex")}`, source.files[name], name);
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
  const app = await launchElectron({ files: { "package.json": JSON.stringify({ name: "t", main: "main.js", ...(hologram ? { hologram } : {}) }), "main.js": main, ...extra }, table, userFiles, onOutput: (_fd, text) => { out += text; } });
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
  tryIt('addon', () => require('./addon.node'));
  app.quit();
});`, { extra: { "addon.node": "\x7fELF" } });
  assert.equal(code, 0, out);
  assert.match(out, /^ready 45\.5\.0$/m);
  for (const line of ["tray unsupported.tray ERR_HOLOSPACE_REFUSED", "shortcut unsupported.global-shortcut ERR_HOLOSPACE_REFUSED", "menu unsupported.native-menu ERR_HOLOSPACE_REFUSED", "protocol unsupported.protocol ERR_HOLOSPACE_REFUSED", "updater unsupported.auto-updater ERR_HOLOSPACE_REFUSED", "addon unsupported.native-addon ERR_DLOPEN_FAILED"]) assert.ok(out.includes(line), `${line}\n${out}`);
  assert.deepEqual(refusals, ["unsupported.tray", "unsupported.global-shortcut", "unsupported.native-menu", "unsupported.protocol", "unsupported.auto-updater"]);
});

test("the app's own files are read-only, and the person's files are written only where they picked", async () => {
  const userFiles = createVfs().fs;
  userFiles.writeFile("/kept.md", "the person's");
  const { code, out, refusals, app } = await run(`
const fs = require('fs');
fs.writeFileSync('/app/main.js', 'changed');
fs.mkdirSync('/files', { recursive: true });
fs.writeFileSync('/files/kept.md', 'overwritten without a dialog');
fs.writeFileSync('/tmp/scratch.txt', 'the container is the app\\'s own');
setTimeout(() => require('electron').app.quit(), 20);`, { userFiles, hologram: { files: ["open", "save"] } });
  assert.equal(code, 0, out);
  assert.deepEqual(refusals, ["file.read-only", "file.not-picked"]);
  assert.equal(userFiles.readFile("/kept.md", "utf8"), "the person's");
  assert.equal(app.vfs.fs.readFile("/app/main.js", "utf8").includes("writeFileSync"), true, "the live tree keeps the app's own main.js");
  assert.equal(app.vfs.fs.readFile("/tmp/scratch.txt", "utf8"), "the container is the app's own");
});

test("a window, a dialog, the network and openExternal are refused by name to an app whose capabilities lack them", async () => {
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
  for (const line of ["open file.not-granted", "save file.not-granted", "fetch network.not-granted", "external external.not-granted", "window window.limit"]) assert.ok(out.includes(line), `${line}\n${out}`);
  assert.deepEqual(refusals, ["file.not-granted", "file.not-granted", "network.not-granted", "external.not-granted", "window.limit"]);
});
