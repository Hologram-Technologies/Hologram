// usage: node run-browser.mjs [owner/repo]   (serve.mjs must be running on 8394)
// Drives the page in the Chromium that Playwright already has on this machine. A fresh profile: first start, then a
// reload and a repeat start (three times), then one kept piece is spoiled and the app is opened again.
// Writes example/browser-run.json and example/running.png.
import { createRequire } from "node:module";
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const require = createRequire(process.env.NODE_GLOBAL_MODULES ?? "/usr/lib/node_modules/");
const { chromium } = require("playwright");
const address = process.argv[2] ?? "gabrielecirulli/2048", here = (p) => new URL(p, import.meta.url), PAGE = "http://127.0.0.1:8394/";
const profile = mkdtempSync(join(tmpdir(), "holo-apps-"));
const context = await chromium.launchPersistentContext(profile, { headless: true, viewport: { width: 1280, height: 1100 } });
const page = context.pages()[0] ?? (await context.newPage()), out = { address, browser: context.browser()?.version() ?? "chromium", runs: [] };
const requests = []; page.on("request", (r) => requests.push(r.url())); const errors = []; page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const outside = () => requests.filter((u) => !u.startsWith("http://127.0.0.1:839") && !u.startsWith("blob:"));
const openApp = (fresh) => page.evaluate(async ([a, f]) => { const r = await holoApps.open(a, { fresh: f }); return { times: r.times, files: r.files, fetched: r.fetched, calls: r.calls, record: r.record, plan: r.read.plan, app: r.read.app, hosts: r.read.hosts }; }, [address, fresh]);
const appFrame = () => page.frames().find((f) => f.url().includes("/run/"));

await page.goto(PAGE); requests.length = 0;
const first = await openApp(true); out.first = { ...first, outsideRequests: outside().length, hosts_asked: [...new Set(outside().map((u) => new URL(u).host))] };
const frame = appFrame();
out.appSeen = frame ? await frame.evaluate(() => ({ title: document.title, tiles: document.querySelectorAll(".tile").length, scripts: document.scripts.length, font: [...document.fonts].some((f) => f.status === "loaded"), origin: location.origin })) : null;
// The app's own code tries to reach a host its model does not name: the policy header must stop it.
out.reachOutside = frame ? await frame.evaluate(() => fetch("https://api.github.com/zen").then(() => "reached", (e) => `refused: ${e.message}`)) : null;
// A file the manifest does not list is not served, and never reaches the app origin's server.
out.unlisted = frame ? await frame.evaluate(() => fetch("./not-in-the-tree.js").then((r) => `${r.status} ${r.headers.get("x-hologram")}`)) : null;
await page.keyboard.press("ArrowLeft"); await page.screenshot({ path: fileURLToPathSafe(here("./example/running.png")) }).catch(() => {});
for (let i = 0; i < 3; i++) { await page.reload(); requests.length = 0; const r = await openApp(false); out.runs.push({ ...r.times, outsideRequests: outside().length }); }
// Spoil one kept piece in the app origin's store, then open again: the file must be refused, not served.
const manifest = await page.evaluate(async (m) => JSON.parse(new TextDecoder().decode(await holoApps.held(m))), first.app.manifest);
const victim = manifest.files.find((f) => f[0] === "js/application.js");
await page.evaluate((k) => holoApps.spoil(k), victim[1]);
await page.reload(); await openApp(false);
out.spoiled = await appFrame().evaluate(() => fetch("js/application.js").then((r) => `${r.status} ${r.headers.get("x-hologram")}`));
out.errors = errors.slice(0, 8);
mkdirSync(here("./example/"), { recursive: true }); writeFileSync(here("./example/browser-run.json"), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await context.close(); rmSync(profile, { recursive: true, force: true });
function fileURLToPathSafe(u) { return decodeURIComponent(u.pathname.replace(/^\/([A-Za-z]:)/, "$1")); }
