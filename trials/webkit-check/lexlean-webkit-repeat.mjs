// Runs `lexlean snapshot --all` on one model again and again, and stops at the first run that does not give the right
// answer. The right answer is the one Node gives, twice, at the start. The module is compiled afresh every few runs.
// Usage:
//   node lexlean-webkit-repeat.mjs <node|webkit|chromium> <prism-code package folder> <model folder> --minutes N [--runs-per-compile 2] [--plant N]
// Ends with 0 when every run was right, 1 when one was not or did not return, 2 when it could not start.
// --plant N leaves the project's settings file out of run N, to show that a wrong run is caught.
// Changes nothing on disk. A trial, not a test.
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

const LEXLEAN_SHA256 = "f76fa2aacdc96a0a977395b9889b0eb659942d0fbfe7af4d0aac62c18b25d6d5"; // prism-code 0.11.14's pin
const LEXLEAN_AT = "wasm/pinned/4f/302c18e02a46b0d015c57bd389a0754b301ec876aa7a637f786c4562274ecb";
const stop = (why) => { console.log(`could not start: ${why}`); process.exit(2); };
const argv = process.argv.slice(2);
const option = (name, otherwise) => { const at = argv.indexOf(name); return at < 0 ? otherwise : Number(argv.splice(at, 2)[1]); };
const minutes = option("--minutes", NaN), perCompile = option("--runs-per-compile", 2), plant = option("--plant", 0);
const [engine, pkg, model] = argv;
if (!["node", "webkit", "chromium"].includes(engine) || !model || argv.length !== 3 || !(minutes > 0) || !(perCompile >= 1) || !(plant >= 0)) stop("usage: <node|webkit|chromium> <prism-code folder> <model folder> --minutes N [--runs-per-compile N] [--plant N]");

let wasm = readFileSync(join(pkg, LEXLEAN_AT));
if (wasm[0] === 0x1f) wasm = gunzipSync(wasm);
if (createHash("sha256").update(wasm).digest("hex") !== LEXLEAN_SHA256) stop("not the pinned LexLean");

// prism-code's own WASI host as it ships, with one line added that lets the memory and the error text be read after a trap.
const shipped = readFileSync(join(pkg, "src/journey/wasi-memory.mjs"), "utf8");
const mark = "  memory = instance.exports.memory;\n";
if (shipped.split(mark).length !== 2 || /^import /m.test(shipped)) stop("wasi-memory.mjs is not the file this was written for");
const host = shipped.replace(mark, `${mark}  globalThis.SEEN = { memory, out };\n`);

const work = `
const digest = async (bytes) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
async function once(runWasi, module, files) {
  globalThis.SEEN = null;
  const at = performance.now();
  let r = null, trap = null;
  try { r = await runWasi(module, { files, args: ["snapshot", "--all"] }); } catch (error) { trap = String(error?.message ?? error); }
  const ms = Math.round(performance.now() - at), seen = globalThis.SEEN;
  return {
    ms, trap, exit: r ? r.exit : null, pages: seen ? seen.memory.buffer.byteLength / 65536 : null,
    bytes: r ? r.stdout.length : null, hash: r ? await digest(r.stdout) : null,
    stderr: r ? new TextDecoder().decode(r.stderr) : seen ? await new Blob(seen.out[2]).text() : "",
  };
}
const wrongness = (r, right) => r.trap !== null ? "a trap" : r.exit !== 0 ? "a non-zero exit" : r.bytes === 0 ? "empty output" : r.hash !== right ? "a different answer" : null;
async function repeat({ runWasi, wasm, files, right, minutes, perCompile, plant, say, began }) {
  const start = performance.now(), end = start + minutes * 60000;
  const tell = (title, r) => say(title + " | " + (r.trap !== null ? "trap: " + r.trap : "exit " + r.exit) + " | " + r.ms + " ms | " + r.pages + " pages | " + r.bytes + " bytes out | hash " + r.hash + "\\n  stderr: " + (r.stderr || "(nothing)"));
  const spoiled = new Map([...files].filter(([path]) => !path.endsWith("/lexlean.toml")));
  const slowest = { first: 0, later: 0 }, total = { first: 0, later: 0 }, count = { first: 0, later: 0 };
  let run = 0, compile = 0;
  while (performance.now() < end) {
    const module = await WebAssembly.compile(wasm);
    compile += 1;
    for (let k = 1; k <= perCompile && performance.now() < end; k += 1) {
      run += 1;
      began(run);
      const r = await once(runWasi, module, run === plant ? spoiled : files);
      const wrong = wrongness(r, right);
      if (wrong) {
        tell("WRONG: " + wrong + " | run " + run + " | compile " + compile + ", its run " + k + (run === plant ? " | this run was spoiled on purpose" : ""), r);
        say("right before it: " + (run - 1) + " runs of " + (run - 1));
        for (let again = 1; again <= 3; again += 1) { began(run + again); const a = await once(runWasi, module, files); tell("afterwards, the same compile, run " + again + ": " + (wrongness(a, right) ?? "right"), a); }
        const fresh = await once(runWasi, await WebAssembly.compile(wasm), files);
        tell("afterwards, a new compile: " + (wrongness(fresh, right) ?? "right"), fresh);
        return false;
      }
      const which = k === 1 ? "first" : "later";
      count[which] += 1; total[which] += r.ms; slowest[which] = Math.max(slowest[which], r.ms);
      if (run % 50 === 0) say(run + " runs, all right; " + compile + " compiles; " + Math.round((performance.now() - start) / 1000) + " s");
    }
  }
  const line = (which) => count[which] ? "mean " + Math.round(total[which] / count[which]) + " ms, slowest " + slowest[which] + " ms" : "none";
  say("ALL RIGHT: " + run + " runs of " + run + ", " + compile + " compiles, " + Math.round((performance.now() - start) / 1000) + " s | first run of a compile: " + line("first") + " | later runs: " + line("later"));
  return true;
}`;

const SKIPPED = new Set([".lexlean", ".lake", ".prism", ".git", "target", "node_modules"]);
const filesOf = (dir, rel = "") => readdirSync(join(dir, rel), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? (SKIPPED.has(entry.name) ? [] : filesOf(dir, `${rel}/${entry.name}`)) : entry.isFile() ? [[`${rel}/${entry.name}`, readFileSync(join(dir, rel, entry.name))]] : []));
const listed = filesOf(model);
const files = new Map(listed.map(([path, bytes]) => [path, new Uint8Array(bytes)]));
const asModule = (text) => import(`data:text/javascript;base64,${Buffer.from(text).toString("base64")}`);
const { runWasi } = await asModule(host);
const { once, repeat } = await asModule(`${work}\nexport { once, repeat };`);

const inNode = await WebAssembly.compile(wasm);
const [one, two] = [await once(runWasi, inNode, files), await once(runWasi, inNode, files)];
if (one.exit !== 0 || !one.bytes || one.hash !== two.hash) stop(`Node gave no steady answer on this model: ${JSON.stringify(one)}`);
const right = one.hash;
console.log(`the right answer, from Node: ${one.bytes} bytes, hash ${right}`);

let last = 0, over = false, browser = null;
const finish = (code) => { if (over) return; over = true; clearTimeout(guard); Promise.race([browser?.close(), new Promise((done) => setTimeout(done, 5000))]).finally(() => process.exit(code)); };
// A run that never returns cannot be stopped from inside the page.
const guard = setTimeout(() => { console.log(`WRONG: run ${last} did not return; ${Math.max(0, last - 1)} runs before it were right`); finish(1); }, minutes * 60000 + 90000);
const began = (run) => { last = run; };
const say = (line) => console.log(line);

if (engine === "node") {
  finish(await repeat({ runWasi, wasm, files, right, minutes, perCompile, plant, say, began }) ? 0 : 1);
} else {
  const worker = `import { runWasi } from "/host.mjs";${work}
const raw = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
try {
  const files = new Map((await (await fetch("/model.json")).json()).map(([path, text]) => [path, raw(text)]));
  const wasm = new Uint8Array(await (await fetch("/lexlean.wasm")).arrayBuffer());
  const fine = await repeat({ runWasi, wasm, files, right: "${right}", minutes: ${minutes}, perCompile: ${perCompile}, plant: ${plant}, say: (line) => postMessage({ line }), began: (run) => postMessage({ run }) });
  postMessage({ done: fine ? 0 : 1 });
} catch (error) { postMessage({ line: "the page's own fault: " + String(error?.message ?? error) }); postMessage({ done: 2 }); }`;
  const served = {
    "/": ["text/html", "<!doctype html><title>repeat</title>"], "/host.mjs": ["text/javascript", host], "/worker.mjs": ["text/javascript", worker],
    "/lexlean.wasm": ["application/wasm", wasm], "/model.json": ["application/json", JSON.stringify(listed.map(([path, bytes]) => [path, bytes.toString("base64")]))],
  };
  const server = createServer((request, response) => { const hit = served[request.url]; response.writeHead(hit ? 200 : 404, hit ? { "content-type": hit[0] } : {}); response.end(hit?.[1]); });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  const at = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
  const playwright = await import(pathToFileURL(at).href);
  browser = await playwright[engine].launch();
  console.log(`${engine} ${browser.version()}`);
  const page = await browser.newPage();
  page.on("crash", () => { console.log(`WRONG: the page crashed in run ${last}; ${Math.max(0, last - 1)} runs before it were right`); finish(1); });
  await page.exposeFunction("fromWorker", (data) => { if (data.run) began(data.run); if (data.line) say(data.line); if (data.done !== undefined) finish(data.done); });
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.evaluate(() => {
    const worker = new Worker("/worker.mjs", { type: "module" });
    let said = Promise.resolve(); // one message after another
    worker.onmessage = ({ data }) => { said = said.then(() => globalThis.fromWorker(data)); };
    worker.onerror = (event) => globalThis.fromWorker({ line: `the worker failed: ${event.message}`, done: 2 });
  });
}
