// Opens the published interface in a real browser and fails unless each page
// loads the kernel, replays every example the holo carries, and draws its
// screen. Run after each deploy:
//
//   node tools/smoke.mjs https://hologram-technologies.github.io/hub/
//
// Needs playwright with Chromium (npm install -g playwright, playwright install chromium).
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const base = process.argv[2];
if (!base) {
  console.error("usage: node tools/smoke.mjs <site URL>");
  process.exit(64);
}
const playwright = await import("playwright").catch(() =>
  import(pathToFileURL(join(execSync("npm root -g").toString().trim(), "playwright", "index.mjs")).href));
// The kernel's examples, counted where they live: its acceptance vectors in the model.
const examples = readFileSync(new URL("../../../model/network/hub/app/src/Hub/Kernel.lex.tex", import.meta.url), "utf8").split("AcceptanceVector {request := ").length - 1;

// Each page, and the element that shows its screen was drawn from the kernel.
const pages = [
  ["", ".land-title"],
  ["models/", ".card"],
  ["models/openai-community/gpt2/", ".model-head h1"],
  ["docs/", "#answers table"],
  ["spaces/", ".grid.spaces .card"],
  // The open-a-bucket form; the verify form waits in its own tab.
  ["buckets/", "#open"],
  // A witnessed model: its signature, made by this deploy, must check out.
  ["models/BAAI/bge-small-en-v1.5/", "#signed.s1"],
];
const browser = await playwright.chromium.launch();
const failures = [];
for (const [path, drawn] of pages) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const url = new URL(path, base).href;
  try {
    const response = await page.goto(url, { waitUntil: "domcontentloaded" });
    if (response.status() !== 200) failures.push(`${url}: HTTP ${response.status()}`);
    await page.waitForSelector(drawn, { timeout: 30000 });
    await page.waitForFunction(() => /of \d+ examples hold/.test(document.querySelector("#proof-text")?.textContent ?? ""), null, { timeout: 30000 });
    const chip = await page.textContent("#proof-text");
    const [, passed, total] = chip.match(/(\d+) of (\d+) examples hold/);
    if (+passed !== examples || +total !== examples) failures.push(`${url}: ${chip}, expected ${examples} of ${examples}`);
    else console.log(`ok   ${url}: ${chip}`);
  } catch (error) {
    failures.push(`${url}: ${error.message.split("\n")[0]}`);
  }
  for (const message of errors) failures.push(`${url}: page error: ${message}`);
  await page.close();
}
// The pages open the holo in a worker. Without one they must draw the same screens on the page itself; a holo that is
// not the one built must be refused, and not be tried again on the page; a worker that dies must end in an error, not in
// a wait without end. The runtime the page would fall back to is replaced where it must not be asked.
for (const [path, frame, text] of [["docs/", "#main", "#answers table"], ["app/", "prism-frame", null]]) {
  const url = new URL(path, base).href;
  const state = async (plant) => {
    // The proof page's service worker would answer from its own checked copy, so nothing planted would reach the page.
    const page = await browser.newPage({ serviceWorkers: "block" });
    try {
      await plant(page);
      await page.goto(url, { waitUntil: "domcontentloaded" });
      const seen = await page.waitForFunction(([frame, text]) => {
        const el = document.querySelector(frame);
        const proof = document.querySelector("#proof-text")?.textContent ?? "";
        const words = text ? (/The hub could not start/.test(el.textContent) ? "refused" : /of \d+ examples hold/.test(proof) && el.querySelector(text) ? `${proof} ${el.textContent.trim()}` : null)
          : el?.getAttribute("verdict") === "bad" || el?.getAttribute("examples") === "error" ? "refused" : /\d/.test(el?.getAttribute("examples") ?? "") ? `${el.getAttribute("verdict")} ${el.getAttribute("examples")}` : null;
        return words && { words, worker: performance.getEntriesByType("resource").some((r) => r.name.endsWith("/guest-worker.mjs")), again: Boolean(window.__again) };
      }, [frame, text], { timeout: 30000 });
      return await seen.jsonValue();
    } finally { await page.close(); }
  };
  const noSecondTry = (page) => page.route("**/vendor/prism-code/src/browser.mjs", (route) => route.fulfill({ contentType: "text/javascript", body: "export const load = () => { window.__again = true; throw new Error(\"asked again\"); };" }));
  const changed = (page, file, change) => page.route(file, async (route) => { const response = await route.fetch(); await route.fulfill({ response, body: change(await response.body()) }); });
  const cases = [
    ["in a worker", async () => {}, (s) => s.words !== "refused" && s.worker],
    ["without a worker", (page) => page.addInitScript(() => { delete window.Worker; }), (s, first) => s.words === first?.words && !s.worker],
    ["an altered holo is refused, once", async (page) => { await noSecondTry(page); await changed(page, "**/app/app.holo", (body) => { const bytes = Buffer.from(body); bytes[bytes.length >> 1] ^= 1; return bytes; }); }, (s) => s.words === "refused" && !s.again],
    ["a worker that dies ends in an error", async (page) => { await noSecondTry(page); await changed(page, "**/app/guest-worker.mjs", (body) => `let asked = 0; addEventListener("message", (event) => { if (asked++ === 1) { event.stopImmediatePropagation(); throw new Error("planted"); } });\n${body}`); }, (s) => s.words === "refused" && !s.again],
  ];
  let first;
  for (const [what, plant, holds] of cases) {
    try {
      const s = await state(plant);
      first ??= s;
      if (holds(s, first)) console.log(`ok   ${url}: ${what}`);
      else failures.push(`${url}: ${what}: ${JSON.stringify(s).slice(0, 200)}`);
    } catch (error) {
      failures.push(`${url}: ${what}: ${error.message.split("\n")[0]}`);
    }
  }
}

// The theme panel, which is the one place on the site where a control's label
// has to fit a box that does not grow with it. "Immersive" was drawn "Immer.."
// until 2026-11-16, at which point the word naming what the pictures below are
// for could not be read. A width is a thing that drifts, so this measures the
// words rather than trusting the stylesheet: every label must fit the box it is
// in, at the narrowest width the panel is drawn at and at the widest.
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const where = `${new URL("", base).href} at ${w}x${h}`;
  try {
    await page.goto(new URL("", base).href, { waitUntil: "domcontentloaded" });
    // Narrow, the whole group folds into a panel behind the menu button, and
    // the theme control is inside it: it has to be opened before the control
    // it holds exists to be clicked.
    await page.waitForSelector("#theme-menu", { state: "attached", timeout: 30000 });
    if (await page.isVisible("#menu-button")) await page.click("#menu-button");
    await page.waitForSelector("#theme-button", { state: "visible", timeout: 30000 });
    await page.click("#theme-button");
    await page.waitForSelector("#theme-menu .mode", { state: "visible", timeout: 30000 });
    const clipped = await page.$$eval("#theme-menu .mode span, #theme-menu .panel-head, .credit", (els) => els
      .filter((el) => el.getBoundingClientRect().width > 0)
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => `${el.textContent.trim()} (${el.scrollWidth} into ${el.clientWidth})`));
    if (clipped.length) failures.push(`${where}: clipped: ${clipped.join(", ")}`);
    else console.log(`ok   ${where}: every theme label fits`);
    // And the panel offers what the spec says it offers, drawn from the kernel.
    const tiles = await page.$$eval("#photos .photo", (els) => els.length);
    if (tiles !== 6) failures.push(`${where}: ${tiles} pictures in the panel, expected 6`);
    else console.log(`ok   ${where}: six pictures`);
    // Every picture is an Unsplash photo, so the credit must name someone.
    const credit = (await page.textContent(".credit"))?.trim() ?? "";
    if (!/^Photo by \S.*on\s+Unsplash$/.test(credit.replace(/\s+/g, " "))) failures.push(`${where}: credit reads ${JSON.stringify(credit)}`);
    else console.log(`ok   ${where}: ${credit.replace(/\s+/g, " ")}`);
  } catch (error) {
    failures.push(`${where}: ${error.message.split("\n")[0]}`);
  }
  await page.close();
}

// The landing hero at the narrowest phone and at desktop sizes (HK-34). Until 2026-11-16 one long command widened
// the hero past a phone's edge and the headline was cut off on the right, while the stylesheet looked fine: so this
// measures every box in the hero, and the page itself, against the window.
for (const [w, h] of [[320, 568], [360, 740], [375, 812], [390, 844], [412, 915], [768, 1024], [1440, 900], [1920, 1080]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const where = `${new URL("", base).href} at ${w}x${h}`;
  try {
    await page.goto(new URL("", base).href, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".land-actions [data-agents]", { timeout: 30000 });
    const over = await page.evaluate(() => [document.documentElement, ...document.querySelectorAll(".land-copy, .land-copy *")]
      .map((el) => [el, el === document.documentElement ? { left: 0, right: el.scrollWidth, width: 1 } : el.getBoundingClientRect()])
      .filter(([, r]) => r.width > 0 && (r.left < -0.5 || r.right > innerWidth + 0.5))
      .map(([el, r]) => `${typeof el.className === "string" && el.className ? el.className : el.tagName} ${Math.round(r.left)}..${Math.round(r.right)}`));
    if (over.length) failures.push(`${where}: wider than the window: ${over.join(", ")}`);
    else console.log(`ok   ${where}: the hero fits`);
  } catch (error) {
    failures.push(`${where}: ${error.message.split("\n")[0]}`);
  }
  await page.close();
}

// What `curl holohub.io` prints is this file as Pages publishes it (HK-33): plain text, byte for byte the model's.
{
  const url = new URL("agent.txt", base).href;
  const response = await fetch(url);
  const text = await response.text();
  const expected = readFileSync(new URL("../web/agent.txt", import.meta.url), "utf8");
  if (response.status !== 200 || !/^text\/plain/.test(response.headers.get("content-type") ?? "") || text !== expected) {
    failures.push(`${url}: HTTP ${response.status} ${response.headers.get("content-type")}, ${text === expected ? "same" : "different"} bytes`);
  } else console.log(`ok   ${url}: the guide, as plain text`);
}

await browser.close();
for (const failure of failures) console.error(`FAIL ${failure}`);
process.exit(failures.length ? 1 : 0);
