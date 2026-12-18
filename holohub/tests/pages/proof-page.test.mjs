// The proof page as a returning visitor meets it, and as Firefox opens it without a worker:
//   node tests/pages/proof-page.test.mjs <built site folder>
// The folder is served twice, as built and as a second publish of the same page. Needs playwright with Chromium and Firefox.
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(process.argv[2]) + sep;
const playwright = await import(pathToFileURL(join(execSync("npm root -g").toString().trim(), "playwright", "index.mjs")).href);
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
// What each publish changes: the page, its program and the list of its files, which carries the version.
const marks = { "app/index.html": (n) => `<!-- publish ${n} -->`, "app/app.mjs": (n) => `\ndocument.documentElement.dataset.publish = ${n};`, "app/precache.json": () => "" };
let publish = 1;
const server = createServer(async (request, response) => {
  const path = new URL(request.url, "http://x").pathname.slice(1).replace(/(^|\/)$/, "$1index.html");
  try {
    const file = resolve(root, path);
    if (!file.startsWith(root)) throw new Error("outside the site");
    let body = await readFile(file);
    if (marks[path]) body = body.toString().replace(/"version": "/, `$&${publish}-`) + marks[path](publish);
    response.setHeader("content-type", types[extname(file)] ?? "application/octet-stream").setHeader("cache-control", "no-cache").end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/app/`;

async function visit(context) {
  const page = await context.newPage();
  const html = await (await page.goto(url)).text();
  await page.waitForFunction(() => document.querySelector("prism-frame")?.getAttribute("examples"), null, { timeout: 30000 });
  const seen = await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    return `program ${document.documentElement.dataset.publish}, ${document.querySelector("prism-frame").getAttribute("verdict")}`;
  });
  await page.close();
  return `page ${html.match(/<!-- publish (\d) -->/)[1]}, ${seen}`;
}
const failures = [];
const expect = (what, got, want) => (got === want ? console.log(`ok   ${what}: ${got}`) : failures.push(`${what}: ${got}, expected ${want}`));
for (const name of ["chromium", "firefox"]) {
  const browser = await playwright[name].launch();
  try {
    publish = 1;
    const visitor = await browser.newContext();
    for (const n of [1, 1, 2, 2]) {
      publish = n;
      expect(`${name}, a visitor at publish ${n}`, await visit(visitor), `page ${n}, program ${n}, good`);
    }
    const bare = await browser.newContext();
    await bare.addInitScript(() => { delete window.Worker; });
    expect(`${name}, without a worker`, await visit(bare), "page 2, program 2, good");
  } catch (error) { failures.push(`${name}: ${error.message.split("\n")[0]}`); }
  await browser.close();
}
server.close();
for (const failure of failures) console.error(`FAIL ${failure}`);
process.exit(failures.length ? 1 : 0);
