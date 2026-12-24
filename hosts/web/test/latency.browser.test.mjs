// Edit to verdict, measured in the page: how long a person, or an agent, waits between a change to a LexLean model and
// Lean's kernel's verdict on it, in space.html's own toolchain (toolchain.mjs: one worker kept open, LexLean compiled,
// the kernel resumed, verdicts kept by BLAKE3 key), in Chromium, Firefox and WebKit. Every edit here is one the store
// has never seen, so nothing is answered from a kept result unless the step says so.
//
// Two things are held, and they are kept apart (AGENTS.md R2):
// - BUDGET_MS is a gate: the median of each step must stay under it. It is set from what was measured, with room for a
//   slower machine, so it fails when the loop gets slower, not when a runner is busy. A planted defect shows it can
//   fail: LATENCY_PLANT=1 makes each step wait PLANT_MS inside its own timing, which is over every budget.
// - TARGET_MS is the goal, an editor that answers as a person types. It is measured and reported, never asserted: the
//   test says which steps meet it and which do not.
//
// A third thing is only reported: how the wait grows with the model (GROWN rules added at once, then one more on top),
// since the template is the smallest model there is.
//
// Run `npm run precache` first, as for test/toolchain.browser.test.mjs. LATENCY_ROUNDS sets the edits per step (5).
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { TOOLCHAIN, labelOf, memoryBacking, openHolospace } from "../holospace.mjs";
import { inProcessHost } from "../toolchain.mjs";
import { MIRROR, fillMirror, mirrored } from "./toolchain-mirror.mjs";
import { noting } from "./page-errors.mjs";

/** The goal for every step, in every engine: reported against, not asserted. */
export const TARGET_MS = 1000;
/** The gate: the most the median of each step may take, by engine. */
export const BUDGET_MS = {
  chromium: { verdict: 6000, saved: 8000, asked: 1000, refused: 3000, unproved: 6000 },
  firefox: { verdict: 14000, saved: 20000, asked: 2000, refused: 9000, unproved: 12000 },
  webkit: { verdict: 16000, saved: 26000, asked: 3000, refused: 10000, unproved: 16000 },
};
const PLANT_MS = 30_000;
/** Rules added at once for the larger model. */
const GROWN = 25;
/** What a job says when its worker could not hold Lean's kernel, and how many such a WebKit run may lose. */
const LOST = /Out of memory|Out of bounds memory access|kernel\.unavailable/;
const MAX_LOST = 3;
const ROUNDS = Number(process.env.LATENCY_ROUNDS ?? 5);
const PLANTED = process.env.LATENCY_PLANT === "1";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".css": "text/css" };

// Every file a job takes, in the mirror, from Node first: the browsers then need no network.
const scratch = await mkdtemp(join(tmpdir(), "latency-"));
test.after(() => rm(scratch, { recursive: true, force: true }));
const h = await openHolospace({ base: new URL("../", import.meta.url), fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
await fillMirror(await h.toolchain({ fetchBytes: mirrored, kernelFetch: async (url) => new Response(await readFile(fileURLToPath(url))), host: inProcessHost({ dir: scratch }) }).opened());
const app = labelOf(new Uint8Array(await readFile(join(root, "fixtures/template.proof.holo"))));

const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/`;
test.after(() => server.close());
const SOURCE = `${TOOLCHAIN.source}${TOOLCHAIN.store}`;
const MODEL = "app/app/src/App.lex.tex";

/** A rule and the theorem that holds it, named so that no two edits are the same model. */
const rule = (tag) => `definition{\n  name: echo${tag},\n  parameters: [request : Bytes],\n  result: Bytes,\n  body: request\n}\n\ntheorem{\n  name: echo${tag}_answers_with_the_request,\n  parameters: [request : Bytes],\n  statement: ((echo${tag} request) = request),\n  proof: simplify{\n    definitions: [echo${tag}]\n  },\n  axioms: []\n}\n\n`;
/** The same rule with a theorem that says what is not so. */
const falseRule = (tag) => rule(tag).replace(`statement: ((echo${tag} request) = request)`, `statement: ((echo${tag} request) = 0x00)`);
const median = (values) => { const sorted = [...values].sort((a, b) => a - b); return sorted[Math.floor(sorted.length / 2)]; };

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: from an edit of the model to Lean's kernel's verdict on it, each step's median within its budget`, { timeout: 900_000 }, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
      const errors = [];
      page.on("pageerror", noting(errors));
      await page.route(`${SOURCE}*`, async (route) => {
        const hex = /([0-9a-f]{64})$/.exec(route.request().url())?.[1];
        try { await route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/octet-stream" }, body: await readFile(new URL(`kappa/${hex}`, MIRROR)) }); }
        catch { await route.fulfill({ status: 404, body: "" }); }
      });
      await page.goto(`${url}space.html#app=${app}&holo=${encodeURIComponent(`${url}fixtures/template.proof.holo`)}`);
      await page.waitForFunction(() => window.holospace?.terminal !== undefined, null, { timeout: 120_000 });
      await page.evaluate(() => window.holospace.terminal.open());
      const ask = (line) => page.evaluate(async ([text, plant]) => {
        const started = performance.now();
        if (plant > 0) await new Promise((done) => setTimeout(done, plant));
        window.holospace.terminal.type(`${text}\r`);
        await window.holospace.terminal.idle();
        return { status: window.holospace.terminal.shell.status, ms: Math.round(performance.now() - started), screen: window.holospace.terminal.screen().join("\n") };
      }, [line, PLANTED ? PLANT_MS : 0]);
      // WebKit gives each job a worker of its own (README, Known limits), and now and then such a worker cannot open
      // Lean's kernel: the job ends in a trap, "Out of memory" or "Out of bounds memory access" (seen on a desktop in
      // about half the runs, and once on the runner). That is a defect of its own, written down and not fixed here.
      // So that one lost worker in twenty does not fail a run, a job lost that way in WebKit is asked once more and
      // counted; a second loss, or more than MAX_LOST of them, fails the test. No other engine is given this.
      let lost = 0;
      const lostWorker = (answer) => name === "webkit" && !PLANTED && answer.status !== 0 && LOST.test(answer.screen.split("\n").filter((row) => row.trim() !== "").slice(-4).join("\n"));
      const run = async (line) => {
        const answer = await ask(line);
        if (!lostWorker(answer)) return answer;
        lost += 1;
        const again = await ask(line);
        assert.ok(!lostWorker(again), `the job was lost twice running: ${again.screen.split("\n").slice(-6).join(" | ")}`);
        return again;
      };
      /** The model with `text` put before its application record: one write, as an editor's save is. */
      const edit = (text) => page.evaluate(async ([path, added]) => {
        const ws = window.holospace.terminal.workspace;
        window.latencyBase ??= new TextDecoder().decode(await ws.readFile(path));
        const at = window.latencyBase.indexOf("definition{\n  name: application,");
        if (at < 0) throw new Error("the template's model has no application record where it was");
        await ws.writeFile(path, new TextEncoder().encode(window.latencyBase.slice(0, at) + added + window.latencyBase.slice(at)));
      }, [MODEL, text]);

      // The first check and build of a new project: the toolchain fetched (from the mirror), LexLean compiled, the kernel opened.
      const cold = await run("init app && cd app && check && build");
      assert.equal(cold.status, 0, cold.screen);
      t.diagnostic(`${name}: init, the first check and the first build: ${cold.ms} ms`);

      const steps = { verdict: [], saved: [], asked: [], refused: [], unproved: [] };
      for (let round = 0; round < ROUNDS; round++) {
        // An edit, then check asked at once: nothing is kept for these files, so LexLean reads them and the kernel judges the new theorem.
        await edit(rule(`A${round}`));
        const verdict = await run("check");
        assert.equal(verdict.status, 0, verdict.screen);
        steps.verdict.push(verdict.ms);

        // An edit saved, as the IDE saves one: the build made ahead and its check, out of sight. Then check, asked by the person.
        await edit(rule(`B${round}`));
        const saved = await page.evaluate(async ([dir, plant]) => {
          const started = performance.now();
          if (plant > 0) await new Promise((done) => setTimeout(done, plant));
          await window.holospace.prepare(dir);
          return { ms: Math.round(performance.now() - started), code: window.holospace.prepared?.at(-1)?.code ?? null };
        }, ["app", PLANTED ? PLANT_MS : 0]);
        // When the build made ahead refuses, the same model is checked at once and its whole screen is the message: the
        // cause is kept, never summarised (an intermittent refusal of the same text is the page's toolchain path or the
        // evaluator under this engine).
        if (saved.code !== 0) assert.fail(`round ${round}: the build made ahead gave ${saved.code}; the check asked at once gave ${await run("check").then((a) => `${a.status}:\n${a.screen}`)}`);
        steps.saved.push(saved.ms);
        const asked = await run("check");
        assert.equal(asked.status, 0, asked.screen);
        assert.match(asked.screen, /remembered/, "the check after a save is answered from what the save kept");
        steps.asked.push(asked.ms);

        // An edit that is not LexLean: refused, and how soon.
        await edit(`this is not LexLean ${round}\n\n`);
        const refused = await run("check");
        assert.notEqual(refused.status, 0, "a model that is not LexLean does not check");
        steps.refused.push(refused.ms);

        // An edit whose theorem is false: not proved, and how soon.
        await edit(falseRule(`C${round}`));
        const unproved = await run("check");
        assert.notEqual(unproved.status, 0, "a theorem that says what is not so is not proved");
        steps.unproved.push(unproved.ms);
      }

      // A larger model: GROWN rules and their theorems at once, then one more rule on top of them. Reported, not held.
      const many = Array.from({ length: GROWN }, (_, i) => rule(`G${i}`)).join("");
      await edit(many);
      const grown = await run("check");
      assert.equal(grown.status, 0, grown.screen);
      await edit(many + rule("H"));
      const onTop = await run("check");
      assert.equal(onTop.status, 0, onTop.screen);
      t.diagnostic(`${name}: ${GROWN} rules and their theorems added at once, then check: ${grown.ms} ms; one more rule on top of them, then check: ${onTop.ms} ms`);

      const said = { verdict: "an edit, then check", saved: "an edit saved: the build and check made ahead", asked: "check after that save", refused: "an edit that is not LexLean, then check", unproved: "an edit with a false theorem, then check" };
      const over = [];
      const short = [];
      for (const [step, times] of Object.entries(steps)) {
        const mid = median(times);
        const budget = BUDGET_MS[name][step];
        t.diagnostic(`${name}: ${said[step]}: median ${mid} ms of ${times.join(", ")}; budget ${budget} ms; target ${TARGET_MS} ms ${mid <= TARGET_MS ? "met" : "not met"}`);
        if (mid > budget) over.push(`${said[step]}: ${mid} ms, over its budget of ${budget} ms`);
        if (mid > TARGET_MS) short.push(step);
      }
      t.diagnostic(`${name}: steps over the ${TARGET_MS} ms target: ${short.join(", ") || "none"}`);
      if (name === "webkit") t.diagnostic(`${name}: jobs lost to a worker that could not hold the kernel, each asked once more: ${lost} (at most ${MAX_LOST})`);
      assert.ok(lost <= MAX_LOST, `${lost} jobs were lost to a worker that could not hold the kernel, more than ${MAX_LOST}`);
      assert.deepEqual(over, [], "every step's median is within its budget");
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}
