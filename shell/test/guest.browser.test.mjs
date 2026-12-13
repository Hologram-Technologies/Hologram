// The guest's window, in Chromium, Firefox and WebKit: a share link opened by clicking it (space.mjs `guest`, over
// share-link.mjs). Two browser contexts with storage of their own stand in for two people. The sharer keeps a project
// and makes a link; the guest, who has no Prism ID and has never been here, opens `space.html#share=...`. The relay is
// a stub on this machine's loopback that answers as ntfy does (POST /<topic>, server-sent events on /<topic>/sse) and
// records everything it is handed; the guest's browser is told of it as its own relay setting, since a link never says
// where to meet. Nothing here talks to ntfy.sh or to a STUN server.
// Playwright is taken from the global install. Run `npm run precache` first.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { noting } from "./page-errors.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".wasm": "application/wasm", ".holo": "application/octet-stream", ".jpg": "image/jpeg" };
const app = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://x").pathname.replace(/\/$/, "/index.html");
    if (pathname === "/blank.html") { response.setHeader("content-type", "text/html"); return response.end(`<!doctype html><meta charset="utf-8"><title>blank</title>`); }
    if (pathname === "/ide.json" || pathname === "/origin.json") { response.statusCode = 404; return response.end("none"); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
// The relay stub: what it was handed is kept, as a relay could keep it.
const handed = [];
const listeners = new Set();
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST" };
const relay = createServer((request, response) => {
  const at = new URL(request.url, "http://relay");
  const topic = at.pathname.split("/")[1];
  if (request.method === "OPTIONS") return response.writeHead(204, cors).end();
  if (request.method === "GET" && at.pathname.endsWith("/sse")) {
    response.writeHead(200, { ...cors, "content-type": "text/event-stream", "cache-control": "no-cache" });
    response.write(`event: open\ndata: {"event":"open"}\n\n`);
    const me = { topic, response };
    listeners.add(me);
    request.on("close", () => listeners.delete(me));
    return undefined;
  }
  if (request.method === "POST") {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      const message = Buffer.concat(chunks).toString("utf8");
      handed.push({ topic, message });
      for (const l of listeners) if (l.topic === topic) l.response.write(`data: ${JSON.stringify({ event: "message", message })}\n\n`);
      response.writeHead(200, { ...cors, "content-type": "application/json" }).end("{}");
    });
    return undefined;
  }
  return response.writeHead(404, cors).end();
});
await Promise.all([new Promise((r) => app.listen(0, "127.0.0.1", r)), new Promise((r) => relay.listen(0, "127.0.0.1", r))]);
test.after(() => { app.close(); for (const l of listeners) l.response.destroy(); relay.close(); });
const site = `http://127.0.0.1:${app.address().port}`;
const relayUrl = `http://127.0.0.1:${relay.address().port}`;

// On a blank page of the site: the kernels, as a page opens them.
const KERNELS = async () => {
  const { openKernels, onDemandOf } = await import("./kernel.mjs");
  const base = new URL("./", location.href);
  const bytes = async (path) => new Uint8Array(await (await fetch(new URL(path, base))).arrayBuffer());
  const pinned = await (await fetch(new URL("kernels/kernel.json", base))).json();
  window.kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, onDemand: onDemandOf(pinned, bytes) });
};

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a share link opened by clicking it shows the project, read only, to someone with no account`, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const sharer = await (await browser.newContext()).newPage();
      const guestContext = await browser.newContext();
      const guest = await guestContext.newPage();
      const errors = [];
      guest.on("pageerror", noting(errors));
      handed.length = 0;

      // The sharer: a project of a README and forty modules, shared.
      await sharer.goto(`${site}/blank.html`);
      await sharer.evaluate(KERNELS);
      const fragment = await sharer.evaluate(async (relay) => {
        const { createVfs } = await import("./vfs.mjs");
        const { memoryBacking, openStore } = await import("./store.mjs");
        const { netKernel } = await import("./net-kernel.mjs");
        const { shareProject } = await import("./share-link.mjs");
        const enc = new TextEncoder();
        window.live = createVfs();
        window.live.fs.mkdir("/workspace/app/src", { recursive: true });
        window.live.fs.writeFile("/workspace/README.md", enc.encode("# Demo\nA project shared by a link."));
        for (let i = 0; i < 40; i++) window.live.fs.writeFile(`/workspace/app/src/Module${String(i).padStart(2, "0")}.lex.tex`, enc.encode(`module ${i};`.repeat(30)));
        window.share = await shareProject({ kernels: window.kernels, net: netKernel(window.kernels), store: openStore(memoryBacking(), window.kernels), live: window.live, name: "Demo", transport: { relay }, stun: [] });
        return window.share.fragment;
      }, relayUrl);

      // The guest's browser: never here before. Its own relay setting is the stub (a link never says where to meet).
      await guest.goto(`${site}/blank.html`);
      await guest.evaluate(KERNELS);
      await guest.evaluate(async (relay) => {
        const { bestBacking, openStore } = await import("./store.mjs");
        const { keepRelay } = await import("./relay.mjs");
        await keepRelay(openStore(await bestBacking(), window.kernels, { discards: () => false }), { relay, stun: false }, { policy: "" });
      }, relayUrl);
      const clicked = Date.now();
      await guest.goto(`${site}/space.html#${fragment}`);
      await guest.waitForFunction(() => window.holospace?.guest?.shown || window.holospace?.error, null, { timeout: 60_000 });
      const seen = await guest.evaluate(() => ({
        error: window.holospace.error, banner: document.getElementById("guest-banner").textContent, name: document.getElementById("name").textContent,
        files: [...document.getElementById("guest-files").children].map((b) => b.textContent), file: document.getElementById("guest-file").textContent,
        shown: window.holospace.guest?.shown, ms: window.holospace.guest?.ms, hidden: document.getElementById("guest").hidden, account: document.querySelector("prism-frame")?.account ?? null,
      }));
      assert.equal(seen.error, null, seen.banner);
      t.diagnostic(`${name}: link clicked to the first file shown ${Date.now() - clicked} ms in all (page, frame and kernels loaded cold); from the share being asked for to the file shown ${Math.round(seen.ms)} ms (target 2,000)`);
      assert.equal(seen.hidden, false);
      // One banner, one sentence. Where there is no direct path it says the project is relayed and as it was opened.
      assert.ok(["You are viewing Demo, shared with you by its link: read only, and gone when the person sharing stops.", "You are viewing Demo, shared with you by its link: read only, relayed, as it was when you opened it."].includes(seen.banner), seen.banner);
      assert.equal(seen.name, "Demo");
      assert.equal(seen.files.length, 41);
      assert.deepEqual([seen.shown.path, seen.file], ["README.md", "# Demo\nA project shared by a link."]);
      assert.equal(seen.account, null, "the guest has no Prism ID");
      await guest.waitForFunction(() => ["direct", "relayed"].includes(document.getElementById("guest-path").textContent), null, { timeout: 20_000 });
      const rtc = await guest.evaluate(() => typeof RTCPeerConnection === "function");
      const path = await guest.evaluate(() => document.getElementById("guest-path").textContent);
      t.diagnostic(`${name}: the guest's window says "${path}"`);
      assert.equal(path, rtc ? "direct" : "relayed");
      if (path === "relayed") await guest.waitForFunction(() => document.getElementById("guest-banner").textContent === "You are viewing Demo, shared with you by its link: read only, relayed, as it was when you opened it.", null, { timeout: 20_000 });

      // Another file, by clicking it. Nothing in the window writes: there is no field, and the file is text in a <pre>.
      await guest.click('#guest-files button[data-path="app/src/Module07.lex.tex"]');
      await guest.waitForFunction(() => window.holospace.guest.shown?.path === "app/src/Module07.lex.tex", null, { timeout: 15_000 });
      assert.equal(await guest.evaluate(() => document.getElementById("guest-file").textContent), "module 7;".repeat(30));
      assert.equal(await guest.evaluate(() => document.querySelectorAll("#guest input, #guest textarea, #guest [contenteditable]").length), 0);

      // A change at the sharer shows in the guest's window, where the path is direct.
      if (path === "direct") {
        await guest.waitForTimeout(500);
        await sharer.evaluate(async () => { window.live.fs.writeFile("/workspace/app/src/Module07.lex.tex", new TextEncoder().encode("edited by the sharer")); window.live.fs.writeFile("/workspace/NEW.md", new TextEncoder().encode("new")); await window.share.update(window.live); });
        await guest.waitForFunction(() => document.getElementById("guest-file").textContent === "edited by the sharer", null, { timeout: 15_000 });
        assert.equal(await guest.evaluate(() => document.getElementById("guest-files").children.length), 42);
      }

      // What the relay was handed names neither the project nor a file nor a label: it is sealed.
      assert.ok(handed.length > 0);
      assert.ok(handed.every(({ topic, message }) => /^hs[0-9a-f]{48}$/.test(topic) && !message.includes("Demo") && !message.includes("blake3:") && !message.includes("README")), "the relay saw a hashed topic and sealed text");

      // Leave: the window is emptied, the link is gone from the address, and the sharer sees no guest directly.
      await guest.click("#guest-leave");
      const left = await guest.evaluate(() => ({ banner: document.getElementById("guest-banner").textContent, files: document.getElementById("guest-files").children.length, hash: location.hash }));
      assert.deepEqual(left, { banner: "You left. Nothing of the project is kept by this page.", files: 0, hash: "" });

      // The same link again: it was used, so it opens nothing, and the window says so in words.
      const second = await guestContext.newPage();
      await second.goto(`${site}/space.html#${fragment}`);
      await second.waitForFunction(() => window.holospace?.error, null, { timeout: 60_000 });
      assert.deepEqual(await second.evaluate(() => [window.holospace.error, document.getElementById("guest-banner").textContent]), ["share.unreachable", "The project could not be reached: the person sharing may have closed their tab, stopped sharing, or the link was already used."]);

      // A link that carries a relay: refused before anything is asked of any relay.
      const before = handed.length;
      const steered = await guestContext.newPage();
      const invite = JSON.parse(Buffer.from(fragment.slice("share=".length), "base64url").toString("utf8"));
      const bad = Buffer.from(JSON.stringify({ expires: invite.expires, name: invite.name, relay: "https://elsewhere.example", secret: invite.secret, tree: invite.tree, v: invite.v })).toString("base64url");
      await steered.goto(`${site}/space.html#share=${bad}`);
      await steered.waitForFunction(() => window.holospace?.error, null, { timeout: 60_000 });
      assert.deepEqual(await steered.evaluate(() => [window.holospace.error, document.getElementById("guest-banner").textContent]), ["share.steer", "This link carries more than a share does, so it was not opened."]);
      assert.equal(handed.length, before, "nothing was sent for a link that would steer");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
