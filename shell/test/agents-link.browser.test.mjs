// Deeplinks on the agent-first home (docs/HOLO-BUILD-PLAN.md, step 2.3), in Chromium, Firefox and WebKit, from the
// site's root: a prompt link asks on a card that shows the text; Add puts it in the message box and sends nothing;
// Not now adds nothing; a link over 10,000 characters is refused without asking. The link leaves the address at once.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const path = resolve(root, "." + (pathname === "/" ? "/index.html" : pathname));
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;
test.after(() => server.close());
const PROMPT = "Add a rule: a move to a taken square is not legal. Prove it.";

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a prompt link asks first, fills the message box on Add and sends nothing; Not now and an over-long link add nothing`, { timeout: 300_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const context = await browser.newContext({ viewport: { width: 1200, height: 860 } });
      const hosts = new Set();
      context.on("request", (request) => { try { const at = new URL(request.url()); if (at.protocol === "http:" || at.protocol === "https:") hosts.add(at.host); } catch { /* not an address */ } });
      const open = async (hash) => {
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", (error) => errors.push(String(error)));
        await page.addInitScript(() => { window.violations = []; document.addEventListener("securitypolicyviolation", (event) => window.violations.push(`${event.violatedDirective} ${event.blockedURI}`)); });
        await page.goto(`${url}${hash}`);
        await page.waitForFunction(() => location.pathname === "/agents.html", null, { timeout: 60_000 });
        return { page, errors };
      };
      const box = (page) => page.frameLocator("#chat").locator("textarea");
      const sent = (page) => page.frameLocator("#chat").locator(".msg.user").count();

      // Add: the card shows the text; after Add it is in the box, unsent, and the address holds no link.
      const a = await open(`#link=prompt&text=${encodeURIComponent(PROMPT)}`);
      await a.page.waitForSelector("#link:not([hidden])");
      assert.equal(await a.page.evaluate(() => location.hash), "", "the link left the address");
      assert.deepEqual(await a.page.evaluate(() => ["link-title", "link-detail", "link-note"].map((id) => document.getElementById(id).textContent)), ["Put this text in the message box?", PROMPT, "Nothing is sent until you send it."]);
      assert.equal(await box(a.page).inputValue(), "", "nothing is in the box before the yes");
      await a.page.click("#link-yes");
      await a.page.waitForFunction(() => document.getElementById("link").hidden);
      await assert.doesNotReject(() => a.page.waitForFunction(async () => true));
      await box(a.page).waitFor();
      for (let i = 0; i < 100 && (await box(a.page).inputValue()) !== PROMPT; i += 1) await a.page.waitForTimeout(100);
      assert.equal(await box(a.page).inputValue(), PROMPT);
      await a.page.waitForTimeout(300);
      assert.equal(await sent(a.page), 0, "nothing was sent");
      assert.deepEqual([await a.page.evaluate(() => window.violations), a.errors], [[], []]);
      // A reload does not ask again.
      await a.page.reload();
      await a.page.waitForFunction(() => location.pathname === "/agents.html");
      await a.page.waitForTimeout(500);
      assert.equal(await a.page.evaluate(() => document.getElementById("link").hidden), true);

      // Not now: nothing in the box.
      const b = await open(`#link=prompt&text=${encodeURIComponent(PROMPT)}`);
      await b.page.waitForSelector("#link:not([hidden])");
      await b.page.click("#link-no");
      await b.page.waitForFunction(() => document.getElementById("link").hidden);
      await box(b.page).waitFor();
      await b.page.waitForTimeout(600);
      assert.equal(await box(b.page).inputValue(), "");

      // Over the limit: refused, said so, and the person is never asked. A kind not built yet says so.
      const c = await open(`#link=prompt&text=${"a".repeat(10001)}`);
      await c.page.waitForFunction(() => /at most 10,000 characters/.test(document.getElementById("status").textContent), null, { timeout: 60_000 });
      assert.equal(await c.page.evaluate(() => document.getElementById("link").hidden), true);
      const d = await open("#link=rule&name=style&text=Use%20plain%20words.");
      await d.page.waitForFunction(() => /A link that adds a rule is not followed here yet\./.test(document.getElementById("status").textContent), null, { timeout: 60_000 });
      assert.equal(await d.page.evaluate(() => document.getElementById("link").hidden), true);
      assert.deepEqual([...hosts], [new URL(url).host], "no host but this site was asked");
    } finally { await browser.close(); }
  });
}
