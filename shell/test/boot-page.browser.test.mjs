// boot.html in Chromium, Firefox and WebKit, under its own policy (Trusted Types required, the ui kernel in its own
// worker): a link that names no machine, in a checkout that has built none, is refused by the boot page's model
// (BootPage.lex.tex), and the page says why with the model's words. No machine is fetched or started.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { BOOT_SAYS } from "../ui-surfaces.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const asked = [];
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    asked.push(pathname);
    // No machine is built here, and none is listed.
    if (pathname.startsWith("/machine/")) return response.writeHead(404).end();
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/boot.html`;
test.after(() => server.close());

const refused = BOOT_SAYS[3].replace("{error}", BOOT_SAYS[4]);

for (const engine of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${engine}: a link that names no machine is refused by the model, and said`, async () => {
    const browser = await playwright[engine].launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      asked.length = 0;
      await page.goto(url);
      await page.waitForFunction(() => globalThis.boot?.phase === "failed", null, { timeout: 30000 });
      assert.equal(await page.textContent("#state"), refused);
      assert.deepEqual(await page.evaluate(() => [globalThis.boot.error, globalThis.boot.frames]), [BOOT_SAYS[4], 0]);
      assert.ok(asked.includes("/desk-worker.mjs"), "the boot word is asked in the ui kernel's worker");
      assert.ok(!asked.some((p) => p.startsWith("/machine/dist/kappa")), "no machine is fetched");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
