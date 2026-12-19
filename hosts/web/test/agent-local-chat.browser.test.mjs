// Q's model in the tab, the real one (agent-local-chat.mjs; docs/SELF-EDIT-STRESS.md, blocker 3): Qwen2.5-Coder-1.5B-
// Instruct on wllama, pinned by its piece table. Without the person's grant nothing is fetched and the size is shown;
// with it, 941 pieces are fetched by Range from a stand-in of the pinned source, each admitted by its label, and the
// model, given Q's own tools for a change to a model, asks for the right one with the network off. Measured.
// Needs the files in test/.models (the model, wllama's index.js and its WebAssembly); MODELS=0 skips. Its default
// engine is Chromium alone: a 1 GB model on a CPU three times over is a long run (BROWSERS names others).
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { open, readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";

const MODEL = "Qwen2.5-Coder-1.5B-Instruct-Q4_K_M.gguf";
const skip = process.env.MODELS === "0" || !["wllama.index.js", "wllama.wasm", MODEL].every((f) => existsSync(new URL(`./.models/${f}`, import.meta.url))) ? "MODELS=0 or no test/.models" : false;
const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
const playwright = await import(pathToFileURL(moduleAt).href);
const root = fileURLToPath(new URL("../", import.meta.url));
const models = fileURLToPath(new URL("./.models/", import.meta.url));
const SOURCE = { [MODEL]: MODEL, "index.js": "wllama.index.js", "wllama.wasm": "wllama.wasm", "wllama-compat.wasm": "wllama-compat.wasm" };
// The page is cross-origin isolated, as a holospace may be (D22), so the engine may use threads.
const server = createServer(async (request, response) => {
  response.setHeader("cross-origin-opener-policy", "same-origin"); response.setHeader("cross-origin-embedder-policy", "require-corp");
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/local-test.html") { response.setHeader("content-type", "text/html"); return response.end("<!doctype html><meta charset=\"utf-8\"><title>local</title>"); }
    if (pathname.startsWith("/source/")) {
      const file = join(models, SOURCE[pathname.slice(8)]);
      const size = (await stat(file)).size;
      const [, a, b] = /bytes=(\d+)-(\d+)/.exec(request.headers.range ?? `bytes=0-${size - 1}`);
      const length = Number(b) - Number(a) + 1;
      const buf = Buffer.alloc(length);
      const h = await open(file); await h.read(buf, 0, length, Number(a)); await h.close();
      response.writeHead(206, { "content-type": "application/octet-stream", "content-range": `bytes ${a}-${b}/${size}` });
      return response.end(buf);
    }
    const path = resolve(root, "." + pathname);
    assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
    response.setHeader("content-type", { ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" }[extname(path)] ?? "application/octet-stream");
    response.end(await readFile(path));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const host = `127.0.0.1:${server.address().port}`;
test.after(() => server.close());

for (const name of (process.env.BROWSERS ?? "chromium").split(",")) {
  test(`${name}: Q's model in the tab asks first, loads verified, and calls the right tool with the network off`, { skip, timeout: 1_800_000 }, async (t) => {
    const browser = await playwright[name].launch();
    try {
      const page = await browser.newPage();
      if (process.env.VERBOSE === "1") page.on("console", (m) => console.log(`# page: ${m.text()}`));
      await page.goto(`http://${host}/local-test.html`);
      const out = await page.evaluate(async () => {
        const { onDemandOf, openKernels } = await import("./kernel.mjs");
        const bytes = async (p) => new Uint8Array(await (await fetch(p)).arrayBuffer());
        const pinned = await (await fetch("kernels/kernel.json")).json();
        const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
        const { memoryBacking, openStore } = await import("./store.mjs");
        const { openLocalChat, localChatProvider } = await import("./agent-local-chat.mjs");
        const { toolList } = await import("./agent-tools.mjs");
        const store = openStore(memoryBacking(new Map()), kernels);
        const at = (url) => (url.startsWith("models/") ? url : url.includes("wllama-compat") ? "source/wllama-compat.wasm" : `source/${url.split("/").pop()}`);
        let online = true;
        const fetchVia = async (url, init) => { if (!online && !url.startsWith("models/")) throw new TypeError("network is off"); return fetch(at(url), init); };
        const r = {};
        const said = (what) => console.log(`${Math.round(performance.now())} ms ${what}`);
        said("kernels and store open");
        const asked = await openLocalChat({ kernels, store, fetch: fetchVia });
        r.first = [asked.answer, asked.size];
        said(`asked: ${asked.answer} ${asked.size}`);
        let t0 = performance.now();
        const on = await openLocalChat({ kernels, store, fetch: fetchVia, approval: true });
        said(`opened: ${on.answer}`);
        r.open = performance.now() - t0; r.load = on.engine?.stats.loadMs; r.threads = on.engine?.stats.threads; r.answer = on.answer;
        online = false;
        const provider = localChatProvider({ open: async () => on.engine });
        const request = provider.request({ model: "m", system: "You are Q. You change Hologram's LexLean models by calling tools. Answer with a tool call when one is needed.", messages: [{ role: "user", content: "Read the settings screen's interface, the surface module model/foundation/interface/app/src/AiSettingsSurface.lex.tex, before changing it." }], tools: toolList(), maxTokens: 128 });
        r.promptChars = request.body.prompt.length; r.offered = request.body.tools;
        said(`prompt ${r.promptChars} characters, ${r.threads} threads, isolated ${globalThis.crossOriginIsolated}`);
        const events = [];
        t0 = performance.now();
        let first = null;
        for await (const event of provider.run(request)) { first ??= performance.now() - t0; events.push(event); said(`event ${event.type} ${JSON.stringify(event).slice(0, 80)}`); }
        r.turnMs = performance.now() - t0; r.firstEventMs = first;
        r.events = events;
        await on.engine.exit();
        return r;
      });
      assert.equal(out.first[0], "ask", "without the grant nothing is fetched");
      assert.ok(out.first[1] > 980_000_000, `the size is said first: ${out.first[1]}`);
      assert.equal(out.answer, "run");
      assert.ok(!out.offered.includes("run_command") && out.offered.includes("surface.read"));
      const tool = out.events.find((e) => e.type === "tool");
      t.diagnostic(`${name}: fetched, verified and loaded ${(out.open / 1000).toFixed(1)} s (wllama load ${(out.load / 1000).toFixed(1)} s, ${out.threads} threads); a ${out.promptChars}-character prompt to its answer ${(out.turnMs / 1000).toFixed(1)} s (first event ${(out.firstEventMs / 1000).toFixed(1)} s); it said ${JSON.stringify(out.events.filter((e) => e.type === "text").map((e) => e.text).join("").slice(0, 160))} and called ${tool ? `${tool.name} ${JSON.stringify(tool.input)}` : "nothing"}`);
      assert.equal(tool?.name, "surface.read", "it asks for the surface first");
      assert.equal(tool.input.path, "model/foundation/interface/app/src/AiSettingsSurface.lex.tex");
      assert.equal(out.events.at(-1).reason, "tool_use");
    } finally { await browser.close(); }
  });
}
