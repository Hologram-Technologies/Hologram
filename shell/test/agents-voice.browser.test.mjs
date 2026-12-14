// Talking to the agent on the home (agents.html, agents.mjs), as a person meets it, in Chromium with a recording for
// its microphone (Chromium's own fake capture device plays a WAV file; Firefox and WebKit have none that does, so they
// are not run here). The real page under its own policy, the real panel, the real engines:
//   the microphone button asks before anything is fetched, then on yes the pinned files are fetched piece by piece
//   and each admitted by its BLAKE3 label (answered here from test/.models, at the addresses the pins name), the
//   engines open (the voice in its worker), the microphone opens, and what the recording says appears as the
//   person's own message, sent to the agent marked as spoken.
// A measurement that needs the pinned files (node voice-fetch.mjs), so it is not in `npm run test:browser` and stops,
// saying so, where they are missing. Run `node bundle.mjs` first: the page loads agents.bundle.mjs.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { VOICE_FILES } from "../voice-fetch.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const models = join(root, "test", ".models");
const missing = [];
for (const [f, , size] of VOICE_FILES) { const s = await stat(join(models, f)).catch(() => null); if (s?.size !== size) missing.push(f); }
// Where each pinned file is published, and the file that holds its bytes here.
const published = new Map(VOICE_FILES.map(([file, url]) => [url, file]));
for (const [file, url] of VOICE_FILES) if (url.includes("cdn.jsdelivr.net")) published.set(url.replace("https://cdn.jsdelivr.net/npm/", "https://unpkg.com/"), file);

const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const path = resolve(root, "." + (pathname === "/" ? "/agents.html" : pathname));
    if (!path.startsWith(root.endsWith(sep) ? root : root + sep)) return response.writeHead(403).end();
    response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
test.after(() => server.close());
const url = `http://127.0.0.1:${server.address().port}/`;

test("chromium: on the home, the microphone asks, fetches the voice verified, hears a recording and sends it as the person's spoken message", { skip: missing.length ? `the voice's files are not in test/.models (node voice-fetch.mjs): ${missing.join(", ")}` : false, timeout: 900_000 }, async () => {
  const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
  const playwright = await import(pathToFileURL(moduleAt).href);
  const gpu = process.env.GPU === "1";
  const browser = await playwright.chromium.launch({ ...(gpu ? { channel: "chrome" } : {}), args: [...(gpu ? ["--enable-unsafe-webgpu"] : []), "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${join(models, "jfk.wav")}`] });
  try {
    const context = await browser.newContext({ viewport: { width: 1200, height: 860 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    await page.addInitScript(() => {
      window.violations = []; document.addEventListener("securitypolicyviolation", (event) => window.violations.push(`${event.violatedDirective} ${event.blockedURI}`));
      // What the panel says to the page, and what the page tells the panel, as they pass.
      window.fromPanel = []; window.addEventListener("message", (event) => { if (event.data?.holospacePanel === 1) window.fromPanel.push(event.data.message); });
      // (In the panel's frame:) what the voice tells the panel.
      window.voiceTold = []; window.addEventListener("message", (event) => { if (event.data?.kind === "voice") window.voiceTold.push(event.data); }, true);
    });
    const hosts = new Map();
    let fetched = 0, refused = 0;
    await context.route((address) => address.protocol === "https:", async (route) => {
      const request = route.request(), at = request.url();
      const file = published.get(at);
      if (!file) { refused += 1; return route.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" }, body: "" }); }
      hosts.set(new URL(at).host, (hosts.get(new URL(at).host) ?? 0) + 1);
      const bytes = await readFile(join(models, file));
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers().range ?? "");
      if (!range) { fetched += bytes.length; return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "accept-ranges": "bytes", "content-type": "application/octet-stream" }, body: bytes }); }
      const from = Number(range[1]), to = Math.min(bytes.length - 1, range[2] === "" ? bytes.length - 1 : Number(range[2]));
      fetched += to - from + 1;
      return route.fulfill({ status: 206, headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "content-range", "accept-ranges": "bytes", "content-range": `bytes ${from}-${to}/${bytes.length}`, "content-type": "application/octet-stream" }, body: bytes.subarray(from, to + 1) });
    });

    // MIC=json: the microphone's constraints for this run, to compare what the browser's own processing does to speech.
    if (process.env.MIC) await page.addInitScript((mic) => { globalThis.holospaceMicrophone = JSON.parse(mic); }, process.env.MIC);
    await page.goto(`${url}agents.html`);
    await page.waitForFunction(() => globalThis.holospaceHome?.h && globalThis.holospaceHome?.ready, null, { timeout: 120_000 });
    assert.equal(await page.evaluate(() => globalThis.holospaceHome.voice), null, "nothing of the voice is loaded before the first press");
    const loaded = () => page.evaluate(() => performance.getEntriesByType("resource").map((r) => new URL(r.name).pathname.split("/").pop()).filter((n) => /^(ide-voice|voice)/.test(n)));
    assert.deepEqual(await loaded(), [], "and none of its modules");

    const panel = page.frameLocator("#chat");
    const t0 = Date.now();
    await panel.locator(".icon.mic").click();
    // The first press asks, with the size, before anything is fetched.
    await panel.locator(".approve >> text=Download and talk").waitFor({ timeout: 60_000 });
    const card = await panel.locator(".approve .approve-text").textContent();
    assert.equal(fetched, 0, "nothing is fetched before the person's yes");
    await panel.locator(".approve .btn.primary").click();
    await panel.locator('.icon.mic[aria-pressed="true"]').waitFor({ timeout: 600_000 });
    const listeningMs = Date.now() - t0;
    assert.equal(await page.evaluate(() => globalThis.holospaceHome.voice !== null), true);
    const plan = await page.frame({ url: /agents-panel\.html/ }).evaluate(() => window.voiceTold.find((m) => m.event === "ready")?.plan ?? null);
    console.log(`# home voice plan: ${JSON.stringify(plan)}`);
    assert.equal(plan?.ttsIn, "a worker", `the voice runs in its worker: ${JSON.stringify(plan?.notes)}`);

    // What the recording says is heard, shown as the person's message and sent to the agent as spoken.
    await page.waitForFunction(() => window.fromPanel.some((m) => m.type === "send" && m.voice === true), null, { timeout: 120_000 });
    const sent = await page.evaluate(() => window.fromPanel.find((m) => m.type === "send" && m.voice === true));
    const heardMs = Date.now() - t0;
    // The recording goes on (its pauses end each question): what the next seconds are heard as.
    await page.waitForTimeout(9000);
    console.log(`# home voice heard (${process.env.MIC ?? "default microphone"}): ${JSON.stringify(await page.evaluate(() => window.fromPanel.filter((m) => m.type === "send" && m.voice === true).map((m) => m.text)))}`);
    assert.match(sent.text, /my fellow.american/i, `heard ${JSON.stringify(sent.text)}`);
    await panel.locator(".msg.user").first().waitFor({ timeout: 30_000 });
    assert.match(await panel.locator(".msg.user").first().textContent(), /my fellow.american/i);
    assert.deepEqual(await page.evaluate(() => window.fromPanel.filter((m) => m.type === "voice").map((m) => [m.action, m.approval])), [["start", false], ["start", true]]);

    // A first use is staged: the person talks on the first engines while the better ones arrive, which are then
    // swapped in between turns (ide-voice.mjs). Here they arrive while it listens.
    const frame = page.frame({ url: /agents-panel\.html/ });
    await frame.waitForFunction(() => window.voiceTold.some((m) => m.event === "ready" && m.upgraded), null, { timeout: 600_000 });
    const better = await frame.evaluate(() => window.voiceTold.find((m) => m.event === "ready" && m.upgraded).plan);
    console.log(`# home voice upgraded at ${((Date.now() - t0) / 1000).toFixed(1)} s: ${JSON.stringify(better)}`);
    assert.equal(better.hears, "Parakeet 0.6B", "the larger transcriber, once it has arrived");
    assert.equal(await panel.locator('.icon.mic[aria-pressed="true"]').count(), 1, "still listening after the swap");

    // A second press stops everything.
    await panel.locator(".icon.mic").click();
    await panel.locator('.icon.mic[aria-pressed="false"]').waitFor({ timeout: 30_000 });

    console.log(`# home voice${gpu ? " (GPU)" : ""}: the card said ${JSON.stringify(card)}; ${(fetched / 1e6).toFixed(1)} MB fetched and verified from ${JSON.stringify([...hosts.keys()])}; listening ${(listeningMs / 1000).toFixed(1)} s after the first press, first words heard at ${(heardMs / 1000).toFixed(1)} s: ${JSON.stringify(sent.text)}; requests to other addresses refused here: ${refused}`);
    assert.deepEqual(await page.evaluate(() => window.violations), [], "nothing the voice does breaks the home's policy");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
