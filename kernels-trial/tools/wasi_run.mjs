// Runs a wasm32-wasip1 program in Node's V8, the engine Chrome runs WebAssembly with, inside a worker whose
// stack is set by the caller (the generated code recurses once per list element).
// Usage: node wasi_run.mjs <program.wasm> <data dir> <stack MB> <args...>   (the data dir is seen as /data)
import { Worker, isMainThread, workerData } from "node:worker_threads";
import { readFile } from "node:fs/promises";
import { WASI } from "node:wasi";
if (isMainThread) {
  const [wasm, dir, stack, ...args] = process.argv.slice(2);
  const w = new Worker(new URL(import.meta.url), { workerData: { wasm, dir, args }, resourceLimits: { stackSizeMb: Number(stack) } });
  w.on("error", (e) => { console.log("wasm: stopped: " + (e && e.message ? e.message : String(e))); process.exitCode = 1; });
} else {
  const { wasm, dir, args } = workerData;
  const wasi = new WASI({ version: "preview1", args: ["bench", ...args], env: {}, preopens: { "/data": dir } });
  const module = await WebAssembly.compile(await readFile(wasm));
  const instance = await WebAssembly.instantiate(module, wasi.getImportObject());
  wasi.start(instance);
}
