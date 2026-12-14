// capture-own.mjs on what a real engine's private take() answers: the page gets one κ name, a change to the page
// changes it, the same page names the same, and an answer shaped by a hostile page is dropped whole.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { captureKeeper, okRecord } from "../capture-own.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const capture = await readFile(new URL("../mirror-capture.js", import.meta.url), "utf8");
const PAGE = `data:text/html,${encodeURIComponent(`<!doctype html><h1>Title</h1><p id="p">one</p><div id="h"></div><input value="typed"><style>p{color:red}</style>`)}`;

// The capture is Chromium's (the app's own webviews are): run in the job that installs it, skipped in the others.
const chromiumOnly = { skip: (process.env.BROWSERS ?? "chromium").split(",").includes("chromium") ? false : "chromium is not this job's engine" };
test("a captured page is named by κ, changes rename it, and the same page names the same", chromiumOnly, async () => {
  const browser = await playwright.chromium.launch();
  try {
    const page = await browser.newPage();
    await page.addInitScript(capture);
    await page.goto(PAGE);
    await page.evaluate(() => document.getElementById("h").attachShadow({ mode: "open" }).innerHTML = "<b>inside</b>");
    const k = captureKeeper();
    assert.ok(k.take(JSON.parse(await page.evaluate(() => window.__holoCapture.take()))));
    const first = k.root();
    assert.match(first, /^blake3:[0-9a-f]{64}$/);
    await page.evaluate(() => { document.getElementById("p").textContent = "two"; });
    const next = await page.evaluate(() => new Promise((r) => setTimeout(() => r(window.__holoCapture.take()), 50)));
    assert.ok(k.take(JSON.parse(next)));
    const second = k.root();
    assert.notEqual(second, first, "a change renames the page");
    await page.evaluate(() => { document.getElementById("p").textContent = "one"; });
    assert.ok(k.take(JSON.parse(await page.evaluate(() => new Promise((r) => setTimeout(() => r(window.__holoCapture.take()), 50))))));
    assert.equal(k.root(), first, "the same page has the same name");
  } finally {
    await browser.close();
  }
});

test("a hostile answer is dropped whole", () => {
  const k = captureKeeper();
  assert.ok(k.take({ root: 1, changed: { 1: ["e", "html", [], [2], null], 2: ["t", "hi"] } }));
  const good = k.root();
  for (const bad of [null, { root: 0, changed: {} }, { root: 1, changed: [] }, { root: 1, changed: { "-1": ["t", "x"] } },
    { root: 1, changed: { 1: ["e", "<script>", [], [], null] } }, { root: 1, changed: { 1: ["e", "p", [["a"]], [], null] } },
    { root: 1, changed: { 1: ["t", "x".repeat(1_000_001)] } }, { root: 1, changed: { 1: ["e", "div", [], [], null, "rules"] } },
    { root: 1, changed: { 1: ["x"] } }]) assert.equal(k.take(bad), false);
  assert.equal(k.dropped, 9);
  assert.equal(k.root(), good, "a dropped answer changes nothing kept");
  assert.ok(okRecord(["e", "style", [], [], null, "p{}"]));
  // a cycle a page fakes does not hang the naming
  const c = captureKeeper();
  assert.ok(c.take({ root: 1, changed: { 1: ["e", "a", [], [2], null], 2: ["e", "b", [], [1], null] } }));
  assert.match(c.root(), /^blake3:/);
});
