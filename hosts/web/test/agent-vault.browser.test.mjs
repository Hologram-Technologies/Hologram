// The secret worker in Chromium, Firefox and WebKit (docs/CURSOR-PARITY.md 1.2): it opens the pinned kernels itself,
// keeps a key sealed in its own IndexedDB, sends a request with it only to the granted host, and the page gets the
// response back but never the key. A request to another host is refused before anything is sent. What this does not
// show, said plainly: script of the shell's own origin could open the worker's database and use its non-extractable
// key; the wall against IDE, extension and View script is that they run on other origins (D9).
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
const KEY = "sk-browser-test-not-real";
const received = [];
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/vault-test.html") { response.setHeader("content-type", "text/html"); return response.end("<!doctype html><meta charset=\"utf-8\"><title>vault</title>"); }
    if (pathname.startsWith("/provider/")) {
      received.push({ path: pathname, key: request.headers["x-api-key"] ?? null });
      response.setHeader("access-control-allow-origin", "*");
      response.setHeader("content-type", "text/event-stream");
      return response.end("data: {\"ok\":true}\n\n");
    }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const host = `127.0.0.1:${server.address().port}`;
const url = `http://${host}/vault-test.html`;
test.after(() => server.close());

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: the secret worker sends with a key only to its granted host, and the page never gets the key`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      await page.goto(url);
      const before = received.length;
      const out = await page.evaluate(async ({ host, KEY }) => {
        const { secrets } = await import("./agent-secrets.mjs");
        const worker = new Worker("./secret-worker.mjs", { type: "module" });
        const vault = secrets(worker);
        await vault.grant({ name: "local", host, route: "/provider/", header: "x-api-key", value: KEY });
        const { response, path } = await vault.send("local", `http://${host}/provider/v1/messages`, { method: "POST", body: "{}" });
        const text = await response.text();
        let elsewhere = null;
        try { await vault.send("local", `http://${host}/other/`, {}); } catch (e) { elsewhere = e.code; }
        let fromIde = null;
        try { await vault.send("local", `http://${host}/provider/v1/messages`, {}, { principal: "ide" }); } catch (e) { fromIde = e.code; }
        let reveal = null;
        try { await vault.reveal("local", { principal: "page", consent: true }); } catch (e) { reveal = e.code; }
        const listed = JSON.stringify(await vault.list(["local"]));
        worker.terminate();
        return { path, text, elsewhere, fromIde, reveal, listed, leaked: text.includes(KEY) || listed.includes(KEY) };
      }, { host, KEY });
      assert.equal(out.path, "direct");
      assert.ok(out.text.includes("\"ok\":true"));
      assert.ok(["vault.egress", "vault.refused"].includes(out.elsewhere), out.elsewhere); // loopback is reached directly, so the secret word refuses the other route
      assert.equal(out.fromIde, "vault.refused");
      assert.equal(out.reveal, "vault.refused");
      assert.equal(out.leaked, false);
      const sent = received.slice(before);
      assert.equal(sent.length, 1, "only the allowed request reached the server");
      assert.equal(sent[0].key, KEY);
    } finally { await browser.close(); }
  });
}
