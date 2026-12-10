// usage: node run-widget.mjs [--search-only]     (serve.mjs must be running on 8394)
// Drives the GitHub card, standing alone (widget.html), in the Chromium that Playwright already has: a search by
// typing, a press on the first row, the app seen running in its frame of the other origin, Escape, then the same
// press again after a reload (a repeat start), then a repository this tab cannot run. Writes example-widget/.
import { createRequire } from "node:module";
import { writeFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
const require = createRequire(process.env.NODE_GLOBAL_MODULES ?? "/usr/lib/node_modules/"), { chromium } = require("playwright");
const here = (p) => fileURLToPath(new URL(p, import.meta.url)), PAGE = "http://127.0.0.1:8394/widget.html", searchOnly = process.argv.includes("--search-only");
mkdirSync(here("./example-widget/"), { recursive: true });
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "holo-widget-")), { headless: true, viewport: { width: 1280, height: 900 } });
const page = context.pages()[0] ?? (await context.newPage()), out = { browser: context.browser()?.version() ?? "chromium" };
const requests = []; page.on("request", (r) => { if (r.resourceType() !== "image" || !r.url().startsWith("https://")) requests.push(r.url()); });   // row pictures are not counted: they belong to the card, not to starting an app
 const errors = []; page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); }); page.on("pageerror", (e) => errors.push(String(e)));
const outside = () => requests.filter((u) => !u.startsWith("http://127.0.0.1:839") && !u.startsWith("blob:") && !u.startsWith("about:"));
const ready = async () => { await page.goto(PAGE); await page.waitForSelector("html[data-ready='1']", { timeout: 20000 }); };

await ready(); out.readyMs = await page.evaluate(() => lab.github.readyMs);
await page.waitForFunction(() => [...document.querySelectorAll("#github .g-pic")].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 8000 }).catch(() => {});
out.shelf = await page.$$eval("#github .g-row", (rows) => rows.map((r) => [r.getAttribute("aria-label"), r.querySelector("img").naturalWidth, r.querySelector("img").src.split("/").pop()])); await page.screenshot({ path: here("./example-widget/shelf.png"), clip: { x: 0, y: 0, width: 370, height: 330 } });
// Typing, as a person would: the rows follow.
let t = Date.now(); await page.fill("#github .gh-field", ""); await page.type("#github .gh-field", "2048", { delay: 40 });
await page.waitForFunction(() => lab.github.searches.length > 0 || document.querySelector("#github .gh-note").textContent, null, { timeout: 15000 });
out.search = { typedToShownMs: Date.now() - t, last: await page.evaluate(() => lab.github.searches.at(-1) ?? null), note: await page.textContent("#github .gh-note"), rows: await page.$$eval("#github .g-row", (rows) => rows.map((r) => r.textContent.slice(0, 140))) };
out.search.pictures = await page.waitForFunction(() => [...document.querySelectorAll("#github .g-pic")].every((i) => i.complete && i.naturalWidth > 0 && i.offsetWidth === 36), null, { timeout: 8000 }).then(() => "shown", () => "not shown"); out.search.mark = await page.evaluate(() => getComputedStyle(document.querySelector("#github .g-open"), "::before").maskImage.slice(0, 24));
await page.screenshot({ path: here("./example-widget/search.png") });
if (!searchOnly) {
  // A press on the row for gabrielecirulli/2048 (typed as an address, so the test does not depend on the ranking).
  await page.fill("#github .gh-field", "gabrielecirulli/2048"); await page.waitForFunction(() => document.querySelectorAll("#github .g-row").length === 1); await page.waitForTimeout(600); requests.length = 0;
  t = Date.now(); await page.click("#github .g-row"); await page.waitForFunction(() => lab.github.opens.length > 0, null, { timeout: 60000 });
  const first = await page.evaluate(() => lab.github.opens.at(-1)); const frame = page.frames().find((f) => f.url().includes("/run/")); if (frame) await frame.waitForSelector(".tile", { timeout: 5000 }).catch(() => {});
  out.first = { ...first, pressToShownMs: Date.now() - t, outsideRequests: outside().length, hostsAsked: [...new Set(outside().map((u) => new URL(u).host))],
    seen: frame ? await frame.evaluate(() => ({ title: document.title, tiles: document.querySelectorAll(".tile").length, origin: location.origin })) : null, bar: await page.textContent(".gh-facts").catch(() => null) };
  // What the app's own script can do to the page around it: read the engine's window, or replace the top page.
  out.reach = frame ? await frame.evaluate(() => { let read = 0; const all = [top, ...Array.from({ length: top.frames.length }, (_, i) => top.frames[i])]; for (const w of all) { if (w === window) continue; try { void w.document.body; read++; } catch {} for (let j = 0; j < (w.frames?.length ?? 0); j++) { try { void w.frames[j].localStorage; read++; } catch {} } } let swapped; try { top.location = "about:blank"; swapped = "not refused"; } catch (e) { swapped = "refused"; } return { windowsRead: read, replaceTop: swapped, sandbox: frameElement === null }; }) : null;
  await page.waitForTimeout(300); out.reach && (out.reach.pageStill = page.url());
  await page.screenshot({ path: here("./example-widget/running.png") });
  await page.click(".gh-close"); out.closed = await page.evaluate(() => document.querySelector(".gh-stage").hidden);
  out.repeats = [];
  for (let i = 0; i < 3; i++) { await ready(); await page.fill("#github .gh-field", "gabrielecirulli/2048"); await page.waitForSelector("#github .g-row[aria-label='Run gabrielecirulli/2048']"); requests.length = 0; t = Date.now(); await page.click("#github .g-row"); await page.waitForFunction(() => lab.github.opens.length > 0, null, { timeout: 30000 }); const r = await page.evaluate(() => lab.github.opens.at(-1)); out.repeats.push({ start: r.start, engineMs: r.engineMs, shownMs: r.shownMs, pressToShownMs: Date.now() - t, outsideRequests: outside().length }); await page.click(".gh-close"); }
  // A repository a tab cannot run: it must say so by name and start nothing.
  await page.fill("#github .gh-field", "dylanaraps/pfetch"); await page.waitForFunction(() => document.querySelectorAll("#github .g-row").length === 1 && document.querySelector("#github .g-row").getAttribute("aria-label") === "Run dylanaraps/pfetch"); await page.click("#github .g-row[aria-label='Run dylanaraps/pfetch']"); await page.waitForFunction(() => lab.github.opens.some((o) => /pfetch/.test(o.address)), null, { timeout: 60000 }).catch(() => {});
  out.cannot = { last: await page.evaluate(() => lab.github.opens.at(-1)), said: await page.$$eval(".gh-plan li", (l) => l.map((x) => x.textContent)), frames: page.frames().filter((f) => f.url().includes("/run/")).length };
  await page.screenshot({ path: here("./example-widget/cannot.png") });
}
out.errors = errors;
writeFileSync(here("./example-widget/run.json"), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await context.close();
