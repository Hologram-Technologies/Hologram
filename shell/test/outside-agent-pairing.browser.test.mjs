// An outside agent is paired from the real page with the editor open, in Chromium, Firefox and WebKit. space.html runs
// as it is; in place of the published IDE a stand-in page of another origin is framed, which says hello, takes the
// channel and asks for the AI settings as the editor's "AI Settings" item does (ide-extension/extension.js,
// holospace.settings). The bridge is the real program, as a process. Every press is a real click, so a control that is
// covered by the editor or the app is a failure here: before the editor asks, "AI" cannot be pressed; after, the
// person names the port, sees the bridge's fingerprint whole, presses "read only", and the agent's call is answered.
//
// Run `npm run precache` first.
import assert from "node:assert/strict";
import { execSync, spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { labelOf } from "../holospace.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".css": "text/css" };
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
const origin = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

// The stand-in for the IDE, served from another origin (localhost, not 127.0.0.1), so the frame is walled.
const STAND_IN = `<!doctype html><meta charset="utf-8"><title>stand-in</title><script>
let port = null, n = 0; const waiting = new Map();
addEventListener("message", (e) => {
  if (e.data?.holospaceIde !== "connect") return;
  port = e.ports[0];
  port.onmessage = ({ data }) => { const w = waiting.get(data.id); if (w) { waiting.delete(data.id); w(data); } };
  window.connected = true;
});
window.call = (call, ...args) => new Promise((done) => { const id = ++n; waiting.set(id, done); port.postMessage({ id, call, args }); });
parent.postMessage({ holospaceIde: "hello", protocol: "holospace-ide/1", shows: [] }, "*");
</script>`;
const ide = createServer((request, response) => { response.setHeader("content-type", "text/html"); response.end(STAND_IN); });
await new Promise((done) => ide.listen(0, "127.0.0.1", done));
const ideSource = `http://localhost:${ide.address().port}/`;
test.after(() => ide.close());

for (const [i, name] of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",").entries()) {
  test(`${name}: with the editor open, the person reaches Outside agents and pairs a real bridge`, { timeout: 300_000 }, async () => {
    const port = 19700 + i * 3 + Math.floor(Math.random() * 200);
    const dir = await mkdtemp(join(tmpdir(), "hs-pairing-"));
    const child = spawn(process.execPath, [fileURLToPath(new URL("../mcp-bridge/bridge.mjs", import.meta.url)), "--port", String(port), "--origin", origin, "--key", join(dir, "key.json")], { stdio: ["pipe", "pipe", "pipe"] });
    let err = "";
    child.stderr.on("data", (d) => { err += d; });
    const out = [];
    let pending = "";
    child.stdout.on("data", (d) => { pending += d; let k; while ((k = pending.indexOf("\n")) >= 0) { out.push(JSON.parse(pending.slice(0, k))); pending = pending.slice(k + 1); } });
    const answered = (id, within = 30_000) => new Promise((ok) => { const began = Date.now(); const t = setInterval(() => { const a = out.find((x) => x.id === id); if (a || Date.now() - began > within) { clearInterval(t); ok(a ?? null); } }, 10); });
    const call = (msg, within) => { child.stdin.write(`${JSON.stringify(msg)}\n`); return answered(msg.id, within); };
    const browser = await playwright[name].launch();
    try {
      await new Promise((ok, no) => { const t = setTimeout(() => no(new Error(`bridge did not start: ${err}`)), 15000); const check = () => { if (err.includes("waiting for your holospace")) { clearTimeout(t); ok(); } }; child.stderr.on("data", check); check(); });
      const fp = /key ([0-9a-f]{64})/.exec(err)[1];
      const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
      const label = `blake3:${"0".repeat(63)}1`; // names the stand-in's folder only; the stand-in is no IDE and nothing is admitted by it
      await page.goto(`${origin}/space.html#app=${app}&holo=${encodeURIComponent(`${origin}/fixtures/template.proof.holo`)}&ide=${label}&source=${encodeURIComponent(ideSource)}`);
      await page.waitForFunction(() => typeof window.holospace?.edit === "function", null, { timeout: 120_000 });
      const opened = await page.evaluate(() => window.holospace.edit());
      assert.equal(opened?.walled, true, JSON.stringify(opened));
      const frame = await (async () => { for (let k = 0; k < 100; k++) { const f = page.frames().find((x) => x.url().startsWith(ideSource)); if (f && await f.evaluate(() => window.connected === true).catch(() => false)) return f; await page.waitForTimeout(100); } throw new Error("the stand-in was not connected"); })();
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains("ide-open")), true, "the editor is open");

      // The fault this test holds off: the page's own "AI" lies under the editor, so a person cannot press it.
      await assert.rejects(page.click("#agent > summary", { timeout: 1500 }), "under the editor, AI cannot be pressed");

      // The editor asks, as its AI Settings item does: the section is drawn over the editor and can be pressed.
      assert.deepEqual(await frame.evaluate(() => window.call("ai.settings", {})), { id: 1, ok: true, value: true });
      await page.waitForSelector("#agent-bridge-port", { timeout: 60_000 });
      await page.fill("#agent-bridge-port", String(port));
      await page.click("#agent-bridge-connect");
      await page.waitForSelector("#agent-bridge-fingerprint", { timeout: 20_000 });
      assert.equal((await page.textContent("#agent-bridge-fingerprint")).replace(/\s+/g, ""), fp, "the fingerprint the bridge printed, whole");
      await call({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {} } });
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} })}\n`);
      assert.equal(await answered(2, 700), null, "no tool is listed before the person has answered");
      await page.click("#agent-bridge-read");
      await page.waitForFunction(() => /Paired with .*read only/.test(document.getElementById("agent-bridge-status").textContent), null, { timeout: 20_000 });
      assert.ok((await answered(2)).result.tools.some((t) => t.name === "read_file"), "the agent's call is answered once the person has paired it");

      // Closing the section puts it back in the page, and the editor is whole again.
      await page.click("#agent > summary");
      await page.waitForFunction(() => !document.documentElement.classList.contains("settings-over"), null, { timeout: 5000 }); // the toggle event comes a task later
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains("ide-open")), true);
    } finally {
      await browser.close();
      child.kill();
      await rm(dir, { recursive: true, force: true });
    }
  });
}
