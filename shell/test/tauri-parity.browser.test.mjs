// The same page in a plain browser, with no desktop app: every capability hosts/desktop/parity.json lists has its tab
// form here, in Chromium, Firefox and WebKit. An "api" form is the browser's own (window.open, getUserMedia, the
// clipboard); a "module" form is the shell's module and export, imported by the page; a "refusal" is a name the page
// gives, and an engine without an "api" form must give the listed refusal by name. No Tauri is present, and nothing the list names needs it.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const list = JSON.parse(await readFile(new URL("../../hosts/desktop/parity.json", import.meta.url), "utf8"));
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/parity.html") return response.end("<!doctype html><meta charset=utf-8><title>parity</title>");
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
test.after(() => server.close());

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: every capability the desktop app adds has its form in a plain tab`, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      await page.goto(`http://127.0.0.1:${server.address().port}/parity.html`);
      const out = await page.evaluate(async (entries) => {
        const found = { tauri: "__TAURI_INTERNALS__" in window || "__TAURI__" in window, forms: {} };
        for (const e of entries) {
          const b = e.browser;
          if (b.form === "api") {
            const at = b.api.split(".").reduce((o, k) => (o == null ? undefined : o[k]), window);
            found.forms[e.id] = typeof at;
            // Where this engine lacks the API, the page must refuse by the listed name, not fail unnamed.
            if (typeof at !== "function" && b.refusedBy) {
              const mod = await import(`./${b.refusedBy.module}`);
              try { await mod[b.refusedBy.export]({ resume: async () => {} }, () => {}); found.forms[e.id] = "not refused"; }
              catch (error) { found.forms[e.id] = error.code === b.refusal ? "refused" : `refused unnamed: ${error.code ?? error.message}`; }
            }
          } else if (b.form === "module") {
            const mod = await import(`./${b.module}`);
            found.forms[e.id] = typeof mod[b.export];
          } else found.forms[e.id] = b.form;
        }
        return found;
      }, list.capabilities);
      assert.equal(out.tauri, false, "a plain tab has no Tauri");
      for (const e of list.capabilities) {
        const ok = out.forms[e.id] === "function" || (e.browser.refusal && out.forms[e.id] === "refused");
        assert.ok(ok, `${name}: ${e.id}'s tab form (${e.browser.api ?? e.browser.module}) is ${out.forms[e.id]}`);
        if (out.forms[e.id] === "refused") console.log(`# ${name}: ${e.id} is refused by name, ${e.browser.refusal}`);
      }
    } finally { await browser.close(); }
  });
}
