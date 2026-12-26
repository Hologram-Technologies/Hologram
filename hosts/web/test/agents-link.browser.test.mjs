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

// A question handed over in the address (#ask=…, as desktop Q opens this window): it waits in the message box, and
// nothing reaches the model until Send is pressed: the provider is not asked, so nothing is spent. With nothing running
// it waits in a new chat, with no earlier history behind it. The address is cleared, so a reload does not fill it again.
const ASKED = ["Why is the sky blue?", "And why are sunsets red?"];
const sse = (events) => events.map((d) => `event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`).join("");
const ANSWER = sse([{ type: "message_start", message: { usage: { input_tokens: 10, output_tokens: 0 } } }, { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Light scatters." } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 5 } }]);
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a question in the address waits in the message box and asks the model nothing until Send; with nothing running it waits in a new chat`, { timeout: 300_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const context = await browser.newContext({ viewport: { width: 1200, height: 860 } });
      let asked = 0;
      await context.route("https://api.anthropic.com/**", async (route) => {
        if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST" } });
        asked += 1;
        await route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "text/event-stream" }, body: ANSWER });
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      await page.goto(`${url}agents.html`);
      await page.waitForFunction(() => globalThis.holospaceHome?.h && globalThis.holospaceHome?.ready, null, { timeout: 120_000, polling: 100 });
      // The person's own key and model, as agents.browser.test.mjs gives them: a test value, to the secret worker alone.
      await page.evaluate(async () => {
        const { writeSettings, SETTINGS_SCHEMA } = await import("./agent-grants.mjs");
        const home = globalThis.holospaceHome;
        await home.vault.secrets.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test-not-real" });
        await writeSettings(home.h.store, home.HOME, { schema: SETTINGS_SCHEMA, privacy: "open", allowed: "write", runMode: "auto", budget: { perDay: 1_000_000 }, mcp: [], secrets: ["anthropic"], models: [{ model: "m", provider: "anthropic", secret: "anthropic", providerClass: "standard" }] });
      });
      const chat = page.frameLocator("#chat");
      const box = chat.locator("textarea");
      const count = (selector) => chat.locator(selector).count();
      const holds = async (text) => { for (let i = 0; i < 100 && (await box.inputValue()) !== text; i += 1) await page.waitForTimeout(100); assert.equal(await box.inputValue(), text); };

      // The first question: in the box, nothing sent, the provider not asked, the address clear.
      await page.evaluate((q) => { location.hash = `#ask=${encodeURIComponent(q)}`; }, ASKED[0]);
      await holds(ASKED[0]);
      await page.waitForTimeout(5000);
      assert.equal(await count(".msg.user"), 0, "nothing was sent before Send");
      assert.equal(asked, 0, "the model was not asked before Send");
      assert.equal(await page.evaluate(() => location.hash), "", "the question left the address");

      // Send: one message, and the model is asked.
      await chat.locator("button.send").click();
      for (let i = 0; i < 300 && !((await count(".msg.assistant")) && !(await chat.locator("button.send.stop").count())); i += 1) await page.waitForTimeout(100);
      assert.equal(await count(".msg.user"), 1, "Send sent the question once");
      assert.ok(asked >= 1, "Send asked the model");
      const before = asked;

      // A second question, with nothing running and the person's own words in the box: a new chat, the words kept whole
      // with the question under them, nothing sent or asked.
      const DRAFT = "My own words, not sent yet.";
      await box.fill(DRAFT);
      const ask = (q) => page.evaluate((text) => { location.hash = `#ask=${encodeURIComponent(text)}`; }, q);
      await ask(ASKED[1]);
      await holds(`${DRAFT}\n\n${ASKED[1]}`);
      await page.waitForTimeout(5000);
      assert.equal(await count(".tab"), 2, "the second question waits in a chat of its own");
      assert.equal(await count(".msg.user"), 0, "the new chat holds no earlier message");
      assert.equal(asked, before, "the model was not asked again before Send");
      // The same question again is not put under itself.
      await ask(ASKED[1]);
      await page.waitForFunction(() => location.hash === "", null, { polling: 100 });
      await page.waitForTimeout(1000);
      assert.equal(await box.inputValue(), `${DRAFT}\n\n${ASKED[1]}`);
      // A draft near the box's 10,000 characters stays whole, and the question under it is cut; nothing is sent.
      const LONG = "a".repeat(9990);
      await box.fill(LONG);
      await ask(ASKED[0]);
      await holds(`${LONG}\n\n${ASKED[0]}`.slice(0, 10000));
      await page.waitForTimeout(1000);
      assert.equal(await count(".msg.user"), 0);
      assert.equal(asked, before, "the model was not asked before Send");

      // A reload does not fill the box again.
      await page.reload();
      await page.waitForFunction(() => globalThis.holospaceHome?.ready, null, { timeout: 120_000, polling: 100 });
      await page.waitForTimeout(1000);
      assert.equal(await box.inputValue(), "");
      assert.equal(asked, before);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
