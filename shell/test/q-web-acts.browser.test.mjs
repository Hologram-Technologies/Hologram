// Q's web phrases in agents.html itself, in a real browser, with no model: a page opened in the Browser tab is read in
// parts, a link on it is followed by its words, and back walks the tab, each from words typed in Q's chat. The model's
// address is routed, and the test holds that it is never asked.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { TOOLCHAIN, memoryBacking, openHolospace } from "../holospace.mjs";
import { inProcessHost } from "../toolchain.mjs";
import { MIRROR, fillMirror, mirrored } from "./toolchain-mirror.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml" };

// Every file a job takes, in the mirror, from Node first (a page finds there only what was asked for here).
const scratch = await mkdtemp(join(tmpdir(), "agents-home-"));
test.after(() => rm(scratch, { recursive: true, force: true }));
const h = await openHolospace({ base: new URL("../", import.meta.url), fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
await fillMirror(await h.toolchain({ fetchBytes: mirrored, kernelFetch: async (url) => new Response(await readFile(fileURLToPath(url))), host: inProcessHost({ dir: scratch }) }).opened());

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
const SOURCE = `${TOOLCHAIN.source}${TOOLCHAIN.store}`;

// The model's turns, recorded, in the provider's own event stream.
const sse = (events) => events.map((d) => `event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`).join("");
const start = { type: "message_start", message: { usage: { input_tokens: 10, output_tokens: 0 } } };
const reply = (calls, text = "") => sse([start,
  ...(text ? [{ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }, { type: "content_block_stop", index: 0 }] : []),
  ...calls.flatMap(([id, name, input], i) => [{ type: "content_block_start", index: i + 1, content_block: { type: "tool_use", id, name: name.replace(/\./g, "__") } }, { type: "content_block_delta", index: i + 1, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } }, { type: "content_block_stop", index: i + 1 }]),
  { type: "message_delta", delta: { stop_reason: calls.length ? "tool_use" : "end_turn" }, usage: { output_tokens: 5 } }]);

for (const name of (process.env.BROWSERS ?? "chromium").split(",")) {
  test(`${name}: outline, part, follow and back from Q's chat, with the Browser in view and no model asked`, { timeout: 600_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const context = await browser.newContext({ viewport: { width: 1200, height: 860 } });
      var page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      if (process.env.WHY) { page.on("console", (m) => { if (m.type() === "error") console.log("# console:", m.text().slice(0, 300)); }); context.on("response", (r) => { if (r.status() >= 400 && /\.m?js/.test(r.url())) console.log("# missing:", r.status(), r.url()); }); }
      await context.route(`${SOURCE}*`, async (route) => {
        const hex = /([0-9a-f]{64})$/.exec(route.request().url())?.[1];
        try { await route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/octet-stream" }, body: await readFile(new URL(`kappa/${hex}`, MIRROR)) }); }
        catch { await route.fulfill({ status: 404, body: "" }); }
      });
      // The model's address answers, so a session can begin; every ask of it is counted, and none is expected.
      const prompts = [];
      await context.route("https://api.anthropic.com/**", async (route) => {
        if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST" } });
        prompts.push(route.request().postData());
        await route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "text/event-stream" }, body: reply([], "a model answered") });
      });
      await page.goto(`${url}?desktop`); // the old front page, by its own address: the root opens the frame
      await page.waitForFunction(() => document.body.classList.contains("up"), null, { timeout: 30_000 });
      await page.click("#cta-guest");
      // A guest goes on to the window frame once it exists (PR 246), or stays on the welcome page in session.
      await Promise.any([page.waitForURL(/window-frame\.html/, { timeout: 30_000 }), page.waitForFunction(() => document.body.classList.contains("in-session") && !document.querySelector(".win"), null, { timeout: 30_000 })]);
      await page.goto(`${url}agents.html`);
      await page.waitForFunction(() => globalThis.holospaceHome?.h && globalThis.holospaceHome?.ready, null, { timeout: 120_000 });
      await page.evaluate(async () => {
        const { writeSettings, SETTINGS_SCHEMA } = await import("./agent-grants.mjs");
        const home = globalThis.holospaceHome;
        await home.vault.secrets.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test-not-real" });
        await writeSettings(home.h.store, home.HOME, { schema: SETTINGS_SCHEMA, privacy: "open", allowed: "write", runMode: "auto", budget: { perDay: 1_000_000 }, mcp: [], secrets: ["anthropic"], models: [{ model: "m", provider: "anthropic", secret: "anthropic", providerClass: "standard" }] });
      });
      // The person opens a page in the Browser tab themselves: its host is then one Q may read.
      await page.click("#aside-toggle");
      await page.click('#aside [aria-label="New tab"]');
      await page.click('.aside-menu [data-surface-id="menu-web-open"]');
      await page.fill(".aside-url", `${url}test/web-fixture.html`);
      await page.press(".aside-url", "Enter");
      await page.waitForFunction(() => document.querySelector(".aside-web h2")?.textContent === "A page of the web", null, { timeout: 30_000 });
      const chat = page.frameLocator("#chat");
      const say = async (words) => { await chat.locator("textarea").fill(words); await chat.locator("textarea").press("Enter"); };
      const t0 = Date.now();
      await say("outline");
      await chat.locator(".thread .tool-body").getByText(/1\. A page of the web/).first().waitFor({ state: "attached", timeout: 30_000 });
      const outlined = Date.now() - t0;
      const t1 = Date.now();
      await say("follow the second page");
      // Q read the page's text first, which it cannot trust: a click after that is the person's to allow (BROWSER-05).
      await chat.getByRole("button", { name: "Run", exact: true }).click({ timeout: 30_000 });
      await page.waitForFunction(() => document.querySelector(".aside-web h2")?.textContent === "The second page", null, { timeout: 30_000 });
      const followed = Date.now() - t1;
      const t2 = Date.now();
      await say("go back");
      await page.waitForFunction(() => document.querySelector(".aside-web h2")?.textContent === "A page of the web", null, { timeout: 30_000 });
      const back = Date.now() - t2;
      console.log(`# ${name}: outline ${outlined} ms, follow ${followed} ms, back ${back} ms; model asked ${prompts.length} times`);
      assert.equal(prompts.length, 0, "no model was asked");
      assert.deepEqual(errors, []);
    } catch (error) {
      const bodies = await page.frameLocator("#chat").locator(".thread .tool-body, .thread .msg, .thread .card").allTextContents().catch(() => []);
      console.log("# thread:", JSON.stringify(bodies.map((b) => b.slice(0, 300))));
      console.log("# aside:", JSON.stringify(await page.textContent("#aside .aside-path").catch(() => null)));
      throw error;
    } finally { await browser.close(); }
  });
}

for (const name of (process.env.BROWSERS ?? "chromium").split(",")) {
  test(`${name}: a model's two runs of one shape teach a read skill, kept at once; its words then run with no model`, { timeout: 600_000 }, async () => {
    const browser = await playwright[name].launch();
    var page;
    try {
      const context = await browser.newContext({ viewport: { width: 1200, height: 860 } });
      page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      await context.route(`${SOURCE}*`, async (route) => {
        const hex = /([0-9a-f]{64})$/.exec(route.request().url())?.[1];
        try { await route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/octet-stream" }, body: await readFile(new URL(`kappa/${hex}`, MIRROR)) }); }
        catch { await route.fulfill({ status: 404, body: "" }); }
      });
      // A stand-in model: asked "section N", it calls web.part with part N, then says it is done.
      const prompts = [];
      await context.route("https://api.anthropic.com/**", async (route) => {
        if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST" } });
        const body = JSON.parse(route.request().postData() ?? "{}");
        prompts.push(body);
        const last = body.messages?.at(-1);
        const answered = Array.isArray(last?.content) && last.content.some((c) => c.type === "tool_result");
        const goal = [...JSON.stringify(body.messages ?? []).matchAll(/section (\d+)/g)].at(-1)?.[1] ?? "1";
        const text = answered ? reply([], "Read it.") : reply([["t" + prompts.length, "web__part", { part: Number(goal) }]], "");
        await route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "text/event-stream" }, body: text });
      });
      await page.goto(`${url}?desktop`); // the old front page, by its own address: the root opens the frame
      await page.waitForFunction(() => document.body.classList.contains("up"), null, { timeout: 30_000 });
      await page.click("#cta-guest");
      // A guest goes on to the window frame once it exists (PR 246), or stays on the welcome page in session.
      await Promise.any([page.waitForURL(/window-frame\.html/, { timeout: 30_000 }), page.waitForFunction(() => document.body.classList.contains("in-session") && !document.querySelector(".win"), null, { timeout: 30_000 })]);
      await page.goto(`${url}agents.html`);
      await page.waitForFunction(() => globalThis.holospaceHome?.h && globalThis.holospaceHome?.ready, null, { timeout: 120_000 });
      await page.evaluate(async () => {
        const { writeSettings, SETTINGS_SCHEMA } = await import("./agent-grants.mjs");
        const home = globalThis.holospaceHome;
        await home.vault.secrets.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test-not-real" });
        await writeSettings(home.h.store, home.HOME, { schema: SETTINGS_SCHEMA, privacy: "open", allowed: "network", runMode: "auto", budget: { perDay: 1_000_000 }, mcp: [], secrets: ["anthropic"], models: [{ model: "m", provider: "anthropic", secret: "anthropic", providerClass: "standard" }] });
      });
      await page.click("#aside-toggle");
      await page.click('#aside [aria-label="New tab"]');
      await page.click('.aside-menu [data-surface-id="menu-web-open"]');
      await page.fill(".aside-url", `${url}test/web-fixture.html`);
      await page.press(".aside-url", "Enter");
      await page.waitForFunction(() => document.querySelector(".aside-web h2")?.textContent === "A page of the web", null, { timeout: 30_000 });
      const chat = page.frameLocator("#chat");
      const say = async (words) => { await chat.locator("textarea").fill(words); await chat.locator("textarea").press("Enter"); };
      const answered = async (n) => { for (let i = 0; i < 300 && (await chat.locator(".thread").textContent()).split("Read it.").length - 1 < n; i += 1) await page.waitForTimeout(100); };
      await say("section 1"); await answered(1);
      await say("section 2"); await answered(2);
      const asked = prompts.length;
      // It only reads: kept at once, with no "keep" from the person.
      const t0 = Date.now();
      await say("section 1");
      await chat.locator(".thread").getByText(/heading: A page of the web/).first().waitFor({ timeout: 30_000 });
      console.log(`# ${name}: skill made from two model runs and kept at once; ran in ${Date.now() - t0} ms; model asked ${prompts.length - asked} times after keeping it`);
      assert.equal(prompts.length, asked, "the kept skill ran with no model");
      assert.deepEqual(errors, []);
    } catch (error) {
      const bodies = await page?.frameLocator("#chat").locator(".thread").allTextContents().catch(() => []);
      console.log("# thread:", JSON.stringify((bodies ?? []).map((b) => b.slice(-900))));
      throw error;
    } finally { await browser.close(); }
  });
}
