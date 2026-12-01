// Phase 1's gate (docs/WEBCONTAINERS-PARITY.md): the webcontainers.io quickstart's `mount`, `fs` and `spawn` steps,
// through @holospace/api, in Chromium, Firefox and WebKit, under the shell page's own Content Security Policy (no 'wasm-unsafe-eval') and with
// no cross-origin isolation headers. The quickstart's `npm install` is a WASI program here (Node arrives in Phase 2),
// spawned exactly as the quickstart spawns: output piped to a WritableStream, `exit` awaited. Beside it: a snapshot
// @webcontainer/snapshot wrote, mounted from fetch; and a tree kept by `persist` found again after a reload.
// Playwright is taken from the global install (PLAYWRIGHT_MODULE overrides where). Run `node bundle.mjs` first.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
// index.html's policy, the strictest the site has: no 'wasm-unsafe-eval' on the page, workers only from the site, trusted
// types required. The API opens its kernels in a worker (kernel-worker.mjs), so the page compiles no WebAssembly.
const policy = /<meta http-equiv="Content-Security-Policy" content="[^"]+">/.exec(await readFile(join(root, "index.html"), "utf8"))[0];
const headers = [];
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/quickstart.html") { response.setHeader("content-type", types[".html"]); return response.end(`<!doctype html>${policy}<meta charset="utf-8"><title>Quickstart</title>`); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
  headers.push(Object.keys(response.getHeaders()));
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/quickstart.html`;
test.after(() => server.close());

// The quickstart's steps, as a page writes them, with `npm install` a WASI command.
const quickstart = async () => {
  const { WebContainer } = await import("./api.mjs");
  const files = {
    "index.js": { file: { contents: "import express from 'express';\nconst app = express();\n" } },
    "package.json": { file: { contents: JSON.stringify({ name: "example-app", type: "module", dependencies: { express: "latest" } }) } },
  };
  const started = performance.now();
  const webcontainerInstance = await WebContainer.boot();
  const boot = performance.now() - started;
  webcontainerInstance.holospace.commands.add("probe", new Uint8Array(await (await fetch("./fixtures/wasi/probe.wasm")).arrayBuffer()));
  await webcontainerInstance.mount(files);
  const packageJSON = await webcontainerInstance.fs.readFile("package.json", "utf-8");
  // "Run npm install": spawn, pipe the output, wait for the exit.
  let installed = "";
  const runStarted = performance.now();
  const installProcess = await webcontainerInstance.spawn("probe", ["cat", "package.json"]);
  installProcess.output.pipeTo(new WritableStream({ write(data) { installed += data; } }));
  const installCode = await installProcess.exit;
  const spawnToExit = performance.now() - runStarted;
  // "Edit a file": the textarea's input written, then read back by a program.
  await webcontainerInstance.fs.writeFile("/index.js", "console.log('edited');\n");
  const cat = await webcontainerInstance.spawn("probe", ["cat", "index.js"]);
  let edited = "";
  await cat.output.pipeTo(new WritableStream({ write(data) { edited += data; } }));
  // A program writes; the API reads what it wrote and a watcher heard it.
  const heard = [];
  const watcher = webcontainerInstance.fs.watch(".", { recursive: true }, (event, name) => heard.push(`${event} ${name}`));
  const write = await webcontainerInstance.spawn("probe", ["write", "/out/made.txt", "written by a program"]);
  const writeCode = await write.exit;
  const made = await webcontainerInstance.fs.readFile("out/made.txt", "utf-8");
  await new Promise((done) => setTimeout(done, 0));
  watcher.close();
  // node and npm run in the tab (Phase 2).
  const node = await webcontainerInstance.spawn("node", ["-e", "console.log(require('path').posix.join('in', 'tab'))"]);
  let nodeOut = "";
  await node.output.pipeTo(new WritableStream({ write(data) { nodeOut += data; } }));
  const nodeCode = await node.exit;
  const npm = await webcontainerInstance.spawn("npm", ["-v"]);
  let npmOut = "";
  await npm.output.pipeTo(new WritableStream({ write(data) { npmOut += data; } }));
  const npmCode = [await npm.exit, npmOut.trim()];
  // A snapshot @webcontainer/snapshot wrote, mounted as WebContainers' docs show it.
  await webcontainerInstance.fs.mkdir("snap");
  await webcontainerInstance.mount(await (await fetch("./fixtures/webcontainer-snapshot/tree.bin")).arrayBuffer(), { mountPoint: "snap" });
  const snapped = await webcontainerInstance.fs.readFile("snap/many/f20.txt", "utf-8");
  const exported = await webcontainerInstance.export(".", { format: "zip" });
  webcontainerInstance.teardown();
  return { boot, spawnToExit, packageJSON, installed, installCode, edited, writeCode, made, heard, nodeCode, nodeOut, npmCode, snapped, zip: exported.length, isolated: globalThis.crossOriginIsolated };
};

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: the WebContainers quickstart's mount, fs and spawn steps run on @holospace/api`, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const context = await browser.newContext();
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      await page.goto(url);
      const run = await page.evaluate(quickstart);
      t.diagnostic(`${name}: boot ${run.boot.toFixed(1)} ms; first spawn to exit ${Math.round(run.spawnToExit)} ms (kernels and jco opened on the way); zip ${run.zip} bytes`);
      assert.equal(run.isolated, false, "no cross-origin isolation was needed");
      assert.equal(JSON.parse(run.packageJSON).name, "example-app");
      assert.equal(run.installCode, 0);
      assert.equal(run.installed, run.packageJSON, "the spawned program's output, piped as the quickstart pipes it");
      assert.equal(run.edited, "console.log('edited');\n", "a file the API wrote, read by a program");
      assert.equal(run.writeCode, 0);
      assert.equal(run.made, "written by a program", "a file a program wrote, read by the API");
      assert.ok(run.heard.includes("rename out/made.txt"), `the watcher heard the program's write: ${JSON.stringify(run.heard)}`);
      assert.equal(run.nodeCode, 0, run.nodeOut);
      assert.equal(run.nodeOut, "in/tab\r\n", "node ran in the tab");
      assert.equal(run.npmCode[0], 0, "npm runs in the tab");
      assert.match(run.npmCode[1], /^\d+\.\d+\.\d+$/, "npm -v prints its version");
      assert.equal(run.snapped, "file 20");
      assert.ok(headers.every((names) => !names.includes("cross-origin-opener-policy") && !names.includes("cross-origin-embedder-policy")));

      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}

// Not part of the gate: a tree kept by `persist` is there again after a reload, from the browser's own durable store.
// Open in WebKit as Playwright builds it: it has no OPFS on a page, and what a page puts in its Cache API is gone after
// a reload, on Windows (seen 2026-11-30 with a bare cache.put, no Holospace code in the way) and on Linux (CI,
// 2026-12-01), with or without a service worker (2026-12-01), though the store calls that backing durable. The shell's
// own durability test, whose store is also the Cache API, survives a reload in Linux WebKit; why the API's does not is
// not established. Safari's own storage is not tested here.
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  const todo = name === "webkit" ? "Playwright's WebKit keeps no Cache API entry a page wrote across a reload (Windows, and Linux in CI; a service worker does not change it)" : false;
  test(`${name}: a tree kept by persist is there again after a reload`, { todo }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await (await browser.newContext()).newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      await page.goto(url);
      const kept = await page.evaluate(async () => {
        const { WebContainer } = await import("./api.mjs");
        const c = await WebContainer.boot({ persist: { name: "quickstart" } });
        await c.mount({ "kept.txt": { file: { contents: "survives a reload" } } });
        const label = await c.holospace.persist.flush();
        c.teardown();
        return label;
      });
      await page.reload();
      const back = await page.evaluate(async () => {
        const { WebContainer } = await import("./api.mjs");
        const c = await WebContainer.boot({ persist: { name: "quickstart" } });
        const text = await c.fs.readFile("kept.txt", "utf-8").catch((error) => `refused: ${error.code ?? error.message}`);
        const label = c.holospace.persist.label();
        c.teardown();
        return { text, label };
      });
      assert.equal(back.text, "survives a reload");
      assert.equal(back.label, kept);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
