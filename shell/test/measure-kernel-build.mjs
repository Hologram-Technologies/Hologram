// A measurement, run on request only (never by `npm test` or `npm run test:browser`: its name is not a test's).
// It loads a model's tracked files into space.html's Terminal and times prism-code's build and verify there, in the
// page's own worker: cold, again with nothing changed, and after one fact is edited, with the memory of the browser's
// whole process tree during each run and after it. It holds nothing; it prints.
//   MEASURE_PROJECTS  folders at the repository's root, comma separated (default "home,ui")
//   MEASURE_EDITS     per folder in the same order, "path::was=>now" joined by ";;" (none: no edited run)
//   BROWSERS          as the browser tests (default "chromium,webkit")
// Run `npm run precache` first, as for test/toolchain.browser.test.mjs.
import { execFileSync, execSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { readFileSync } from "node:fs";
import { TOOLCHAIN, labelOf, memoryBacking, openHolospace } from "../holospace.mjs";
import { inProcessHost } from "../toolchain.mjs";
import { MIRROR, fillMirror, mirrored } from "./toolchain-mirror.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const repo = fileURLToPath(new URL("../../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".css": "text/css" };
const PROJECTS = (process.env.MEASURE_PROJECTS ?? "home,ui").split(",");
const BROWSERS = (process.env.BROWSERS ?? "chromium,webkit").split(",");
const EDITS = Object.fromEntries((process.env.MEASURE_EDITS ?? "").split(";;").map((e, i) => { const at = e.indexOf("::"), to = e.indexOf("=>"); return at < 0 || to < 0 ? null : [PROJECTS[i], [e.slice(0, at), e.slice(at + 2, to), e.slice(to + 2)]]; }).filter(Boolean));

const scratch = await mkdtemp(join(tmpdir(), "measure-"));
test.after(() => rm(scratch, { recursive: true, force: true }));
const h = await openHolospace({ base: new URL("../", import.meta.url), fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
await fillMirror(await h.toolchain({ fetchBytes: mirrored, kernelFetch: async (url) => new Response(await readFile(fileURLToPath(url))), host: inProcessHost({ dir: scratch }) }).opened());
const app = labelOf(new Uint8Array(await readFile(join(root, "fixtures/template.proof.holo"))));
const server = createServer(async (request, response) => {
  try {
    const path = resolve(root, "." + new URL(request.url, "http://localhost").pathname);
    if (!path.startsWith(root.endsWith(sep) ? root : root + sep)) throw new Error("outside");
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;
test.after(() => server.close());
const SOURCE = `${TOOLCHAIN.source}${TOOLCHAIN.store}`;

/** The resident memory of a process and everything it started, in MiB (Linux and macOS `ps`; elsewhere null). */
function treeMiB(pid) {
  try {
    const rows = execFileSync("ps", ["-eo", "pid=,ppid=,rss="], { encoding: "utf8" }).trim().split("\n").map((l) => l.trim().split(/\s+/).map(Number));
    const kids = new Map();
    for (const [p, pp] of rows) kids.set(pp, [...(kids.get(pp) ?? []), p]);
    const all = new Set([pid]);
    for (const p of all) for (const k of kids.get(p) ?? []) all.add(k);
    return Math.round(rows.filter(([p]) => all.has(p)).reduce((sum, [, , rss]) => sum + rss, 0) / 1024);
  } catch { return null; }
}

for (const name of BROWSERS) for (const project of PROJECTS) {
  test(`${name}: ${project}, build and verify in space.html's Terminal`, { timeout: 3_000_000 }, async () => {
    const say = (...words) => console.log(`MEASURE ${name} ${project}:`, ...words);
    // MEASURE_WHOLE=1: every file of Hologram's own model as the site indexes it (self.mjs), the project the agents window opens, and the check asked of its ui folder from the root.
    const WHOLE = process.env.MEASURE_WHOLE === "1";
    const names = WHOLE ? Object.keys(JSON.parse(readFileSync(new URL("../self/index.json", import.meta.url), "utf8")).files) : execFileSync("git", ["ls-files", project], { cwd: repo, encoding: "utf8" }).split("\n").filter(Boolean);
    const files = {};
    let bytes = 0;
    for (const n of names) { const b = await readFile(join(repo, n)); files[n] = b.toString("base64"); bytes += b.length; }
    say(`${names.length} files, ${bytes} bytes, ${names.filter((n) => n.endsWith(".lex.tex")).length} LexLean modules`);
    const launched = await playwright[name].launchServer();
    const pid = launched.process().pid;
    const browser = await playwright[name].connect(launched.wsEndpoint());
    try {
      const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
      page.on("pageerror", (error) => say("page error:", String(error).slice(0, 300)));
      page.on("crash", () => say("THE PAGE CRASHED"));
      await page.route(`${SOURCE}*`, async (route) => {
        const hex = /([0-9a-f]{64})$/.exec(route.request().url())?.[1];
        try { await route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/octet-stream" }, body: await readFile(new URL(`kappa/${hex}`, MIRROR)) }); }
        catch { await route.fulfill({ status: 404, body: "" }); }
      });
      await page.goto(`${url}space.html#app=${app}&holo=${encodeURIComponent(`${url}fixtures/template.proof.holo`)}`);
      await page.waitForFunction(() => window.holospace?.terminal !== undefined, null, { timeout: 120_000 });
      await page.evaluate(() => window.holospace.terminal.open());
      say(`page open, browser ${treeMiB(pid)} MiB`);
      await page.evaluate(async (given) => {
        const ws = window.holospace.terminal.workspace;
        for (const [path, b64] of Object.entries(given)) await ws.writeFile(path, Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
      }, files);
      say(`files written, browser ${treeMiB(pid)} MiB`);
      const run = async (label, line) => {
        let peak = treeMiB(pid);
        const watch = setInterval(() => { const now = treeMiB(pid); if (now !== null && now > (peak ?? 0)) peak = now; }, 500);
        let result;
        try {
          result = await page.evaluate(async (text) => {
            const started = performance.now();
            window.holospace.terminal.type(`${text}\r`);
            await window.holospace.terminal.idle();
            return { status: window.holospace.terminal.shell.status, ms: Math.round(performance.now() - started), screen: window.holospace.terminal.screen().join("\n").slice(-1500), heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576) };
          }, line);
        } catch (error) { result = { status: "threw", ms: -1, screen: String(error).slice(0, 400), heap: 0 }; }
        clearInterval(watch);
        await new Promise((done) => setTimeout(done, 3000));
        const told = /"theoremsVerified":\s*(\d+)/.exec(result.screen.replace(/\s+/g, ""))?.[1] ?? "?";
        say(`${label} | ${line} | status ${result.status} | ${result.ms} ms | theorems ${told} | peak ${peak} MiB | 3 s after ${treeMiB(pid)} MiB | page heap ${result.heap} MiB`);
        if (result.status !== 0 || /STAGE/.test(result.screen)) say("screen:", (result.screen.match(/STAGE[^\n]*/g) ?? [result.screen.slice(-700)]).join(" / "));
        return result;
      };
      if (!WHOLE) await run("enter", `cd ${project}`);
      // MEASURE_EXTRA: lines typed as they are, joined by ;; (each timed), in place of the rest.
      const EXTRA = (process.env.MEASURE_EXTRA ?? "").split(";;").map((l) => l.trim()).filter(Boolean);
      for (const line of EXTRA) {
        const hold = /^hold (\d+)( small)?$/.exec(line);
        if (hold) { say(`holding more wasm memories in the page: ${await page.evaluate(([n, small]) => { globalThis.__held ??= []; let made = 0, why = ""; try { for (let i = 0; i < n; i += 1) { globalThis.__held.push(new WebAssembly.Memory(small ? { initial: 1, maximum: 16 } : { initial: 1, maximum: 65536 })); made += 1; } } catch (e) { why = ` (${String(e).slice(0, 80)})`; } return `${made} made${why}, ${globalThis.__held.length} held`; }, [Number(hold[1]), Boolean(hold[2])])}`); continue; }
        await run("extra", line);
      }
      const ROUNDS = EXTRA.length ? -1 : Number(process.env.MEASURE_ROUNDS ?? 0);
      if (ROUNDS < 0) { /* extra lines only */ } else if (ROUNDS > 0) await run("cold", WHOLE ? `check ${project} --json` : "check --json");
      else {
      await run("cold", "build --json");
      await run("cold", "verify --json");
      await run("unchanged", "build --json");
      await run("unchanged", "verify --json");
      const edit = EDITS[project];
      if (edit) {
        const made = await page.evaluate(async ([path, was, now]) => {
          const ws = window.holospace.terminal.workspace;
          const text = new TextDecoder().decode(await ws.readFile(path));
          if (!text.includes(was)) return false;
          await ws.writeFile(path, new TextEncoder().encode(text.replace(was, now)));
          return true;
        }, [`${project}/${edit[0]}`, edit[1], edit[2]]);
        say(`one fact edited in ${edit[0]}: ${made}`);
        if (made) { await run("edited", "check --json"); await run("edited", "build --json"); await run("edited", "verify --json"); }
      } else say("no edit named for this project");
      }
      // A check after a new edit each round, as an agent's rounds ask it: does memory climb, and where does it stop?
      for (let round = 1; round <= ROUNDS; round += 1) {
        const made = await page.evaluate(async ([path, round, surface]) => {
          const ws = window.holospace.terminal.workspace;
          const text = new TextDecoder().decode(await ws.readFile(path));
          const next = surface ? text.replace(/slot := "heading", text := "Agents[^"]*"/, `slot := "heading", text := "Agents ${round}"`) : text.replace(/heading := "hologram-ui[^"]*"/, `heading := "hologram-ui ${round}"`);
          if (next === text) return false;
          await ws.writeFile(path, new TextEncoder().encode(next));
          return true;
        }, [process.env.MEASURE_SURFACE === "1" ? `${project}/app/src/AiSettingsSurface.lex.tex` : `${project}/app/src/App.lex.tex`, round, process.env.MEASURE_SURFACE === "1"]);
        if (!made) { say("the round's edit found nothing to change"); break; }
        const r = await run(`round ${round}, a new edit`, WHOLE ? `check ${project} --json` : "check --json");
        if (r.status !== 0) break;
      }
      say(`the worker is ${await page.evaluate(() => /AppleWebKit/.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent)) ? "a fresh one for each job, ended after it" : "kept open between jobs"}; processes now ${await page.evaluate(() => window.holospace.terminal.processes())}`);
      await page.close();
      await new Promise((done) => setTimeout(done, 3000));
      say(`page closed, browser ${treeMiB(pid)} MiB`);
    } finally {
      await browser.close().catch(() => {});
      await launched.close().catch(() => {});
    }
  });
}
