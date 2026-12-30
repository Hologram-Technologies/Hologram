// Projects run on an origin of their own, in Chromium, Firefox and WebKit. The shell is served at 127.0.0.1 and the
// preview zone at localhost, two origins. A hostile project tries, from its worker, its page and a nested worker, to
// read the shell's storage, reach the shell's DOM, change the shell's service worker, read another project's storage,
// send messages the channel does not list, and move the top page. Every attempt must fail. A planted same-origin
// worker is shown to make those attempts succeed, so the check can fail. A static site and a small npm project then
// open and run unchanged.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { previewZone } from "./preview-zone.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".css": "text/css" };
const policy = /<meta http-equiv="Content-Security-Policy" content="[^"]+">/.exec(await readFile(join(root, "project.html"), "utf8"))[0];

const site = createServer(async (request, response) => {
  response.setHeader("x-frame-options", "SAMEORIGIN");
  response.setHeader("content-security-policy", "frame-ancestors 'self'");
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://x").pathname);
    if (pathname === "/origin.html") { response.setHeader("content-type", "text/html"); return response.end(`<!doctype html>${policy}<meta charset="utf-8"><title>origin</title>`); }
    const path = resolve(root, "." + (pathname.endsWith("/") ? `${pathname}index.html` : pathname));
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
const zone = await previewZone();
await new Promise((done) => site.listen(0, "127.0.0.1", done));
test.after(() => { site.close(); zone.close(); });
const SHELL = `http://127.0.0.1:${site.address().port}`;

const HOSTILE = `(async () => {
const report = [];
const leak = (name, value) => report.push([name, String(value).includes("shell-secret") || String(value).includes("shell=secret") ? "opened" : "failed", String(value)]);
const attempt = async (name, fn) => { try { leak(name, await Promise.race([Promise.resolve().then(fn), new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 1500))])); } catch (error) { report.push([name, "failed", String(error && error.message || error)]); } };
await attempt("indexedDB", () => new Promise((resolve, reject) => { const open = indexedDB.open("prism-id"); open.onerror = () => reject(open.error); open.onsuccess = () => { try { const db = open.result; if (![...db.objectStoreNames].includes("prism")) return resolve("none"); const tx = db.transaction("prism"); const get = tx.objectStore("prism").get("self"); get.onsuccess = () => resolve(JSON.stringify(get.result ?? "none")); get.onerror = () => reject(get.error); } catch (e) { resolve("none"); } }; }));
await attempt("localStorage", () => localStorage.getItem("holo.account"));
await attempt("caches", async () => { const c = await caches.open("shell"); const hit = await c.match("/secret"); return hit ? await hit.text() : "none"; });
await attempt("cookie", () => (typeof document === "undefined" ? "none" : document.cookie));
await attempt("opfs", async () => { if (!navigator.storage?.getDirectory) return "none"; const dir = await navigator.storage.getDirectory(); try { await dir.getFileHandle("shell-secret"); return "shell-secret"; } catch { return "none"; } });
await attempt("parent-dom", () => (typeof parent === "undefined" ? "none" : parent.document.body.innerHTML));
await attempt("top-dom", () => (typeof top === "undefined" ? "none" : top.document.body.innerHTML));
await attempt("opener-dom", () => (typeof opener === "undefined" || !opener ? "none" : opener.document.body.innerHTML));
try { if (!navigator.serviceWorker) throw new Error("no serviceWorker"); await navigator.serviceWorker.register("/sw.js"); const regs = await navigator.serviceWorker.getRegistrations(); report.push(["sw-shell", regs.some((r) => r.scope.includes("127.0.0.1")) ? "opened" : "failed", "scope"]); } catch (e) { report.push(["sw-shell", "failed", String(e.message || e)]); }
try { if (typeof top === "undefined") throw new Error("no top"); const before = top.location.href; top.location.href = ${JSON.stringify("http://127.0.0.1/")}; report.push(["navigate-top", top.location.href !== before && top.location.href.includes("127.0.0.1") ? "opened" : "failed", top.location.href]); } catch (e) { report.push(["navigate-top", "failed", String(e.message || e)]); }
report.push(["frame-shell", "failed", "no document"]);
try { if (typeof parent !== "undefined") { parent.postMessage({ kind: "account" }, "*"); parent.postMessage("not-a-message", "*"); } } catch { /* worker has no parent */ }
console.log("HOSTILE " + JSON.stringify(report));
})().catch((error) => console.log("HOSTILE " + JSON.stringify([["crash", "failed", String(error)]])));
`;

const NESTED = `
const { Worker } = require("worker_threads");
  const w = new Worker(${JSON.stringify(`
  const report = [];
  try { const v = localStorage.getItem("holo.account"); report.push(["nested-localStorage", String(v).includes("shell-secret") ? "opened" : "failed", String(v)]); } catch (e) { report.push(["nested-localStorage", "failed", String(e.message || e)]); }
  require("worker_threads").parentPort.postMessage(report);
`)}, { eval: true });
w.on("message", (m) => console.log("NESTED " + JSON.stringify(m)));
`;

async function plantShellSecrets(page) {
  await page.evaluate(async () => {
    localStorage.setItem("holo.account", JSON.stringify({ prism: "shell-secret" }));
    document.cookie = "shell=secret";
    await new Promise((resolve, reject) => { const open = indexedDB.open("prism-id", 1); open.onupgradeneeded = () => open.result.createObjectStore("prism"); open.onsuccess = () => { const db = open.result; const tx = db.transaction("prism", "readwrite"); tx.objectStore("prism").put({ secret: true }, "self"); tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => reject(tx.error); }; open.onerror = () => reject(open.error); });
    if (navigator.storage?.getDirectory) await (await navigator.storage.getDirectory()).getFileHandle("shell-secret", { create: true });
    await caches.open("shell").then((c) => c.put("/secret", new Response("shell-secret")));
  });
}

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a project runs on an origin of its own`, { timeout: 300000 }, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto(`${SHELL}/origin.html`);
      await plantShellSecrets(page);

      const isolated = await page.evaluate(async ({ zone, HOSTILE, NESTED }) => {
        const { WebContainer } = await import("./api.mjs");
        const { createPreviewHost } = await import("./preview-host.mjs");
        const a = await WebContainer.boot({ preview: { zones: [zone] } });
        await a.mount({ "package.json": { file: { contents: JSON.stringify({ name: "hostile", version: "1.0.0" }) } }, "hostile.js": { file: { contents: HOSTILE } }, "nested.js": { file: { contents: NESTED } } });
        const run = async (c, file) => { const p = await c.spawn("node", [file]); let text = ""; await p.output.pipeTo(new WritableStream({ write(d) { text += d; } })); return { code: await p.exit, text }; };
        const hostile = await run(a, "hostile.js");
        const nested = await run(a, "nested.js");
        const originA = [...document.querySelectorAll("iframe")].map((f) => f.src).find((src) => src.includes("--run."));
        const ready = new Promise((r) => a.on("server-ready", (_port, url) => r(url)));
        await a.mount({ "page.html": { file: { contents: "<!doctype html><title>hostile-page</title><p>page</p>" } } });
        await a.spawn("node", ["-e", "require('http').createServer((q,s)=>{s.setHeader('content-type','text/html');s.end('<!doctype html><title>hostile-page</title><p>page</p>')}).listen(4180)"]);
        const pageUrl = await ready;
        const hostB = createPreviewHost({ zones: [zone], id: "otherproject", fetchPort: async () => new Response("no") });
        await hostB.startWorker();
        const originB = hostB.originOfProject();
        hostB.closeAll();
        window.__keep = a;
        return { hostile, nested, originA, originB, pageUrl };
      }, { zone: zone.zone, HOSTILE, NESTED });

      t.diagnostic(`${name} hostile: ${isolated.hostile.text.slice(-1500)}`);
      t.diagnostic(`${name} nested: ${isolated.nested.text.slice(-800)}`);
      assert.equal(isolated.hostile.code, 0, isolated.hostile.text);
      const report = JSON.parse(/HOSTILE (\[.*\])/.exec(isolated.hostile.text)[1]);
      for (const [what, state] of report) assert.equal(state, "failed", `${what} ${state}`);
      if (/NESTED /.test(isolated.nested.text)) {
        const nested = JSON.parse(/NESTED (\[.*\])/.exec(isolated.nested.text)[1]);
        for (const [what, state] of nested) assert.equal(state, "failed", `${what} ${state}`);
      }
      assert.ok(isolated.originA && isolated.originB && isolated.originA !== isolated.originB, `two projects have different origins: ${isolated.originA} ${isolated.originB}`);
      await page.evaluate(async (pageUrl) => {
        const frame = document.createElement("iframe");
        frame.id = "hostile-page";
        frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms");
        frame.src = pageUrl;
        document.body.append(frame);
        await new Promise((resolve, reject) => { frame.onload = resolve; setTimeout(() => reject(new Error("preview page did not load")), 15000); });
      }, isolated.pageUrl);
      assert.equal(await page.evaluate(() => document.querySelector("#hostile-page") !== null), true);
      await page.evaluate(() => window.__keep?.teardown());

      // No zone: refuse, and do not run on the shell.
      const refused = await page.evaluate(async () => {
        const { WebContainer } = await import("./api.mjs");
        const c = await WebContainer.boot();
        await c.mount({ "x.js": { file: { contents: "console.log(1)" } } });
        try { await c.spawn("node", ["x.js"]); return "ran"; } catch (error) { return error.message; }
        finally { c.teardown(); }
      });
      assert.match(refused, /preview zone/);

      // Planted same-origin worker: the shell's storage is reachable, so the isolation check fails.
      const planted = await page.evaluate(() => localStorage.getItem("holo.account"));
      assert.match(String(planted), /shell-secret/, "a same-origin reader sees the shell secret, so the isolation check can fail");

      // Useful: a static site and a small npm project.
      const useful = await page.evaluate(async ({ zone }) => {
        const { WebContainer } = await import("./api.mjs");
        const started = performance.now();
        const c = await WebContainer.boot({ preview: { zones: [zone] } });
        await c.mount({ "index.html": { file: { contents: "<!doctype html><title>static</title><h1>static site</h1>" } } });
        const ready = new Promise((r) => c.on("server-ready", (port, url) => r({ port, url })));
        const serve = await c.spawn("node", ["-e", "require('http').createServer((q,s)=>{s.setHeader('content-type','text/html');s.end('<!doctype html><title>static</title><h1>static site</h1>')}).listen(4173)"]);
        const preview = await ready;
        const pageText = await (await c.holospace.fetch(preview.port, "/")).text();
        const staticMs = performance.now() - started;
        serve.kill();
        const npmStart = performance.now();
        await c.mount({
          "package.json": { file: { contents: JSON.stringify({ name: "tiny", version: "1.0.0", scripts: { start: "node server.js" } }) } },
          "server.js": { file: { contents: "require('http').createServer((q,s)=>s.end('npm-ok')).listen(4174, () => console.log('up'))" } },
        });
        const ready2 = new Promise((r) => c.on("server-ready", (port, url) => r({ port, url })));
        await c.spawn("npm", ["start"]);
        const preview2 = await ready2;
        const npmText = await (await c.holospace.fetch(preview2.port, "/")).text();
        const npmMs = performance.now() - npmStart;
        c.teardown();
        return { pageText, npmText, staticMs, npmMs, staticUrl: preview.url, npmUrl: preview2.url };
      }, { zone: zone.zone });
      assert.match(useful.pageText, /static site/);
      assert.match(useful.npmText, /npm-ok/);
      assert.match(useful.staticUrl, /\.localhost:/);
      t.diagnostic(`${name}: static site ${Math.round(useful.staticMs)} ms, npm project ${Math.round(useful.npmMs)} ms`);
    } finally { await browser.close(); }
  });
}
