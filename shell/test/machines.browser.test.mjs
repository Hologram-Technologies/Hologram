// machines.html in Chromium, Firefox and WebKit (docs/COMPUTE-KUBERNETES-PHASE-C.md): the Machines and Clusters page
// over the real fleet kernel, opened by the page itself.
//
//   1. in a tab with no host that runs machines: the page says so, and offers nothing to act on;
//   2. with a driver: a cluster of two is formed, its nodes and pools are shown, a node is added and one removed;
//   3. a refusal is shown by the kernel's name for it: the server may not be removed while other nodes remain.
//
// The driver is a stand-in put on the page before its script runs: no machine runs in this test, and nothing here
// shows that one can. What it shows is that the page reaches the tools, the tools reach the kernel in a browser, and
// the rows are the record's. The shell is served from this folder on loopback. Playwright is taken from the global
// install (PLAYWRIGHT_MODULE overrides where).
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { noting } from "./page-errors.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".holo": "application/octet-stream", ".wasm": "application/wasm" };

const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname.replace(/\/$/, "/index.html");
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    const body = await readFile(path);
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/machines.html`;
test.after(() => server.close());

/** The stand-in driver, as source for the page: machines are rows in a list, and a command answers status 0. */
const driver = () => {
  const made = [];
  let record = null;
  globalThis.hologramMachines = {
    list: async () => made.map((m) => ({ id: m.id, state: "running", kind: "node" })),
    create: async ({ seat }) => { const m = { id: `m${seat}`, owner: "ada", image: "ab".repeat(32) }; made.push(m); return m; },
    run: async (id, command) => ({ status: 0, out: command.startsWith("kubectl get nodes") ? made.map((m) => `${m.id} Ready`).join("\n") : "" }),
    remove: async (id) => { made.splice(made.findIndex((m) => m.id === id), 1); return true; },
    node: async () => ({ owner: "ada", image: "ab".repeat(32) }),
    record: async () => record,
    keep: async (next) => { record = next; },
    token: async () => "a".repeat(48),
  };
};

// A browser job installs one engine and names it in BROWSERS; with none named, all three run.
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: with no host that runs machines the page says so and offers nothing`, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", noting(errors));
      await page.goto(url);
      await page.waitForFunction(() => window.machines?.ready || window.machines?.error, null, { timeout: 60_000 });
      assert.equal(await page.evaluate(() => window.machines.error), null);
      assert.match(await page.textContent("#status"), /desktop app/);
      for (const id of ["machines", "cluster", "create"]) assert.equal(await page.isHidden(`#${id}`), true, `${id} is not offered`);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  test(`${name}: with a driver a cluster is formed, shown, grown and shrunk, and a refusal is the kernel's by name`, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", noting(errors));
      await page.addInitScript(driver);
      await page.goto(url);
      await page.waitForFunction(() => window.machines?.ready || window.machines?.error, null, { timeout: 60_000 });
      assert.equal(await page.evaluate(() => window.machines.error), null);
      assert.equal(await page.isVisible("#create"), true, "with no cluster yet, forming one is offered");
      const outcome = async (pattern) => { await page.waitForFunction((source) => new RegExp(source).test(document.getElementById("outcome").textContent), pattern.source, { timeout: 60_000 }); return page.textContent("#outcome"); };

      await page.fill("#nodes", "2");
      await page.click("#create button");
      assert.equal(await outcome(/^Cluster formed/), "Cluster formed: node-1, node-2");
      await page.waitForSelector("#node-list li:nth-child(2)");
      assert.match(await page.textContent("#node-list li:nth-child(1)"), /^node-1: server, seat 1, 10\.0\.3\.1, pool default, machine m1/);
      assert.match(await page.textContent("#pool-list"), /default: 2 of 1 to 32 nodes, standard/);
      assert.match(await page.textContent("#reported"), /m1 Ready/);
      assert.equal(await page.isHidden("#create"), true, "a second cluster is not offered");

      await page.click("#add");
      assert.equal(await outcome(/^Added/), "Added node-3 at seat 3");
      await page.waitForSelector("#node-list li:nth-child(3)");

      // The server leaves last: the refusal is shown by its name, and the record is as it was.
      await page.click("#node-list li:nth-child(1) button");
      assert.match(await outcome(/refused/), /^cluster\.remove refused, cluster\.server: the server leaves last/);
      assert.equal(await page.locator("#node-list li").count(), 3);

      await page.click("#node-list li:nth-child(2) button");
      assert.equal(await outcome(/^Removed/), "Removed node-2");
      await page.waitForFunction(() => document.querySelectorAll("#node-list li").length === 2);
      assert.deepEqual(await page.evaluate(() => window.machines.view.cluster.nodes.map((n) => n.name)), ["node-1", "node-3"]);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
