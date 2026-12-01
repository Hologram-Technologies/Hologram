// The Agent panel in Chromium, Firefox and WebKit, under its own strict policy (its stylesheet and one script by
// nonce): the mode menu, @ context, / commands, send, tool cards, the change summary with Keep all / Undo all, Restore
// checkpoint, and a late answer to a stopped request never shown. A stand-in for the extension answers its messages.
// Screenshots go to SCREENSHOTS (a folder) when it is set.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";

const require = createRequire(import.meta.url);
const { panelHtml } = require("../ide-extension/media/panel-html.js");
const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../ide-extension/media/", import.meta.url));
const NONCE = "0123456789abcdef0123456789abcdef";
// The stand-in extension: answers like extension.js does, from canned results.
const SHIM = `
window.posted = [];
window.acquireVsCodeApi = () => ({
  getState: () => null, setState: () => {},
  postMessage: (m) => {
    window.posted.push(m);
    const reply = (x) => setTimeout(() => window.postMessage(x, "*"), 30);
    if (m.type === "ready") reply({ type: "history", chats: [{ note: "Telegram bot getAllQuotes command", at: Date.now() - 51 * 60000 }, { note: "Prove moves are legal", at: Date.now() - 55 * 60000 }] });
    if (m.type === "files") reply({ type: "files", files: ["app/src/Game.lex.tex", "app/prism.toml", "README.md"] });
    if (m.type === "send" && /stream/.test(m.text)) {
      const ev = (x, at) => setTimeout(() => { window.sentAt = performance.now(); window.postMessage({ type: "stream", stream: m.id, ...x }, "*"); }, at);
      ev({ kind: "tool", id: "c1", name: "prism.check", input: { dir: "app" } }, 20);
      ev({ kind: "calls", calls: [{ id: "c1", name: "prism.check", answer: "ok", result: { report: { ok: true, diagnostics: [] } } }] }, 60);
      ev({ kind: "text", text: "All three theorems " }, 100);
      ev({ kind: "text", text: "are proved." }, 120);
    }
    if (m.type === "send" && !/slow|stream/.test(m.text)) {
      reply({ type: "answer", id: m.id, checkpoint: 0, result: { answer: "The rule now refuses a move to a taken square, and **check** proves all 3 theorems.\\n\\n- moveLegalHolds: proved\\n- boardFullHolds: proved\\n\\n\`\`\`lex\\nrule: a move is legal exactly when the square is empty\\n\`\`\`", calls: [
        { name: "read_file", input: { path: "app/src/Game.lex.tex" }, answer: "ok", result: "..." },
        { name: "prism.check", input: { dir: "app" }, answer: "ok", result: { report: { ok: false, diagnostics: [{ code: "proof.rejected" }] } } },
        { name: "write_file", input: { path: "app/src/Game.lex.tex" }, answer: "ok", result: { written: "app/src/Game.lex.tex" } },
        { name: "prism.check", input: { dir: "app" }, answer: "ok", result: { report: { ok: true, diagnostics: [] } } },
        { name: "prism.share", input: {}, answer: "ask", result: null } ] } });
      reply({ type: "review", files: [{ path: "app/src/Game.lex.tex", added: 12, removed: 4, hunks: 2 }, { path: "app/features/suites/game.feature", added: 6, removed: 0, hunks: 1 }] });
    }
  },
});`;
const page = panelHtml({ nonce: NONCE, cspSource: "'self'", css: "./panel.css", js: "./panel.js" }).replace(`<script nonce="${NONCE}"`, `<script nonce="${NONCE}">${SHIM}</script>\n<script nonce="${NONCE}"`);
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/panel.html") { response.setHeader("content-type", "text/html"); return response.end(page); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${server.address().port}/panel.html`;
test.after(() => server.close());
const shots = process.env.SCREENSHOTS ?? null;

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: the Agent panel works as Cursor's does, under its strict policy`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const p = await browser.newPage({ viewport: { width: 440, height: 820 }, deviceScaleFactor: 2 });
      const errors = [];
      p.on("pageerror", (e) => errors.push(String(e)));
      p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      await p.goto(url);
      await p.waitForSelector(".past >> text=Telegram bot getAllQuotes command");
      assert.equal(await p.getAttribute("textarea", "placeholder"), "Plan, @ for context, / for commands");
      // The mode menu: Agent, Plan, Debug, Ask, the current one checked.
      await p.click(".pick.mode");
      assert.deepEqual(await p.$$eval(".menu .item span:not(.hint)", (n) => n.map((x) => x.textContent).filter(Boolean)), ["Agent", "Plan", "Debug", "Ask"]);
      await p.waitForTimeout(150);
      if (shots) await p.screenshot({ path: `${shots}/${name}-1-empty-modes.png` });
      await p.keyboard.press("Escape"); await p.click("textarea");
      await p.evaluate(() => document.querySelector(".menu")?.remove());
      // Shift+Tab cycles the mode.
      await p.keyboard.press("Shift+Tab");
      assert.match(await p.textContent(".pick.mode"), /Plan/);
      await p.keyboard.press("Shift+Tab"); await p.keyboard.press("Shift+Tab"); await p.keyboard.press("Shift+Tab");
      assert.match(await p.textContent(".pick.mode"), /Agent/);
      // @ opens files; Enter takes the first as a pill.
      await p.keyboard.type("Prove moves legal in @Ga");
      await p.waitForSelector(".menu .item >> text=app/src/Game.lex.tex");
      await p.keyboard.press("Enter");
      await p.waitForSelector(".chip >> text=Game.lex.tex");
      // / opens Prism's commands.
      await p.fill("textarea", ""); await p.keyboard.type("/ch");
      await p.waitForSelector(".menu .item >> text=/check");
      await p.keyboard.press("Enter");
      assert.match(await p.inputValue("textarea"), /prism\.check/);
      // Send: the user's message, then tool cards, the answer and the change summary.
      await p.keyboard.press("Enter");
      await p.waitForSelector(".changes >> text=Keep all");
      const tools = await p.$$eval(".tool .name", (n) => n.map((x) => x.textContent));
      assert.deepEqual(tools, ["Read app/src/Game.lex.tex", "Ran prism.check app", "Edited app/src/Game.lex.tex", "Ran prism.check app", "Ran prism.share"]);
      assert.match(await p.textContent(".tool.refused"), /waiting for you/);
      assert.match(await p.textContent(".changes-head"), /2 files\s*\+18\s*−4/);
      assert.equal(await p.textContent(".title"), "Run prism.check on the app and fix what it repo…", "the chat is named by its first message");
      await p.hover(".msg.user");
      assert.ok(await p.isVisible(".restore"));
      if (shots) await p.screenshot({ path: `${shots}/${name}-2-thread.png` });
      await p.click(".changes .btn.primary");
      assert.deepEqual(await p.evaluate(() => window.posted.filter((m) => ["keepAll", "send"].includes(m.type)).map((m) => [m.type, m.mode ?? null, m.context ?? null])), [["send", "agent", ["app/src/Game.lex.tex"]], ["keepAll", null, null]]);
      // A request stopped before its answer: the late answer is never shown.
      await p.fill("textarea", "a slow request"); await p.keyboard.press("Enter");
      await p.click(".send.stop");
      await p.evaluate(() => window.postMessage({ type: "answer", id: 2, result: { answer: "LATE" } }, "*"));
      await p.waitForTimeout(100);
      assert.ok(!(await p.textContent(".thread")).includes("LATE"));
      // Streaming: the tool card while it runs, then its result, then the text as it arrives, each drawn within a frame.
      await p.fill("textarea", "stream please"); await p.keyboard.press("Enter");
      await p.waitForSelector(".thread .name.shimmer >> text=Ran prism.check app");
      await p.waitForSelector(".thread .detail >> text=passed");
      await p.waitForFunction(() => document.querySelector(".thread").textContent.includes("All three theorems are proved."));
      const drawn = await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(performance.now() - window.sentAt))));
      console.log(`${name}: streamed text drawn ${drawn.toFixed(1)} ms after it arrived`);
      assert.ok(drawn < 50, `streamed text drawn ${drawn} ms after it arrived`);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
