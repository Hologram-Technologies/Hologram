// Share by link in Chromium, Firefox and WebKit (share-link.mjs over device-sync.mjs and link.mjs). Two pages stand in
// for two people: the sharer keeps a project and makes a link; the guest, with no Prism ID, opens it. Each page opens
// the kernels as a page does. The relay is a BroadcastChannel between the two pages (it carries only what
// share-link.mjs sealed, cut in parts as for a real relay); the direct path is the engine's own WebRTC on loopback where
// it has one, so Playwright's WebKit, which has none, shows the relayed path. No STUN server is named.
// Playwright is taken from the global install. Run `npm run precache` first.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";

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
await new Promise((r) => app.listen(0, "127.0.0.1", r));
test.after(() => app.close());

// What each page sets up: the kernels, a store, and the relay between the two pages.
const SETUP = async () => {
  const { openKernels, onDemandOf } = await import("./kernel.mjs");
  const { netKernel } = await import("./net-kernel.mjs");
  const { memoryBacking, openStore } = await import("./store.mjs");
  const base = new URL("./", location.href);
  const bytes = async (path) => new Uint8Array(await (await fetch(new URL(path, base))).arrayBuffer());
  const pinned = await (await fetch(new URL("kernels/kernel.json", base))).json();
  const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, onDemand: onDemandOf(pinned, bytes) });
  window.seen = [];
  const transport = async (listen) => { const bc = new BroadcastChannel("holospace-share-test"); bc.onmessage = (event) => listen(event.data); return { send: async (text) => { window.seen.push(text); bc.postMessage(text); }, stop: () => bc.close() }; };
  window.ends = { kernels, net: netKernel(kernels), store: openStore(memoryBacking(), kernels), transport, stun: [] };
};

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a project shared by a link is opened by a guest with no account, read only and live`, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const context = await browser.newContext();
      const sharer = await context.newPage();
      const guest = await context.newPage();
      const errors = [];
      for (const page of [sharer, guest]) page.on("pageerror", (error) => errors.push(String(error)));
      for (const page of [sharer, guest]) { await page.goto(`http://127.0.0.1:${app.address().port}/app.html`); await page.evaluate(SETUP); }

      const fragment = await sharer.evaluate(async () => {
        const { createVfs } = await import("./vfs.mjs");
        const { shareProject } = await import("./share-link.mjs");
        const enc = new TextEncoder();
        window.live = createVfs();
        window.live.fs.mkdir("/workspace/app/src", { recursive: true });
        for (let i = 0; i < 40; i++) window.live.fs.writeFile(`/workspace/app/src/Module${i}.lex.tex`, enc.encode(`module ${i};`.repeat(60)));
        window.live.fs.writeFile("/workspace/prism.toml", enc.encode("name = 'demo'"));
        window.refused = [];
        window.share = await shareProject({ ...window.ends, live: window.live, name: "demo" });
        window.share.on("refused", (event) => window.refused.push([event.code, event.answer ?? null]));
        return window.share.fragment;
      });
      assert.match(fragment, /^share=[A-Za-z0-9_-]+$/);

      const opened = await guest.evaluate(async (fragment) => {
        const { openShare } = await import("./share-link.mjs");
        const began = performance.now();
        window.guest = await openShare({ ...window.ends, fragment });
        const listed = performance.now() - began;
        const first = new TextDecoder().decode(await window.guest.read("prism.toml"));
        const firstFile = performance.now() - began;
        for (let i = 0; i < 400 && window.guest.path() === "connecting"; i++) await new Promise((r) => setTimeout(r, 25));
        return { name: window.guest.name, paths: window.guest.paths.length, first, listed, firstFile, fetched: window.guest.fetched(), path: window.guest.path(), rtc: typeof RTCPeerConnection === "function" };
      }, fragment);
      t.diagnostic(`${name}: link opened to the project's list ${Math.round(opened.listed)} ms, to the first file ${Math.round(opened.firstFile)} ms (target 2,000); the path is ${opened.path}`);
      assert.deepEqual([opened.name, opened.paths, opened.first, opened.fetched], ["demo", 41, "name = 'demo'", 1]);
      assert.equal(opened.path, opened.rtc ? "direct" : "relayed", "direct where the engine has WebRTC, and said as it is");
      assert.ok(opened.firstFile < 2000, `first file in ${Math.round(opened.firstFile)} ms`);

      // What crossed the relay names nothing: it is sealed with the invite's key.
      for (const page of [sharer, guest]) assert.ok((await page.evaluate(() => window.seen)).every((text) => !text.includes("demo") && !text.includes("blake3:")), "the relay saw only sealed text");

      // A guest writes nothing; and a label outside the project is not given.
      const tried = await guest.evaluate(async () => {
        await window.guest.push(new TextEncoder().encode("written by the guest"));
        const outside = await window.guest.wantRaw(`blake3:${"0".repeat(64)}`).then(() => "given", (error) => error.code);
        return outside;
      });
      assert.equal(tried, "sync.unreachable");
      await sharer.waitForFunction(() => window.refused.some(([code, answer]) => code === "net.serve" && answer === "refuse"), null, { timeout: 10000 });

      // A change at the sharer is followed, where the path is direct.
      if (opened.path === "direct") {
        const followed = await guest.evaluate(() => { window.heard = []; return window.guest.follow((change) => window.heard.push({ ...change, at: performance.timeOrigin + performance.now() })).then(() => true); });
        assert.equal(followed, true);
        const sentAt = await sharer.evaluate(async () => { window.live.fs.writeFile("/workspace/app/src/Module3.lex.tex", new TextEncoder().encode("edited by the sharer")); const at = performance.timeOrigin + performance.now(); await window.share.update(window.live); return at; });
        await guest.waitForFunction(() => window.heard.length === 1, null, { timeout: 10000 });
        const change = await guest.evaluate(async () => ({ changed: window.heard[0].changed, at: window.heard[0].at, text: new TextDecoder().decode(await window.guest.read("app/src/Module3.lex.tex")) }));
        t.diagnostic(`${name}: a change at the sharer reached the guest's view in ${Math.round(change.at - sentAt)} ms (target 500)`);
        assert.deepEqual([change.changed, change.text], [["app/src/Module3.lex.tex"], "edited by the sharer"]);
      }

      // Revoked: the next file is not given.
      await sharer.evaluate(() => window.share.revoke());
      const after = await guest.evaluate(() => window.guest.read("app/src/Module9.lex.tex").then(() => "given", (error) => error.code));
      assert.equal(after, "sync.unreachable");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
