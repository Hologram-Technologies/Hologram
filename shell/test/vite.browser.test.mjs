// Vite in the tab, in Chromium, Firefox and WebKit (VITE_WITNESS=1: it installs Vite 7 from the registry): `npm install`
// (esbuild and Rollup as their WebAssembly builds, install.mjs's SUBSTITUTES), `npm run dev` in the in-tab runtime, the
// page drawn at its preview origin (a zone on this machine, preview/serve.mjs), TypeScript compiled by esbuild-wasm as
// a child process over a binary stdio protocol, then an edit to main.ts: Vite's watcher sees it, its HMR socket
// (tunnelled from the preview to the server in the tab) carries the update, and the page changes in place, not reloaded.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { servePreview } from "../preview/serve.mjs";

const witness = Boolean(process.env.VITE_WITNESS);
const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = witness ? await import(pathToFileURL(moduleAt).href) : null;
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const app = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://x").pathname;
    if (pathname === "/app.html") { response.setHeader("content-type", "text/html"); return response.end(`<!doctype html><meta charset="utf-8"><title>app</title>`); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
const host = witness ? await servePreview({ port: 0 }) : null;
if (witness) await new Promise((r) => app.listen(0, "127.0.0.1", r));
test.after(() => { if (witness) { app.close(); host.server.close(); } });

const PROJECT = {
  "package.json": JSON.stringify({ name: "hmr", version: "1.0.0", type: "module", scripts: { dev: "vite --port 5173 --strictPort" }, devDependencies: { vite: "7.3.8" } }),
  "index.html": `<!doctype html><html><head><title>vite in the tab</title></head><body><div id="app">not yet</div><script type="module" src="/main.ts"></script></body></html>`,
  "main.ts": `const count: number = 1;\ndocument.querySelector("#app")!.textContent = "count: " + count;\nif (import.meta.hot) import.meta.hot.accept();\n`,
};

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: Vite installs, starts and hot-reloads in the tab`, { skip: !witness && "set VITE_WITNESS=1 to install Vite from the registry", timeout: 300000 }, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      await page.goto(`http://127.0.0.1:${app.address().port}/app.html`);
      const out = await page.evaluate(async ({ zone, PROJECT }) => {
        const { WebContainer } = await import("./api.mjs");
        const c = await WebContainer.boot({ preview: { zones: [zone] } });
        window.container = c;
        await c.mount(Object.fromEntries(Object.entries(PROJECT).map(([path, contents]) => [path, { file: { contents } }])));
        const run = async (command, args) => { const p = await c.spawn(command, args); let text = ""; await p.output.pipeTo(new WritableStream({ write(d) { text += d; } })); return [await p.exit, text]; };
        let t0 = performance.now();
        const installed = await run("npm", ["install"]);
        const installMs = performance.now() - t0;
        const ready = new Promise((r) => c.on("server-ready", (_port, url) => r(url)));
        t0 = performance.now();
        const dev = await c.spawn("npm", ["run", "dev"]);
        let devOut = "";
        dev.output.pipeTo(new WritableStream({ write(d) { devOut += d; } })).catch(() => {});
        window.devOut = () => devOut;
        const url = await Promise.race([ready, dev.exit.then((code) => { throw new Error(`npm run dev ended with ${code}: ${devOut}`); })]);
        const readyMs = performance.now() - t0;
        const frame = document.createElement("iframe");
        frame.style.width = "600px"; frame.style.height = "300px";
        document.body.append(frame);
        t0 = performance.now();
        frame.src = url;
        await new Promise((r) => frame.addEventListener("load", r, { once: true }));
        return { installed, installMs, readyMs, url, loadMs: performance.now() - t0 };
      }, { zone: host.zone, PROJECT });
      assert.equal(out.installed[0], 0, out.installed[1]);
      const preview = page.frames().find((f) => f.url() === out.url);
      assert.ok(preview, "the preview frame");
      const firstPaint = Date.now();
      await preview.waitForFunction(() => document.querySelector("#app")?.textContent === "count: 1", null, { timeout: 120000 });
      const shown = Date.now() - firstPaint;
      await preview.evaluate(() => { window.__notReloaded = true; });
      const edited = Date.now();
      await page.evaluate(() => window.container.fs.writeFile("main.ts", `const count: number = 2;\ndocument.querySelector("#app")!.textContent = "count: " + count;\nif (import.meta.hot) import.meta.hot.accept();\n`));
      await preview.waitForFunction(() => document.querySelector("#app")?.textContent === "count: 2", null, { timeout: 60000 });
      const hmrMs = Date.now() - edited;
      assert.equal(await preview.evaluate(() => window.__notReloaded === true), true, "updated in place: the page was not reloaded");
      t.diagnostic(`${name}: npm install ${Math.round(out.installMs)} ms; npm run dev to server-ready ${Math.round(out.readyMs)} ms; page with TS compiled ${Math.round(out.loadMs + shown)} ms; edit to updated page ${hmrMs} ms`);
      assert.deepEqual(errors, []);
      await page.evaluate(() => window.container.teardown());
    } finally { await browser.close(); }
  });
}
