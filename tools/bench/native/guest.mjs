// Step 1a (docs/prompts/TAURI-GPUI-PROMPT.md): what the live tier's WebAssembly costs in each engine. The runtime
// kernel's guest (prism-code's evaluator with the model's program, as pinned in hosts/web/kernels/kernel.json) is
// compiled, instantiated and asked one request (`appwindow self yes`), 20 times each, in Chromium, Firefox and WebKit
// through Playwright, and once in Node. Medians and p95s, in milliseconds, as JSON on stdout.
//
//   node tools/bench/native/guest.mjs [--runs 20] > tools/bench/native/guest.json
import { readFile } from "node:fs/promises";
import { execSync } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArchiveAsync } from "../../../hosts/web/vendor/prism-code/src/index.mjs";

const runs = Number(process.argv[process.argv.indexOf("--runs") + 1]) || 20;
const shell = new URL("../../../hosts/web/", import.meta.url);
const pinned = JSON.parse(await readFile(new URL("kernels/kernel.json", shell), "utf8")).onDemand.find((k) => k.name === "runtime");
const parsed = await parseArchiveAsync(new Uint8Array(await readFile(new URL(pinned.holo, shell))));
const guest = parsed.sections.find((s) => s.kind === "guest").body;

// Runs in the page (and in Node): compile, instantiate and ask, each `runs` times, from a cold copy of the bytes.
async function measure({ bytes, runs }) {
  const g = new Uint8Array(bytes);
  const request = new TextEncoder().encode("appwindow self yes");
  const stats = (xs) => { const s = [...xs].sort((a, b) => a - b); return { median: +s[Math.floor(s.length / 2)].toFixed(3), p95: +s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)].toFixed(3) }; };
  const compile = [], instantiate = [], ask = [];
  let answer = "";
  for (let i = 0; i < runs; i += 1) {
    let t = performance.now(); const module = await WebAssembly.compile(g.slice()); compile.push(performance.now() - t);
    t = performance.now(); const instance = await WebAssembly.instantiate(module, {}); instantiate.push(performance.now() - t);
    t = performance.now();
    const e = instance.exports; const at = e.holo_alloc(request.length) >>> 0;
    new Uint8Array(e.memory.buffer, at, request.length).set(request);
    const packed = BigInt.asUintN(64, e.holo_run(at, request.length));
    answer = new TextDecoder().decode(new Uint8Array(e.memory.buffer, Number(packed >> 32n), Number(packed & 0xffffffffn)));
    ask.push(performance.now() - t);
  }
  return { compile: stats(compile), instantiate: stats(instantiate), ask: stats(ask), answer };
}

const out = { schema: "holospace/bench-guest/1", date: new Date().toISOString(), guest: { kernel: pinned.blake3, bytes: guest.length }, runs, engines: {} };
out.engines[`node ${process.versions.node}`] = await measure({ bytes: [...guest], runs });
const playwright = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs")).href);
for (const name of ["chromium", "firefox", "webkit"]) {
  const browser = await playwright[name].launch();
  const page = await browser.newPage();
  out.engines[`${name} ${browser.version()}`] = await page.evaluate(measure, { bytes: [...guest], runs });
  await browser.close();
}
process.stdout.write(JSON.stringify(out, null, 1) + "\n");
