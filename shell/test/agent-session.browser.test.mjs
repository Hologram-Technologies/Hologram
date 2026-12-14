// A session in Chromium, Firefox and WebKit with a recorded provider served beside the page (no key of anyone's, no
// network beyond loopback), and the Phase 1 budgets measured in each engine (docs/CURSOR-PARITY.md, Phase 1 budgets):
// medians of 20 runs after 3 warm-ups, printed with the engine. One machine; Playwright's browser builds.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";

const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const reply = (text) => [
  { type: "message_start", message: { usage: { input_tokens: 10, output_tokens: 0 } } },
  { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
  { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
  { type: "content_block_stop", index: 0 },
  { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 3 } },
].map((d) => `event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`).join("");
let provided = 0;
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/session-test.html") { response.setHeader("content-type", "text/html"); return response.end("<!doctype html><meta charset=\"utf-8\"><title>session</title>"); }
    if (pathname === "/v1/messages") { provided += 1; response.setHeader("content-type", "text/event-stream"); return response.end(reply("ghost text")); }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const host = `127.0.0.1:${server.address().port}`;
test.after(() => server.close());

for (const name of (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",")) {
  test(`${name}: chat, inline edit and Tab run in the page; the budgets hold`, { timeout: 180_000 }, async () => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      await page.goto(`http://${host}/session-test.html`);
      const before = provided;
      const out = await page.evaluate(async ({ host }) => {
        const median = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
        const time = async (fn) => { for (let i = 0; i < 3; i += 1) await fn(i); const xs = []; for (let i = 0; i < 20; i += 1) { const t = performance.now(); await fn(i + 3); xs.push(performance.now() - t); } return median(xs); };
        const { onDemandOf, openKernels } = await import("./kernel.mjs");
        const bytes = async (p) => new Uint8Array(await (await fetch(p)).arrayBuffer());
        const pinned = await (await fetch("kernels/kernel.json")).json();
        const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
        const { ask } = await import("./agent-kernel.mjs");
        const t0 = performance.now();
        await ask(kernels, "egress", { host: "granted", scheme: "https", cors: "yes", relay: "none", pack: "open" });
        const open = performance.now() - t0;
        const { memoryBacking, openStore } = await import("./store.mjs");
        const { createVfs } = await import("./vfs.mjs");
        const { createVault, memoryStorage } = await import("./agent-vault.mjs");
        const { anthropic } = await import("./agent-providers.mjs");
        const { openBranch } = await import("./agent-branch.mjs");
        const { agentTools } = await import("./agent-tools.mjs");
        const { createMemo } = await import("./agent-memo.mjs");
        const { agentSession } = await import("./agent-session.mjs");
        const { buildPack } = await import("./agent-context.mjs");
        const live = createVfs(); live.fs.mkdir("/workspace/src", { recursive: true });
        for (let i = 0; i < 180; i += 1) live.fs.writeFile(`/workspace/src/f${i}.js`, `export const v${i} = ${"x".repeat(2000)};\n`);
        // A Prism project, the person's: an agent writes only its LexLean modules (HK-71), so the edit and the 20-file
        // write below are of modules. 200 files of the same size in all, as before.
        live.fs.writeFile("/workspace/prism.toml", "[app]\nname = \"b1\"\n");
        for (let i = 0; i < 20; i += 1) live.fs.writeFile(`/workspace/src/M${i}.lex.tex`, `definition v${i} = ${"x".repeat(2000)};\n`);
        live.fs.writeFile("/workspace/src/Notes.lex.tex", "a\nb\nc\n");
        const store = openStore(memoryBacking(new Map()), kernels);
        const vault = createVault({ kernels, storage: memoryStorage(), fetch: (u, i) => fetch(u.replace("https://api.anthropic.com", `http://${host}`), i) });
        await vault.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test" });
        const branch = await openBranch({ kernels, store, live, session: "b1" });
        const memo = createMemo({ kernels });
        const s = agentSession({ kernels, vault, store, live, branch, tools: agentTools({ kernels, branch, store }), memo, session: "b1", model: { provider: anthropic, grant: { model: "m", secret: "anthropic", providerClass: "standard" } } });
        const chat = await s.chat("what is v1?", { files: ["src/f1.js"] });
        const edit = await s.edit("src/Notes.lex.tex", { from: 1, to: 2, instruction: "x" });
        const edited = new TextDecoder().decode(branch.vfs.fs.readFile("/workspace/src/Notes.lex.tex"));
        const tab = await s.complete({ path: "src/f1.js", prefix: "export const", suffix: "" });
        const tabHit = await time(() => s.complete({ path: "src/f1.js", prefix: "export const", suffix: "" }));
        // Every model request once: none was asked before, so none is answered from kernel.mjs's kept answers.
        const lines = [];
        for (const grant of ["granted", "none"]) for (const pk of ["admitted", "refused"]) for (const privacy of ["open", "private", "local"]) for (const provider of ["local", "noretention", "standard"]) for (const weights of ["remote", "pinned", "unpinned"]) for (const budget of ["within", "over"]) lines.push({ grant, pack: pk, privacy, provider, weights, budget });
        const td = performance.now();
        for (const l of lines) await ask(kernels, "model", l);
        const decision = (performance.now() - td) / lines.length;
        const items = Array.from({ length: 50 }, (_, i) => ({ path: `src/f${i}.js` }));
        const pack = await time(() => buildPack({ kernels, fs: live.fs, items }));
        let n = 0;
        const write = await time(async () => { const b = await openBranch({ kernels, store, live, session: `w${n++}` }); for (let i = 0; i < 20; i += 1) await b.write(`src/M${i}.lex.tex`, `c ${n} ${i}\n`); await b.checkpoint(); });
        const restore = await time(() => branch.restore(0));
        return { open, chat: chat.answer, edited, tab, tabHit, decision, pack, write, restore };
      }, { host });
      console.log(`${name}: agent kernel open ${out.open.toFixed(0)} ms; a decision never asked before ${out.decision.toFixed(3)} ms (mean of 216); pack of 50 files ${out.pack.toFixed(1)} ms; 20-file write + checkpoint ${out.write.toFixed(1)} ms; restore ${out.restore.toFixed(1)} ms; Tab memo hit ${out.tabHit.toFixed(2)} ms`);
      assert.equal(out.chat, "ghost text");
      assert.equal(out.tab, "ghost text");
      assert.ok(out.edited.includes("ghost text"));
      assert.equal(provided - before, 3, "chat, edit and one Tab request; every repeat of the Tab came from the memo");
      // The budgets are stated for the machine docs/CURSOR-PARITY.md names. A shared CI runner measured about seven times
      // slower on the same code (WebKit, a decision 1.4 to 1.9 ms against 0.16 to 0.28 ms here), so there they hold the
      // order of magnitude only.
      const slack = process.env.CI ? 10 : 1;
      assert.ok(out.decision <= 1 * slack, `decision ${out.decision}`);
      assert.ok(out.pack <= 50 * slack, `pack ${out.pack}`);
      assert.ok(out.write <= 50 * slack, `write ${out.write}`);
      assert.ok(out.restore <= 100 * slack, `restore ${out.restore}`);
      assert.ok(out.tabHit <= 16, `Tab memo hit ${out.tabHit}`);
    } finally { await browser.close(); }
  });
}
