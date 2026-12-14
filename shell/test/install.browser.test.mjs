// The installer in Chromium, Firefox and WebKit through @holospace/api, over the real npm registry (which answers a
// page across origins): a small project installed into the live tree, its lockfile written, and installed again from
// the lockfile with every package from the browser's own store, nothing fetched. Needs the network, so it runs only
// with INSTALL_WITNESS=1. The page sets no Content Security Policy: the shell's own allows connections to itself only.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";

const skip = process.env.INSTALL_WITNESS === "1" ? false : "INSTALL_WITNESS is not 1 (it needs the network)";
const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/install.html") return response.end("<!doctype html><meta charset=utf-8><title>install</title>");
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
test.after(() => server.close());

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: package.json installed from the npm registry into the live tree, then again from the store alone`, { skip }, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      await page.goto(`http://127.0.0.1:${server.address().port}/install.html`);
      const out = await page.evaluate(async () => {
        const { WebContainer } = await import("./api.mjs");
        const { memoryBacking, openStore } = await import("./store.mjs");
        const c = await WebContainer.boot({ persist: { name: "install", store: openStore(memoryBacking(), { admission: { decide: async (line) => (line.startsWith("matches ") ? "accept" : "discard") } }) } });
        await c.mount({ "package.json": { file: { contents: JSON.stringify({ name: "app", version: "1.0.0", dependencies: { chalk: "^4.1.2", semver: "^7.6.0", debug: "^4.3.0" } }) } } });
        const first = await c.holospace.install();
        const chalk = await c.fs.readFile("node_modules/chalk/package.json", "utf-8");
        const lock = JSON.parse(await c.fs.readFile("package-lock.json", "utf-8"));
        await c.fs.rm("node_modules", { recursive: true });
        const second = await c.holospace.install();
        const bin = await c.fs.readFile("node_modules/.bin/semver", "utf-8");
        c.teardown();
        return { first, second, chalk: JSON.parse(chalk).version, packages: Object.keys(lock.packages).length, bin: bin.slice(0, 19) };
      });
      t.diagnostic(`${name}: ${out.first.packages} packages, first install ${out.first.ms} ms (${out.first.fetched} fetched), again from the lockfile ${out.second.ms} ms (${out.second.fromStore} from the store)`);
      assert.match(out.chalk, /^4\./);
      assert.equal(out.packages, out.first.packages + 1);
      assert.equal(out.first.fetched, out.first.packages);
      assert.deepEqual([out.second.fromLockfile, out.second.fetched, out.second.fromStore], [true, 0, out.first.packages]);
      assert.equal(out.bin, "#!/usr/bin/env node");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
