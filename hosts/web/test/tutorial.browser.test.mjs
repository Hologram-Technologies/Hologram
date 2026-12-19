// The webcontainers.io tutorial, unchanged, in Chromium, Firefox and WebKit (INSTALL_WITNESS=1: it installs express
// and nodemon, "latest", from the registry), under the Content Security Policy of project.html, the page that runs a
// project: the tutorial's files, `npm install`, `npm run start` (nodemon watching index.js), the server reached from the
// page once server-ready has fired, then an edit to index.js, which nodemon sees and restarts the server for.
// test/tutorial.test.mjs runs the same steps in Node.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";

const witness = Boolean(process.env.INSTALL_WITNESS);
const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = witness ? await import(pathToFileURL(moduleAt).href) : null;
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const policy = /<meta http-equiv="Content-Security-Policy" content="[^"]+">/.exec(await readFile(join(root, "project.html"), "utf8"))[0];
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/tutorial.html") { response.setHeader("content-type", types[".html"]); return response.end(`<!doctype html>${policy}<meta charset="utf-8"><title>tutorial</title>`); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
if (witness) await new Promise((done) => server.listen(0, "127.0.0.1", done));
test.after(() => { if (witness) server.close(); });

// The tutorial's files.js, as written there.
const files = {
  "index.js": { file: { contents: `import express from 'express';\nconst app = express();\nconst port = 3111;\n\napp.get('/', (req, res) => {\n  res.send('Welcome to a WebContainers app! 🥳');\n});\n\napp.listen(port, () => {\n  console.log(\`App is live at http://localhost:\${port}\`);\n});` } },
  "package.json": { file: { contents: `{\n  "name": "example-app",\n  "type": "module",\n  "dependencies": {\n    "express": "latest",\n    "nodemon": "latest"\n  },\n  "scripts": {\n    "start": "nodemon --watch './' index.js"\n  }\n}` } },
};

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: the webcontainers.io tutorial: install, start with nodemon, serve, edit, restart`, { skip: !witness && "set INSTALL_WITNESS=1 to install express and nodemon from the registry", timeout: 300000 }, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      await page.goto(`http://127.0.0.1:${server.address().port}/tutorial.html`);
      const out = await page.evaluate(async (files) => {
        const { WebContainer } = await import("./api.mjs");
        const c = await WebContainer.boot();
        try {
          await c.mount(files);
          let t0 = performance.now();
          const install = await c.spawn("npm", ["install"]);
          let installed = ""; await install.output.pipeTo(new WritableStream({ write(d) { installed += d; } }));
          const installCode = await install.exit;
          if (installCode !== 0) return { installCode, installed };
          const installMs = performance.now() - t0;
          const ready = new Promise((r) => c.on("server-ready", (port, url) => r({ port, url })));
          t0 = performance.now();
          const start = await c.spawn("npm", ["run", "start"]);
          let log = "";
          start.output.pipeTo(new WritableStream({ write(d) { log += d; } })).catch(() => {});
          const server = await Promise.race([ready, start.exit.then((code) => ({ ended: code }))]);
          if (server.ended !== undefined) return { installCode, ended: server.ended, log };
          const readyMs = performance.now() - t0;
          const first = await (await c.holospace.fetch(3111, "/")).text();
          t0 = performance.now();
          await c.fs.writeFile("index.js", (await c.fs.readFile("index.js", "utf-8")).replace("Welcome to a WebContainers app!", "Edited, and restarted by nodemon:"));
          let text = "";
          for (let i = 0; i < 300 && !text.startsWith("Edited"); i += 1) { await new Promise((r) => setTimeout(r, 100)); try { text = await (await c.holospace.fetch(3111, "/")).text(); } catch { /* restarting */ } }
          const restartMs = performance.now() - t0;
          start.kill();
          return { installCode, port: server.port, first, text, log, installMs, readyMs, restartMs };
        } finally { c.teardown(); }
      }, files);
      assert.equal(out.installCode, 0, out.installed);
      assert.equal(out.ended, undefined, `npm run start ended with ${out.ended}:\n${out.log}`);
      assert.equal(out.port, 3111);
      assert.equal(out.first, "Welcome to a WebContainers app! 🥳");
      assert.equal(out.text, "Edited, and restarted by nodemon: 🥳", out.log);
      assert.match(out.log, /\[nodemon\] restarting due to changes/);
      assert.deepEqual(errors, []);
      t.diagnostic(`${name}: npm install ${Math.round(out.installMs)} ms; npm run start to server-ready ${Math.round(out.readyMs)} ms; edit to the restarted server answering ${Math.round(out.restartMs)} ms`);
    } finally { await browser.close(); }
  });
}
