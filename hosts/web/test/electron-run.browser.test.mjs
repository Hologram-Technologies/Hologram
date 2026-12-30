// An Electron app opened by its κ alone (run.html#blake3:<hex>, electron/open-app.mjs), in Chromium, Firefox and WebKit
// under run.html's own policy. The registry here speaks the Prism registry's read API (a kappa-registry: manifests and
// blobs by label under /v2/<namespace>/), on the page's own origin; the page holds every byte to its κ, so where the
// bytes come from does not matter. The first visit pulls electron-quick-start and runs it; a reload opens it from the
// browser's own store and asks the registry for nothing; a blob the registry serves wrong is refused; a link that names
// no κ is refused.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { noting } from "./page-errors.mjs";
import { storeApp } from "../electron/host.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";
import { previewZone } from "./preview-zone.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".cjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".holo": "application/octet-stream", ".svg": "image/svg+xml" };

// The app, stored as a person's Hologram stores it: each file a blob by κ, then the folder's manifest.
const dir = join(root, "test/electron-apps/quick-start");
const files = new Map();
for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) if (entry.isFile()) files.set(relative(dir, join(entry.parentPath ?? entry.path, entry.name)).split(sep).join("/"), new Uint8Array(await readFile(join(entry.parentPath ?? entry.path, entry.name))));
const store = openStore(memoryBacking(), kernels);
const label = await storeApp(store, files);
const blobs = new Map();
for (const each of await store.labels()) blobs.set(each, await store.getBlob(each));
// A second app whose one file the registry serves wrong: its manifest is right, a blob's bytes are not that blob.
const spoiled = await storeApp(store, { "package.json": '{"main":"main.js"}', "main.js": "require('electron').app.quit()" });
const spoiledManifest = JSON.parse(new TextDecoder().decode(await store.getBlob(spoiled)));
const wrong = spoiledManifest.layers.find((l) => l.annotations["org.opencontainers.image.title"] === "/main.js").digest;
for (const each of await store.labels()) if (!blobs.has(each)) blobs.set(each, await store.getBlob(each));
blobs.set(wrong, new TextEncoder().encode("process.exit(7)"));

const asked = [];
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    const v2 = /^\/v2\/hologram\/apps\/(manifests|blobs)\/(blake3:[0-9a-f]{64})$/.exec(url.pathname);
    if (v2) {
      asked.push(v2[2]);
      const bytes = blobs.get(v2[2]);
      if (!bytes) return response.writeHead(404).end();
      response.setHeader("content-type", v2[1] === "manifests" ? "application/vnd.oci.image.manifest.v1+json" : "application/octet-stream");
      return response.end(bytes);
    }
    const path = resolve(root, "." + decodeURIComponent(url.pathname));
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const zone = await previewZone();
const origin = `http://127.0.0.1:${server.address().port}`;
const link = (κ) => `${origin}/run.html?registry=${encodeURIComponent(origin)}&zones=${encodeURIComponent(zone.zone)}&app=${κ.slice(7, 15)}#${κ}`;
test.after(() => { server.close(); zone.close(); });

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: an app opened by its κ is pulled once, verified, and opened from the browser's own store after`, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const page = await (await browser.newContext()).newPage();
      const errors = [];
      page.on("pageerror", noting(errors));
      asked.length = 0;
      await page.goto(link(label));
      const frame = page.frameLocator("iframe.electron-window").first();
      await frame.locator("#electron-version").filter({ hasText: /\d/ }).waitFor({ timeout: 60000 });
      const first = await page.evaluate(() => ({ pulled: window.__run.pulled, ms: window.__run.ms }));
      const firstAsked = asked.length;
      assert.equal(first.pulled, true);
      assert.equal(firstAsked, files.size + 2, "the manifest, its config and each file, each once");
      await page.locator("#run-status", { hasText: "Pulled from the registry" }).waitFor();

      asked.length = 0;
      await page.reload();
      await page.frameLocator("iframe.electron-window").first().locator("#electron-version").filter({ hasText: /\d/ }).waitFor({ timeout: 60000 });
      const again = await page.evaluate(() => ({ pulled: window.__run.pulled, ms: window.__run.ms }));
      assert.equal(again.pulled, false);
      assert.deepEqual(asked, [], "a second visit asks the registry for nothing");
      t.diagnostic(`${name}: first visit ${Math.round(first.ms)} ms (${firstAsked} objects pulled); second visit ${Math.round(again.ms)} ms (none)`);

      await page.goto(link(spoiled));
      await page.waitForFunction(() => window.__run?.error);
      assert.equal(await page.evaluate(() => window.__run.error.code), "kappa.mismatch", "bytes that are not their label are refused");

      await page.goto(`${origin}/run.html#not-a-label`);
      await page.locator("#run-status[data-state=refused]").waitFor();
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
