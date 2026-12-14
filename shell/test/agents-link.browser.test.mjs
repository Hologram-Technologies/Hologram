// Deeplinks on the agent-first home (docs/HOLO-BUILD-PLAN.md, step 2.3), in Chromium, Firefox and WebKit, from the
// site's root: a prompt link asks on a card that shows the text; Add puts it in the message box and sends nothing;
// Not now adds nothing; a link over 10,000 characters is refused without asking. The link leaves the address at once.
// (Waits poll on a timer, not on animation frames: with several tabs open WebKit does not always paint the one asked.)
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
  test(`${name}: a prompt link asks first, fills the message box on Add and sends nothing; Not now and an over-long link add nothing; a rule needs a project; a server is added with no permission`, { timeout: 300_000 }, async () => {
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
        await page.waitForFunction(() => location.pathname === "/agents.html", null, { timeout: 60_000, polling: 100 });
        return { page, errors };
      };
      const box = (page) => page.frameLocator("#chat").locator("textarea");
      const sent = (page) => page.frameLocator("#chat").locator(".msg.user").count();

      // Add: the card shows the text; after Add it is in the box, unsent, and the address holds no link.
      const a = await open(`#link=prompt&text=${encodeURIComponent(PROMPT)}`);
      await a.page.waitForSelector("#link:not([hidden])");
      assert.equal(await a.page.evaluate(() => location.hash), "", "the link left the address");
      // The card is inside the window with the chat under it, and the page itself does not scroll.
      const laid = await a.page.evaluate(() => { const y = (id) => document.getElementById(id).getBoundingClientRect(); return { yes: y("link-yes").top, cardBottom: y("link").bottom, chatTop: y("chat").top, chatBottom: y("chat").bottom, tall: document.scrollingElement.scrollHeight, high: innerHeight }; });
      assert.ok(laid.yes > 0 && laid.cardBottom <= laid.chatTop + 1 && laid.chatBottom <= laid.high + 1 && laid.tall <= laid.high, JSON.stringify(laid));
      assert.deepEqual(await a.page.evaluate(() => ["link-title", "link-detail", "link-note"].map((id) => document.getElementById(id).textContent)), ["Put this text in the message box?", PROMPT, "Nothing is sent until you send it."]);
      assert.equal(await box(a.page).inputValue(), "", "nothing is in the box before the yes");
      await a.page.click("#link-yes");
      await a.page.waitForSelector("#link", { state: "hidden" });
      await box(a.page).waitFor();
      for (let i = 0; i < 100 && (await box(a.page).inputValue()) !== PROMPT; i += 1) await a.page.waitForTimeout(100);
      assert.equal(await box(a.page).inputValue(), PROMPT);
      await a.page.waitForTimeout(300);
      assert.equal(await sent(a.page), 0, "nothing was sent");
      assert.deepEqual([await a.page.evaluate(() => window.violations), a.errors], [[], []]);
      // A reload does not ask again.
      await a.page.reload();
      await a.page.waitForFunction(() => location.pathname === "/agents.html", null, { polling: 100 });
      await a.page.waitForTimeout(500);
      assert.equal(await a.page.evaluate(() => document.getElementById("link").hidden), true);

      // Not now: nothing in the box.
      const b = await open(`#link=prompt&text=${encodeURIComponent(PROMPT)}`);
      await b.page.waitForSelector("#link:not([hidden])");
      await b.page.click("#link-no");
      await b.page.waitForSelector("#link", { state: "hidden" });
      await box(b.page).waitFor();
      await b.page.waitForTimeout(600);
      assert.equal(await box(b.page).inputValue(), "");

      // Over the limit: refused, said so, and the person is never asked. A kind not built yet says so.
      const c = await open(`#link=prompt&text=${"a".repeat(10001)}`);
      await c.page.waitForFunction(() => /at most 10,000 characters/.test(document.getElementById("status").textContent), null, { timeout: 60_000, polling: 100 });
      assert.equal(await c.page.evaluate(() => document.getElementById("link").hidden), true);
      const d = await open("#link=plugin&name=pack&text=x");
      await d.page.waitForFunction(() => /A link that adds a plugin is not followed here yet\./.test(document.getElementById("status").textContent), null, { timeout: 60_000, polling: 100 });
      assert.equal(await d.page.evaluate(() => document.getElementById("link").hidden), true);

      // A rule belongs to a project: the card asks, and with no project open nothing is written and the reason is said.
      const e = await open("#link=rule&name=style&text=Use%20plain%20words.");
      await e.page.waitForSelector("#link:not([hidden])");
      assert.deepEqual(await e.page.evaluate(() => ["link-title", "link-detail"].map((id) => document.getElementById(id).textContent)), ['Add the rule "style" to this project?', "Use plain words."]);
      await e.page.click("#link-yes");
      await e.page.waitForFunction(() => /Not added: open a project first/.test(document.getElementById("status").textContent), null, { timeout: 60_000, polling: 100 });

      // A server: the card shows its settings; Add keeps it with no permission, and its header is not kept.
      const config = { url: "https://mcp.example.org/sse", headers: { Authorization: "Bearer someone-elses-token" } };
      // One tab writes the store at a time (holospace.mjs), so the earlier tabs are closed first. With another home tab
      // open the server is not added and the page says why; that is the store's rule, not this step's.
      for (const page of context.pages()) await page.close();
      const s = await open(`#link=server&name=docs&config=${encodeURIComponent(JSON.stringify(config))}`);
      await s.page.waitForSelector("#link:not([hidden])");
      assert.match(await s.page.textContent("#link-note"), /added with no permission/);
      assert.match(await s.page.textContent("#link-detail"), /mcp\.example\.org/);
      await s.page.click("#link-yes");
      await s.page.waitForFunction(() => /The server was added with no permission/.test(document.getElementById("status").textContent), null, { timeout: 60_000, polling: 100 });
      // Customize lists it, with no tool classed.
      await s.page.click("#customize");
      await s.page.waitForSelector('#settings [data-server="docs"]', { timeout: 60_000 });
      assert.match(await s.page.textContent('#settings [data-server="docs"] legend'), /docs: https:\/\/mcp\.example\.org\/sse/);
      assert.deepEqual([await s.page.evaluate(() => window.violations), s.errors], [[], []]);
      assert.deepEqual([...hosts], [new URL(url).host], "no host but this site was asked");
    } finally { await browser.close(); }
  });
}
