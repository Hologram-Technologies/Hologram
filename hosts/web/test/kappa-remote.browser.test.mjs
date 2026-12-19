// The kappa-registry client in Chromium, Firefox and WebKit against a real kappa-server (KAPPA_SERVER, as
// test/kappa-remote.test.mjs): a kept tree pushed from Node is pulled into a page's store across origins, every blob
// verified there and admitted entry by entry by the runtime kernel (HK-21); a push from the page is refused, as the registry refuses a cross-origin write's preflight
// (docs/WEBCONTAINERS-PARITY.md: writes go through a labelled relay until kappa allows them).
import assert from "node:assert/strict";
import { execSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createServer as netServer } from "node:net";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { kappaRemote, pushObject } from "../kappa-remote.mjs";
import { persistTree } from "../persist.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { kernels } from "./helpers.mjs";

const binary = process.env.KAPPA_SERVER ?? null;
const skip = binary ? false : "KAPPA_SERVER is not set (the path of a kappa-server binary)";
const free = () => new Promise((done) => { const probe = netServer().listen(0, "127.0.0.1", () => { const { port } = probe.address(); probe.close(() => done(port)); }); });

let base, page, pushed;
if (binary) {
  const port = await free();
  const root = mkdtempSync(join(tmpdir(), "kappa-browser-"));
  base = `http://127.0.0.1:${port}`;
  const server = spawn(binary, [], { env: { ...process.env, KAPPA_LISTEN_ADDR: `127.0.0.1:${port}`, KAPPA_STORE_ROOT: root }, stdio: "ignore" });
  for (const started = Date.now(); ;) {
    try { if ((await fetch(`${base}/v2/`)).status < 500) break; } catch { /* not yet */ }
    if (Date.now() - started > 30000) throw new Error("kappa-server did not start");
    await new Promise((done) => setTimeout(done, 100));
  }
  const local = openStore(memoryBacking(), kernels);
  const vfs = createVfs();
  const keep = persistTree(vfs, local, "browser", { tree: (line) => kernels.tree.decide(line) });
  await keep.open();
  vfs.fs.mkdir("/model/foundation/home/project/src", { recursive: true });
  vfs.fs.writeFile("/model/foundation/home/project/src/index.js", "console.log('from kappa');\n");
  vfs.fs.writeFile("/model/foundation/home/project/big.bin", Uint8Array.from({ length: 300000 }, (_, i) => (i * 13) % 251));
  pushed = await keep.close();
  await pushObject(local, kappaRemote(base, "holospace/browser"), pushed, "v1");

  const shell = fileURLToPath(new URL("../", import.meta.url));
  const site = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, "http://localhost").pathname;
      if (pathname === "/kappa.html") return response.end("<!doctype html><meta charset=utf-8><title>kappa</title>");
      const path = resolve(shell, "." + pathname);
      assert.ok(path.startsWith(shell.endsWith(sep) ? shell : shell + sep));
      response.setHeader("content-type", { ".mjs": "text/javascript", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" }[extname(path)] ?? "application/octet-stream");
      response.end(await readFile(path));
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((done) => site.listen(0, "127.0.0.1", done));
  page = `http://127.0.0.1:${site.address().port}/kappa.html`;
  test.after(() => { server.kill(); site.close(); rmSync(root, { recursive: true, force: true }); });
}

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a page pulls a kept tree from kappa-registry across origins, verified; its own push is refused`, { skip }, async () => {
    const browser = await playwright[name].launch();
    try {
      const tab = await browser.newPage();
      await tab.goto(page);
      const out = await tab.evaluate(async ({ base, label }) => {
        const { kappaRemote, pullObject } = await import("./kappa-remote.mjs");
        const { memoryBacking, openStore } = await import("./store.mjs");
        const { readTree } = await import("./persist.mjs");
        // The pinned kernels, opened in the page as the shell opens them: admission for every blob, tree for every entry.
        const { openKernels, onDemandOf } = await import("./kernel.mjs");
        const get = async (path) => new Uint8Array(await (await fetch(path)).arrayBuffer());
        const pinned = await (await fetch("./kernels/kernel.json")).json();
        const kernels = await openKernels({ holoBytes: await get(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, get) });
        const store = openStore(memoryBacking(), kernels);
        const remote = kappaRemote(base, "holospace/browser");
        const got = await pullObject(remote, store, "v1");
        const tree = await readTree(store, got, { tree: (line) => kernels.tree.decide(line) });
        const file = tree.inodes.find((inode) => inode.type === "file" && inode.data.length < 100);
        const push = await remote.putBlob(new TextEncoder().encode(`from ${navigator.userAgent}`)).then(() => "pushed", (error) => error.code ?? error.name);
        return { got, text: new TextDecoder().decode(file.data), files: tree.inodes.filter((inode) => inode.type === "file").length, push };
      }, { base, label: pushed });
      assert.equal(out.got, pushed);
      assert.equal(out.text, "console.log('from kappa');\n");
      assert.equal(out.files, 2);
      assert.notEqual(out.push, "pushed", "a cross-origin write is refused by the registry");
    } finally { await browser.close(); }
  });
}
