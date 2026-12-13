// Q's question card (q-hub/q.mjs askCard), as a person meets it on holohub.io's Ask Q panel, at 1280x800 in Chromium,
// Firefox and WebKit. When Q needs the person's decision it asks in one card: its own answer as the question, each
// answer a lettered row with one line on what follows, and a last row to say something else instead. Every word is
// the kernel's (request 9 of the agent kernel's "q" word), so the same card is drawn in the site's language.
//
// The page is served from this folder; the wallet frame is a stand-in on a second origin that says who the person is
// (a Prism ID with an empty log) and nothing else, so Q reads the person as signed in at Read with no grant yet. Asking
// for a new vault is then above what Q may do (the kernel's answer 4), which Q asks about in the card.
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
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".holo": "application/octet-stream" };

const listen = async (server) => { await new Promise((done) => server.listen(0, "127.0.0.1", done)); test.after(() => server.close()); return `http://127.0.0.1:${server.address().port}`; };

// The wallet frame, as Q's link to it (q-hub/q-wallet.mjs) talks to it: ready, then who the person is and their wallet.
const WALLET = `<!doctype html><meta charset="utf-8"><script>
  parent.postMessage({ type: "hologram.ready/1" }, "*");
  addEventListener("message", ({ data: m }) => {
    if (m?.type === "hologram.id/1") parent.postMessage({ type: "hologram.id/1", id: m.id, prism: "prism:test", log: [] }, "*");
    if (m?.type === "hologram.wallet/1") parent.postMessage({ type: "hologram.wallet/1", id: m.id, wallet: { limits: { per_day: 5000000 }, spentToday: 0, held: 0 } }, "*");
  });
</script>`;
const wallet = await listen(createServer((request, response) => {
  // The same origin stands in for the sellers, which list nothing: Q's read of them is answered, empty, not refused.
  if (new URL(request.url, "http://x").pathname !== "/payments/wallet/wallet.html") return response.writeHead(404, { "access-control-allow-origin": "*" }).end();
  response.setHeader("content-type", "text/html");
  response.end(WALLET);
}));

const host = (lang) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>HoloHub</title>
<meta name="hologram-accounts" content="${wallet}"><meta name="hologram-providers" content="${wallet}">
<link rel="stylesheet" href="/q-hub/q.css"></head><body><header><div class="top-end"></div></header><main><h1>HoloHub</h1></main>
<script type="module" src="/q-hub/q.mjs"></script></body></html>`;
const site = await listen(createServer(async (request, response) => {
  try {
    const { pathname, searchParams } = new URL(request.url, "http://x");
    if (pathname === "/") { response.setHeader("content-type", "text/html"); return response.end(host(searchParams.get("lang") ?? "en")); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
}));

// The card's words, as the kernel gives them (agent/tools/q/choice_texts.py through request 9).
const WORDS = {
  en: { levelup: "Choose what Q may do", no: "Cancel", other: "Something else", otherhint: "Tell Q what to do instead" },
  es: { levelup: "Elegir qué puede hacer Q", no: "Cancelar", other: "Otra cosa" },
};

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: Q asks a decision in one card: lettered answers with a line each, a key picks one, or the person says something else`, { timeout: 300_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      // Open the panel once Q is ready, as the person does: the button, then the box to type in.
      const openQ = async (lang) => {
        await page.goto(`${site}/?lang=${lang}`);
        await page.waitForFunction(() => typeof window.q?.ask === "function");
        await page.click("#q-open");
        await page.waitForFunction(() => document.getElementById("q-open")?.getAttribute("aria-expanded") === "true");
        await page.locator("#q-panel textarea").waitFor({ state: "visible" });
      };
      await openQ("en");
      const ask = async (words) => {
        const before = await page.locator(".q-ask").count();
        await page.fill("#q-panel textarea", words);
        await page.keyboard.press("Enter");
        await page.locator(".q-ask").nth(before).waitFor({ timeout: 120_000 });
        return page.locator(".q-ask").nth(before);
      };

      // Above what Q may do: two answers and something else, each row its letter, its name and what follows.
      const card = await ask("Make a new vault called research-notes");
      const rows = card.locator(".q-ask-row");
      assert.equal(await rows.count(), 3);
      assert.deepEqual(await card.locator(".q-ask-key").allTextContents(), ["A", "B", ""], "letters, then the pencil row");
      assert.deepEqual(await card.locator(".q-ask-name").allTextContents(), [WORDS.en.levelup, WORDS.en.no, WORDS.en.other]);
      assert.equal(await card.locator(".q-ask-note").count(), 2, "each answer says what follows");
      assert.ok((await card.locator(".q-ask-q").innerText()).trim().length > 0, "Q's own words are the question");
      const box = await card.boundingBox();
      assert.ok(box.width > 300 && box.height < 420, `the card is compact in the panel: ${JSON.stringify(box)}`);
      if (process.env.SCREENSHOTS) await card.screenshot({ path: join(process.env.SCREENSHOTS, `q-ask-${name}.png`) });

      // A key picks: B, typed with the card focused. The answer stays with a check; the other rows go.
      await rows.nth(0).focus();
      await page.keyboard.press("ArrowDown");
      assert.equal(await page.evaluate(() => document.activeElement?.querySelector(".q-ask-name")?.textContent), WORDS.en.no, "the arrows move between rows");
      await page.keyboard.press("b");
      await page.waitForFunction(() => document.querySelector(".q-ask")?.hasAttribute("data-chosen"));
      assert.equal(await rows.nth(1).getAttribute("aria-pressed"), "true");
      assert.equal(await card.locator('.q-ask-row:not([aria-hidden="true"])').count(), 1, "only the chosen row is left");
      assert.equal(await rows.nth(0).isVisible(), false);
      await rows.nth(0).click({ force: true }).catch(() => {});
      assert.equal(await page.locator(".q-card-turn").count(), 0, "a settled card takes no second answer");
      if (process.env.SCREENSHOTS) await card.screenshot({ path: join(process.env.SCREENSHOTS, `q-ask-${name}-chosen.png`) });

      // Something else: a line to type on in place of the row; Escape puts the row back, Enter tells Q.
      const again = await ask("Make a new vault called notes");
      await again.locator(".q-ask-other").click();
      const field = again.locator(".q-ask-field input");
      assert.equal(await field.getAttribute("placeholder"), WORDS.en.otherhint);
      assert.equal(await page.evaluate(() => document.activeElement?.tagName), "INPUT", "the line takes the keys at once");
      await page.keyboard.press("Escape");
      assert.equal(await again.locator(".q-ask-field").count(), 0);
      await again.locator(".q-ask-other").click();
      const turns = await page.locator(".q-you").count();
      await field.fill("What is HoloHub?");
      await field.press("Enter");
      await page.waitForFunction((n) => document.querySelectorAll(".q-you").length > n, turns);
      assert.equal(await again.locator('[aria-pressed="true"] .q-ask-name').textContent(), "What is HoloHub?", "the card keeps what was said");
      assert.equal(await page.locator(".q-you .q-bubble").last().textContent(), "What is HoloHub?", "and Q is asked it");

      // The same card in the site's language: every word is the kernel's.
      await openQ("es");
      const es = await ask("Crea una nueva bóveda llamada notas");
      assert.deepEqual(await es.locator(".q-ask-name").allTextContents(), [WORDS.es.levelup, WORDS.es.no, WORDS.es.other]);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}
