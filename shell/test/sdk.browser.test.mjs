// @holospace/sdk (sdk.mjs, project.html) in Chromium, Firefox and WebKit, as a page on another origin uses it: the
// host page imports the SDK from the holospace's origin, embeds a project, and drives it through its VM (files,
// dependencies, the editor's view and theme, the preview's URL once the project's server is up); opens one in a new
// tab; and is refused a project id. Two origins: the holospace at 127.0.0.1, the host at localhost.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { servePreview } from "../preview/serve.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".holo": "application/octet-stream" };
// The holospace, as GitHub Pages serves it: any origin may read its files.
const holospace = createServer(async (request, response) => {
  try {
    const path = resolve(root, "." + new URL(request.url, "http://x").pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("access-control-allow-origin", "*");
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
const host = createServer((_request, response) => { response.setHeader("content-type", "text/html"); response.end(`<!doctype html><meta charset="utf-8"><title>host</title><div id="embed"></div>`); });
await Promise.all([new Promise((r) => holospace.listen(0, "127.0.0.1", r)), new Promise((r) => host.listen(0, "localhost", r))]);
// A preview zone on this machine (preview/serve.mjs): the embedded project's server is drawn from it.
const zone = await servePreview({ port: 0 });
test.after(() => { holospace.close(); host.close(); zone.server.close(); });
const HS = `http://127.0.0.1:${holospace.address().port}/`;

const PROJECT = {
  title: "Served",
  template: "node",
  files: {
    "package.json": JSON.stringify({ name: "served", version: "1.0.0", scripts: { start: "node index.js" }, dependencies: {} }),
    "index.js": `require("http").createServer((req, res) => { res.setHeader("content-type", "text/plain"); res.end("hello from " + req.url); }).listen(3000, () => console.log("listening"));`,
    "README.md": "# served\n",
  },
};

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a page on another origin embeds a project, drives it through its VM, opens one in a tab`, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(`host: ${error}`));
      page.on("popup", (popup) => popup.on("pageerror", (error) => errors.push(`popup: ${error}`)));
      await page.goto(`http://localhost:${host.address().port}/`);
      const out = await page.evaluate(async ({ HS, PROJECT, previewZones }) => {
        const sdk = (await import(`${HS}sdk.mjs`)).default;
        const vm = await sdk.embedProject("embed", PROJECT, { openFile: "index.js", height: 480, theme: "dark", previewZones });
        const frame = document.querySelector("iframe");
        let url = null;
        for (let i = 0; i < 200 && !url; i += 1) { url = await vm.preview.getUrl(); if (!url) await new Promise((r) => setTimeout(r, 50)); }
        const deps = await vm.getDependencies();
        await vm.applyFsDiff({ create: { "src/added.js": "export default 1;\n" }, destroy: ["README.md"] });
        const snapshot = await vm.getFsSnapshot();
        await vm.editor.setTheme("light");
        await vm.editor.setView("preview");
        await vm.editor.showSidebar(false);
        await vm.preview.setUrl("/path");
        const after = await vm.preview.getUrl();
        const again = await sdk.connect(frame);
        const refused = await sdk.embedProjectId("x", "some-id").then(() => null, (e) => e.code);
        const bad = await vm.editor.openFile("index.js").then(() => "ok", (e) => e.message);
        return { url, after, deps, files: Object.keys(snapshot).sort(), added: snapshot["src/added.js"], sameVm: again === vm, refused, frameId: frame.id, bad };
      }, { HS, PROJECT, previewZones: [zone.zone] });
      const previewOrigin = new RegExp(`^http://[0-9a-f]{20}--3000\\.localhost:${zone.port}/`);
      assert.match(out.url, previewOrigin, "the project's server at an origin of its own on the zone");
      assert.match(out.after, new RegExp(`${previewOrigin.source}path$`));
      assert.deepEqual(out.deps, {});
      assert.deepEqual(out.files, ["index.js", "package-lock.json", "package.json", "src/added.js"], "README.md removed; the lockfile npm install wrote; nothing of node_modules");
      assert.equal(out.added, "export default 1;\n");
      assert.ok(out.sameVm, "connect gives the VM the embed made");
      assert.equal(out.refused, "sdk.projectid");
      assert.equal(out.frameId, "embed", "the frame takes the element's place and its id");
      assert.equal(out.bad, "ok");
      // The embedded page, as the VM left it.
      const embedded = page.frames().find((f) => f.url().startsWith(`${HS}project.html`));
      const seen = await embedded.evaluate(() => ({ theme: document.documentElement.dataset.theme, view: document.body.dataset.view, sidebar: document.body.dataset.sidebar, status: document.querySelector(".status").textContent, preview: document.querySelector(".screen").textContent, terminal: document.querySelector(".terminal").textContent }));
      assert.deepEqual([seen.theme, seen.view, seen.sidebar], ["light", "preview", "0"]);
      assert.equal(seen.status, "server on port 3000");
      // The preview pane draws the server's page for /path, from its preview origin.
      let drawn = null;
      for (let i = 0; i < 100 && !drawn; i += 1) { drawn = page.frames().find((f) => previewOrigin.test(f.url()) && f.url().endsWith("/path")); if (!drawn) await page.waitForTimeout(100); }
      assert.ok(drawn, "the page itself, framed in the preview pane");
      await drawn.waitForFunction(() => document.body?.textContent === "hello from /path", null, { timeout: 10000 });
      assert.match(seen.terminal, /npm install && npm run start[\s\S]*listening/);
      // openProject: a new tab says hello and is given the project.
      const [popup] = await Promise.all([page.waitForEvent("popup"), page.evaluate(async ({ HS }) => {
        const sdk = (await import(`${HS}sdk.mjs`)).default;
        sdk.openProject({ title: "Opened", template: "javascript", files: { "index.js": "console.log(1)", "index.html": "<p>hi</p>" } }, { openFile: "index.html" });
      }, { HS })]);
      await popup.waitForFunction(() => document.querySelector(".status")?.textContent === "files only", null, { timeout: 30000 });
      const opened = await popup.evaluate(() => ({ title: document.querySelector(".title").textContent, tab: document.querySelector(".tabs [aria-selected=true]")?.textContent, text: document.querySelector("textarea").value }));
      assert.deepEqual(opened, { title: "Opened", tab: "index.html", text: "<p>hi</p>" });
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
