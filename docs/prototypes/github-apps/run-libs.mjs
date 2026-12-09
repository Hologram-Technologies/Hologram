// usage: node run-libs.mjs   (the three servers of serve.mjs must be running)
// A browser WITH a service worker: opens apps that name outside libraries through the card, and looks inside the app.
import { createRequire } from "node:module";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const require = createRequire(process.env.NODE_GLOBAL_MODULES ?? "/usr/lib/node_modules/"), { chromium } = require("playwright");
const APPS = process.argv.length > 2 ? process.argv.slice(2) : ["sindresorhus/screenfull", "icecreamyou/html5-canvas-game-boilerplate", "cykod/alieninvasion"];
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "holo-libs-")), { headless: true, viewport: { width: 1280, height: 900 } });
const page = context.pages()[0] ?? (await context.newPage()), out = { browser: context.browser()?.version() ?? "chromium", apps: [] };
const requests = []; page.on("request", (r) => requests.push(r.url()));
const answers = []; page.on("response", (r) => { if (r.url().includes("/lib/")) answers.push([r.status(), r.headers()["content-type"]]); });
for (const address of APPS) {
  const row = { address }; try {
    await page.goto("http://127.0.0.1:8394/widget.html"); await page.waitForSelector("html[data-ready='1']", { timeout: 20000 });
    await page.fill("#github .gh-field", address); await page.waitForFunction(() => document.querySelectorAll("#github .g-row").length === 1); await page.waitForTimeout(600);
    const errors = []; const onError = (e) => errors.push(String(e).slice(0, 120)); page.on("pageerror", onError);
    requests.length = 0; answers.length = 0; const t = Date.now(); await page.click("#github .g-row"); await page.waitForFunction(() => lab.github.opens.length > 0, null, { timeout: 90000 });
    row.open = await page.evaluate(() => { const o = lab.github.opens.at(-1); return o; }); row.pressToOpenMs = Date.now() - t; await page.waitForTimeout(2500);
    const frame = page.frames().find((f) => f.url().includes("/run/"));
    row.worker = frame ? await frame.evaluate(() => !!navigator.serviceWorker?.controller) : null;
    row.inside = frame ? await frame.evaluate(() => ({ title: document.title, nodes: document.querySelectorAll("*").length, text: (document.body?.innerText ?? "").trim().slice(0, 60), jQuery: typeof window.jQuery, scripts: [...document.scripts].map((s) => s.getAttribute("src")).filter(Boolean).map((s) => s.slice(0, 30)), sheets: [...document.querySelectorAll("link[rel~=stylesheet]")].map((l) => [l.getAttribute("href").slice(0, 30), !!l.sheet]), fonts: [...document.fonts].map((f) => [f.family, f.status]) })) : null;
    row.bar = await page.textContent(".gh-facts").catch(() => null); row.libAnswers = [...answers];
    row.outsideAfterKeep = requests.filter((u) => /^https?:/.test(u) && !u.startsWith("http://127.0.0.1:839")).map((u) => new URL(u).host).filter((h, i, a) => a.indexOf(h) === i);
    row.errors = errors; page.off("pageerror", onError);
  } catch (error) { row.failed = String(error?.message ?? error).slice(0, 200); }
  out.apps.push(row);
}
console.log(JSON.stringify(out, null, 1)); await context.close();
