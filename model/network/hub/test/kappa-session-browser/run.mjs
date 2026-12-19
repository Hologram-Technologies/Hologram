// Serves the stress page and the built accounts holo, opens it in headless Chromium and fails on any failing check.
// Needs `prism-code build` in hub first (it writes hub/app/.prism/build/accounts.holo) and Playwright, found as the
// shell's browser tests find it: PLAYWRIGHT_MODULE, or the global install.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { execSync } from "node:child_process";
import { extname, join, normalize, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, "..", "..", "..", "..", "..");
const holo = join(root, "model", "network", "hub", "app", ".prism", "build", "accounts.holo");
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const file = path === "/accounts.holo" ? holo : path.startsWith("/stress/") ? join(here, normalize(path.slice(8)) || "index.html") : join(root, normalize(path));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  try { const body = await readFile(file); res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const { chromium } = await import(pathToFileURL(moduleAt).href);
const browser = await chromium.launch();
let failed = 1;
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("page error:", e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/stress/index.html`);
  await page.waitForFunction(() => window.__stress, null, { timeout: 240000 });
  const rows = await page.evaluate(() => window.__stress);
  for (const r of rows) console.log(`${r.ok ? "pass" : "FAIL"}  ${r.name}  (${r.detail})`);
  const log = await page.evaluate(() => document.getElementById("log").textContent);
  if (log.trim()) console.log(log.trim());
  failed = rows.length < 11 || rows.some((r) => !r.ok) ? 1 : 0;
} finally { await browser.close(); server.close(); }
process.exit(failed);
