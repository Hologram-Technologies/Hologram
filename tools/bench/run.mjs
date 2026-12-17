// Runs a bench page in Chromium, Firefox and WebKit (Playwright, headless), `runs` times each, each run a fresh
// browser so no cache carries over, and writes every run and the median of each step to tools/bench/results/.
//   node tools/bench/run.mjs [page=webcontainers] [runs=3] [engines=chromium,firefox,webkit]
import { execSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { cpus, totalmem } from "node:os";
import { fetchWebContainerApi } from "./fetch.mjs";
import { serve } from "./serve.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const [page = "webcontainers", runs = "3", engines = "chromium,firefox,webkit"] = process.argv.slice(2);
const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const TIMEOUT = 600_000;

await fetchWebContainerApi();
const { server, url } = await serve();
const median = (xs) => { const s = xs.filter((x) => typeof x === "number").sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };

const report = { page, date: new Date().toISOString(), machine: { cpu: cpus()[0]?.model, cores: cpus().length, memoryGiB: Math.round(totalmem() / 2 ** 30), os: process.platform }, playwright: playwright.chromium ? "global" : null, engines: {} };
for (const name of engines.split(",")) {
  const all = [];
  for (let i = 0; i < Number(runs); i++) {
    const browser = await playwright[name].launch();
    const result = { engine: name, version: browser.version(), run: i + 1 };
    try {
      const tab = await browser.newPage();
      tab.on("console", (m) => { if (m.type() === "error") (result.console ??= []).push(m.text().slice(0, 300)); });
      await tab.goto(`${url}${page.startsWith("holospace") ? "plain/" : ""}${page}.html`);
      result.isolated = await tab.evaluate(() => globalThis.crossOriginIsolated);
      await tab.waitForFunction(() => window.__bench?.done, null, { timeout: TIMEOUT, polling: 500 });
      Object.assign(result, await tab.evaluate(() => window.__bench.out));
      // A returning visit: the same page again in the same profile, so what the first visit kept is used.
      if (page.endsWith("-perf")) {
        await tab.reload();
        await tab.waitForFunction(() => window.__bench?.done, null, { timeout: TIMEOUT, polling: 500 });
        const again = await tab.evaluate(() => window.__bench.out);
        for (const [step, ms] of Object.entries(again.steps)) result.steps[`${step} (visit 2)`] = ms;
        if (again.errors.length) result.errors.push(...again.errors.map((e) => `visit 2: ${e}`));
      }
    } catch (error) {
      result.failed = String(error?.message ?? error).slice(0, 500);
      try { Object.assign(result, await (await browser.contexts()[0]?.pages()[0])?.evaluate(() => window.__bench?.out) ?? {}); } catch {}
    }
    await browser.close();
    all.push(result);
    console.log(JSON.stringify({ engine: name, run: i + 1, steps: result.steps, errors: result.errors?.length ? result.errors.map((e) => e.slice(0, 160)) : undefined, failed: result.failed }));
  }
  const steps = [...new Set(all.flatMap((r) => Object.keys(r.steps ?? {})))];
  report.engines[name] = { version: all[0]?.version, medians: Object.fromEntries(steps.map((s) => [s, median(all.map((r) => r.steps?.[s]))])), facts: all.find((r) => r.facts && Object.keys(r.facts).length)?.facts ?? null, runs: all };
}
server.close();
await mkdir(join(here, "results"), { recursive: true });
const file = join(here, "results", `${report.date.slice(0, 10)}-${page}.json`);
await writeFile(file, JSON.stringify(report, null, 2) + "\n");
console.log(`wrote ${file}`);
for (const [name, e] of Object.entries(report.engines)) console.log(name, e.version, JSON.stringify(e.medians));
