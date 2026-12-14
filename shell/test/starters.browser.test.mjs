// The starter suite in Chromium, Firefox and WebKit (STARTERS_WITNESS=1: it installs each framework from the registry;
// STARTER=<name,...> runs only those; BROWSERS=<engine,...> only those engines), under the Content Security Policy of
// project.html, the page that runs a project: each starter of test/starters.mjs through @holospace/api in the tab,
// installed, started, and its page held to what the framework must serve. test/starters.test.mjs runs the same in Node.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { STARTERS, treeOf } from "./starters.mjs";

const witness = Boolean(process.env.STARTERS_WITNESS);
const only = process.env.STARTER ? new Set(process.env.STARTER.split(",")) : null;
const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = witness ? await import(pathToFileURL(moduleAt).href) : null;
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const policy = /<meta http-equiv="Content-Security-Policy" content="[^"]+">/.exec(await readFile(join(root, "project.html"), "utf8"))[0];
// STARTERS_ISOLATED=1: every response cross-origin isolates the page (COOP and COEP), as gethologram.ai's project page.
const isolated = Boolean(process.env.STARTERS_ISOLATED);
const server = createServer(async (request, response) => {
  if (isolated) { response.setHeader("cross-origin-opener-policy", "same-origin"); response.setHeader("cross-origin-embedder-policy", "require-corp"); }
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/starter.html") { response.setHeader("content-type", types[".html"]); return response.end(`<!doctype html>${policy}<meta charset="utf-8"><title>starter</title>`); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
if (witness) await new Promise((done) => server.listen(0, "127.0.0.1", done));
test.after(() => { if (witness) server.close(); });

// What runs in the page: install, start, wait for server-ready, fetch each path. Patterns go as source and flags.
async function runStarter({ tree, run, paths }) {
  const { WebContainer } = await import("./api.mjs");
  const c = await WebContainer.boot();
  const collect = (p) => { let text = ""; const done = p.output.pipeTo(new WritableStream({ write(d) { text += d; } })).catch(() => {}); return { text: () => text, done }; };
  let dev = null;
  try {
    await c.mount(tree);
    let t0 = performance.now();
    const install = await c.spawn("npm", ["install"]);
    const installOut = collect(install);
    const installCode = await install.exit; await installOut.done;
    if (installCode !== 0) return { failed: `npm install ended with ${installCode}:\n${installOut.text().slice(-3000)}` };
    const installMs = performance.now() - t0;
    const ready = new Promise((r) => c.on("server-ready", (port) => r({ port })));
    // A server may open its port and close it again before it listens for good (Angular's dev server checks the port
    // is free so, and server-ready comes from that first open): refused, the page is asked for again when it reopens.
    const opened = [];
    c.on("port", (port, type) => { if (type === "open") opened.splice(0).forEach((r) => r(port)); });
    const reopened = (ms) => new Promise((r) => { opened.push(r); setTimeout(() => r(null), ms); });
    t0 = performance.now();
    dev = await c.spawn(run[0], run.slice(1));
    const devOut = collect(dev);
    const server = await Promise.race([ready, new Promise((r) => setTimeout(() => r({ timeout: true }), 240000)), dev.exit.then((code) => ({ ended: code }))]);
    if (server.timeout) return { failed: `no server-ready in 240 s:\n${devOut.text().slice(-3000)}` };
    if (server.ended !== undefined) return { failed: `${run.join(" ")} ended with ${server.ended}:\n${devOut.text().slice(-3000)}` };
    const readyMs = performance.now() - t0;
    const fetched = [];
    for (const [path, source, flags] of paths) {
      t0 = performance.now();
      // As a browser asks for a page it navigates to: some servers (Qwik's) render only for an HTML request.
      const ask = () => c.holospace.fetch(server.port, path, { headers: { accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" } });
      let response;
      try { response = await ask(); } catch (error) {
        if (!/ECONNREFUSED/.test(error.message)) throw error;
        const next = reopened(240000);
        // It may have reopened already, between the refusal and now.
        try { response = await ask(); } catch (again) { if (!/ECONNREFUSED/.test(again.message) || (await next) === null) throw again; response = await ask(); }
      }
      const body = await response.text();
      fetched.push({ path, status: response.status, matched: new RegExp(source, flags).test(body), head: body.slice(0, 1500), ms: performance.now() - t0 });
    }
    return { installMs, readyMs, fetched, log: devOut.text().slice(-1500) };
  } finally { dev?.kill(); c.teardown(); }
}

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  for (const starter of STARTERS) {
    if (only && !only.has(starter.name)) continue;
    test(`${name}: ${starter.name} installs, starts, and serves its page`, { skip: !witness && "set STARTERS_WITNESS=1 to install from the registry", timeout: 600000 }, async (t) => {
      const browser = await playwright[name].launch();
      try {
        const page = await browser.newPage();
        const errors = [];
        page.on("pageerror", (error) => errors.push(String(error)));
        await page.goto(`http://127.0.0.1:${server.address().port}/starter.html`);
        const paths = [[starter.path, starter.expect], ...(starter.then ?? [])].map(([p, re]) => [p, re.source, re.flags]);
        if (isolated) assert.equal(await page.evaluate(() => globalThis.crossOriginIsolated), true, "the page is cross-origin isolated");
        const out = await page.evaluate(runStarter, { tree: treeOf(starter.files), run: starter.run, paths });
        assert.equal(out.failed, undefined, out.failed);
        for (const f of out.fetched) {
          assert.equal(f.status, 200, `${f.path}: ${f.head}\n${out.log}`);
          assert.ok(f.matched, `${f.path} does not match: ${f.head}`);
        }
        assert.deepEqual(errors, []);
        t.diagnostic(`${name} ${starter.name}: npm install ${Math.round(out.installMs)} ms; to server-ready ${Math.round(out.readyMs)} ms; ${out.fetched.map((f) => `${f.path} ${Math.round(f.ms)} ms`).join(", ")}`);
      } finally { await browser.close(); }
    });
  }
}
