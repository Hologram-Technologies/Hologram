// Builds vectors/vectors.wasm from vectors/src/lib.rs (Hologram's int8 kernel, pinned by git revision in Cargo.toml
// and by Cargo.lock), and writes vectors/wasm.mjs: the same bytes as base64 with their BLAKE3 label and a known answer,
// which vectors.mjs checks before it uses the module. Usage: node vectors/build.mjs (needs cargo and wasm32-unknown-unknown)
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { blake3Hex } from "../vendor/prism-code/src/blake3.mjs";
import { PROBE } from "../vectors.mjs";

const here = fileURLToPath(new URL("./", import.meta.url));
const run = (command, args, env = {}) => execFileSync(command, args, { cwd: here, encoding: "utf8", env: { ...process.env, ...env } }).trim();
run("cargo", ["build", "--release", "--target", "wasm32-unknown-unknown"], { RUSTFLAGS: "-C target-feature=+simd128" });
const wasm = new Uint8Array(await readFile(new URL("./target/wasm32-unknown-unknown/release/holospace_vectors.wasm", import.meta.url)));
const label = `blake3:${blake3Hex(wasm)}`;
await writeFile(new URL("./vectors.wasm", import.meta.url), wasm);
const rustc = run("rustc", ["--version"]);
await writeFile(new URL("./wasm.mjs", import.meta.url), [
  "// Written by vectors/build.mjs from vectors/src/lib.rs; do not edit. The bytes of vectors/vectors.wasm, as base64.",
  `// Built with ${rustc}, RUSTFLAGS="-C target-feature=+simd128", cargo build --release --target wasm32-unknown-unknown;`,
  "// Hologram-Technologies/hologram-compute at d63cce2cd245a42eb500909e4fae847bdb637363 (Apache-2.0 OR MIT).",
  `export const LABEL = ${JSON.stringify(label)};`,
  `export const SIZE = ${wasm.length};`,
  `// The known answer: the best rows of the probe (vectors.mjs PROBE), by the JavaScript reference.`,
  `export const ANSWER = ${JSON.stringify(PROBE().answer)};`,
  `export const BASE64 = ${JSON.stringify(Buffer.from(wasm).toString("base64"))};`,
  "",
].join("\n"));
console.log(`vectors/vectors.wasm and vectors/wasm.mjs written: ${wasm.length} bytes, ${label}`);
