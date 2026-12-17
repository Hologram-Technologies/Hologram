// An outside agent and the Linux machine, from the page that shows Linux (linux-agent.mjs, linux-bridge.mjs), in
// Chromium, Firefox and WebKit, under index.html's own policy, read from the file: the page dials the real bridge
// program on this machine, shows its fingerprint in full, and pairs only on the person's press. Paired to see, the
// agent lists the machine and sees its screen and cannot run; paired to run, a command runs only on the person's
// press of the page's own card, and not on their refusal. Then many calls in a row, timed. The machine here is a
// stand-in for the app's window.hologramMachine: it runs nothing.
import assert from "node:assert/strict";
import { execSync, spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
// The home page's policy as it is published; the test page is served under exactly it.
const POLICY = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(readFileSync(new URL("../index.html", import.meta.url), "utf8"))[1];
const PAGE = "<!doctype html><meta charset=\"utf-8\"><title>linux</title><link rel=\"stylesheet\" href=\"home.css\"><button id=\"linux-agent-btn\">Connect</button><div id=\"linux-entry\"></div><div id=\"linux-agent\" hidden></div>";
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/linux-test.html") { response.setHeader("content-type", "text/html"); response.setHeader("content-security-policy", POLICY); return response.end(PAGE); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

/** The page as home.mjs joins it, over a machine that records what it was asked and runs nothing. */
const open = (page, port) => page.evaluate(async (port) => {
  const { onDemandOf, openKernels } = await import("./kernel.mjs");
  const { linuxBridge } = await import("./linux-bridge.mjs");
  const { startLinuxAgent } = await import("./linux-agent.mjs");
  const bytes = async (p) => new Uint8Array(await (await fetch(p)).arrayBuffer());
  const pinned = await (await fetch("kernels/kernel.json")).json();
  const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
  const canvas = Object.assign(document.createElement("canvas"), { className: "linux-screen", width: 64, height: 40 });
  canvas.getContext("2d").fillRect(8, 8, 16, 16);
  document.getElementById("linux-entry").append(canvas);
  globalThis.ran = [];
  const machine = { list: async () => ({ machines: [{ id: "ubuntu" }] }), state: async () => "awake", run: async (body) => { globalThis.ran.push(body.command); return { stdout: `${body.command}\n`, stderr: "", code: 0 }; } };
  globalThis.agent = startLinuxAgent({ card: document.getElementById("linux-agent"), button: document.getElementById("linux-agent-btn"), port, open: () => linuxBridge({ kernels, machine, screen: () => document.querySelector("#linux-entry canvas.linux-screen") }) });
}, port);

for (const [i, name] of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",").entries()) {
  test(`${name}: an agent is paired with Linux from the page that shows it, and a command runs only on the person's press`, { timeout: 240_000 }, async () => {
    const port = 19900 + i * 3 + Math.floor(Math.random() * 400);
    const dir = await mkdtemp(join(tmpdir(), "hs-linux-bridge-"));
    const child = spawn(process.execPath, [fileURLToPath(new URL("../mcp-bridge/bridge.mjs", import.meta.url)), "--port", String(port), "--origin", origin, "--key", join(dir, "key.json")], { stdio: ["pipe", "pipe", "pipe"] });
    let err = "";
    child.stderr.on("data", (d) => { err += d; });
    const out = [];
    let pending = "";
    child.stdout.on("data", (d) => { pending += d; let k; while ((k = pending.indexOf("\n")) >= 0) { out.push(JSON.parse(pending.slice(0, k))); pending = pending.slice(k + 1); } });
    const send = (msg) => { child.stdin.write(`${JSON.stringify(msg)}\n`); };
    const answered = (id, within = 20_000) => new Promise((ok) => { const began = Date.now(); const t = setInterval(() => { const a = out.find((x) => x.id === id); if (a || Date.now() - began > within) { clearInterval(t); ok(a ?? null); } }, 2); });
    const call = (msg, within) => { send(msg); return answered(msg.id, within); };
    const tool = (id, toolName, args = {}) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name: toolName, arguments: args } });
    const browser = await playwright[name].launch();
    try {
      await new Promise((ok, no) => { const t = setTimeout(() => no(new Error(`bridge did not start: ${err}`)), 15000); const check = () => { if (err.includes("waiting for your holospace")) { clearTimeout(t); ok(); } }; child.stderr.on("data", check); check(); });
      const fp = /whole: ([0-9a-f]{64})/.exec(err)[1];
      const page = await browser.newPage();
      const violations = [];
      page.on("console", (m) => { if (/trusted|content security policy|refused to/i.test(m.text()) && !/unknown directive/i.test(m.text())) violations.push(m.text()); });
      await page.goto(`${origin}/linux-test.html`);
      await open(page, port);
      // Paired, the card folds to a mark in the corner: Disconnect is behind it.
      const end = async () => { if (!(await page.isVisible("#linux-agent-end"))) await page.click("#linux-agent-pill"); await page.click("#linux-agent-end"); };
      const says = (re) => page.waitForFunction((source) => new RegExp(source).test(document.getElementById("linux-agent").textContent), re.source, { timeout: 20_000 })
        .catch(async (error) => { throw new Error(`${error.message}; the card says: ${JSON.stringify(await page.textContent("#linux-agent"))}; the bridge said: ${err.slice(-300)}`); });
      assert.equal(await page.isVisible("#linux-agent"), false);

      // The fingerprint in full, and nothing listed until the person presses.
      await page.click("#linux-agent-btn");
      await page.waitForSelector("#linux-agent-fingerprint");
      assert.equal((await page.textContent("#linux-agent-fingerprint")).replace(/\s+/g, ""), fp);
      await call({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {} } });
      send({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
      assert.equal(await answered(2, 700), null, "no tool is listed before the person has answered");

      // To see: the machine and its screen, the machine's tools only, and no command.
      await page.click("#linux-agent-read");
      await says(/may see your Linux machine\./);
      // Folded: two words in the corner, the full sentence one click away, and nothing else of the card on screen.
      assert.equal(await page.textContent("#linux-agent-pill"), "Agent sees Linux");
      assert.equal(await page.isVisible(".linux-agent-more"), false);
      await page.click("#linux-agent-pill");
      assert.equal(await page.isVisible("#linux-agent-end"), true);
      assert.equal(await page.getAttribute("#linux-agent-pill", "aria-expanded"), "true");
      await page.click("#linux-agent-pill");
      assert.equal(await page.isVisible(".linux-agent-more"), false);
      assert.deepEqual((await answered(2)).result.tools.map((t) => t.name).sort(), ["machine_key", "machine_list", "machine_look", "machine_point", "machine_run", "machine_type", "machine_watch"]);
      assert.deepEqual(JSON.parse((await call(tool(3, "machine_list"))).result.content[0].text), [{ id: "ubuntu", state: "awake", kind: "desktop" }]);
      const look = JSON.parse((await call(tool(4, "machine_look"))).result.content[0].text);
      assert.deepEqual([look.width, look.height, look.png.startsWith("iVBOR"), /^blake3:[0-9a-f]{64}$/.test(look.kappa)], [64, 40, true, true]);
      assert.equal((await call(tool(5, "machine_run", { command: "id" }))).result.isError, true, "paired to see, it does not run");
      assert.equal((await call(tool(6, "read_file", { path: "a" }))).result.isError, true, "no tool but the machine's");
      assert.deepEqual(await page.evaluate(() => globalThis.ran), []);

      // To run: each command is the person's press on the page's own card; a refusal runs nothing.
      await end();
      await page.click("#linux-agent-btn");
      await page.waitForSelector("#linux-agent-fingerprint");
      await page.click("#linux-agent-run");
      await says(/each time you say yes/);
      // Every command asks, the first included (linux-bridge.mjs): press when the card is up.
      const press = async (id, button) => { for (;;) { if (out.some((x) => x.id === id)) return; if (await page.isVisible("#linux-agent-call")) { await page.click(button).catch(() => {}); } await new Promise((r) => setTimeout(r, 5)); } };
      const run = async (id, command, button = "#linux-agent-yes") => { send(tool(id, "machine_run", { command })); await Promise.race([press(id, button), answered(id)]); return answered(id); };
      assert.equal((await run(10, "uname -a")).result.isError, false);
      send(tool(11, "machine_run", { command: "rm -rf nothing" }));
      await page.waitForSelector("#linux-agent-call");
      assert.equal(await page.textContent("#linux-agent-call"), "rm -rf nothing", "the card shows the command itself");
      await page.click("#linux-agent-no");
      assert.equal((await answered(11)).result.isError, true);
      // A long line is shown to its last character, every line of it.
      const long = `echo ${"a".repeat(3000)}\u202e\nrm -rf last`;
      send(tool(12, "machine_run", { command: long }));
      await page.waitForFunction((want) => document.getElementById("linux-agent-call")?.textContent === want, long.replace("\u202e", "\\u{202e}"));
      const no = await page.locator("#linux-agent-no").boundingBox();
      assert.ok(no.y >= 0 && no.y + no.height <= page.viewportSize().height, "the buttons stay on the screen");
      await page.click("#linux-agent-no");
      assert.equal((await answered(12)).result.isError, true);
      assert.deepEqual(await page.evaluate(() => globalThis.ran), ["uname -a"]);

      // Many in a row: reads with no press, then commands each on a press. How long each took is printed.
      const READS = 200, RUNS = 25;
      let began = performance.now();
      const lists = await Promise.all(Array.from({ length: READS }, (_, k) => call(tool(1000 + k, "machine_list"))));
      const readMs = performance.now() - began;
      assert.ok(lists.every((a) => a?.result?.isError === false), "every read answered");
      began = performance.now();
      for (let k = 0; k < RUNS; k += 1) assert.equal((await run(2000 + k, `echo ${k}`)).result.isError, false);
      const runMs = performance.now() - began;
      assert.deepEqual(await page.evaluate(() => globalThis.ran.slice(1)), Array.from({ length: RUNS }, (_, k) => `echo ${k}`), "each ran once, in order");
      console.log(`# ${name}: ${READS} reads at once ${readMs.toFixed(0)} ms (${(readMs / READS).toFixed(2)} ms each); ${RUNS} commands, each pressed, ${runMs.toFixed(0)} ms (${(runMs / RUNS).toFixed(1)} ms each)`);

      // Without asking: the person's own choice at pairing. A command runs with no card, the card says what ran, and
      // ending the pairing ends the choice: the next pairing asks again.
      await end();
      await page.click("#linux-agent-btn");
      await page.waitForSelector("#linux-agent-fingerprint");
      await page.click("#linux-agent-free");
      await says(/without asking you/);
      await page.evaluate(() => { globalThis.ran.length = 0; });
      assert.equal((await call(tool(3000, "machine_run", { command: "echo free" }))).result.isError, false);
      assert.equal(await page.isVisible("#linux-agent-call"), false, "no card was put up");
      await page.waitForFunction(() => document.getElementById("linux-agent-pill")?.textContent === "Agent has full access1", null, { timeout: 20_000 });
      assert.match(await page.getAttribute("#linux-agent-pill", "title"), /It has run 1; the last: echo free/, "the mark counts what ran, and says it in full");
      await page.click("#linux-agent-pill");
      assert.equal(await page.textContent(".linux-agent-more code"), "echo free", "unfolded, it shows what ran last");
      assert.deepEqual(await page.evaluate(() => globalThis.ran), ["echo free"]);
      assert.equal((await call(tool(3001, "read_file", { path: "a" }))).result.isError, true, "still no tool but the machine's");
      await end();
      await page.click("#linux-agent-btn");
      await page.waitForSelector("#linux-agent-fingerprint");
      await page.click("#linux-agent-run");
      await says(/each time you say yes/);
      send(tool(3002, "machine_run", { command: "echo asked" }));
      await page.waitForSelector("#linux-agent-call");
      await page.click("#linux-agent-no");
      assert.equal((await answered(3002)).result.isError, true);
      assert.deepEqual(await page.evaluate(() => globalThis.ran), ["echo free"]);
      assert.deepEqual(violations, [], "nothing the page's policy refuses was asked for");
    } finally { await browser.close(); child.kill(); await rm(dir, { recursive: true, force: true }).catch(() => {}); }
  });
}
