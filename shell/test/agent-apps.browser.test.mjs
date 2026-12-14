// An agent drives a Hologram app as a person does (agent-apps.mjs, docs/AGENTS-MCP.md 8g): the app_* tools over the
// real Electron host (electron/host.mjs) in a page under agent.html's own policy, and then in agent.html itself over
// MCP. The app is test/electron-apps/markdown-editor. Each case names the defect it would catch.
// Playwright is taken from the global install (PLAYWRIGHT_MODULE overrides where). Run `node bundle.mjs` first.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { noting } from "./page-errors.mjs";
import { storeApp } from "../electron/host.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".cjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".holo": "application/octet-stream", ".css": "text/css", ".svg": "image/svg+xml" };
// The page agent.html is: its policy, its #apps.
const agentPage = await readFile(join(root, "agent.html"), "utf8");
const policy = /<meta http-equiv="Content-Security-Policy" content="[^"]+">/.exec(agentPage)[0];
// The Prism registry's read API (kappa-registry), as test/electron-run.browser.test.mjs serves it: the markdown editor's
// folder manifest and file blobs by κ, under hologram/apps, and one blob served wrong for a second app.
const APP_DIR = join(root, "test/electron-apps/markdown-editor");
const appFiles = new Map();
for (const entry of await readdir(APP_DIR, { recursive: true, withFileTypes: true })) if (entry.isFile()) appFiles.set(relative(APP_DIR, join(entry.parentPath ?? entry.path, entry.name)).split(sep).join("/"), new Uint8Array(await readFile(join(entry.parentPath ?? entry.path, entry.name))));
const nodeStore = openStore(memoryBacking(), kernels);
const editorLabel = await storeApp(nodeStore, appFiles);
const spoiledLabel = await storeApp(nodeStore, { "package.json": '{"main":"main.js"}', "main.js": "require('electron').app.quit()" });
const registryBlobs = new Map();
for (const each of await nodeStore.labels()) registryBlobs.set(each, await nodeStore.getBlob(each));
const spoiledMain = JSON.parse(new TextDecoder().decode(registryBlobs.get(spoiledLabel))).layers.find((l) => l.annotations["org.opencontainers.image.title"] === "/main.js").digest;
registryBlobs.set(spoiledMain, new TextEncoder().encode("process.exit(7)"));
const asked = [];

const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const v2 = /^\/v2\/hologram\/apps\/(manifests|blobs)\/(blake3:[0-9a-f]{64})$/.exec(pathname);
    if (v2) {
      asked.push(v2[2]);
      const bytes = registryBlobs.get(v2[2]);
      if (!bytes) return response.writeHead(404).end();
      response.setHeader("content-type", v2[1] === "manifests" ? "application/vnd.oci.image.manifest.v1+json" : "application/octet-stream");
      return response.end(bytes);
    }
    if (pathname === "/agent-apps-test.html") { response.setHeader("content-type", types[".html"]); return response.end(`<!doctype html>${policy}<meta charset="utf-8"><title>Apps</title><body><section id="apps"></section></body>`); }
    const path = resolve(root, "." + decodeURIComponent(pathname));
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
test.after(() => server.close());
const site = `http://127.0.0.1:${server.address().port}`;

const APP = join(root, "test/electron-apps/markdown-editor");
const names = [];
for (const entry of await readdir(APP, { recursive: true, withFileTypes: true })) if (entry.isFile()) names.push(relative(APP, join(entry.parentPath ?? entry.path, entry.name)).split(sep).join("/"));

for (const name of (process.env.BROWSERS ?? "chromium").split(",")) {
  test(`${name}: an agent launches an app from its holospace, reads and edits its window, and gets no more than the app's grant`, { timeout: 240_000 }, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const page = await (await browser.newContext()).newPage();
      const errors = [];
      page.on("pageerror", noting(errors));
      await page.goto(`${site}/agent-apps-test.html`);
      const out = await page.evaluate(async (names) => {
        const { appTools } = await import("./agent-apps.mjs");
        const { folderFiles } = await import("./agent-apps.mjs");
        const host = await import("./electron/host.mjs");
        const { openStore, memoryBacking } = await import("./store.mjs");
        const { openPinnedKernels } = await import("./api.mjs");
        const { createVfs } = await import("./vfs.mjs");
        // The agent's holospace, with the app in a folder of it, as an import would leave it.
        const live = createVfs();
        for (const file of names) {
          const at = `/workspace/apps/editor/${file}`;
          live.fs.mkdir(at.slice(0, at.lastIndexOf("/")), { recursive: true });
          live.fs.writeFile(at, new Uint8Array(await (await fetch(`./test/electron-apps/markdown-editor/${file}`)).arrayBuffer()));
        }
        const store = openStore(memoryBacking(), await openPinnedKernels());
        let word = "ok";
        const apps = appTools({ store, launch: host.launchElectron, storeApp: host.storeApp, filesOf: async (dir) => folderFiles(live.fs, `/workspace/${dir}`), container: document.getElementById("apps"), decided: async () => word });
        const call = async (tool, args) => (await apps.call(tool, args)).result ?? { answer: word };
        const r = {};
        r.missing = await call("app_launch", { dir: "apps/none" });
        r.launched = await call("app_launch", { dir: "apps/editor" });
        const app = r.launched.app;
        // The window opens when the app's main process says so; its editor when its page has run.
        for (let i = 0; i < 200; i += 1) {
          const s = await call("app_snapshot", { app, window: 1 });
          r.last = s;
          if (/textbox "Markdown source"/.test(s.text ?? "")) { r.first = s; break; }
          await new Promise((ok) => setTimeout(ok, 100));
        }
        r.windows = await call("app_windows", {});
        if (!r.first) return { launched: r.launched, last: r.last, windows: r.windows };
        const ref = /- textbox "Markdown source" \[ref=(e\d+)\]/.exec(r.first?.text ?? "")?.[1];
        r.typed = await call("app_type", { app, window: 1, snapshot: r.first.snapshot, ref, text: "# From an agent\n" });
        r.stale = await call("app_click", { app, window: 1, snapshot: r.first.snapshot, ref });
        r.undeclared = await call("app_ipc", { app, window: 1, channel: "file:delete", args: [], invoke: true });
        r.refusals = await call("app_refusals", { app });
        r.unknown = await call("app_snapshot", { app: "a99", window: 1 });
        // Defect: an app tool past the tool word. A refusal there stops the call before the app is asked.
        word = "refused";
        r.word = await apps.call("app_click", { app, window: 1, snapshot: r.typed.snapshot, ref });
        word = "ok";
        r.killed = await call("app_kill", { app });
        r.after = await call("app_windows", {});
        r.relabel = await host.storeApp(store, folderFiles(live.fs, "/workspace/apps/editor"));
        return r;
      }, names);
      t.diagnostic(`${name}: ${JSON.stringify(out.first?.text ?? "").slice(0, 300)}`);
      assert.ok(out.first, `the editor's window was not read: ${JSON.stringify({ launched: out.launched, last: out.last, windows: out.windows }).slice(0, 1500)}`);
      assert.equal(out.missing.error, "app.missing");
      // The app is named by its κ label: the same folder stored again is the same label.
      assert.match(out.launched.label, /^blake3:[0-9a-f]{64}$/);
      assert.equal(out.launched.label, out.relabel);
      assert.equal(out.launched.app, "a1");
      assert.ok(out.first, "the editor's window was read");
      assert.match(out.first.snapshot, /^blake3:[0-9a-f]{64}$/);
      assert.ok(out.windows.windows.some((w) => w.app === "a1" && w.window === 1 && w.label === out.launched.label), JSON.stringify(out.windows));
      assert.match(out.typed.text, /- textbox "Markdown source" \[ref=e\d+\]: "# From an agent"/);
      assert.match(out.typed.text, /- heading "From an agent" \[level=1\]/);
      // Defect: acting on what the agent no longer sees.
      assert.equal(out.stale.error, "snapshot.stale");
      assert.equal(out.stale.current, out.typed.snapshot);
      // Defect: more authority than the app's grant. A channel it does not declare is refused, and the refusal is named.
      assert.equal(out.undeclared.error, "app.refused");
      assert.equal(out.undeclared.refusal, "undeclaredChannel");
      assert.ok(out.refusals.refusals.some((r) => r.refusal === "undeclaredChannel"), JSON.stringify(out.refusals));
      assert.equal(out.unknown.error, "app.unknown");
      assert.deepEqual(out.word, { answer: "refused" });
      assert.equal(out.killed.killed, "a1");
      assert.deepEqual(out.after.windows, []);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  test(`${name}: an agent launches an app by its κ label, pulled from the Prism registry and held to its label`, { timeout: 240_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await (await browser.newContext()).newPage();
      const errors = [];
      page.on("pageerror", noting(errors));
      await page.goto(`${site}/agent-apps-test.html`);
      asked.length = 0;
      const out = await page.evaluate(async ({ editor, spoiled }) => {
        const { appTools } = await import("./agent-apps.mjs");
        const { openByLabel } = await import("./electron/open-app.mjs");
        const host = await import("./electron/host.mjs");
        const { openStore, memoryBacking } = await import("./store.mjs");
        const { openPinnedKernels } = await import("./api.mjs");
        // The agent's store holds nothing: the app comes from the registry, here this page's own origin.
        const store = openStore(memoryBacking(), await openPinnedKernels());
        const apps = appTools({ store, launch: (o) => openByLabel({ ...o, registry: location.origin }), storeApp: host.storeApp, filesOf: async () => null, container: document.getElementById("apps"), decided: async () => "ok" });
        const call = async (tool, args) => (await apps.call(tool, args)).result;
        const r = {};
        r.launched = await call("app_launch", { label: editor });
        for (let i = 0; i < 200; i += 1) {
          const s = await call("app_snapshot", { app: r.launched.app, window: 1 });
          if (/textbox "Markdown source"/.test(s.text ?? "")) { r.seen = true; break; }
          await new Promise((ok) => setTimeout(ok, 100));
        }
        await call("app_kill", { app: r.launched.app });
        r.again = await call("app_launch", { label: editor });
        await call("app_kill", { app: r.again.app });
        r.spoiled = await call("app_launch", { label: spoiled });
        r.absent = await call("app_launch", { label: `blake3:${"1".repeat(64)}` });
        return r;
      }, { editor: editorLabel, spoiled: spoiledLabel });
      assert.equal(out.launched.label, editorLabel, JSON.stringify(out.launched));
      assert.equal(out.launched.pulled, true);
      assert.equal(out.seen, true, "the pulled editor's window was read");
      // Defect: asking the registry again for what the agent already holds.
      assert.equal(out.again.pulled, false);
      // Defects: bytes that are not the blob the manifest names; a label the registry does not have.
      assert.ok(out.spoiled.error, JSON.stringify(out.spoiled));
      assert.match(`${out.spoiled.error} ${out.spoiled.message}`, /mismatch/i);
      assert.ok(out.absent.error, JSON.stringify(out.absent));
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  test(`${name}: agent.html lists the app tools over MCP, frames an app's window under its policy, and refuses a label it does not hold`, { timeout: 240_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await (await browser.newContext()).newPage();
      await page.goto(`${site}/agent.html`);
      await page.waitForFunction(() => globalThis.hologram?.ready !== undefined, null, { timeout: 60_000 });
      await page.evaluate(() => hologram.ready);
      const mcp = (method, params) => page.evaluate(({ method, params }) => hologram.mcp({ jsonrpc: "2.0", id: 1, method, params }), { method, params });
      await mcp("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "apps" } });
      const tools = (await mcp("tools/list", {})).result.tools.map((t) => t.name);
      for (const tool of ["app_launch", "app_windows", "app_snapshot", "app_click", "app_type", "app_ipc", "app_refusals", "app_kill"]) assert.ok(tools.includes(tool), tool);
      // Defects: a label the agent's store does not hold, and one that is not a label.
      const missing = JSON.parse((await mcp("tools/call", { name: "app_launch", arguments: { label: `blake3:${"0".repeat(64)}` } })).result.content[0].text);
      assert.ok(missing.error, JSON.stringify(missing));
      const bad = JSON.parse((await mcp("tools/call", { name: "app_launch", arguments: { label: "nope" } })).result.content[0].text);
      assert.equal(bad.error, "app.label");
      // agent.html's policy lets a same-site frame load, as an app's window is one; another site's is not.
      const framed = await page.evaluate(() => new Promise((done) => {
        const f = document.createElement("iframe");
        f.src = "./electron/window.html";
        f.onload = () => { try { done(f.contentWindow.location.pathname === "/electron/window.html"); } catch { done(false); } };
        document.getElementById("apps").append(f);
        setTimeout(() => done("timeout"), 10_000);
      }));
      assert.equal(framed, true);
    } finally { await browser.close(); }
  });
}
