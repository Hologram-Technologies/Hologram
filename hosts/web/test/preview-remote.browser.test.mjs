// A preview on another device, in Chromium, Firefox and WebKit (port-share.mjs over link.mjs, with preview-host.mjs
// unchanged). Two pages stand in for two devices. The first runs a server in its container and shares the port; the
// second has no container's server at all: its preview host is given the two functions port-share.mjs makes from the
// link, and frames the preview at an origin of its own on a preview zone. The page, its stylesheet and script, a POST,
// a stream whose first part arrives before its end, a 404, and a WebSocket (hot reload's path) all cross the link as
// self-verifying streams, each frame judged by the net kernel's flow word, opened on each page as a page opens it.
//
// The two pages are joined by a real RTCPeerConnection data channel on loopback where the engine has one (the test
// carries the two session descriptions), and by a BroadcastChannel where it has none (Playwright's WebKit on Windows).
// Who the other tab is ("device") is said by the test: the peer and carry words are device-link.test.mjs's and
// devices.browser.test.mjs's. Playwright is taken from the global install. Run `npm run precache` first.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { servePreview } from "../preview/serve.mjs";
import { noting } from "./page-errors.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".holo": "application/octet-stream" };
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
const host = await servePreview({ port: 0 });
await new Promise((r) => app.listen(0, "127.0.0.1", r));
test.after(() => { app.close(); host.server.close(); });

const SERVER = `
const http = require("http");
http.createServer((req, res) => {
  if (req.url === "/") { res.setHeader("content-type", "text/html"); return res.end('<!doctype html><html><head><title>served</title><link rel="stylesheet" href="/style.css"></head><body><h1>from the other device</h1><script src="/app.js"></script></body></html>'); }
  if (req.url === "/style.css") { res.setHeader("content-type", "text/css"); return res.end("h1 { color: rgb(1, 2, 3); }"); }
  if (req.url === "/app.js") { res.setHeader("content-type", "text/javascript"); return res.end("document.title = 'ran';"); }
  if (req.url === "/echo") { let b = ""; req.on("data", (d) => { b += d; }); req.on("end", () => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ method: req.method, b, h: req.headers["x-test"] })); }); return; }
  if (req.url === "/stream") { res.setHeader("content-type", "text/plain"); res.write("first;"); setTimeout(() => res.end("second"), 400); return; }
  res.statusCode = 404; res.end("no " + req.url);
}).listen(5173, () => console.log("up"));
setTimeout(() => process.exit(0), 60000);
`;

// What each page runs first: the kernels as a page opens them, and one end of the link over `window.pipe`.
const LINKED = async ({ first }) => {
  const { openKernels, onDemandOf } = await import("./kernel.mjs");
  const { netKernel } = await import("./net-kernel.mjs");
  const { link, readyWithin } = await import("./link.mjs");
  const { kappa } = await import("./hash.mjs");
  await readyWithin(3000);
  const base = new URL("./", location.href);
  const bytes = async (path) => new Uint8Array(await (await fetch(new URL(path, base))).arrayBuffer());
  const pinned = await (await fetch(new URL("kernels/kernel.json", base))).json();
  const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, onDemand: onDemandOf(pinned, bytes) });
  window.ports = new Map();
  window.refused = [];
  window.link = link({ pipe: window.pipe, first, party: "device", net: netKernel(kernels), object: async () => null, admit: async (b, label) => kappa(b) === label, ports: window.ports,
    shared: async (request) => ({ within: request.kind === "stream" && window.ports.has(request.port) ? "yes" : "no", privacy: "open", secret: "no", mode: "write" }) });
  window.link.on("refused", (event) => window.refused.push([event.code, event.answer ?? null]));
  window.pipe.heard = (data) => window.link.heard(new Uint8Array(data));
  return true;
};
// A pipe over a data channel (window.dc, open) or over a BroadcastChannel.
const PIPE = () => {
  const dc = window.dc;
  if (dc) {
    window.pipe = { send: (bytes) => dc.send(bytes), buffered: () => dc.bufferedAmount, drained: (low) => new Promise((done) => { const tick = () => { if (dc.bufferedAmount <= low) { clearInterval(timer); done(); } }; const timer = setInterval(tick, 10); }), close() {}, heard: null };
    dc.onmessage = (event) => window.pipe.heard?.(event.data);
    return "data channel";
  }
  const bc = new BroadcastChannel("holospace-link-test");
  window.pipe = { send: (bytes) => bc.postMessage(bytes.slice().buffer), buffered: () => 0, drained: async () => {}, close() {}, heard: null };
  bc.onmessage = (event) => window.pipe.heard?.(event.data);
  return "BroadcastChannel";
};

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a server on one device, previewed on another through the link`, async (t) => {
    const { WS_SERVER } = await import("./fixtures-ws-server.mjs");
    const browser = await playwright[name].launch();
    try {
      const context = await browser.newContext();
      const a = await context.newPage();
      const b = await context.newPage();
      const errors = [];
      for (const page of [a, b]) page.on("pageerror", noting(errors));
      for (const page of [a, b]) await page.goto(`http://127.0.0.1:${app.address().port}/app.html`);

      // Join the two pages.
      if (await a.evaluate(() => typeof RTCPeerConnection === "function")) {
        const make = () => { window.pc = new RTCPeerConnection(); window.dc = window.pc.createDataChannel("link", { negotiated: true, id: 0, ordered: true }); window.dc.binaryType = "arraybuffer"; };
        const gathered = () => new Promise((done) => { const pc = window.pc; if (pc.iceGatheringState === "complete") return done(pc.localDescription.sdp); pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") done(pc.localDescription.sdp); }); });
        await a.evaluate(make); await b.evaluate(make);
        const offer = await a.evaluate(`(async () => { await pc.setLocalDescription(await pc.createOffer()); return (${gathered})(); })()`);
        const answer = await b.evaluate(`(async (sdp) => { await pc.setRemoteDescription({ type: "offer", sdp }); await pc.setLocalDescription(await pc.createAnswer()); return (${gathered})(); })(${JSON.stringify(offer)})`);
        await a.evaluate((sdp) => window.pc.setRemoteDescription({ type: "answer", sdp }), answer);
        for (const page of [a, b]) await page.waitForFunction(() => window.dc.readyState === "open", null, { timeout: 15000 });
      }
      const carried = await a.evaluate(PIPE);
      await b.evaluate(PIPE);
      t.diagnostic(`${name}: the two pages are joined by a ${carried}`);
      await a.evaluate(LINKED, { first: true });
      await b.evaluate(LINKED, { first: false });

      // The first device: a server and a WebSocket server in its container, the two ports shared.
      const sharing = await a.evaluate(async ({ SERVER, WS_SERVER, zone }) => {
        const { WebContainer } = await import("./api.mjs");
        const c = await WebContainer.boot({ preview: { zones: [zone] } });
        window.container = c;
        // Shared before any server starts: each port is shared as it opens.
        window.stop = await c.shareWith(window.ports);
        await c.mount({ "server.js": { file: { contents: SERVER } }, "ws.js": { file: { contents: WS_SERVER } } });
        const ready = new Promise((r) => { const up = new Set(); c.on("server-ready", (port) => { up.add(port); if (up.has(5173) && up.has(5180)) r(); }); });
        await c.spawn("node", ["server.js"]);
        await c.spawn("node", ["ws.js", "5180"]);
        await ready;
        return [...window.ports.keys()].sort();
      }, { SERVER, WS_SERVER, zone: host.zone });

      assert.deepEqual(sharing, ["http.5173", "http.5180", "tcp.5173", "tcp.5180"], "each port shared as it opened");

      // The second device: no server of its own. Its preview host asks the first over the link.
      const opened = await b.evaluate(async ({ zone }) => {
        const { createPreviewHost } = await import("./preview-host.mjs");
        const { remotePorts } = await import("./port-share.mjs");
        const far = remotePorts(window.link);
        // The same request made with no preview in between, for what the link itself costs.
        const bare = [];
        for (let i = 0; i < 5; i++) { const t0 = performance.now(); await (await far.fetchPort(5173, "/style.css", {})).text(); bare.push(performance.now() - t0); }
        window.previews = createPreviewHost({ zones: [zone], ...far });
        const started = performance.now();
        const url = await window.previews.open(5173);
        const relayReady = performance.now() - started;
        const frame = document.createElement("iframe");
        document.body.append(frame);
        const loading = performance.now();
        frame.src = url;
        await new Promise((r) => frame.addEventListener("load", r, { once: true }));
        const socketUrl = await window.previews.open(5180);
        const socketFrame = document.createElement("iframe");
        socketFrame.src = socketUrl;
        document.body.append(socketFrame);
        await new Promise((r) => socketFrame.addEventListener("load", r, { once: true }));
        return { url, socketUrl, relayReady, firstLoad: performance.now() - loading, bare: bare.sort((x, y) => x - y)[2] };
      }, { zone: host.zone });
      t.diagnostic(`${name}: preview on the second device: zone checked and relay ready in ${Math.round(opened.relayReady)} ms; first page (HTML, stylesheet, script) loaded in ${Math.round(opened.firstLoad)} ms (target 500); one request over the link alone, median of 5: ${opened.bare.toFixed(1)} ms`);
      assert.match(opened.url, new RegExp(`^http://[0-9a-f]{20}--5173\\.${host.zone.replace(".", "\\.")}/$`), "an origin of its own on the zone");

      const preview = b.frames().find((f) => f.url() === opened.url);
      assert.ok(preview, "the preview frame on the second device");
      await preview.waitForFunction(() => document.title === "ran", null, { timeout: 10000 });
      const seen = await preview.evaluate(async () => {
        const color = getComputedStyle(document.querySelector("h1")).color;
        const heading = document.querySelector("h1").textContent;
        const echo = await (await fetch("/echo", { method: "POST", body: "posted", headers: { "x-test": "yes" } })).json();
        const reader = (await fetch("/stream")).body.getReader();
        const t0 = performance.now();
        const first = new TextDecoder().decode((await reader.read()).value);
        const firstAt = performance.now() - t0;
        let rest = ""; for (;;) { const { done, value } = await reader.read(); if (done) break; rest += new TextDecoder().decode(value); }
        const missing = await fetch("/nope");
        const times = [];
        for (let i = 0; i < 5; i++) { const t1 = performance.now(); await (await fetch("/style.css")).text(); times.push(performance.now() - t1); }
        return { color, heading, echo, first, firstAt, rest, missing: [missing.status, await missing.text()], each: times.sort((x, y) => x - y)[2] };
      });
      assert.equal(seen.heading, "from the other device");
      assert.equal(seen.color, "rgb(1, 2, 3)", "a stylesheet, from the other device");
      assert.deepEqual(seen.echo, { method: "POST", b: "posted", h: "yes" });
      assert.equal(seen.first, "first;");
      assert.ok(seen.firstAt < 350, `the stream's first part came as it was written (${Math.round(seen.firstAt)} ms), not with its end`);
      assert.equal(seen.rest, "second");
      assert.deepEqual(seen.missing, [404, "no /nope"]);
      t.diagnostic(`${name}: a later request from the preview's page, through its service worker, the tab and the link, median of 5: ${seen.each.toFixed(1)} ms`);

      // A page's WebSocket to its own origin, to the server on the other device: hot reload's path.
      const socketPage = b.frames().find((f) => f.url() === opened.socketUrl);
      const got = await socketPage.evaluate(() => new Promise((resolve, reject) => {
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
      t.diagnostic(`${name}: a WebSocket message's round trip, page on the second device -> server on the first -> page: ${trip[1]} ms (target 50 over the local round trip)`);
      assert.deepEqual(got.filter((e) => e[0] !== "round trip ms"), [
        ["open", "vite-hmr", 1], ["message", "hello /hmr?token=x"], ["message", "QUIET"], ["message", [3, 2, 1]],
        ["message", "update 1"], ["message", "update 2"], ["message", "update 3"], ["close", 1000, true],
      ]);

      // The share ended: the next request is refused by the first device's kernel, and the page is told why.
      await a.evaluate(() => window.stop());
      const after = await preview.evaluate(async () => { const r = await fetch("/"); return [r.status, r.headers.get("x-holospace-link")]; });
      assert.deepEqual(after, [503, "net.serve"]);
      assert.deepEqual((await a.evaluate(() => window.refused)).at(-1), ["net.serve", "refuse"]);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
