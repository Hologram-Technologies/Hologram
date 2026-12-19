// Q's harness in Chromium, Firefox and WebKit (docs/Q-HARNESS.md): a plugin added from the AI settings is verified
// in the page, kept by its label, there again after a reload, called warm well under 50 ms, and removed in one click;
// the chat panel shows Q's helpers as Cursor shows background agents, with Keep and Undo, and a proposed skill with
// Keep skill. The settings page runs under the shell page's own policy (Trusted Types required).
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
const POLICY = "default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self'; worker-src 'self' blob:; require-trusted-types-for 'script'; trusted-types holospace";
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/plugins-test.html") { response.setHeader("content-type", "text/html"); response.setHeader("content-security-policy", POLICY); return response.end("<!doctype html><meta charset=\"utf-8\"><title>plugins</title><div id=\"root\"></div>"); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".html": "text/html", ".css": "text/css" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

const open = (page) => page.evaluate(async () => {
  const { onDemandOf, openKernels } = await import("./kernel.mjs");
  const { bestBacking, openStore } = await import("./store.mjs");
  const { scriptURL } = await import("./trusted-types.mjs");
  const { agentPanel, secretsOf } = await import("./agent-panel.mjs");
  const { readSettings, writeSettings } = await import("./agent-grants.mjs");
  const { openPlugins } = await import("./agent-plugins.mjs");
  const bytes = async (p) => new Uint8Array(await (await fetch(p)).arrayBuffer());
  const pinned = await (await fetch("kernels/kernel.json")).json();
  const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
  const store = openStore(await bestBacking(), kernels);
  const space = `blake3:${"ab".repeat(32)}`;
  const EMPTY = { schema: (await import("./agent-grants.mjs")).SETTINGS_SCHEMA, models: [], privacy: "private", allowed: "write", budget: { perDay: 200000 }, mcp: [], secrets: [] };
  if (!(await readSettings(store, space))) await writeSettings(store, space, EMPTY);
  // As the home page makes it (agents.mjs pluginsOf): kept in the settings, by label.
  const plugins = openPlugins({ kernels, store, records: (await readSettings(store, space))?.plugins ?? [], settings: async () => ({ allowed: "write", hosts: [], trust: "granted" }),
    onChange: async (records) => writeSettings(store, space, { ...(await readSettings(store, space)), plugins: records }) });
  globalThis.plugins = plugins;
  const secrets = secretsOf(new Worker(scriptURL("./secret-worker.mjs"), { type: "module" }));
  // A catalogue of one skill, served from this page (no network): a skill is added only as its pinned blob.
  const { openCatalogue, addSkill, gitBlob } = await import("./agent-catalogue.mjs");
  const { ask } = await import("./agent-kernel.mjs");
  const md = "---\nname: release-notes\ndescription: Write release notes from the changes since the last tag.\n---\n\nMost important first.\n";
  const record = { kind: "skill", name: "release-notes", title: "Release notes", does: "Write release notes from the changes since the last tag", source: "skillz", repo: "Knapp-Kevin/skillz", commit: "8".repeat(40), path: "skills/authored/release-notes/SKILL.md", blob: await gitBlob(new TextEncoder().encode(md)), licence: "MIT", runs: "tab" };
  const catalogue = openCatalogue({ load: () => ({ schema: "hologram/catalogue/1", counts: {}, records: [record, { kind: "plugin", name: "mem0", title: "mem0", does: "Memory notes provider", source: "hermes", licence: "see its repository", runs: "machine" }] }) });
  globalThis.panel = await agentPanel({ root: document.getElementById("root"), secrets, store, space, plugins, kit: () => fetch("plugins/surface-kit.holo").then((r) => r.arrayBuffer()),
    catalogue, addSkill: () => addSkill({ kernels, store, record, fetch: async () => new Response(md), ask }) });
});
const listed = (page) => page.evaluate(() => [...document.querySelectorAll("#agent-plugins li span")].map((s) => s.textContent));

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a plugin is added from the AI settings, verified in the page, kept across a reload, called warm, removed in one click`, { timeout: 300_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await (await browser.newContext()).newPage();
      const violations = [];
      page.on("console", (m) => { if (/trusted|content security policy|refused/i.test(m.text()) && !/unknown directive/i.test(m.text())) violations.push(m.text()); });
      await page.goto(`${base}/plugins-test.html`);
      await open(page);
      // The section is the model's (AiSettingsSurface.lex.tex): its heading, its words and its two buttons.
      assert.ok(await page.locator("h3", { hasText: "Plugins" }).count());
      await page.getByRole("button", { name: "Add surface-kit" }).click();
      await page.waitForFunction(() => document.querySelectorAll("#agent-plugins li").length === 1, null, { timeout: 120_000 });
      assert.deepEqual(await listed(page), ["surface-kit: kit.card (write), kit.stat (write), kit.guide (read)"]);
      assert.match(await page.textContent("#agent-status"), /surface-kit is installed/);
      const times = await page.evaluate(async () => {
        const [p] = await globalThis.plugins.list();
        await globalThis.plugins.call(p.label, "kit.card", { id: "warm", text: "Warm" });
        const t = [];
        for (let i = 0; i < 20; i += 1) { const t0 = performance.now(); await globalThis.plugins.call(p.label, "kit.card", { id: `c${i}`, text: "Card" }); t.push(performance.now() - t0); }
        return t.sort((a, b) => a - b);
      });
      console.log(`${name}: plugin tool call warm p50 ${times[10].toFixed(2)} ms, p95 ${times[18].toFixed(2)} ms`);
      assert.ok(times[18] < 50, `p95 ${times[18]} ms`);
      await page.reload();
      await open(page);
      await page.waitForFunction(() => document.querySelectorAll("#agent-plugins li").length === 1, null, { timeout: 120_000 });
      assert.deepEqual(await listed(page), ["surface-kit: kit.card (write), kit.stat (write), kit.guide (read)"], "kept by its label, opened and verified again");
      await page.click("#agent-plugins button[data-plugin=surface-kit]");
      await page.waitForFunction(() => document.querySelectorAll("#agent-plugins li").length === 0);
      assert.deepEqual(await page.evaluate(async () => (await globalThis.plugins.tools()).length), 0);
      assert.deepEqual(violations, []);
    } finally { await browser.close(); }
  });

  test(`${name}: Skills in the AI settings: one search, each result saying where it runs, a skill added in one click and removed in one`, { timeout: 300_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await (await browser.newContext()).newPage();
      const violations = [];
      page.on("console", (m) => { if (/trusted|content security policy|refused/i.test(m.text()) && !/unknown directive/i.test(m.text())) violations.push(m.text()); });
      await page.goto(`${base}/plugins-test.html`);
      await open(page);
      assert.ok(await page.locator("h3", { hasText: "Skills" }).count());
      assert.deepEqual(await page.$$eval("#agent-self-improve option", (o) => o.map((x) => x.value)), ["off", "on"]);
      await page.fill("#agent-skill-query", "release notes");
      await page.getByRole("button", { name: "Search" }).click();
      await page.waitForFunction(() => document.querySelectorAll("#agent-skill-results li").length === 2);
      const results = await page.$$eval("#agent-skill-results li span", (s) => s.map((x) => x.textContent));
      assert.match(results[0], /^skill · Release notes: .* runs here: added in one click \(skillz, MIT\)$/);
      assert.match(results[1], /^plugin · mem0: .* needs your machine; not in a tab/);
      await page.click("#agent-skill-results button[data-add=release-notes]");
      await page.waitForFunction(() => document.querySelectorAll("#agent-skills li").length === 1);
      assert.match(await page.textContent("#agent-skills li span"), /^release-notes: Write release notes from the changes since the last tag\. \(Knapp-Kevin\/skillz at 8888888\)$/);
      await page.selectOption("#agent-self-improve", "on");
      await page.click("#agent-limits button[type=submit]");
      await page.waitForFunction(() => document.getElementById("agent-status").textContent === "Saved.");
      assert.equal((await page.evaluate(() => globalThis.panel.settings())).selfImprove, true);
      assert.equal((await page.evaluate(() => globalThis.panel.settings())).skills.length, 1, "a save elsewhere keeps the skills");
      await page.click("#agent-skills button[data-skill=release-notes]");
      await page.waitForFunction(() => document.querySelectorAll("#agent-skills li").length === 0);
      assert.deepEqual(violations, []);
    } finally { await browser.close(); }
  });

  test(`${name}: the chat panel lists Q's helpers with Keep and Undo, and a proposed skill with Keep skill`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await (await browser.newContext()).newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.goto(`${base}/agents-panel.html`);
      await page.waitForSelector("#app textarea, #app [contenteditable]");
      const tell = (data) => page.evaluate((d) => window.postMessage(d, location.origin), data);
      await tell({ type: "helpers", helpers: [
        { id: "explorer-1", role: "explorer", model: "zai-org/GLM-5.3-Flash", goal: "Find the surfaces", state: "running", turns: 0, calls: 0, changed: [] },
        { id: "modeller-2", role: "modeller", model: "claude-opus-5-5", goal: "Write Greeting", state: "done", turns: 2, calls: 3, changed: ["app/src/Greeting.lex.tex"] },
      ] });
      await page.waitForSelector("[data-helper=modeller-2]");
      assert.match(await page.textContent("[data-helper=explorer-1]"), /explorer · zai-org\/GLM-5\.3-Flash.*working…/);
      assert.match(await page.textContent("[data-helper=modeller-2]"), /modeller · claude-opus-5-5.*3 calls, 1 file/);
      assert.deepEqual(await page.$$eval("[data-helper=modeller-2] button", (b) => b.map((x) => x.textContent)), ["Undo", "Keep"]);
      assert.equal(await page.$$eval("[data-helper=explorer-1] button", (b) => b.length), 0, "a helper still working, or one that changed nothing, has nothing to keep");
      await tell({ type: "skill", proposal: { name: "ScreenSkill", when: "A new screen with a title and an add button.", path: "app/src/ScreenSkill.lex.tex", steps: ["surface.patch", "prism.check"], variables: ["screen", "title"] } });
      await page.getByRole("group", { name: "Keep this skill" }).waitFor();
      assert.match(await page.getByRole("group", { name: "Keep this skill" }).textContent(), /Keep the skill ScreenSkill\?.*It takes: screen, title\./);
      await tell({ type: "skill", adopted: { answer: "load", checks: [] } });
      await page.getByText("Kept the skill ScreenSkill").waitFor();
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
