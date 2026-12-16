// Times `lexlean snapshot --all` three ways on the same model: a new instance for each run, a new instance of a
// copy whose memory starts at 256 MiB, and one instance entered again. First it times the engine growing a memory alone, with no LexLean: page by page, and in one step, over the
// sizes LexLean goes through on a 384 KB model. Usage:
//   node lexlean-webkit-compare-3.mjs <node|webkit|chromium> <prism-code package folder> <name=model folder>... [--rounds N]
// A run that does not end with exit 0 also prints what LexLean wrote to its error output. Changes nothing on disk. Every answer's SHA-256 is printed, so equal answers can be seen. A trial, not a test.
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

const LEXLEAN_SHA256 = "f76fa2aacdc96a0a977395b9889b0eb659942d0fbfe7af4d0aac62c18b25d6d5"; // prism-code 0.11.14's pin
const LEXLEAN_AT = "wasm/pinned/4f/302c18e02a46b0d015c57bd389a0754b301ec876aa7a637f786c4562274ecb";
const argv = process.argv.slice(2);
const roundsAt = argv.indexOf("--rounds");
const ROUNDS = roundsAt < 0 ? 4 : Number(argv.splice(roundsAt, 2)[1]);
const [engine, pkg, ...named] = argv;
if (!["node", "webkit", "chromium"].includes(engine) || !pkg || named.length === 0) throw new Error("usage: <node|webkit|chromium> <prism-code folder> <name=model folder>... [--rounds N]");

let wasm = readFileSync(join(pkg, LEXLEAN_AT));
if (wasm[0] === 0x1f) wasm = gunzipSync(wasm);
if (createHash("sha256").update(wasm).digest("hex") !== LEXLEAN_SHA256) throw new Error("not the pinned LexLean");

/** A copy whose memory starts at `pages`: the memory section's size, and the allocator's constant for where it ends. */
function startingAt(bytes, pages) {
  const read = (p) => { let r = 0, s = 0, b; do { b = bytes[p++]; r += (b & 127) * 2 ** s; s += 7; } while (b & 128); return [r, p]; };
  const leb = (n, size = 0) => { const o = []; do { o.push(n % 128); n = Math.floor(n / 128); } while (n || o.length < size); return Buffer.from(o.map((b, i) => (i < o.length - 1 ? b | 128 : b))); };
  const sections = {};
  for (let p = 8; p < bytes.length;) { const [length, body] = read(p + 1); sections[bytes[p]] ??= [body, length]; p = body + length; }
  const [memoryAt, memoryLength] = sections[5];
  const [codeAt, codeLength] = sections[10];
  const [from] = read(memoryAt + 2);
  const memory = Buffer.concat([Buffer.from([1, 0]), leb(pages)]);
  if (memory.length !== memoryLength || from >= pages) throw new Error("an unexpected memory section");
  const copy = Buffer.from(bytes);
  memory.copy(copy, memoryAt);
  const end = Buffer.concat([Buffer.from([0x41]), leb(from * 65536, 5)]);
  let changed = 0;
  for (let i = bytes.indexOf(end, codeAt); i >= 0 && i < codeAt + codeLength; i = bytes.indexOf(end, i + 1)) { leb(pages * 65536, 5).copy(copy, i + 1); changed += 1; }
  if (changed !== 5) throw new Error(`the old end of memory stands ${changed} times, not 5`);
  return copy;
}
const larger = startingAt(wasm, 4096);

// prism-code's own WASI host, with its one entry made a loop: `_start` first, `__main_void` after. One time round is
// the host as it ships.
const shipped = readFileSync(join(pkg, "src/journey/wasi-memory.mjs"), "utf8");
const from = shipped.indexOf("  let exit = 0;\n  try {\n    instance.exports._start();");
const to = shipped.indexOf("  const join = (chunks)");
if (from < 0 || to < from || /^import /m.test(shipped)) throw new Error("wasi-memory.mjs is not the file this was written for");
const host = `${shipped.slice(0, from)}  const runs = [];
  for (let i = 0; i < globalThis.TIMES; i += 1) {
    out[1].length = 0; out[2].length = 0;
    const at = performance.now();
    let exit = 0;
    try { if (i === 0) instance.exports._start(); else instance.exports.__main_void(); } catch (error) {
      if (!(error instanceof WasiExit)) { runs.push({ ms: Math.round(performance.now() - at), trap: String(error.message), errors: out[2].slice() }); break; }
      exit = error.code;
    }
    runs.push({ ms: Math.round(performance.now() - at), exit, pages: memory.buffer.byteLength / 65536, chunks: out[1].slice(), errors: out[2].slice() });
  }
  globalThis.RUNS = runs;
  const exit = 0;
${shipped.slice(to)}`;

const work = `
const digest = async (chunks) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", await new Blob(chunks).arrayBuffer()))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
function growth(say) {
  for (let round = 0; round < 3; round += 1) for (const step of [1, 2344]) {
    const memory = new WebAssembly.Memory({ initial: 1377 });
    new Uint8Array(memory.buffer).fill(1);
    const at = performance.now();
    for (let pages = 1377; pages < 3721; pages += step) { memory.grow(step); new Uint8Array(memory.buffer, pages * 65536, step * 65536).fill(1); }
    say(["memory alone, 1377 to 3721 pages", step === 1 ? "page by page" : "in one step", Math.round(performance.now() - at) + " ms"]);
  }
}
async function measure({ runWasi, wasm, larger, models, rounds, say }) {
  growth(say);
  for (const [name, files] of models) for (const [way, bytes, instances, times] of [["new instance", wasm, rounds, 1], ["larger start", larger, rounds, 1], ["entered again", wasm, 1, rounds], ["new instance, repeated", wasm, rounds, 1]]) {
    const module = await WebAssembly.compile(bytes);
    for (let i = 0; i < instances; i += 1) {
      const at = performance.now();
      globalThis.TIMES = times;
      try { await runWasi(module, { files, args: ["snapshot", "--all"] }); } catch (error) { say([name, way, "threw " + error.message]); continue; }
      const whole = Math.round(performance.now() - at);
      for (const run of globalThis.RUNS) say([name, way, run.ms + " ms", run.trap ? "TRAP " + run.trap : "exit " + run.exit, (run.pages ?? "?") + " pages", run.chunks ? await digest(run.chunks) : "", times === 1 ? "with start-up " + whole + " ms" : "", run.exit === 0 ? "" : "LexLean wrote: " + (await new Blob(run.errors).text()).trim().replace(/\\s+/g, " ").slice(0, 2000)]);
    }
  }
}`;

const SKIPPED = new Set([".lexlean", ".lake", ".prism", ".git", "target", "node_modules"]);
const filesOf = (dir, rel = "") => readdirSync(join(dir, rel), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? (SKIPPED.has(entry.name) ? [] : filesOf(dir, `${rel}/${entry.name}`)) : entry.isFile() ? [[`${rel}/${entry.name}`, readFileSync(join(dir, rel, entry.name))]] : []));
const models = named.map((one) => { const cut = one.indexOf("="); return [one.slice(0, cut), filesOf(one.slice(cut + 1))]; });
const say = (line) => console.log(line.filter(Boolean).join(" | "));

if (engine === "node") {
  const asModule = (text) => import(`data:text/javascript;base64,${Buffer.from(text).toString("base64")}`);
  const { runWasi } = await asModule(host);
  const { measure } = await asModule(`${work}\nexport { measure };`);
  await measure({ runWasi, wasm, larger, models: models.map(([name, files]) => [name, new Map(files.map(([path, bytes]) => [path, new Uint8Array(bytes)]))]), rounds: ROUNDS, say });
} else {
  const worker = `import { runWasi } from "/host.mjs";${work}
const bytesOf = async (path) => new Uint8Array(await (await fetch(path)).arrayBuffer());
const raw = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
try {
  const models = (await (await fetch("/models.json")).json()).map(([name, files]) => [name, new Map(files.map(([path, text]) => [path, raw(text)]))]);
  await measure({ runWasi, wasm: await bytesOf("/lexlean.wasm"), larger: await bytesOf("/larger.wasm"), models, rounds: ${ROUNDS}, say: (line) => postMessage({ line }) });
  postMessage({ done: true });
} catch (error) { postMessage({ line: ["failed", String(error?.message ?? error)], done: true }); }`;
  const served = {
    "/": ["text/html", "<!doctype html><title>compare</title>"], "/host.mjs": ["text/javascript", host], "/worker.mjs": ["text/javascript", worker],
    "/lexlean.wasm": ["application/wasm", wasm], "/larger.wasm": ["application/wasm", larger],
    "/models.json": ["application/json", JSON.stringify(models.map(([name, files]) => [name, files.map(([path, bytes]) => [path, bytes.toString("base64")])]))],
  };
  const server = createServer((request, response) => { const hit = served[request.url]; response.writeHead(hit ? 200 : 404, hit ? { "content-type": hit[0] } : {}); response.end(hit?.[1]); });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  const at = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
  const playwright = await import(pathToFileURL(at).href);
  const browser = await playwright[engine].launch();
  console.log(`${engine} ${browser.version()}`);
  const page = await browser.newPage();
  await page.exposeFunction("say", (line) => say(line));
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.evaluate(() => new Promise((done, fail) => {
    const worker = new Worker("/worker.mjs", { type: "module" });
    let said = Promise.resolve(); // one line after another, and all of them before the end
    worker.onmessage = ({ data }) => { said = said.then(() => data.line && globalThis.say(data.line)).then(() => { if (data.done) done(); }, fail); };
    worker.onerror = (event) => fail(new Error(event.message));
  }));
  await browser.close();
  server.close();
}
