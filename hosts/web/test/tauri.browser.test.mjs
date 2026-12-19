// Tauri apps in a tab, run unmodified in Chromium, Firefox and WebKit (hosts/web/tauri/host.mjs): create-tauri-app's vanilla
// template, whose one Rust command is refused by name, and an app that uses the fs, dialog and http plugins. Each runs
// in a sandboxed frame under the shell's own policy, with Tauri's own scripts, every call decided by the pinned words.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { noting } from "./page-errors.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".holo": "application/octet-stream", ".css": "text/css", ".svg": "image/svg+xml" };
const policy = /<meta http-equiv="Content-Security-Policy" content="[^"]+">/.exec(await readFile(join(root, "console.html"), "utf8"))[0];
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/tauri-test.html") { response.setHeader("content-type", types[".html"]); return response.end(`<!doctype html>${policy}<meta charset="utf-8"><title>Tauri</title><body style="margin:0"></body>`); }
    const path = resolve(root, "." + decodeURIComponent(pathname));
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
test.after(() => server.close());

const filesOf = async (dir) => {
  const out = [];
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) if (entry.isFile()) out.push(relative(dir, join(entry.parentPath ?? entry.path, entry.name)).split(sep).join("/"));
  return out.sort();
};
const APPS = { vanilla: await filesOf(join(root, "test/tauri-apps/vanilla")), notes: await filesOf(join(root, "test/tauri-apps/notes")) };

// In the page: the app's files put in a store as one folder manifest, and the app launched from that one label. The
// http plugin's fetch is answered here (the one web API the notes app may reach), so no test leaves this machine.
const launch = async ({ name, names, user }) => {
  const { launchTauri } = await import("./tauri/host.mjs");
  const { storeApp } = await import("./electron/host.mjs");
  const { openStore, memoryBacking } = await import("./store.mjs");
  const { openPinnedKernels } = await import("./api.mjs");
  const { createVfs } = await import("./vfs.mjs");
  const files = new Map();
  for (const file of names) files.set(`/${file}`, new Uint8Array(await (await fetch(`./test/tauri-apps/${name}/${file}`)).arrayBuffer()));
  const store = openStore(memoryBacking(), await openPinnedKernels());
  const label = await storeApp(store, files);
  const userFiles = createVfs().fs;
  for (const [path, text] of Object.entries(user ?? {})) { userFiles.mkdir(path.replace(/\/[^/]*$/, ""), { recursive: true }); userFiles.writeFile(path, text); }
  const fetched = [];
  const fetchHere = async (url, init) => { fetched.push(url); return new Response(`hello from ${new URL(url).host}`, { status: 200, headers: { "content-type": "text/plain" } }); };
  const run = await launchTauri({ store, label, userFiles, fetch: fetchHere, container: document.body });
  window.__tauri = { run, userFiles, fetched };
  return label;
};

/** Runs `body` on a fresh page; no page error but those `allowed` (an app's own unhandled rejection of a refusal, which
 * an engine may or may not report to the page, as it would in Tauri). */
async function withPage(name, t, body, allowed = []) {
  const browser = await playwright[name].launch();
  try {
    const page = await (await browser.newContext()).newPage();
    const errors = [];
    page.on("pageerror", noting(errors));
    await page.goto(`http://127.0.0.1:${server.address().port}/tauri-test.html`);
    await body(page);
    assert.deepEqual(errors.filter((e) => !allowed.some((pattern) => pattern.test(e))), []);
  } finally { await browser.close(); }
}
const appFrame = (page) => page.frameLocator("iframe.tauri-window").first();

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: create-tauri-app's vanilla template runs unmodified; its Rust command is refused by name`, async (t) => {
    await withPage(name, t, async (page) => {
      const label = await page.evaluate(launch, { name: "vanilla", names: APPS.vanilla });
      assert.match(label, /^blake3:[0-9a-f]{64}$/);
      const frame = appFrame(page);
      await frame.locator("h1").filter({ hasText: "Welcome to Tauri" }).waitFor({ timeout: 60000 });
      await page.evaluate(() => window.__tauri.run.windows()[0].loaded); // its scripts have run and DOMContentLoaded has fired
      await frame.locator("#greet-input").fill("Ada");
      await frame.locator("#greet-form button").click();
      await page.waitForFunction(() => window.__tauri.run.refusals.length > 0, null, { timeout: 30000 });
      const refusals = await page.evaluate(() => window.__tauri.run.refusals.map((r) => r.refusal));
      assert.deepEqual(refusals, ["notSupported(nativeCommand)"], "greet is Rust: refused by name, nothing else is");
      assert.equal(await page.evaluate(() => document.querySelector("iframe.tauri-window").title), "tauri-app");
    }, [/refused \(notSupported\(nativeCommand\)\)/]);
  });

  test(`${name}: an app using fs, dialog and http runs unmodified, each call decided by its capabilities`, async (t) => {
    await withPage(name, t, async (page) => {
      await page.evaluate(launch, { name: "notes", names: APPS.notes, user: { "/files/Documents/hello.txt": "hello from a picked file" } });
      const frame = appFrame(page);
      await frame.locator("body[data-ready=true]").waitFor({ timeout: 60000 });
      const text = async (id) => frame.locator(`#${id}`).innerText();
      assert.equal(await text("saved"), "A first note");
      assert.equal(await page.evaluate(() => new TextDecoder().decode(window.__tauri.userFiles.readFile("/app-data/notes.txt"))), "A first note", "written to the app's own folder");
      assert.match(await text("denied"), /deniedRoot/);
      assert.match(await text("outside"), /undeclaredRoot/);
      assert.equal(await text("fetched"), "ok: hello from api.example.test");
      assert.match(await text("blocked"), /undeclaredOrigin/);
      assert.match(await text("tray"), /notSupported\(tray\)/);
      assert.match(await text("spawn"), /notSupported\(sidecar\)/);
      assert.deepEqual(await page.evaluate(() => window.__tauri.fetched), ["https://api.example.test/hello"], "the refused fetch never left");
      // The person picks a file in Hologram's picker; the app may then read that file, and only it.
      await frame.locator("#pick").click();
      await page.locator("dialog.electron-picker li", { hasText: "/files/Documents/hello.txt" }).click();
      await frame.locator("#picked").filter({ hasText: "ok:" }).waitFor({ timeout: 30000 });
      assert.equal(await text("picked"), "ok: /files/Documents/hello.txt: hello from a picked file");
      assert.equal(await page.evaluate(() => window.__tauri.userFiles.exists("/app-data/secret/key.txt")), false);
    });
  });
}
