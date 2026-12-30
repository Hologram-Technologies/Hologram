// Previews in Chromium, Firefox and WebKit (preview-host.mjs, preview/): a server in the tab is shown at an origin of
// its own on a preview zone, a real host (preview/serve.mjs) serving the pinned preview site at every <name>.localhost
// of this machine, each its own origin in all three. The page's requests, its subresources, a POST, a stream that
// arrives as it is written, the preview script's error report (preview-message) and reloadPreview, all through the
// zone's service worker and the tab; a zone that serves other bytes is passed over for the next; and once the server
// ends, its origin says no tab serves it.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { servePreview } from "../preview/serve.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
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
// A zone whose host serves other bytes than the pinned ones: it must be passed over.
const tampered = createServer((_request, response) => { response.setHeader("access-control-allow-origin", "*"); response.setHeader("content-type", "text/javascript"); response.end("/* not the pinned file */"); });
const host = await servePreview({ port: 0 });
await Promise.all([new Promise((r) => app.listen(0, "127.0.0.1", r)), new Promise((r) => tampered.listen(0, "127.0.0.1", r))]);
test.after(() => { app.close(); tampered.close(); host.server.close(); });
const zones = [`localhost:${tampered.address().port}`, host.zone];

const SERVER = `
const http = require("http");
http.createServer((req, res) => {
  if (req.url === "/") { res.setHeader("content-type", "text/html"); return res.end('<!doctype html><html><head><title>served</title><link rel="stylesheet" href="/style.css"></head><body><h1>from the tab</h1><script src="/app.js"></script></body></html>'); }
  if (req.url === "/style.css") { res.setHeader("content-type", "text/css"); return res.end("h1 { color: rgb(1, 2, 3); }"); }
  if (req.url === "/app.js") { res.setHeader("content-type", "text/javascript"); return res.end("document.title = 'ran'; setTimeout(() => { throw new Error('boom in the preview'); }, 50);"); }
  if (req.url === "/echo") { let b = ""; req.on("data", (d) => { b += d; }); req.on("end", () => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ method: req.method, b, h: req.headers["x-test"] })); }); return; }
  if (req.url === "/stream") { res.setHeader("content-type", "text/plain"); res.write("first;"); setTimeout(() => res.end("second"), 400); return; }
  res.statusCode = 404; res.end("no " + req.url);
}).listen(5173, () => console.log("up"));
setTimeout(() => process.exit(0), 6000);
`;

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a server in the tab, previewed at an origin of its own through a preview zone`, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      // The preview's own error, thrown on purpose for preview-message, is not one of the page's.
      page.on("pageerror", (error) => { if (!/boom in the preview/.test(String(error))) errors.push(String(error)); });
      await page.goto(`http://127.0.0.1:${app.address().port}/app.html`);
      const out = await page.evaluate(async ({ zones, SERVER }) => {
        const { WebContainer, reloadPreview } = await import("./api.mjs");
        const c = await WebContainer.boot({ preview: { zones }, forwardPreviewErrors: true });
        const problems = [];
        c.on("error", (e) => problems.push(e.message));
        const messages = [];
        c.on("preview-message", (m) => messages.push(m));
        await c.mount({ "server.js": { file: { contents: SERVER } } });
        const ready = new Promise((r) => c.on("server-ready", (port, url) => r({ port, url })));
        const started = performance.now();
        const server = await c.spawn("node", ["server.js"]);
        const { port, url } = await ready;
        const announced = performance.now() - started;
        const frame = document.createElement("iframe");
        document.body.append(frame);
        const loaded = performance.now();
        frame.src = url;
        await new Promise((r) => frame.addEventListener("load", r, { once: true }));
        const firstLoad = performance.now() - loaded;
        for (let i = 0; i < 100 && !messages.length; i += 1) await new Promise((r) => setTimeout(r, 30));
        const soft = performance.now();
        await reloadPreview(frame, 2000);
        const reloaded = performance.now() - soft;
        return { port, url, origin: new URL(url).origin, problems, messages, announced, firstLoad, reloaded, frameUrl: frame.src };
      }, { zones, SERVER });
      t.diagnostic(`${name}: server-ready ${Math.round(out.announced)} ms after spawn (zone checked, relay connected); first page load ${Math.round(out.firstLoad)} ms; soft reload ${Math.round(out.reloaded)} ms`);
      assert.equal(out.port, 5173);
      assert.match(out.url, new RegExp(`^http://[0-9a-f]{20}--5173\\.${host.zone.replace(".", "\\.")}/$`), "an origin of its own, on the zone that held to the pins");
      assert.ok(out.problems.length >= 1);
      assert.ok(out.problems.every((p) => /is not the pinned file/.test(p)), "the zone serving other bytes was passed over, and said why");
      const preview = page.frames().find((f) => f.url() === out.url);
      assert.ok(preview, "the preview frame");
      await preview.waitForFunction(() => document.title === "ran", null, { timeout: 10000 });
      const seen = await preview.evaluate(async () => {
        const color = getComputedStyle(document.querySelector("h1")).color;
        const echo = await (await fetch("/echo", { method: "POST", body: "posted", headers: { "x-test": "yes" } })).json();
        const reader = (await fetch("/stream")).body.getReader();
        const t0 = performance.now();
        const first = new TextDecoder().decode((await reader.read()).value);
        const firstAt = performance.now() - t0;
        let rest = ""; for (;;) { const { done, value } = await reader.read(); if (done) break; rest += new TextDecoder().decode(value); }
        const missing = await fetch("/nope");
        return { color, echo, first, firstAt, rest, missing: [missing.status, await missing.text()], controlled: Boolean(navigator.serviceWorker.controller), injected: Boolean(document.querySelector('script[src^="/__holospace/preview.mjs"]')) };
      });
      assert.equal(seen.color, "rgb(1, 2, 3)", "a stylesheet, through the service worker");
      assert.deepEqual(seen.echo, { method: "POST", b: "posted", h: "yes" });
      assert.equal(seen.first, "first;");
      assert.ok(seen.firstAt < 350, `the stream's first part came as it was written (${Math.round(seen.firstAt)} ms), not with its end`);
      assert.equal(seen.rest, "second");
      assert.deepEqual(seen.missing, [404, "no /nope"]);
      assert.ok(seen.controlled && seen.injected);
      assert.ok(out.messages.some((m) => m.type === "PREVIEW_UNCAUGHT_EXCEPTION" && /boom in the preview/.test(m.message) && m.port === 5173 && m.pathname === "/"), JSON.stringify(out.messages));
      // Once the server has ended, no tab serves its origin.
      await page.waitForTimeout(6500);
      const after = await preview.evaluate(async () => { const r = await fetch("/"); return [r.status, (await r.text()).includes("No Holospace tab serves this preview")]; });
      assert.deepEqual(after, [503, true]);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}

// A WebSocket from a preview's page to its own origin: to the server in the tab, as a dev server's hot reload is.
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a preview's page opens a WebSocket to its own server in the tab (hot reload's path)`, async (t) => {
    const { WS_SERVER } = await import("./fixtures-ws-server.mjs");
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      await page.goto(`http://127.0.0.1:${app.address().port}/app.html`);
      const url = await page.evaluate(async ({ zone, WS_SERVER }) => {
        const { WebContainer } = await import("./api.mjs");
        const c = await WebContainer.boot({ preview: { zones: [zone] } });
        await c.mount({ "server.js": { file: { contents: WS_SERVER } } });
        const ready = new Promise((r) => c.on("server-ready", (_port, url) => r(url)));
        await c.spawn("node", ["server.js", "5180"]);
        const url = await ready;
        const frame = document.createElement("iframe");
        frame.src = url;
        document.body.append(frame);
        await new Promise((r) => frame.addEventListener("load", r, { once: true }));
        return url;
      }, { zone: host.zone, WS_SERVER });
      const preview = page.frames().find((f) => f.url() === url);
      const got = await preview.evaluate(() => new Promise((resolve, reject) => {
        const seen = [];
        const ws = new WebSocket(`${location.origin.replace(/^http/, "ws")}/hmr?token=x`, "vite-hmr");
        ws.binaryType = "arraybuffer";
        let sent = 0;
        ws.onopen = () => seen.push(["open", ws.protocol, ws.readyState]);
        ws.onmessage = (event) => {
          seen.push(["message", typeof event.data === "string" ? event.data : [...new Uint8Array(event.data)]]);
          if (seen.length === 2) { sent = performance.now(); ws.send("quiet"); }
          if (seen.length === 3) { seen.push(["round trip ms", Math.round(performance.now() - sent)]); ws.send(new Uint8Array([1, 2, 3])); ws.send("push"); }
          if (seen.filter((e) => e[0] === "message").length === 6) ws.close(1000, "bye");
        };
        ws.onclose = (event) => { seen.push(["close", event.code, event.wasClean]); resolve(seen); };
        ws.onerror = () => seen.push(["error"]);
        setTimeout(() => reject(new Error(JSON.stringify(seen))), 8000);
      }));
      const trip = got.find((e) => e[0] === "round trip ms");
      t.diagnostic(`${name}: a message's round trip page -> server in the tab -> page: ${trip[1]} ms`);
      assert.deepEqual(got.filter((e) => e[0] !== "round trip ms"), [
        ["open", "vite-hmr", 1], ["message", "hello /hmr?token=x"], ["message", "QUIET"], ["message", [3, 2, 1]],
        ["message", "update 1"], ["message", "update 2"], ["message", "update 3"], ["close", 1000, true],
      ]);
      // Any other address is the browser's own WebSocket, untouched.
      assert.equal(await preview.evaluate(() => { const ws = new WebSocket("ws://127.0.0.1:49999/elsewhere"); const native = !String(ws.constructor).includes("TunnelWebSocket"); ws.onerror = () => {}; ws.close(); return native; }), true);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
