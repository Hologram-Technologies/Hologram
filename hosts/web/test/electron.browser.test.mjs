// Electron apps, unchanged, in a tab (electron/host.mjs): no Electron binary, no server beyond the static files.
// Each app is put in a store by κ and launched from its label; its main process runs on holonode in a worker; each
// BrowserWindow is a sandboxed frame in Hologram's window manager (wm.mjs). Under the strictest page policy the site
// has (console.html's), with no cross-origin isolation.
//   1. electron/electron-quick-start (test/electron-apps/quick-start, upstream's files byte for byte) shows its window
//      with the Node, Chrome and Electron versions, through its preload.
//   2. A Markdown editor (test/electron-apps/markdown-editor), packed as an .asar, opens a file the person picks in
//      Hologram's file picker, edits it, saves it and saves it again under another name: dialog, ipc, preload and
//      contextBridge, each write to the person's files decided.
//   3. Each feature a browser cannot give shows its named refusal in the app's own window
//      (test/electron-apps/refusals).
// Playwright is taken from the global install (PLAYWRIGHT_MODULE overrides where). Run `node bundle.mjs` first.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { noting } from "./page-errors.mjs";
import { servePreview } from "../preview/serve.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".cjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".holo": "application/octet-stream" };
const policy = /<meta http-equiv="Content-Security-Policy" content="[^"]+">/.exec(await readFile(join(root, "project.html"), "utf8"))[0];
const headers = [];
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/electron-preview.html") { response.setHeader("content-type", types[".html"]); return response.end(`<!doctype html><meta charset="utf-8"><title>Electron</title><body style="margin:0"><div id="layer" style="position:fixed;inset:0"></div><nav id="dock"></nav></body>`); }
    if (pathname === "/electron-test.html") { response.setHeader("content-type", types[".html"]); return response.end(`<!doctype html>${policy}<meta charset="utf-8"><title>Electron</title><body style="margin:0"><div id="layer" style="position:fixed;inset:0"></div><nav id="dock"></nav></body>`); }
    const path = resolve(root, "." + decodeURIComponent(pathname));
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
  headers.push(Object.keys(response.getHeaders()));
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const zoneHost = await servePreview({ port: 0 });
test.after(() => { server.close(); zoneHost.server.close(); });
// Two kinds of window, each held to the same three gates: a sandboxed frame sent the app's files (no preview zone named,
// under console.html's policy), and a preview origin of the app's own whose files are served by κ (a zone on this
// machine's loopback, preview/serve.mjs, as test/preview.browser.test.mjs runs it).
const MODES = {
  sandboxed: { url: `http://127.0.0.1:${server.address().port}/electron-test.html`, zones: [zoneHost.zone], windows: false },
  "preview origin": { url: `http://127.0.0.1:${server.address().port}/electron-preview.html`, zones: [zoneHost.zone] },
};

const filesOf = async (dir) => {
  const out = [];
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) if (entry.isFile()) out.push(relative(dir, join(entry.parentPath ?? entry.path, entry.name)).split(sep).join("/"));
  return out.sort();
};
const APPS = {
  "quick-start": await filesOf(join(root, "test/electron-apps/quick-start")),
  "markdown-editor": await filesOf(join(root, "test/electron-apps/markdown-editor")),
  refusals: await filesOf(join(root, "test/electron-apps/refusals")),
};

// In the page: the app's files put in a store (each file by κ, then its folder's manifest, or one .asar blob), and
// the app launched from that one label.
const launch = async ({ name, names, asar, user, zones, windowFrames }) => {
  const host = await import("./electron/host.mjs");
  const { startWindows } = await import("./wm.mjs");
  const { openStore, memoryBacking } = await import("./store.mjs");
  const { openPinnedKernels } = await import("./api.mjs");
  const { createVfs } = await import("./vfs.mjs");
  const files = new Map();
  for (const file of names) files.set(file, new Uint8Array(await (await fetch(`./test/electron-apps/${name}/${file}`)).arrayBuffer()));
  const store = openStore(memoryBacking(), await openPinnedKernels());
  const label = asar ? (await store.putBlob(host.writeAsar(files))).label : await host.storeApp(store, files);
  const userFiles = createVfs().fs;
  for (const [path, text] of Object.entries(user ?? {})) userFiles.writeFile(path, text);
  const windows = startWindows({ layer: document.getElementById("layer"), dock: document.getElementById("dock") });
  const output = [];
  const started = performance.now();
  const run = await host.launchElectron({ store, label, windows, userFiles, preview: zones ? { zones, windows: windowFrames } : null, onOutput: (fd, text) => output.push([fd, text]) });
  window.__electron = { run, userFiles, output, windows, started };
  return label;
};

async function withPage(name, mode, t, body) {
  const browser = await playwright[name].launch();
  try {
    const page = await (await browser.newContext()).newPage();
    const errors = [];
    page.on("pageerror", noting(errors));
    await page.goto(MODES[mode].url);
    await body(page);
    const output = await page.evaluate(() => window.__electron?.output.map(([fd, text]) => `${fd}: ${text}`).join("") ?? "");
    if (output) t.diagnostic(output.trim());
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => globalThis.crossOriginIsolated), false);
  } finally { await browser.close(); }
}

const appFrame = (page) => page.frameLocator("iframe.electron-window").first();

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) for (const mode of Object.keys(MODES)) {
  const zones = MODES[mode].zones;
  const windowFrames = MODES[mode].windows;
  test(`${name}, ${mode}: electron-quick-start runs unchanged and shows its versions`, async (t) => {
    await withPage(name, mode, t, async (page) => {
      const label = await page.evaluate(launch, { name: "quick-start", names: APPS["quick-start"], zones, windowFrames });
      assert.match(label, /^blake3:[0-9a-f]{64}$/);
      const frame = appFrame(page);
      await frame.locator("#electron-version").filter({ hasText: /\d/ }).waitFor({ timeout: 60000 });
      const shown = { node: await frame.locator("#node-version").innerText(), chrome: await frame.locator("#chrome-version").innerText(), electron: await frame.locator("#electron-version").innerText() };
      const ms = await page.evaluate(() => performance.now() - window.__electron.started);
      t.diagnostic(`${name}, ${mode}: ${JSON.stringify(shown)}; launch to versions shown ${Math.round(ms)} ms`);
      assert.equal(shown.node, "22.21.0");
      assert.equal(shown.electron, "45.5.0");
      assert.ok(shown.chrome.length > 0);
      if (name === "chromium") assert.match(shown.chrome, /^\d+\.\d+\.\d+\.\d+$/);
      assert.equal(await frame.locator("h1").innerText(), "Hello World!");
      // The page's title is the window's, in Hologram's window manager.
      await page.locator(".win-title", { hasText: "Hello World!" }).waitFor();
      // No `hologram` block: the minimal grant, shown on the window, and the window known by its app's κ.
      assert.match(await page.locator(".electron-grant").innerText(), /^Minimal grant/);
      assert.deepEqual(await page.evaluate(() => window.__electron.run.windows().map(({ win, title, app }) => ({ win, title, app }))), [{ win: 1, title: "Hello World!", app: label }]);
      // Closing the last window quits the app, as its 'window-all-closed' handler asks.
      await page.locator(".win-close").first().click();
      assert.equal(await page.evaluate(() => window.__electron.run.exit), 0);
      assert.deepEqual(await page.evaluate(() => window.__electron.run.refusals), []);
    });
  });

  test(`${name}, ${mode}: a Markdown editor opens, edits and saves a file through dialog, ipc, preload and contextBridge`, async (t) => {
    await withPage(name, mode, t, async (page) => {
      await page.evaluate(launch, { name: "markdown-editor", names: APPS["markdown-editor"], asar: true, user: { "/notes.md": "# Notes\n\n- *one*\n" }, zones, windowFrames });
      const frame = appFrame(page);
      await frame.locator("#open").click({ timeout: 60000 });
      // Hologram's file picker, on the shell's page: the app sees only what is picked.
      await page.locator("dialog.electron-picker li", { hasText: "/notes.md" }).click();
      await frame.locator("#status", { hasText: "Opened /files/notes.md" }).waitFor();
      assert.equal(await frame.locator("#source").inputValue(), "# Notes\n\n- *one*\n");
      assert.equal(await frame.locator("#preview h1").innerText(), "Notes");
      await page.locator(".win-title", { hasText: "notes.md - Markdown Editor" }).waitFor();
      await frame.locator("#source").fill("# Notes\n\nedited in a tab\n");
      assert.equal(await frame.locator("#preview p").innerText(), "edited in a tab");
      await frame.locator("#save").click();
      await frame.locator("#status", { hasText: "Saved /files/notes.md" }).waitFor();
      await page.waitForFunction(() => window.__electron.userFiles.readFile("/notes.md", "utf8").includes("edited"));
      // Save As: a name typed in the picker; the new file is the person's.
      await frame.locator("#save-as").click();
      const picker = page.locator("dialog.electron-picker");
      await picker.locator("input[name=path]").fill("/copy.md");
      await picker.locator("button", { hasText: "Save" }).click();
      await frame.locator("#status", { hasText: "Saved /files/copy.md" }).waitFor();
      const kept = await page.evaluate(async () => { const { userFiles } = window.__electron; for (let i = 0; i < 50 && !userFiles.existsSync?.("/copy.md"); i++) { try { userFiles.readFile("/copy.md"); break; } catch { await new Promise((r) => setTimeout(r, 20)); } } return { notes: userFiles.readFile("/notes.md", "utf8"), copy: userFiles.readFile("/copy.md", "utf8"), refusals: window.__electron.run.refusals }; });
      assert.equal(kept.notes, "# Notes\n\nedited in a tab\n");
      assert.equal(kept.copy, "# Notes\n\nedited in a tab\n");
      assert.deepEqual(kept.refusals, []);
      t.diagnostic(`${name}, ${mode}: opened, edited, saved and saved as`);
    });
  });

  test(`${name}, ${mode}: an agent drives the editor as a person does, under the same grant`, async (t) => {
    await withPage(name, mode, t, async (page) => {
      await page.evaluate(launch, { name: "markdown-editor", names: APPS["markdown-editor"], zones, windowFrames });
      const frame = appFrame(page);
      await frame.locator("#source").waitFor({ timeout: 60000 });
      const out = await page.evaluate(async () => {
        const { run } = window.__electron;
        const first = await run.snapshot(1);
        const ref = /- textbox "Markdown source" \[ref=(e\d+)\]/.exec(first.text)?.[1];
        const typed = await run.type(1, first.label, ref, "# From an agent\n");
        const stale = await run.click(1, first.label, ref).then(() => "acted", (e) => e.code);
        const undeclared = await run.ipc({ win: 1, channel: "file:delete", args: [], invoke: true }).then(() => "allowed", (e) => e.refusal);
        return { first: first.text, label: first.label, ref, typed: typed.text, changed: typed.label !== first.label, stale, undeclared, refusals: run.refusals.map((r) => r.refusal) };
      });
      t.diagnostic(`${name}, ${mode}: ${JSON.stringify(out.first)}`);
      assert.match(out.label, /^blake3:[0-9a-f]{64}$/);
      assert.ok(out.ref, out.first);
      assert.match(out.first, /- button "Open" \[ref=e\d+\]/);
      assert.match(out.typed, /- textbox "Markdown source" \[ref=e\d+\]: "# From an agent"/);
      assert.match(out.typed, /- heading "From an agent" \[level=1\]/);
      assert.equal(out.changed, true);
      assert.equal(out.stale, "snapshot.stale", "an act on a snapshot the window has changed since is refused");
      assert.equal(out.undeclared, "undeclaredChannel", "an agent has no more authority than the app's grant");
      assert.deepEqual(out.refusals, ["undeclaredChannel"]);
      assert.equal(await frame.locator("#preview h1").innerText(), "From an agent");
    });
  });

  test(`${name}, ${mode}: each feature a browser cannot give shows its named refusal`, async (t) => {
    await withPage(name, mode, t, async (page) => {
      await page.evaluate(launch, { name: "refusals", names: APPS.refusals, zones, windowFrames });
      const frame = appFrame(page);
      await frame.locator("body[data-done=yes]").waitFor({ timeout: 60000 });
      const shown = Object.fromEntries((await frame.locator("#results li").allInnerTexts()).map((line) => line.split(": ")));
      t.diagnostic(`${name}, ${mode}: ${JSON.stringify(shown)}`);
      assert.deepEqual(shown, {
        sendSync: "notSupported(sendSync)",
        tray: "notSupported(tray)",
        globalShortcut: "notSupported(globalShortcut)",
        menu: "notSupported(menu)",
        protocol: "notSupported(protocol)",
        autoUpdater: "notSupported(autoUpdater)",
        nativeAddon: "notSupported(nativeAddon)",
        singleInstance: "notSupported(singleInstance)",
      });
      const kinds = await page.evaluate(() => window.__electron.run.refusals.map((r) => r.refusal).sort());
      for (const api of ["autoUpdater", "globalShortcut", "menu", "protocol", "sendSync", "singleInstance", "tray"]) assert.ok(kinds.includes(`notSupported(${api})`), `notSupported(${api}) was decided on the host: ${kinds}`);
    });
  });
}
