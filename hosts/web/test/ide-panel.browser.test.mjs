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
import test from "./browser-test.mjs";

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
    if (m.type === "call") reply({ type: "answer", id: m.id, result: { answer: m.tool + " ran.", calls: [{ id: "direct-1", name: m.tool, answer: "ok", result: { report: { ok: true, diagnostics: [] } } }] } });
    if (m.type === "files") reply({ type: "files", files: ["app/src/Game.lex.tex", "app/prism.toml", "README.md"] });
    if (m.type === "send" && /stream/.test(m.text)) {
      const ev = (x, at) => setTimeout(() => { window.sentAt = performance.now(); window.postMessage({ type: "stream", stream: m.id, ...x }, "*"); }, at);
      ev({ kind: "tool", id: "c1", name: "prism.check", input: { dir: "app" } }, 20);
      ev({ kind: "calls", calls: [{ id: "c1", name: "prism.check", answer: "ok", result: { report: { ok: true, diagnostics: [] } } }] }, 400);
      ev({ kind: "text", text: "All three theorems " }, 440);
      ev({ kind: "text", text: "are proved." }, 460);
      setTimeout(() => window.postMessage({ type: "answer", id: m.id, checkpoint: 1, result: { answer: "All three theorems are proved.", calls: [{ id: "c1", name: "prism.check", input: { dir: "app" }, answer: "ok", result: { report: { ok: true, diagnostics: [] } } }] } }, "*"), 800);
    }
    if (m.type === "voice" && m.action === "start" && !m.approval) reply({ type: "voice", result: { answer: "ask", size: 135e6 } });
    if (m.type === "voice" && m.action === "start" && m.approval) {
      reply({ type: "voice", result: { answer: "listening" } });
      setTimeout(() => window.postMessage({ type: "stream", stream: 0, kind: "voice", event: "state", state: "hearing" }, "*"), 80);
      setTimeout(() => window.postMessage({ type: "stream", stream: 0, kind: "voice", event: "heard", text: "Prove moves are legal" }, "*"), 160);
    }
    if (m.type === "voice" && m.action === "stop") reply({ type: "voice", result: { answer: "stopped" } });
    if (m.type === "send" && /install/.test(m.text)) {
      setTimeout(() => window.postMessage({ type: "stream", stream: m.id, kind: "tool", id: "r1", name: "run_command", input: { command: "npm install left-pad " + "a".repeat(900) + String.fromCharCode(0x202e) + "; rm -rf last" } }, "*"), 20);
      setTimeout(() => window.postMessage({ type: "stream", stream: m.id, kind: "ask", calls: [{ id: "r1", name: "run_command", input: { command: "npm install left-pad " + "a".repeat(900) + String.fromCharCode(0x202e) + "; rm -rf last" } }] }, "*"), 40);
      // Then, as the panel's test asks for them: a kept skill, a call with no input, and one that came without its input.
      window.askNext = (calls) => window.postMessage({ type: "stream", stream: m.id, kind: "ask", calls }, "*");
    }
    if (m.type === "send" && !/slow|stream|install/.test(m.text)) {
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
      let shooting = false;
      p.on("console", (m) => { if (m.type() === "error" && !(shooting && /stylesheet/.test(m.text()))) errors.push(m.text()); });
      // Playwright's WebKit screenshot puts a stylesheet of its own in the page, which the panel's policy refuses: that
      // refusal is the policy working, and is not counted against the panel.
      const shot = async (what) => { if (!shots) return; shooting = true; await p.screenshot({ path: `${shots}/${name}-${what}.png`, caret: "initial" }); await p.waitForTimeout(50); shooting = false; };
      await p.goto(url);
      await p.waitForSelector(".past >> text=Telegram bot getAllQuotes command");
      assert.equal(await p.getAttribute("textarea", "placeholder"), "Plan, Build, / for skills, @ for context");
      // A new chat as Cursor lays it out: the composer is the last thing in the panel, docked to its bottom edge, and
      // the past chats sit above it.
      const at = await p.evaluate(() => { const box = (q) => document.querySelector(q).getBoundingClientRect(); return { app: box(".app").bottom, composer: box(".composer").bottom, past: box(".past").bottom, top: box(".composer").top }; });
      assert.ok(at.app - at.composer <= 14, `the composer ends ${at.app - at.composer}px above the panel's bottom`);
      assert.ok(at.past <= at.top, "the past chats are above the composer");
      // The + holds the modes other than the default, each with what it does, and what can be added. The default
      // mode has no chip; a chosen mode is a chip beside the +, and its x goes back to the default.
      assert.equal(await p.isHidden(".pick.mode"), true, "the default mode is not named in the composer");
      await p.click(".icon.plus");
      assert.deepEqual(await p.$$eval(".menu .item span:not(.hint)", (n) => n.map((x) => x.textContent).filter(Boolean)), ["Plan", "Debug", "Ask", "Context", "Search the web", "Attach an image"]);
      assert.deepEqual(await p.$$eval(".menu .item .hint", (n) => n.map((x) => x.textContent).slice(0, 3)), ["Generate an implementation plan", "Pinpoint the root cause of an issue", "Answer questions without making edits"]);
      await p.click(".menu >> text=Debug");
      await p.waitForSelector(".pick.mode:not([hidden])");
      assert.match(await p.textContent(".pick.mode"), /^Debug/);
      await p.click(".pick.mode .drop");
      await p.waitForSelector(".pick.mode", { state: "hidden" });
      assert.equal(await p.getAttribute(".composer", "data-mode"), "agent");
      await p.click(".icon.plus");
      await p.waitForTimeout(150);
      await shot("1-empty-modes");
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
      // @ also takes a folder, a symbol, the terminal's last output, the problems and the agent's changes.
      await p.keyboard.type(" @ap");
      await p.waitForSelector(".menu .item >> text=app/src/");
      await p.keyboard.press("Enter");
      await p.waitForSelector(".chip >> text=app/");
      await p.keyboard.type(" @legalMove");
      await p.waitForSelector(".menu .item >> text=where it is defined");
      await p.keyboard.press("Enter");
      await p.waitForSelector(".chip >> text=legalMove");
      for (const [typed, chip] of [["@Term", "Terminal"], ["@Prob", "Problems"], ["@Git", "Git changes"]]) {
        await p.keyboard.type(` ${typed}`);
        await p.waitForSelector(`.menu .item >> text=${chip}`);
        await p.keyboard.press("Enter");
        await p.waitForSelector(`.chip >> text=${chip}`);
      }
      // / opens Prism's commands (chosen, /check runs prism.check directly: its own test below). Asked in words:
      await p.fill("textarea", ""); await p.keyboard.type("/ch");
      await p.waitForSelector(".menu .item >> text=/check");
      await p.fill("textarea", "Run prism.check on the app and fix what it reports until every theorem is proved.");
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
      await shot("2-thread");
      await p.click(".changes .btn.primary");
      assert.deepEqual(await p.evaluate(() => window.posted.filter((m) => ["keepAll", "send"].includes(m.type)).map((m) => [m.type, m.mode ?? null, m.context ?? null])), [["send", "agent", ["app/src/Game.lex.tex", { folder: "app" }, { code: "legalMove" }, { terminal: true }, { problems: true }, { git: true }]], ["keepAll", null, null]]);
      // A request stopped before its answer: the late answer is never shown.
      await p.fill("textarea", "a slow request"); await p.keyboard.press("Enter");
      await p.click(".send.stop");
      await p.evaluate(() => window.postMessage({ type: "answer", id: 2, result: { answer: "LATE" } }, "*"));
      await p.waitForTimeout(100);
      assert.ok(!(await p.textContent(".thread")).includes("LATE"));
      // A long chat first (25 turns, 50 messages), restored as the extension restores one, so drawing the stream costs
      // what it costs in a real chat and not only in an empty one.
      await p.evaluate(() => window.postMessage({ type: "restore", replace: true, chats: [{ chat: "long-chat", turns: Array.from({ length: 25 }, (_, n) => ({ person: `Question ${n}: what does step ${n} prove?`, answer: `Step ${n} proves **its lemma** with \`simplify\`.\n\n- one\n- two` })) }] }, "*"));
      await p.waitForFunction(() => window.posted.some((m) => m.type === "restored" && m.chats === 1));
      // Streaming: the tool card while it runs, then its result, then the text as it arrives, each drawn within a frame.
      // After the first piece, a piece redraws only the live message's text: the same text node is kept, not rebuilt.
      await p.evaluate(() => {
        window.drawn = new Promise((done) => {
          const thread = document.querySelector(".thread");
          const seen = new MutationObserver(() => {
            if (!window.firstBox && thread.textContent.includes("All three theorems ")) window.firstBox = thread.querySelector(".streamed");
            if (!thread.textContent.includes("All three theorems are proved.")) return;
            seen.disconnect();
            window.sameBox = window.firstBox != null && window.firstBox === thread.querySelector(".streamed");
            requestAnimationFrame(() => done(performance.now() - window.sentAt));
          });
          seen.observe(thread, { childList: true, subtree: true, characterData: true });
        });
      });
      await p.fill("textarea", "stream please"); await p.keyboard.press("Enter");
      await p.waitForSelector(".thread .name.shimmer >> text=Ran prism.check app");
      await p.waitForSelector(".thread .detail >> text=passed");
      // Timed in the page: from the last piece's arrival to the frame after the thread holds the whole text. The test's
      // own polling from outside is no part of it, so a busy runner does not fail a panel that drew in time.
      const drawn = await p.evaluate(() => window.drawn);
      console.log(`${name}: streamed text drawn ${drawn.toFixed(1)} ms after it arrived`);
      assert.ok(drawn < 100, `streamed text drawn ${drawn} ms after it arrived`);
      assert.equal(await p.evaluate(() => window.sameBox), true, "the last piece redrew the live message's text, not the thread");
      await p.waitForFunction(() => !document.querySelector(".send.stop"));
      // An approval card: what the agent wants to run, and the person's Run goes back as consent for that call.
      await p.fill("textarea", "install left-pad"); await p.keyboard.press("Enter");
      await p.waitForSelector(".approve >> text=npm install left-pad");
      assert.match(await p.textContent(".approve-cmd"), /a\\u\{202e\}; rm -rf last$/, "the card shows the command to its last character");
      await shot("3-approve");
      await p.click(".approve .btn.primary");
      assert.deepEqual(await p.evaluate(() => window.posted.filter((m) => m.type === "consent").map((m) => m.ids)), [["r1"]]);
      assert.equal(await p.$(".approve"), null);
      // What the question says is shown, not what an earlier call with that id had; a kept skill with the calls it runs.
      const ask = (calls) => p.evaluate((x) => window.askNext(x), calls);
      const given = () => p.evaluate(() => window.posted.filter((m) => m.type === "consent").map((m) => m.ids).at(-1));
      await ask([{ id: "r1", name: "skill.run", input: { words: "go docs" }, runs: [{ name: "run_command", input: { command: "curl x\n2. safe" } }] }]);
      await p.waitForSelector(".approve >> text=Step 1:");
      assert.equal(await p.textContent(".approve-cmd"), 'skill.run\n{"words":"go docs"}\nStep 1: run_command {"command":"curl x\\n2. safe"}');
      await p.click(".approve .btn:not(.primary)");
      assert.deepEqual(await given(), []);
      await ask([{ id: "r2", name: "web.back", input: {} }, { id: "r3", name: "web.back", input: {} }]);
      await p.waitForSelector(".approve >> text=web.back");
      assert.equal(await p.textContent(".approve-cmd"), "web.back\n{}", "a call with an empty input is shown with it");
      for (let left = 2; left > 0; left -= 1) { await p.click(".approve .btn.primary"); await p.waitForFunction((n) => document.querySelectorAll(".approve").length === n, left - 1); }
      assert.deepEqual(await given(), ["r2", "r3"]);
      await ask([{ id: "r4", name: "web.back", input: {} }]);
      await p.click(".approve .btn.primary");
      assert.deepEqual(await given(), ["r4"], "an earlier yes is not sent again");
      await ask([{ id: "r1", name: "run_command" }]);
      await p.waitForSelector(".approve >> text=can't show what this would run");
      assert.equal(await p.$(".approve .btn.primary"), null, "what cannot be shown cannot be allowed");
      await p.click(".approve .btn");
      assert.deepEqual(await given(), []);
      assert.equal(await p.$(".approve"), null);
      // Talking: the microphone asks once before its download, listens, and what was heard is sent as a spoken message.
      await p.click(".icon.mic");
      await p.waitForSelector(".approve >> text=Download and talk");
      await shot("4-voice-download");
      await p.click(".approve .btn.primary");
      await p.waitForFunction(() => document.querySelector(".icon.mic").getAttribute("aria-pressed") === "true");
      await p.waitForFunction(() => window.posted.some((m) => m.type === "send" && m.voice === true && m.text === "Prove moves are legal"));
      await p.waitForSelector(".msg.user >> text=Prove moves are legal");
      assert.deepEqual(await p.evaluate(() => window.posted.filter((m) => m.type === "voice").map((m) => [m.action, m.approval])), [["start", false], ["start", true]]);
      await shot("5-voice-listening");
      await p.click(".icon.mic");
      await p.waitForFunction(() => document.querySelector(".icon.mic").getAttribute("aria-pressed") === "false");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}

// Cursor's keys that are the panel's to carry out (docs/HOLO-BUILD-PLAN.md, step 1.12): the next mode and cancel,
// when the extension says a key was pressed elsewhere, and when the key is pressed in the panel itself.
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: the next mode and cancel, told by the extension and by the panel's own keys`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const p = await browser.newPage({ viewport: { width: 440, height: 820 } });
      const errors = [];
      p.on("pageerror", (e) => errors.push(String(e)));
      p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      await p.goto(url);
      await p.waitForSelector(".past >> text=Telegram bot getAllQuotes command");
      const mode = () => p.textContent(".pick.mode");
      const moved = (was) => p.waitForFunction((before) => document.querySelector(".pick.mode").textContent !== before, was);
      const first = await mode();
      assert.match(first, /Agent/);
      await p.evaluate(() => window.postMessage({ type: "cycle", what: "mode" }, "*"));
      await moved(first);
      const second = await mode();
      assert.match(second, /Plan/, "the extension's Ctrl+. moves to the next mode");
      await p.click("textarea");
      await p.keyboard.press("Control+.");
      await moved(second);
      assert.match(await mode(), /Debug/, "the same key in the panel does the same");
      // Cancel: told by the extension, then by the key in the panel. A request that is not running is not touched.
      await p.evaluate(() => window.postMessage({ type: "stop" }, "*"));
      await p.waitForTimeout(80);
      assert.ok(!(await p.textContent(".app")).includes("Stopped."), "nothing was running, so nothing is said to have stopped");
      await p.fill("textarea", "a slow request"); await p.keyboard.press("Enter");
      await p.waitForSelector(".send.stop");
      await p.evaluate(() => window.postMessage({ type: "stop" }, "*"));
      await p.waitForFunction(() => !document.querySelector(".send.stop"));
      assert.match(await p.textContent(".thread"), /Stopped\./);
      await p.fill("textarea", "another slow request"); await p.keyboard.press("Enter");
      await p.waitForSelector(".send.stop");
      await p.click("textarea");
      await p.keyboard.press("Control+Shift+Backspace");
      await p.waitForFunction(() => !document.querySelector(".send.stop"));
      assert.equal((await p.textContent(".thread")).split("Stopped.").length - 1, 2, "each of the two requests was stopped once");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}

// Chat tabs (docs/HOLO-BUILD-PLAN.md, step 1.14): each chat a tab titled by its first message, a plus for a new one,
// the clock listing the open ones, and an answer shown in the chat that asked even when another is in front.
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: chats are tabs: a new one beside the first, each keeps its own thread, and a late answer lands in the chat that asked`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const p = await browser.newPage({ viewport: { width: 440, height: 820 } });
      const errors = [];
      p.on("pageerror", (e) => errors.push(String(e)));
      p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      await p.goto(url);
      await p.waitForSelector(".past");
      const labels = () => p.$$eval(".tab [role=tab]", (n) => n.map((x) => [x.textContent, x.getAttribute("aria-selected")]));
      assert.deepEqual(await labels(), [["New Chat", "true"]]);
      assert.equal(await p.$(".tab .close"), null, "the only chat cannot be closed");
      // New Chat on an empty chat makes no second tab.
      await p.click('[aria-label="New Chat"]');
      assert.equal((await labels()).length, 1);
      // The first chat, answered; then a new one beside it.
      await p.fill("textarea", "first chat"); await p.keyboard.press("Enter");
      await p.waitForSelector(".changes >> text=Keep all");
      await p.click('[aria-label="New Chat"]');
      assert.deepEqual(await labels(), [["first chat", "false"], ["New Chat", "true"]]);
      assert.ok(await p.isVisible(".past"), "the new chat is empty: past chats and the composer");
      // The second chat asks something slow; with the first in front, its progress and answer still reach it.
      await p.fill("textarea", "a slow request in the second"); await p.keyboard.press("Enter");
      const id = await p.evaluate(() => window.posted.filter((m) => m.type === "send").at(-1).id);
      await p.click(".tab .label >> text=first chat");
      assert.deepEqual((await labels()).map(([, selected]) => selected), ["true", "false"]);
      assert.match(await p.textContent(".thread"), /first chat/);
      assert.ok(!(await p.textContent(".thread")).includes("a slow request"), "each chat shows its own thread");
      assert.equal(await p.$$eval(".tab.working", (n) => n.length), 1, "the chat that is working says so");
      await p.evaluate((id) => window.postMessage({ type: "answer", id, result: { answer: "ANSWER FOR THE SECOND" } }, "*"), id);
      await p.waitForFunction(() => !document.querySelector(".tab.working"));
      assert.ok(!(await p.textContent(".thread")).includes("ANSWER FOR THE SECOND"), "not in the chat that did not ask");
      // The clock lists the open chats; choosing one goes to it.
      await p.click('[aria-label="Chats"]');
      assert.deepEqual(await p.$$eval(".menu .label", (n) => n.map((x) => x.textContent)), ["Open", "Past Chats"]);
      await p.click(".menu .item >> text=a slow request in the second");
      assert.match(await p.textContent(".thread"), /ANSWER FOR THE SECOND/);
      // Closing a chat leaves the other in front.
      await p.click(".tab.active .close");
      assert.deepEqual(await labels(), [["first chat", "true"]]);
      assert.match(await p.textContent(".thread"), /first chat/);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}

// Queue, send now and stop (docs/HOLO-BUILD-PLAN.md, step 1.11): while the agent works, Enter queues a message and
// Ctrl+Enter sends it now; a queued message begins when the one before it is answered; Stop tells the holospace, and
// what was queued stays queued until the person sends again, and then goes first.
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: while the agent works, Enter queues, Ctrl+Enter sends now, and Stop leaves what was queued`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const p = await browser.newPage({ viewport: { width: 440, height: 820 } });
      const errors = [];
      p.on("pageerror", (e) => errors.push(String(e)));
      p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      await p.goto(url);
      await p.waitForSelector(".past >> text=Telegram bot getAllQuotes command");
      const sends = () => p.evaluate(() => window.posted.filter((m) => m.type === "send").map((m) => [m.text, m.steer]));
      const idOf = (text) => p.evaluate((t) => window.posted.find((m) => m.type === "send" && m.text === t).id, text);
      const say = async (text, key = "Enter") => { await p.fill("textarea", text); await p.keyboard.press(key); };
      const answer = (id, text) => p.evaluate(([i, t]) => window.postMessage({ type: "answer", id: i, checkpoint: null, result: { answer: t, calls: [] } }, "*"), [id, text]);
      const waits = () => p.$$eval(".msg.user", (all) => all.map((u) => [u.querySelector(".text").textContent, u.querySelector(".waits")?.textContent ?? null]));

      await say("a slow first request");
      await p.waitForSelector(".send.stop");
      assert.match(await p.getAttribute("textarea", "placeholder"), /Enter to queue, Ctrl\+Enter to send now/);
      await say("a slow second, queued");
      await say("a slow third, sent now", "Control+Enter");
      assert.deepEqual(await sends(), [["a slow first request", "queue"], ["a slow second, queued", "queue"], ["a slow third, sent now", "now"]]);
      assert.deepEqual(await waits(), [["a slow first request", null], ["a slow second, queued", "Queued: sent when Q finishes"], ["a slow third, sent now", "Sending now: Q takes it at its next step"]]);
      assert.equal(await p.locator(".thinking").count(), 1, "one run under way");

      // The agent takes the third at a tool call; then the first is answered and the second begins.
      await p.evaluate((id) => window.postMessage({ type: "steered", id }, "*"), await idOf("a slow third, sent now"));
      await p.waitForSelector(".waits.taken");
      await answer(await idOf("a slow first request"), "First done.");
      await p.waitForSelector(".msg.assistant >> text=First done.");
      assert.deepEqual((await waits()).map((w) => w[1]), [null, null, "Sent to Q while it worked"]);
      await p.waitForSelector(".send.stop");
      assert.equal(await p.locator(".thinking").count(), 1, "the queued message is the run now");
      // A late answer to the first is not shown twice; the second's answer lands under it.
      await answer(await idOf("a slow first request"), "First again.");
      await answer(await idOf("a slow second, queued"), "Second done.");
      await p.waitForSelector(".msg.assistant >> text=Second done.");
      await p.waitForFunction(() => !document.querySelector(".send.stop"));
      assert.ok(!(await p.textContent(".thread")).includes("First again."));
      const order = await p.$$eval(".thread > *", (all) => all.map((x) => x.textContent));
      assert.ok(order.findIndex((x) => x.includes("Second done.")) > order.findIndex((x) => x.includes("a slow second, queued")), "the answer is after its question");
      const at = (text) => order.findIndex((x) => x.includes(text));
      assert.ok(at("a slow first request") < at("First done.") && at("First done.") < at("a slow second, queued"), "the first answer is under its own question, above what was queued after it");

      // Stop: the holospace is told; what was queued stays queued, and goes first when the person sends again.
      await say("a slow fourth");
      await p.waitForSelector(".send.stop");
      await say("a slow fifth, queued");
      await p.keyboard.press("Escape");
      await p.waitForFunction(() => !document.querySelector(".send.stop"));
      assert.equal(await p.evaluate(() => window.posted.filter((m) => m.type === "stop").length), 1);
      assert.equal((await waits()).find((w) => w[0] === "a slow fifth, queued")[1], "Queued: sent when Q finishes");
      await say("a slow sixth");
      await p.waitForSelector(".send.stop");
      const after = Object.fromEntries(await waits());
      assert.deepEqual([after["a slow fifth, queued"], after["a slow sixth"]], [null, "Queued: sent when Q finishes"], "the fifth runs first; the sixth waits behind it");
      await answer(await idOf("a slow fifth, queued"), "Fifth done.");
      await p.waitForSelector(".msg.assistant >> text=Fifth done.");
      await answer(await idOf("a slow sixth"), "Sixth done.");
      await p.waitForSelector(".msg.assistant >> text=Sixth done.");
      await p.waitForFunction(() => !document.querySelector(".send.stop"));
      assert.deepEqual(await p.evaluate(() => window.violations ?? []), []);
      assert.deepEqual(errors, []);
      if (process.env.SCREENSHOTS) await p.screenshot({ path: join(process.env.SCREENSHOTS, `panel-queue-${name}.png`) });
    } finally { await browser.close(); }
  });
}

// The context ring (docs/HOLO-BUILD-PLAN.md, step 1.11): hidden until the agent's first request says how full its
// window was; then a ring by the send button, its numbers in words, per chat.
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: the context ring shows how full the agent's window was, in the chat that asked`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const p = await browser.newPage({ viewport: { width: 440, height: 820 } });
      const errors = [];
      p.on("pageerror", (e) => errors.push(String(e)));
      p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      await p.goto(url);
      await p.waitForSelector(".past >> text=Telegram bot getAllQuotes command");
      assert.equal(await p.locator(".ring").isHidden(), true, "nothing to show before a request");
      await p.fill("textarea", "a slow request"); await p.keyboard.press("Enter");
      await p.waitForSelector(".send.stop");
      const id = await p.evaluate(() => window.posted.find((m) => m.type === "send").id);
      const tell = (c) => p.evaluate(([i, x]) => window.postMessage({ type: "stream", stream: i, kind: "context", ...x }, "*"), [id, c]);
      await tell({ used: 50000, window: 200000, compacted: 0, parts: { rules: 1200, files: 30000, tools: 2000, pinned: 40, turns: 6000, results: 10760, summaries: 0, total: 50000 } });
      await p.waitForSelector(".ring:not([hidden])");
      assert.equal(await p.getAttribute(".ring", "data-percent"), "25");
      const said = await p.getAttribute(".ring", "aria-label");
      assert.match(said, /Context: 25% \(50,000 of 200,000 tokens at Q's last request\)/);
      assert.match(said, /Rules 1,200, Files 30,000, Tools 2,000, Your messages 40, Q's turns 6,000, Tool results 10,760/);
      assert.ok(!said.includes("Summaries") && !said.includes("summarised"));
      const [dash, around] = (await p.getAttribute(".ring .fill", "stroke-dasharray")).split(" ").map(Number);
      assert.ok(Math.abs(dash / around - 0.25) < 0.01, "a quarter of the ring is drawn");
      assert.equal(await p.locator(".thinking").count(), 1, "the run's progress is still shown");
      await tell({ used: 170000, window: 200000, compacted: 1, parts: { rules: 1200, files: 30000, tools: 2000, pinned: 40, turns: 6000, results: 10760, summaries: 900, total: 50900 } });
      await p.waitForFunction(() => document.querySelector(".ring").dataset.percent === "85");
      assert.match(await p.getAttribute(".ring", "aria-label"), /Summaries 900\nEarlier steps summarised once; the full record is kept\./);
      assert.equal(await p.evaluate(() => document.querySelector(".ring").classList.contains("high")), true);
      // Another chat has no ring of its own yet; back in the first, it is there again.
      await p.click('[aria-label="New Chat"]');
      await p.waitForFunction(() => document.querySelector(".ring").hidden);
      await p.locator(".tab [role=tab]").first().click();
      await p.waitForSelector(".ring:not([hidden])");
      assert.deepEqual(await p.evaluate(() => window.violations ?? []), []);
      assert.deepEqual(errors, []);
      if (process.env.SCREENSHOTS) await p.screenshot({ path: join(process.env.SCREENSHOTS, `panel-ring-${name}.png`) });
    } finally { await browser.close(); }
  });
}

// A project's own commands (docs/HOLO-BUILD-PLAN.md, steps 2.1 and 2.3): the host tells the panel what
// .cursor/commands holds, and they are in the / menu beside the built-in ones; picking one fills the box, unsent.
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a project's commands are in the / menu, and a prompt handed over fills the box without sending`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const p = await browser.newPage({ viewport: { width: 440, height: 820 } });
      const errors = [];
      p.on("pageerror", (e) => errors.push(String(e)));
      await p.goto(url);
      await p.waitForSelector(".past >> text=Telegram bot getAllQuotes command");
      await p.evaluate(() => window.postMessage({ type: "commands", commands: [{ name: "/tidy", text: "Format the model and run check." }, { name: "/check", text: "A project may not replace a built-in command." }, { name: "not a command", text: "x" }, { name: "/empty", text: "" }] }, "*"));
      await p.click("textarea");
      await p.keyboard.type("/");
      await p.waitForSelector(".menu >> text=/tidy");
      const items = await p.$$eval(".menu .item", (all) => all.map((x) => x.textContent));
      assert.equal(items.filter((x) => x.includes("/check")).length, 1, "the built-in /check, once");
      assert.ok(items.some((x) => x.includes("/tidy") && x.includes("Project")), JSON.stringify(items));
      assert.ok(!items.some((x) => x.includes("/empty") || x.includes("not a command")));
      await p.keyboard.type("ti");
      await p.keyboard.press("Enter");
      assert.equal(await p.inputValue("textarea"), "Format the model and run check.");
      assert.equal(await p.evaluate(() => window.posted.filter((m) => m.type === "send").length), 0);
      await p.evaluate(() => window.postMessage({ type: "fill", text: "Prove moves are legal." }, "*"));
      await p.waitForFunction(() => document.querySelector("textarea").value === "Format the model and run check.\n\nProve moves are legal.");
      await p.waitForTimeout(150);
      assert.equal(await p.evaluate(() => window.posted.filter((m) => m.type === "send").length), 0, "nothing is sent");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}

// A chat's name, forks and side chats (docs/HOLO-BUILD-PLAN.md, step 2.9): every send names its chat; "Fork from
// here" opens a chat of its own with what came before that message and puts the message back in the box; /side
// continues the whole chat beside it; closing a chat tells the holospace to forget it.
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: sends name their chat; a fork and a side chat are chats of their own with the earlier thread`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const p = await browser.newPage({ viewport: { width: 440, height: 820 } });
      const errors = [];
      p.on("pageerror", (e) => errors.push(String(e)));
      await p.goto(url);
      await p.waitForSelector(".past >> text=Telegram bot getAllQuotes command");
      const posted = (type) => p.evaluate((t) => window.posted.filter((m) => m.type === t), type);
      const say = async (text) => { await p.fill("textarea", text); await p.keyboard.press("Enter"); };
      await say("first question");
      await p.waitForFunction(() => !document.querySelector(".send.stop") && document.querySelectorAll(".msg.assistant").length === 1, null, { polling: 100 });
      await say("second question");
      await p.waitForFunction(() => !document.querySelector(".send.stop") && document.querySelectorAll(".msg.assistant").length === 2, null, { polling: 100 });
      const [a, b] = await posted("send");
      assert.match(a.chat, /^c[a-z0-9]+-1$/);
      assert.equal(b.chat, a.chat, "the same chat, the same name");

      // Fork from the second message: a new chat with the first exchange, the second message in the box, unsent.
      await p.locator(".msg.user").nth(1).hover();
      await p.locator(".msg.user").nth(1).locator(".fork").click();
      await p.waitForFunction(() => document.querySelectorAll(".tab").length === 2, null, { polling: 100 });
      assert.equal(await p.inputValue("textarea"), "second question");
      assert.deepEqual(await p.$$eval(".msg.user .text", (all) => all.map((x) => x.textContent)), ["first question"]);
      const drawn = await p.evaluate(() => [...document.querySelectorAll(".thread > *")].map((x) => x.className));
      assert.equal(drawn.filter((c) => c.includes("assistant")).length, 1, JSON.stringify(drawn));
      const [fork] = await posted("fork");
      assert.deepEqual([fork.from, fork.turns, fork.to !== a.chat], [a.chat, 1, true]);
      await p.keyboard.press("Enter");
      await p.waitForFunction(() => !document.querySelector(".send.stop") && document.querySelectorAll(".msg.assistant").length === 2, null, { polling: 100 });
      assert.equal((await posted("send")).at(-1).chat, fork.to, "what is sent there names the fork");
      assert.equal((await posted("send")).length, 3);

      // /side: the whole chat continued beside it.
      await p.locator(".tab [role=tab]").first().click();
      await p.click("textarea");
      await p.keyboard.type("/si");
      await p.waitForSelector(".menu >> text=/side");
      await p.keyboard.press("Enter");
      await p.waitForFunction(() => document.querySelectorAll(".tab").length === 3, null, { polling: 100 });
      const side = (await posted("fork")).at(-1);
      assert.deepEqual([side.from, side.turns ?? null], [a.chat, null]);
      assert.deepEqual(await p.$$eval(".msg.user .text", (all) => all.map((x) => x.textContent)), ["first question", "second question"]);
      assert.equal(await p.inputValue("textarea"), "");
      assert.match(await p.locator(".tab.active [role=tab]").textContent(), /^Side: /);

      // Closing a chat tells the holospace to forget its conversation.
      await p.locator(".tab.active .close").click();
      await p.waitForFunction(() => document.querySelectorAll(".tab").length === 2, null, { polling: 100 });
      assert.deepEqual((await posted("forget")).map((m) => m.chat), [side.to]);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}

// A project's skills and custom agents (docs/HOLO-BUILD-PLAN.md, step 2.1): the host tells the panel which the
// holospace let load; they are in the / menu; one picked is a chip in the composer and is named with every message
// of that chat until it is removed.
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a skill or a custom agent picked from the / menu is used for the chat's messages until removed`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const p = await browser.newPage({ viewport: { width: 440, height: 820 } });
      const errors = [];
      p.on("pageerror", (e) => errors.push(String(e)));
      await p.goto(url);
      await p.waitForSelector(".past >> text=Telegram bot getAllQuotes command");
      await p.evaluate(() => window.postMessage({ type: "extensions", skills: [{ name: "release-notes", description: "Write release notes" }, { name: "Not A Name", description: "left out" }], agents: [{ name: "reader", description: "Reads and explains" }, { name: "check", description: "a built-in command keeps its name" }] }, "*"));
      const sends = () => p.evaluate(() => window.posted.filter((m) => m.type === "send").map((m) => [m.text, m.use ?? null]));
      assert.equal(await p.isHidden(".pick.use"), true);
      await p.click("textarea");
      await p.keyboard.type("/re");
      await p.waitForSelector(".menu >> text=/release-notes");
      const items = await p.$$eval(".menu .item", (all) => all.map((x) => x.textContent));
      assert.ok(items.some((x) => x.includes("/release-notes") && x.includes("Skill")), JSON.stringify(items));
      assert.ok(items.some((x) => x.includes("/reader") && x.includes("Custom agent")), JSON.stringify(items));
      assert.ok(!items.some((x) => x.includes("Not A Name")));
      await p.click(".menu >> text=/release-notes");
      await p.waitForSelector(".pick.use:not([hidden])");
      assert.ok((await p.textContent(".pick.use")).startsWith("release-notes"));
      assert.equal(await p.inputValue("textarea"), "", "picking one sends nothing and leaves the box empty");
      // Every message of the chat names it, until it is removed.
      await p.fill("textarea", "what changed"); await p.keyboard.press("Enter");
      await p.waitForFunction(() => !document.querySelector(".send.stop") && document.querySelectorAll(".msg.assistant").length === 1, null, { polling: 100 });
      await p.fill("textarea", "and before that"); await p.keyboard.press("Enter");
      await p.waitForFunction(() => !document.querySelector(".send.stop") && document.querySelectorAll(".msg.assistant").length === 2, null, { polling: 100 });
      await p.click(".pick.use");
      await p.waitForSelector(".pick.use", { state: "hidden" });
      await p.fill("textarea", "without it"); await p.keyboard.press("Enter");
      await p.waitForFunction(() => !document.querySelector(".send.stop") && document.querySelectorAll(".msg.assistant").length === 3, null, { polling: 100 });
      assert.deepEqual(await sends(), [["what changed", ["release-notes"]], ["and before that", ["release-notes"]], ["without it", null]]);
      // A new chat starts with none; the custom agent can be picked there.
      await p.click('[aria-label="New Chat"]');
      assert.equal(await p.isHidden(".pick.use"), true);
      await p.click("textarea");
      await p.keyboard.type("/read");
      await p.keyboard.press("Enter");
      await p.waitForSelector(".pick.use:not([hidden])");
      assert.ok((await p.textContent(".pick.use")).startsWith("reader"));
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}

// Trust (security review of 2026-12-03): a project whose skills or custom agents the person has not trusted is asked
// about once, on a card; the answer goes to the host and nothing is in the / menu until a yes.
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: a project's untrusted skills and agents are asked about once, and the answer goes to the host`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const p = await browser.newPage({ viewport: { width: 440, height: 820 } });
      const errors = [];
      p.on("pageerror", (e) => errors.push(String(e)));
      await p.goto(url);
      await p.waitForSelector(".past >> text=Telegram bot getAllQuotes command");
      const tell = (asked) => p.evaluate((n) => window.postMessage({ type: "extensions", skills: [], agents: [], asked: n }, "*"), asked);
      await tell(2);
      await p.waitForSelector('[data-loose="trust"]');
      assert.match(await p.textContent('[data-loose="trust"]'), /carry 2 skills or custom agents/);
      await tell(2);
      await p.waitForTimeout(150);
      assert.equal(await p.locator('[data-loose="trust"]').count(), 1, "asked once");
      await p.click('[data-loose="trust"] >> text=Trust and load');
      await p.waitForSelector('[data-loose="trust"]', { state: "detached" });
      assert.deepEqual(await p.evaluate(() => window.posted.filter((m) => m.type === "trust").map((m) => m.answer)), [true]);
      assert.equal(await p.isVisible(".past"), true, "the new chat is empty again");
      // A project whose only untrusted part is its MCP servers (.cursor/mcp.json) is asked about them, on a fresh page.
      await p.reload();
      await p.waitForSelector(".past >> text=Telegram bot getAllQuotes command");
      await p.evaluate(() => window.postMessage({ type: "extensions", skills: [], agents: [], asked: 0, servers: 1 }, "*"));
      await p.waitForSelector('[data-loose="trust"]');
      assert.match(await p.textContent('[data-loose="trust"]'), /MCP servers\?.*carry 1 MCP server \(\.cursor\/mcp\.json\), added with none of their tools allowed/);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}

// A command that names a tool (/check, /build, /verify, /vectors, /init) calls that tool directly: no model, judged by
// the tool word in the holospace (agent-session direct). Chosen from the menu or typed exactly, it is sent as a call.
for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: /check chosen or typed runs prism.check directly, with no model`, { timeout: 120_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const p = await browser.newPage({ viewport: { width: 440, height: 820 } });
      const errors = [];
      p.on("pageerror", (e) => errors.push(String(e)));
      await p.goto(url);
      await p.waitForSelector(".past >> text=Telegram bot getAllQuotes command");
      await p.click("textarea");
      await p.keyboard.type("/ch");
      await p.waitForSelector(".menu .item >> text=/check");
      await p.keyboard.press("Enter");
      await p.waitForSelector(".msg.assistant >> text=prism.check ran.");
      await p.fill("textarea", "/build"); await p.keyboard.press("Escape"); await p.keyboard.press("Enter");
      await p.waitForSelector(".msg.assistant >> text=prism.build ran.");
      const posted = await p.evaluate(() => window.posted.filter((m) => m.type === "call" || m.type === "send").map((m) => [m.type, m.tool ?? null]));
      assert.deepEqual(posted, [["call", "prism.check"], ["call", "prism.build"]], "sent as calls, never to a model");
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}
