// GitHub import in Chromium, Firefox and WebKit, through @holospace/api, from GitHub itself (GITHUB_WITNESS=1: it
// needs the network and three of the hour's 60 unauthenticated API calls per browser), under space.html's Content
// Security Policy, the page apps run in: the REST API and raw.githubusercontent.com answer a page's fetch, each file
// is held to its git id, the tree word admits the tree, and what was imported runs.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { noting } from "./page-errors.mjs";

const witness = Boolean(process.env.GITHUB_WITNESS);
const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = witness ? await import(pathToFileURL(moduleAt).href) : null;
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const policy = /<meta http-equiv="Content-Security-Policy" content="[^"]+">/.exec(await readFile(join(root, "space.html"), "utf8"))[0];
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/github.html") { response.setHeader("content-type", types[".html"]); return response.end(`<!doctype html>${policy}<meta charset="utf-8"><title>github</title>`); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
test.after(() => server.close());

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a GitHub repository imported in the tab, each file held to its git id, then run`, { skip: !witness && "set GITHUB_WITNESS=1 to reach GitHub" }, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", noting(errors));
      await page.goto(`http://127.0.0.1:${server.address().port}/github.html`);
      const out = await page.evaluate(async () => {
        const { WebContainer } = await import("./api.mjs");
        const c = await WebContainer.boot();
        const report = await c.holospace.importGitHub("https://github.com/octocat/Spoon-Knife");
        const html = await c.fs.readFile("index.html", "utf-8");
        const p = await c.spawn("node", ["-e", "console.log(require('fs').readdirSync('.').sort().join(','))"]);
        let listed = ""; await p.output.pipeTo(new WritableStream({ write(d) { listed += d; } }));
        c.teardown();
        return { report, title: /<title>([^<]*)<\/title>/.exec(html)?.[1], listed: listed.trim() };
      });
      t.diagnostic(`${name}: ${out.report.files} files at ${out.report.commit.slice(0, 8)} in ${out.report.ms} ms`);
      assert.match(out.report.commit, /^[0-9a-f]{40}$/);
      assert.equal(out.report.fetched, out.report.files);
      assert.equal(out.listed, "README.md,index.html,styles.css");
      assert.ok(out.title);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
