// The status badge of the homepage, on the site as it is served: once the page has booted, it must say Verified, which
// it says only when the boot app's bytes are the pinned ones, Lean's kernel has proved its theorems again in the page,
// and the app answers every boot decision as the page did (home.mjs `verifyBoot`). The same site with one byte of the
// boot app changed must say so instead. A site whose page could not prove its own boot app was built on 2026-12-15 and
// every test passed, because none read the badge.
//
// It needs the assembled site, boot app included, which only pages.yml makes, so run.mjs names it held out and
// pages.yml runs it by name. A site that is not there is a failure, never a skip:
//   HOLOGRAM_SITE=<the site's folder> node --test test/home-badge.browser.test.mjs
// Playwright is taken from the global install (PLAYWRIGHT_MODULE overrides where); BROWSERS names the engines.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import test from "./browser-test.mjs";

assert.ok(process.env.HOLOGRAM_SITE, "HOLOGRAM_SITE names the assembled site's folder");
const site = resolve(process.env.HOLOGRAM_SITE);
const app = await readFile(join(site, "home/app.holo"));
const changed = Buffer.from(app);
changed[changed.length >> 1] ^= 1;

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".holo": "application/octet-stream", ".wasm": "application/wasm" };

/** The site served from an address of its own, with `boot` as its boot app's bytes: { url, close }. */
async function serve(boot) {
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname).replace(/\/$/, "/index.html");
      const path = resolve(site, "." + pathname);
      assert.ok(path.startsWith(site + sep));
      const body = pathname === "/home/app.holo" ? boot : await readFile(path);
      response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
      response.end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => { server.closeAllConnections(); server.close(); } };
}

/** What the badge ends on, and the boot log's lines: waits until the check has ended, not for a time. */
async function badgeOf(engine, boot) {
  const served = await serve(boot);
  const browser = await playwright[engine].launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(served.url, { timeout: 90_000 });
    const read = () => page.evaluate(() => ({
      state: document.getElementById("proof")?.dataset.state,
      text: document.getElementById("proof")?.dataset.text,
      log: [...document.querySelectorAll("#log > span:not(.tip)")].map((line) => line.textContent.trim()),
    }));
    const ended = await page.waitForFunction(() => ["ok", "fail"].includes(document.getElementById("proof")?.dataset.state), null, { timeout: 180_000, polling: 100 }).then(() => true, () => false);
    const badge = await read();
    assert.ok(ended, `the badge never left ${badge.state} "${badge.text}"; the boot log's last line: ${badge.log.at(-1)}`);
    return badge;
  } finally { await browser.close(); served.close(); }
}

for (const engine of (process.env.BROWSERS ?? "chromium").split(",")) {
  test(`${engine}: the homepage ends on Verified, its boot app proved again in the page`, async (t) => {
    const { state, text, log } = await badgeOf(engine, app);
    assert.deepEqual([state, text], ["ok", "Verified"], `the boot log's last line: ${log.at(-1)}`);
    const proved = log.map((line) => /proved the boot app's (\d+) theorems again/.exec(line)).find(Boolean);
    assert.ok(Number(proved?.[1]) > 0, `the log says how many theorems were proved again: ${log.slice(-4).join(" | ")}`);
    t.diagnostic(`${engine}: ${proved[1]} theorems proved again; ${log.at(-1)}`);
  });

  test(`${engine}: with one byte of its boot app changed, the homepage says the app does not match its κ`, async () => {
    const { state, text, log } = await badgeOf(engine, changed);
    assert.deepEqual([state, text], ["fail", "Does not match its κ"], `the boot log's last line: ${log.at(-1)}`);
    assert.match(log.at(-1), /Does not match its κ: the boot app's bytes are blake3:[0-9a-f]{64}, not the pinned blake3:[0-9a-f]{64}/);
  });
}
