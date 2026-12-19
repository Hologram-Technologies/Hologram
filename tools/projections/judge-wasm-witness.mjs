// The judge's WebAssembly module held to its native build: every request the model can be asked, and the refused
// ones, one answer each. Also what the module is: no import, `judge` and its memory the only exports. Writes the
// module's pin (its BLAKE3 label, as hosts/web/kernel.mjs names bytes). Exits 1 on the first difference, naming it.
//
//   node tools/projections/judge-wasm-witness.mjs <judge.wasm> <native vectors.txt> <crate dir> <pin.json>
import { readFile, writeFile } from "node:fs/promises";
import { kappa } from "../../hosts/web/kernel.mjs";

const [wasmPath, vectorsPath, crateDir, pinPath] = process.argv.slice(2);
const fail = (why) => { console.error(`judge-wasm-witness: ${why}`); process.exit(1); };
if (!pinPath) fail("usage: judge-wasm-witness.mjs <judge.wasm> <native vectors.txt> <crate dir> <pin.json>");
const bytes = new Uint8Array(await readFile(wasmPath));
const module = await WebAssembly.compile(bytes);
const imports = WebAssembly.Module.imports(module);
if (imports.length) fail(`the module imports ${imports.map((i) => `${i.module}.${i.name}`).join(", ")}`);
const exports = WebAssembly.Module.exports(module).map((e) => `${e.name}:${e.kind}`).sort().join(" ");
if (exports !== "judge:function memory:memory") fail(`the module exports ${exports}`);
const { judge } = (await WebAssembly.instantiate(module, {})).exports;

// The count the crate's own typed program gives: a vectors file that is short, or empty, is not a pass.
const pkg = JSON.parse(await readFile(`${crateDir}/package.json`, "utf8"));
const fn = pkg.program.functions[pkg.exports.find((e) => e.name === "run").function];
const sizes = pkg.program.adts[fn.types[0].index].constructors[0].map((f) => pkg.program.adts[f.index].constructors.length);
const answers = pkg.program.adts[fn.result.index].constructors.length;
const requests = sizes.reduce((a, b) => a * b, 1), all = sizes.reduce((a, b) => a * (b + 1), 1);

const lines = (await readFile(vectorsPath, "utf8")).split("\n").filter(Boolean);
if (lines.length !== all) fail(`${lines.length} vectors, the crate's program gives ${all}`);
let answered = 0;
for (const line of lines) {
  const numbers = line.split(" ").map(Number), native = numbers.pop();
  const got = judge(...numbers) >>> 0;
  if (got !== native) fail(`judge(${numbers.join(", ")}): the module answers ${got}, the native build ${native}`);
  const inside = numbers.every((n, i) => n < sizes[i]);
  if (inside !== (native < answers)) fail(`judge(${numbers.join(", ")}) answers ${native}`);
  if (inside) answered += 1;
}
if (answered !== requests) fail(`${answered} requests answered, the model has ${requests}`);

const provenance = JSON.parse(await readFile(`${crateDir}/provenance.json`, "utf8"));
const pin = { wasm: `${pkg.name}.wasm`, blake3: kappa(bytes), bytes: bytes.length, rustc: process.env.RUST_TOOLCHAIN ?? null, program: provenance.program, source: process.env.GITHUB_SHA ?? null };
await writeFile(pinPath, JSON.stringify(pin, null, 1) + "\n");
console.log(`${requests} requests and ${all - requests} refused: the module and the native build agree`);
console.log(pin);
