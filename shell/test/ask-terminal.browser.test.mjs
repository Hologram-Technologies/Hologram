// A trial, in Firefox on Debian: is every answer of ask() its own while a Terminal shares the console, and is a command
// line longer than the console is wide answered in time? Each round's answer is printed, so the counts can be read from
// the log. Rounds alternate: a command typed in the Terminal first, only its output waited for; then nothing typed.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { labelOf } from "../store.mjs";
import test from "./browser-test.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".css": "text/css" };
const served = new Map();
const server = createServer(async (request, response) => {
  try {
    const path = resolve(root, "." + new URL(request.url, "http://localhost").pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    const bytes = await readFile(path);
    if (path.endsWith("space.bundle.mjs") || path.endsWith("machine-app.mjs")) served.set(path.slice(root.length), createHash("sha256").update(bytes).digest("hex"));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(bytes);
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;
test.after(() => server.close());
server.unref();   // in a browser this file has no test for, nothing else ends it
const ROUNDS = 30;
const BUDGET_MS = 9 * 60_000;

const open = async (browser, os) => {
  const page = await browser.newPage();
  const address = labelOf(new Uint8Array(await readFile(join(root, "fixtures/holo-linux.holo"))));
  await page.goto(`${url}space.html#app=${address}&holo=./fixtures/holo-linux.holo&os=${os}&kappa=${url}machine/dist/kappa/`);
  await page.waitForFunction(() => window.holospace?.ready === true || window.holospace?.error, null, { timeout: 300_000 });
  assert.equal(await page.evaluate(() => window.holospace.error), null);
  assert.equal(await page.evaluate(() => window.holospace.ask("echo ready")), "ready");
  return page;
};

// The window made wider or narrower while a command runs: the size is told the console as a hidden command, and it hid
// the answer, which fits WebKit's "" in shell test run 49900229983.
for (const name of (process.env.BROWSERS ?? "firefox,webkit").split(",").filter((one) => one === "firefox" || one === "webkit")) {
  test(`${name}: every answer is its own while Debian's Terminal changes size`, { timeout: 13 * 60_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await open(browser, "debian");
      console.log(`# served: ${JSON.stringify([...served])}; ${name} ${browser.version()}`);
      await page.evaluate(() => { window.raw = ""; window.holospace.terminal((text) => { window.raw += text; }); });
      await page.click("#terminal-open");
      await page.waitForFunction(() => document.querySelector("#terminal-screen .xterm-rows")?.textContent.includes("#"), null, { timeout: 60_000 });
      const began = Date.now();
      const tally = {};
      let width = 0;
      const resize = () => page.setViewportSize({ width: 900 + 20 * (++width % 7), height: 600 + 20 * (width % 5) });
      for (let n = 1; n <= 5 * ROUNDS && Date.now() - began < BUDGET_MS; n++) {
        const when = ["before", "during", "after", "asked", "ctrl-c"][n % 5];
        const at = await page.evaluate(() => window.raw.length);
        if (when === "before") await resize();
        // "asked": no command typed, the size changed while the asked one runs.
        if (when === "ctrl-c") { await page.click("#terminal-screen"); await page.keyboard.press("Control+c"); await page.waitForTimeout(500); await resize(); }
        if (when !== "asked" && when !== "ctrl-c") {
          await page.click("#terminal-screen");
          await page.keyboard.type(`sleep 1; echo typed-$((${n}+1000))`);
          await page.keyboard.press("Enter");
          if (when === "during") { await page.waitForTimeout(300); await resize(); }
          await page.waitForFunction(([at, want]) => window.raw.slice(at).includes(want), [at, `typed-${n + 1000}`], { timeout: 60_000 }).catch(() => console.log(`# ${name}, round ${n}: the typed command's output was not shown in 60 s`));
          if (when === "after") await resize();
        }
        const asked = page.evaluate(async ([n, at]) => {
          const began = performance.now();
          const got = await window.holospace.ask(`sleep 1; echo kept-$((${n}+5000)) > /workspace/kept.txt; cat /workspace/kept.txt`).catch((error) => `refused: ${error.code}`);
          return { got, ms: Math.round(performance.now() - began), raw: window.raw.slice(at) };
        }, [n, at]);
        if (when === "asked") { await page.waitForTimeout(n % 2 ? 400 : 0); await resize(); }
        const { got, ms, raw } = await asked;
        const what = got === `kept-${n + 5000}` ? "right" : got === "" ? "empty" : got.startsWith("refused") ? "refused" : "other";
        tally[when] ??= { rounds: 0, right: 0, empty: 0, refused: 0, other: 0 };
        tally[when].rounds++;
        tally[when][what]++;
        console.log(`# ${name}, size changed ${when}, round ${n}: ${what}, ${ms} ms, ${JSON.stringify(got.slice(0, 80))}${what === "right" ? "" : `, printed ${JSON.stringify(raw.slice(0, 1200))}`}`);
      }
      const size = await page.evaluate(() => window.holospace.ask("stty size"));
      const rows = await page.evaluate(() => document.querySelectorAll("#terminal-screen .xterm-rows > div").length);
      console.log(`# ${name}, size counts: ${JSON.stringify(tally)}; the console ends at ${size}, the terminal at ${rows} rows`);
      for (const [when, { rounds, right }] of Object.entries(tally)) assert.equal(right, rounds, when);
      assert.equal(Number(size.split(" ")[0]), rows, "the console was told the last size");
    } finally { await browser.close(); }
  });
}

for (const name of (process.env.BROWSERS ?? "firefox").split(",").filter((one) => one === "firefox")) {
  // Lines a console may not echo as they were typed: what it printed is logged as it came, so a fault can be read.
  for (const os of ["debian", "alpine"]) test(`${name}: ${os} answers long and unusual command lines in time`, { timeout: 8 * 60_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await open(browser, os);
      await page.evaluate(() => { window.raw = ""; window.holospace.terminal((text) => { window.raw += text; }); });
      const x = (n) => "abcdefghi ".repeat(n).trim();
      const lines = [["over 80 columns", `echo ${x(9)}; echo end`, `${x(9)}\nend`], ["over 300", `echo ${x(30)}; echo end`, `${x(30)}\nend`], ["over 1500", `echo ${x(150)}; echo end`, `${x(150)}\nend`],
        ["accent", "echo café", "café"], ["wide letters", "echo 日本語", os === "debian" ? null : "日本語"], ["wide letters over 80", `echo ${"日本語".repeat(30)}`, os === "debian" ? null : "日本語".repeat(30)], ["two spaces", "echo 'a  b' ", "a  b"], ["a prompt's mark", "echo 'a# '", "a# "], ["a tab", "printf 'a\tb\\n'", null], ["a control character", "echo 'x\u0001y'", null]];
      // null: timed, not held to an answer. Debian's bash breaks wide letters' bytes over lines, and the answer has a piece
      // of the echo in it, before this change and after.
      const wrong = [];
      for (const [what, line, right] of lines) {
        const { got, ms, raw } = await page.evaluate(async (line) => {
          const at = window.raw.length, began = performance.now();
          const got = await window.holospace.ask(line).catch((error) => `refused: ${error.code}`);
          const ms = Math.round(performance.now() - began);
          await new Promise((done) => setTimeout(done, 1000));
          return { got, ms, raw: window.raw.slice(at) };
        }, line);
        const well = ms < 25_000 && (right === null || got === right);
        if (!well) wrong.push(what);
        console.log(`# ${os}, ${what}: ${well ? "well" : "WRONG"}, ${ms} ms, answered ${JSON.stringify(got.slice(0, 120))}, printed ${JSON.stringify(raw.slice(0, 1200))}`);
      }
      assert.deepEqual(wrong, []);
    } finally { await browser.close(); }
  });

  test(`${name}: every answer is its own while a command typed in Debian's Terminal is finishing`, { timeout: 15 * 60_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await open(browser, "debian");
      console.log(`# served: ${JSON.stringify([...served])}; ${name} ${browser.version()}`);
      await page.click("#terminal-open");
      await page.waitForFunction(() => document.querySelector("#terminal-screen .xterm-rows")?.textContent.includes("#"), null, { timeout: 60_000 });
      const tally = { typed: { rounds: 0, right: 0, empty: 0, anothers: 0, other: 0 }, plain: { rounds: 0, right: 0, empty: 0, anothers: 0, other: 0 } };
      const began = Date.now();
      for (let n = 1; n <= 2 * ROUNDS && Date.now() - began < BUDGET_MS; n++) {
        const kind = n % 2 ? "typed" : "plain";
        if (kind === "typed") {
          await page.click("#terminal-screen");
          await page.keyboard.type(`echo size-$((${n}+1000))-$(stty size | tr ' ' x)`);
          await page.keyboard.press("Enter");
          await page.waitForFunction((want) => new RegExp(`size-${want}-\\d+x\\d+`).test(document.querySelector("#terminal-screen .xterm-rows")?.textContent ?? ""), n + 1000, { timeout: 120_000 });
        }
        const got = await page.evaluate((n) => window.holospace.ask(`echo kept-$((${n}+5000)) > /workspace/kept.txt; cat /workspace/kept.txt`).catch((error) => `refused: ${error.code}`), n);
        const what = got === `kept-${n + 5000}` ? "right" : got === "" ? "empty" : /(kept|size)-\d/.test(got) ? "anothers" : "other";
        tally[kind].rounds++;
        tally[kind][what]++;
        console.log(`# round ${n}, ${kind}: ${what} ${JSON.stringify(got.slice(0, 80))}`);
        await page.waitForTimeout(1000);
      }
      console.log(`# counts: ${JSON.stringify(tally)}`);
      for (const kind of ["typed", "plain"]) assert.equal(tally[kind].right, tally[kind].rounds, JSON.stringify(tally));
    } finally { await browser.close(); }
  });
}
