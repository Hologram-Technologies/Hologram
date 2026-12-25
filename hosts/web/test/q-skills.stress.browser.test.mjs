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

// The requests this server was asked and has not finished answering.
const unanswered = new Set();
const server = createServer(async (request, response) => {
  unanswered.add(request);
  response.on("close", () => unanswered.delete(request));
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
  test(`${name}: stress: a kept skill and phrases, 40 runs, with 200 skills kept`, { timeout: 600_000 }, async () => {
    const browser = await playwright[name].launch();
    var page, pending;
    try {
      const context = await browser.newContext({ viewport: { width: 1200, height: 860 } });
      page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      // What the page still waits for, by its own account and by the server's: a start that hangs says on what.
      const open = new Set();
      page.on("request", (request) => open.add(request));
      for (const end of ["requestfinished", "requestfailed"]) page.on(end, (request) => open.delete(request));
      // Only this test's own server is named, by path; a kept file by its name; anything else is only "elsewhere".
      const named = (at) => (at.startsWith(url) ? new URL(at).pathname : at.startsWith(SOURCE) ? `kept ${at.slice(SOURCE.length)}` : "elsewhere");
      pending = async (when) => {
        const seen = await Promise.race([
          page.evaluate(() => ({ at: location.pathname, ready: document.readyState, body: document.body?.className, boot: document.getElementById("log")?.textContent })).catch((error) => `the page could not be asked: ${error.name}`),
          new Promise((done) => setTimeout(done, 5_000, "the page did not answer in 5 s")),
        ]);
        console.log(`# ${name} ${when}: ${JSON.stringify({ seen, open: [...open].map((request) => named(request.url())), unanswered: [...unanswered].map((request) => new URL(request.url, url).pathname) })}`);
      };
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
      await page.goto(url);
      await page.waitForFunction(() => document.body.classList.contains("up"), null, { timeout: 30_000 });
      await pending("start page up");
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
      // 200 more skills in this device's store, as an agent would have asked for them, so matching works over many.
      await page.evaluate(async () => {
        const { openSkills, recordFromAsk } = await import("./q-skills.mjs");
        const home = globalThis.holospaceHome;
        const s = openSkills({ store: home.h.store, tools: () => new Set(["web.part", "web.open"]) });
        for (let k = 0; k < 200; k += 1) await s.save(recordFromAsk({ words: `topic${k} <n>`, calls: [{ tool: "web.part", input: { part: "<n>" } }] }, { from: "agent", tainted: false, tools: new Set(["web.part", "web.open"]) }));
      });
      const times = { skill: [], phrase: [] };
      const done = async (pattern) => { const before = await chat.locator(".thread").getByText(pattern).count(); return async () => { for (let i = 0; i < 600 && (await chat.locator(".thread").getByText(pattern).count()) <= before; i += 1) await page.waitForTimeout(25); }; };
      for (let k = 0; k < 20; k += 1) {
        let wait = await done(/url: http:\/\/127/); let t = Date.now(); await say(`section ${(k % 3) + 1}`); await wait(); times.skill.push(Date.now() - t);
        wait = await done(/Done from your words "outline"/); t = Date.now(); await say("outline"); await wait(); times.phrase.push(Date.now() - t);
      }
      const q = (xs) => { const s = [...xs].sort((a, b) => a - b); return `median ${s[Math.floor(s.length / 2)]} ms, p90 ${s[Math.floor(s.length * 0.9)]} ms, max ${s.at(-1)} ms`; };
      console.log(`# ${name} stress: skill (${times.skill.length} runs, 201 skills kept): ${q(times.skill)}; phrase (${times.phrase.length}): ${q(times.phrase)}; model asked ${prompts.length - asked} times after keeping`);
      assert.equal(prompts.length, asked, "no model was asked in 40 runs");
      assert.deepEqual(errors, []);
    } catch (error) {
      await pending?.("stopped");
      const bodies = await page?.frameLocator("#chat").locator(".thread").allTextContents().catch(() => []);
      console.log("# thread:", JSON.stringify((bodies ?? []).map((b) => b.slice(-900))));
      throw error;
    } finally { await browser.close(); }
  });
}
