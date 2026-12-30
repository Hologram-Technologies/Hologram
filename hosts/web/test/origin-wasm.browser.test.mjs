// The generated origin module in Chromium, Firefox and WebKit, online and with the network cut after the first load.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import test from "./browser-test.mjs";
import { fileURLToPath } from "node:url";
import { pathToFileURL } from "node:url";
const playwrightAt = process.env.PLAYWRIGHT_MODULE ?? "/tmp/node_modules/playwright/index.mjs";
const { chromium, firefox, webkit } = await import(pathToFileURL(playwrightAt).href);

const root = fileURLToPath(new URL("..", import.meta.url));
const types = { ".mjs": "text/javascript", ".wasm": "application/wasm", ".html": "text/html", ".js": "text/javascript" };
const pageHtml = `<!doctype html><meta charset="utf-8"><script type="module">
  import { base32, hostOf, labelOfHost, placeOf } from "/origin.mjs";
  const label = "blake3:8bea089378bc2014ada8ebb558bbca33006fed84e499352f3fc493796bb53b1d";
  const host = hostOf(label, "holospace.example");
  const here = "http://localhost:4179/space.html#app=" + label;
  window.answer = {
    base32: base32(Uint8Array.from([102, 111, 111])),
    host,
    label: labelOfHost(host, "holospace.example"),
    there: placeOf(here, label, "localhost"),
    stay: placeOf(placeOf(here, label, "localhost"), label, "localhost"),
  };
</script>`;

const serve = () => new Promise((resolve) => {
  const server = createServer(async (request, response) => {
    const path = new URL(request.url, "http://localhost").pathname;
    if (path === "/origin-check.html") { response.setHeader("content-type", "text/html"); return response.end(pageHtml); }
    try {
      const bytes = await readFile(join(root, path.slice(1)));
      response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
      response.end(bytes);
    } catch { response.statusCode = 404; response.end("missing"); }
  });
  server.listen(0, "127.0.0.1", () => resolve(server));
});

for (const [name, engine] of [["chromium", chromium], ["firefox", firefox], ["webkit", webkit]]) {
  test(`${name}: origin answers online and after the network is cut`, async () => {
    const server = await serve();
    const { port } = server.address();
    const browser = await engine.launch();
    try {
      const page = await browser.newPage();
      await page.goto(`http://127.0.0.1:${port}/origin-check.html`);
      await page.waitForFunction(() => window.answer);
      const online = await page.evaluate(() => window.answer);
      assert.equal(online.base32, "mzxw6");
      assert.equal(online.label, "blake3:8bea089378bc2014ada8ebb558bbca33006fed84e499352f3fc493796bb53b1d");
      assert.equal(new URL(online.there).hostname, online.host.replace(".holospace.example", ".localhost"));
      assert.equal(online.stay, null);
      await page.context().setOffline(true);
      const offline = await page.evaluate(async () => {
        const { base32, hostOf, labelOfHost, placeOf } = await import("/origin.mjs");
        const label = "blake3:8bea089378bc2014ada8ebb558bbca33006fed84e499352f3fc493796bb53b1d";
        const host = hostOf(label, "holospace.example");
        const here = "http://localhost:4179/space.html#app=" + label;
        return {
          base32: base32(Uint8Array.from([102, 111, 111])),
          host,
          label: labelOfHost(host, "holospace.example"),
          there: placeOf(here, label, "localhost"),
          stay: placeOf(placeOf(here, label, "localhost"), label, "localhost"),
        };
      });
      assert.deepEqual(offline, online);
    } finally {
      await browser.close();
      server.close();
    }
  });
}
