// Runs a wasm32-wasip1 program in Node's V8, the engine Chrome runs WebAssembly with, on the main thread.
// Usage: node [--stack-size=N] wasi_run.mjs <program.wasm> <data dir> <args...>   (the data dir is seen as /data)
import { readFile } from "node:fs/promises";
import { WASI } from "node:wasi";
const [wasm, dir, ...args] = process.argv.slice(2);
const wasi = new WASI({ version: "preview1", args: ["bench", ...args], env: {}, preopens: { "/data": dir } });
try {
  const module = await WebAssembly.compile(await readFile(wasm));
  const instance = await WebAssembly.instantiate(module, wasi.getImportObject());
  wasi.start(instance);
} catch (e) {
  console.log("wasm: stopped: " + (e && e.stack ? e.stack.split("\n").slice(0, 6).join(" | ") : String(e)));
  process.exitCode = 1;
}
