// A holospace with no app named, in Chromium, Firefox and WebKit: it opens on a start page drawn as an editor's own
// window with nothing open (the Explorer, a Welcome tab, a status bar), one screen that is never scrolled, with no
// bar above it; "New Project" opens the starter app this release carries, verified like any other, still with no bar.
// Playwright is taken from the global install (PLAYWRIGHT_MODULE overrides where).
// Run `npm run precache` first, as for test/browser.test.mjs.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { labelOf } from "../store.mjs";
import { noting } from "./page-errors.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".holo": "application/octet-stream", ".wasm": "application/wasm" };
// The starter taken away on purpose: a project page that cannot open what it is for.
let away = false;
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname.replace(/\/$/, "/index.html");
    // No editor is pinned here and no domain set: the page under test is the shell's own.
    if (pathname === "/ide.json" || pathname === "/origin.json") { response.statusCode = 404; return response.end("none"); }
    if (away && pathname === "/starter/app.holo") { response.writeHead(404, { "cache-control": "no-store" }); return response.end(); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;
test.after(() => server.close());
const starter = labelOf(new Uint8Array(await readFile(join(root, "starter/app.holo"))));

// The starter is the standard template, built: the holo the toolchain's own tests name, with the project it was
// built in beside it, in the form the editor reads.
test("the starter this release carries is the standard template's app, with its project beside it", async () => {
  const pinned = /TEMPLATE_HOLO = "(blake3:[0-9a-f]{64})"/.exec(await readFile(join(root, "test/toolchain.test.mjs"), "utf8"))?.[1];
  assert.equal(starter, pinned, "starter/app.holo is the holo `npx prism-code init` and `build` make");
  const project = JSON.parse(await readFile(join(root, "starter/workspace.json"), "utf8"));
  assert.deepEqual([project.schema, project.model], ["prism/template-workspace/1", "app"]);
  const paths = project.files.map((file) => file.path);
  for (const needed of ["prism.toml", "app/lexlean.toml", "app/src/App.lex.tex", "model/ids.toml"]) assert.ok(paths.includes(needed), `${needed} is in the project`);
  assert.ok(project.files.every((file) => typeof file.text === "string" && !file.path.split("/").includes("..")));
});

// Whether the start page is all on the screen: its window fills the page exactly, and there is nothing to scroll to.
const fitted = () => {
  const page = document.documentElement;
  const box = (id) => { const at = document.getElementById(id).getBoundingClientRect(); return [Math.round(at.left), Math.round(at.top), Math.round(at.right), Math.round(at.bottom)]; };
  return { window: [innerWidth, innerHeight], welcome: box("welcome"), status: box("wb-status"), scrolls: page.scrollWidth > innerWidth || page.scrollHeight > innerHeight || getComputedStyle(document.body).overflow !== "hidden" };
};

// A page opened anew at an address: a link that differs only after the # does not load the page again by itself.
// 90 s for the load, not the default 30: WebKit on a runner under load has timed out here on three runs of three
// different pull requests, and passed when run again.
const fresh = async (page, address) => { await page.goto("about:blank"); await page.goto(address, { timeout: 90_000 }); };

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a holospace with no app named opens on an editor's start page that fits the window and is never scrolled`, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const errors = [];
      page.on("pageerror", noting(errors));
      await page.goto(`${url}space.html`);
      await page.waitForFunction(() => window.holospace?.ready === true, null, { timeout: 60_000 });
      assert.deepEqual(await page.evaluate(() => [window.holospace.welcome, window.holospace.error, document.getElementById("welcome").hidden]), [true, null, false]);
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains("studio")), true);
      assert.equal(await page.locator("prism-frame").isVisible().catch(() => false), false, "no bar is drawn above the start page");
      assert.deepEqual(await page.evaluate(() => window.holospace.start), { asked: "nothing", setting: "shown", choice: "none", answer: "welcome" }, "the kernel said to show it");
      // The window's parts, in the words a person reads.
      assert.deepEqual(await page.locator("#wb-columns h2").allTextContents(), ["Start", "Recent", "Walkthroughs"]);
      assert.deepEqual((await page.locator("#wb-columns ul .link").allTextContents()).map((text) => text.trim()), ["New Project...", "Open File...", "Open Link..."]);
      assert.deepEqual(await page.locator("#wb-side .action").allTextContents(), ["New Project", "Open File", "Open Link"]);
      assert.match(await page.locator("#wb-side h3").first().textContent(), /No Project Opened/);
      assert.match(await page.locator("#wb-recent").textContent(), /You have no recent projects/);
      assert.equal(await page.locator("#welcome-show").isChecked(), true);
      for (const [width, height] of [[1920, 1080], [1440, 900], [1280, 600], [1024, 480], [768, 1024], [375, 667], [320, 480]]) {
        await page.setViewportSize({ width, height });
        const at = await page.evaluate(fitted);
        assert.deepEqual([at.welcome, at.status[3], at.scrolls], [[0, 0, width, height], height, false], `at ${width} by ${height}: ${JSON.stringify(at)}`);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      // "Open Link" is the box at the top of the window; with nothing typed it says what it takes.
      await page.locator("#wb-side [data-do='link']").click();
      assert.equal(await page.evaluate(() => document.activeElement?.id), "welcome-name");
      assert.match(await page.locator("#welcome-name").getAttribute("placeholder"), /Paste a link/);
      await page.keyboard.press("Enter");
      assert.match(await page.locator("#welcome-said").textContent(), /Paste a link/);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  test(`${name}: the home's IDE link (space.html#new) opens a new, empty project, as the kernel answers New Project, and each visit to it is another`, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const errors = [];
      page.on("pageerror", noting(errors));
      const visit = async () => {
        await page.goto("about:blank");
        // The bare root opens the agent-first home (home.mjs; held by test/agents.browser.test.mjs). #new is its IDE link.
        await page.goto(`${url}space.html#new`);
        await page.waitForFunction(() => globalThis.holospace && (window.holospace.verdict != null || window.holospace.error != null), null, { timeout: 120_000 });
        assert.equal(new URL(page.url()).pathname, "/space.html", "the link opens space.html");
        assert.deepEqual(await page.evaluate(() => [window.holospace.verdict, window.holospace.error, window.holospace.welcome ?? false]), ["verified", null, false]);
        assert.deepEqual(await page.evaluate(() => window.holospace.start), { asked: "nothing", setting: "shown", choice: "new", answer: "project" }, "the kernel said what a new project asked for by its link does");
        const asked = new URLSearchParams(new URL(page.url()).hash.slice(1));
        assert.deepEqual([[...asked.keys()], asked.get("app"), asked.get("holo"), /^[0-9a-f]{64}$/.test(asked.get("new"))], [["app", "holo", "edit", "new"], starter, "./starter/app.holo", true]);
        await page.waitForFunction(() => window.holospace.terminal?.workspace != null, null, { timeout: 120_000 });
        assert.deepEqual(await page.evaluate(async () => (await window.holospace.terminal.workspace.readDirectory("")).map((entry) => entry.name)), [], "its workspace is empty: the editor opens on its start view");
        return asked.get("new");
      };
      const first = await visit();
      assert.notEqual(await visit(), first);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });

  test(`${name}: New Project opens the starter app, verified, with no bar; the link opens it again; the start page can be turned off`, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.goto(`${url}space.html`);
      await page.waitForFunction(() => window.holospace?.ready === true && window.holospace.welcome === true, null, { timeout: 60_000 });
      await page.locator("#wb-columns [data-do='new']").first().click();
      await page.waitForFunction(() => window.holospace.verdict !== null || window.holospace.error !== null, null, { timeout: 120_000 });
      assert.deepEqual(await page.evaluate(() => window.holospace.start), { asked: "nothing", setting: "shown", choice: "new", answer: "project" }, "the kernel said what the choice does");
      assert.deepEqual(await page.evaluate(() => [window.holospace.verdict, window.holospace.error]), ["verified", null]);
      const asked = new URLSearchParams(new URL(page.url()).hash.slice(1));
      assert.deepEqual([asked.get("app"), asked.get("holo"), asked.has("edit"), /^[0-9a-f]{64}$/.test(asked.get("new"))], [starter, "./starter/app.holo", true, true], "the link names the project by its own ID, so a reload opens it again");
      // A new project is a holospace of its own, and empty: nothing of the starter, or of another project, is in it.
      const workspaceOf = () => page.evaluate(async () => [window.holospace.app.id, (await window.holospace.terminal.workspace.readDirectory("")).map((e) => e.name)]);
      await page.waitForFunction(() => window.holospace?.terminal?.workspace, null, { timeout: 60_000 });
      const [firstId, firstFiles] = await workspaceOf();
      assert.deepEqual(firstFiles, [], "a new project's workspace is empty");
      await page.evaluate(() => window.holospace.terminal.workspace.writeFile("mine.txt", new TextEncoder().encode("mine")));
      assert.deepEqual(await page.evaluate(() => [document.getElementById("welcome").hidden, document.documentElement.classList.contains("welcome"), document.documentElement.classList.contains("studio")]), [true, false, true]);
      assert.equal(await page.locator("prism-frame").isVisible().catch(() => false), false, "no bar is drawn above a project begun from the start page");
      // With no editor pinned here the page shows the app itself, under its own small bar.
      await page.waitForFunction(() => document.getElementById("view").offsetHeight > 0, null, { timeout: 30_000 });
      assert.match(await page.locator("#studio-verdict").textContent(), /Verified/);
      await fresh(page, page.url());
      await page.waitForFunction(() => window.holospace?.verdict !== null && window.holospace?.verdict !== undefined, null, { timeout: 120_000 });
      assert.deepEqual(await page.evaluate(() => [window.holospace.verdict, window.holospace.welcome ?? false, document.documentElement.classList.contains("studio")]), ["verified", false, true]);
      await page.waitForFunction(() => window.holospace?.terminal?.workspace, null, { timeout: 60_000 });
      assert.deepEqual(await workspaceOf(), [firstId, ["mine.txt"]], "the link opens the same project, with what was put there");
      // Another New Project is another holospace, empty.
      await fresh(page, `${url}space.html#welcome`);
      await page.waitForFunction(() => window.holospace?.welcome === true, null, { timeout: 60_000 });
      await page.locator("#wb-columns [data-do='new']").first().click();
      await page.waitForFunction(() => window.holospace?.terminal?.workspace, null, { timeout: 120_000 });
      const [secondId, secondFiles] = await workspaceOf();
      assert.notEqual(secondId, firstId, "each New Project is a holospace of its own");
      assert.deepEqual(secondFiles, []);
      // A project begun here is said under Recent, and "Show welcome page on startup", unticked, goes straight to it.
      await fresh(page, `${url}space.html#welcome`);
      await page.waitForFunction(() => window.holospace?.welcome === true, null, { timeout: 60_000 });
      assert.equal((await page.locator("#wb-recent").textContent()).trim(), "My project");
      await page.locator("#welcome-show").uncheck();
      await fresh(page, `${url}space.html`);
      await page.waitForFunction(() => window.holospace?.verdict !== null && window.holospace?.verdict !== undefined, null, { timeout: 120_000 });
      assert.deepEqual(await page.evaluate(() => [window.holospace.verdict, window.holospace.welcome ?? false]), ["verified", false], "with the start page turned off, nothing named is a project at once");
      assert.deepEqual(await page.evaluate(() => window.holospace.start), { asked: "nothing", setting: "hidden", choice: "none", answer: "project" });
      // #welcome still shows the start page.
      await fresh(page, `${url}space.html#welcome`);
      await page.waitForFunction(() => window.holospace?.welcome === true, null, { timeout: 60_000 });
      assert.equal(await page.locator("#welcome-show").isChecked(), false);
    } finally { await browser.close(); }
  });

  test(`${name}: a project that cannot be opened says so in plain words, goes back, and opens on another try`, async () => {
    const browser = await playwright[name].launch();
    away = true;
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      const refused = () => page.waitForFunction(() => document.getElementById("failed")?.hidden === false, null, { timeout: 60_000 });
      await page.goto(`${url}space.html#new`);
      await refused();
      assert.deepEqual(await page.locator("main > :visible").evaluateAll((parts) => parts.map((part) => part.id)), ["failed"], "nothing else is left on the page");
      assert.equal(await page.locator("#failed h1").textContent(), "This couldn't be opened");
      assert.equal(await page.locator("#failed").getAttribute("role"), "alert");
      assert.equal(await page.locator("#failed-why").isVisible(), false, "the reason waits under Details");
      await page.locator("#failed summary").click();
      assert.match(await page.locator("#failed-why").textContent(), /starter\/app\.holo answered 404 \(space\.starter\)/);
      assert.equal(await page.evaluate(() => window.holospace.error), "space.starter");
      await page.locator("#failed-back").click();
      await page.waitForURL(url);
      await fresh(page, `${url}space.html#new`);
      await refused();
      away = false;
      await page.locator("#failed-again").click();
      await page.waitForFunction(() => window.holospace?.verdict != null, null, { timeout: 120_000 });
      assert.deepEqual(await page.evaluate(() => [window.holospace.verdict, window.holospace.error, document.getElementById("failed").hidden]), ["verified", null, true]);
    } finally { away = false; await browser.close(); }
  });
}
