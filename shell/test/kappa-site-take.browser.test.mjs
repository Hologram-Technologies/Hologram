// What a browser takes, in Chromium, Firefox and WebKit: the checked service worker (kappa-site-sw.mjs) over one
// mirror, a local server whose files this test swaps. A release is opened only when a signed promotion names it and
// every file of it is held; each planted fault is refused by name while the release held keeps opening, also with the
// mirror gone. The page and its script must always be of one release.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { createServer } from "node:http";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { ready } from "../hash.mjs";
import { promote } from "../kappa-channel.mjs";
import { packSite } from "../kappa-site.mjs";
import { mirrorBuild } from "../kappa-site-build.mjs";
await ready;

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const enc = new TextEncoder();
const keys = await Promise.all([0, 1, 2].map(async () => { const k = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]); return { ...k, raw: new Uint8Array(await crypto.subtle.exportKey("raw", k.publicKey)) }; }));
const by = (...ix) => ix.map((i) => ({ index: i, privateKey: keys[i].privateKey }));
const site = (n) => new Map([
  ["index.html", enc.encode(`<!doctype html><meta charset=utf-8><title>take</title><h1 id=v>v${n}</h1><script src="app.js"></script>`)],
  ["app.js", enc.encode(`document.documentElement.dataset.app = "${n}";`)],
  ["big.bin", new Uint8Array(300000).map((_, i) => (i * (n + 3)) & 255)],
]);
async function release(n, prev = null, root = null, signers = by(0, 1)) {
  const s = packSite(site(n));
  const p = await promote({ channel: "hologram", seq: prev ? prev.seq + 1 : 0, prev: prev?.cid ?? null, root, head: s.version, keys: keys.map((k) => k.raw), need: 2 }, signers);
  return { ...s, cid: p.cid, seq: prev ? prev.seq + 1 : 0, blocks: new Map([...s.blocks, [p.cid, p.bytes]]) };
}
const TYPES = { html: "text/html; charset=utf-8", mjs: "text/javascript", js: "text/javascript", json: "application/json" };

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a release is taken whole or not at all, and each planted fault leaves the held release open`, async (t) => {
    const state = { files: new Map(), down: false };
    const server = createServer((request, response) => {
      if (state.down) { request.socket.destroy(); return; }
      const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname).slice(1) || "index.html";
      const bytes = state.files.get(path) ?? null, body = bytes ?? state.files.get("404.html");
      response.writeHead(bytes ? 200 : 404, { "content-type": TYPES[(bytes ? path : "404.html").split(".").pop()] ?? "application/octet-stream", "cache-control": "no-store" });
      response.end(body);
    });
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    const base = `http://127.0.0.1:${server.address().port}/`;
    const r0 = await release(0), root = r0.cid, r1 = await release(1, r0, root), other = await release(2, r0, root), forged = await release(9, r1, root, by(2));
    const serve = async (tip, blocks) => { state.files = await mirrorBuild({ channel: root, tip, blocks, mirrors: [base], title: "take", look: 0 }); };
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      /** Opens the site anew and gives what the page shows and what the worker said of it. */
      const open = async () => {
        await page.goto(base);
        await page.waitForFunction(() => document.getElementById("v") && document.documentElement.dataset.app !== undefined, null, { timeout: 60000 });
        return page.evaluate(async () => {
          const r = await fetch("index.html");
          return { page: document.getElementById("v").textContent, script: document.documentElement.dataset.app, seq: r.headers.get("x-kappa-seq"), taken: r.headers.get("x-kappa-taken"), refused: r.headers.get("x-kappa-refused") };
        });
      };
      const both = new Map([...r0.blocks, ...r1.blocks]);

      await serve(r0.cid, r0.blocks);
      assert.deepEqual(await open(), { page: "v0", script: "0", seq: "0", taken: "keep", refused: "" }, "the first release opens, checked");

      // Planted: one changed byte in a file only release 1 has.
      await serve(r1.cid, both);
      let changed = 0;
      for (const [k, v] of state.files) if (k.startsWith(".kappa/blocks/") && !r0.blocks.has(k.slice(14)) && v.length > 100000 && !changed) { const x = Uint8Array.from(v); x[70000] ^= 1; state.files.set(k, x); changed += 1; }
      assert.equal(changed, 1);
      assert.deepEqual(await open(), { page: "v0", script: "0", seq: "0", taken: "keep", refused: "release.files" }, "a release with a changed file is refused whole");

      state.down = true;
      const off = await open();
      assert.deepEqual([off.page, off.script, off.seq], ["v0", "0", "0"], "with the mirror gone, the release held opens");
      state.down = false;

      await serve(r1.cid, both);
      const taken = await open();
      assert.deepEqual([taken.page, taken.script, taken.seq, taken.refused], ["v1", "1", "1", ""], "the same signed release, now whole, is taken");

      // Planted: a second successor of release 0, signed by enough keys.
      await serve(other.cid, new Map([...r0.blocks, ...other.blocks]));
      assert.deepEqual(await open(), { page: "v1", script: "1", seq: "1", taken: "keep", refused: "channel.conflict" }, "two successors are a conflict");

      // Planted: a newer step signed by one key where two are needed.
      await serve(forged.cid, new Map([...both, ...forged.blocks]));
      assert.deepEqual(await open(), { page: "v1", script: "1", seq: "1", taken: "keep", refused: "channel.signature" }, "an unsigned step is refused");

      // Planted: the mirror goes back to release 0.
      await serve(r0.cid, r0.blocks);
      assert.deepEqual(await open(), { page: "v1", script: "1", seq: "1", taken: "keep", refused: "" }, "an older step does not move the device back");

      assert.deepEqual(errors, []);
      t.diagnostic(`${name}: seven openings, four planted faults refused, the held release open each time`);
    } finally { await browser.close(); server.close(); }
  });
}
