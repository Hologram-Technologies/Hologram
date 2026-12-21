// float-free: may a WebAssembly module run in Hologram, which computes with whole numbers only? The model answers
// (model/network/hub/app/src/IntegerOnly/, joined in model/foundation/integer-only/src/Path.lex.tex). This file decides nothing; what it does, and the row for each:
//   names the module by the BLAKE3 of the file, computed here, which the exemption rows ask for (INT-04);
//   sends the bytes the model asks for, with the state it gave (INT-08, INT-09) and the hashes it names (INT-10). The model computes
//   the address from them and refuses what is not that file's, so wrong bytes or a wrong hash here can only be refused.
// That the state sent back is the one the model gave is not shown: INT-11, open.
// The hashes are the model's own answers, one for each 16,384 bytes. With --tree they are kept in <dir>/<BLAKE3 of the file> and
// built only when that file has none yet.
// It prints the answer, the file and its BLAKE3, the key an exemption row would need, and exits 1 unless every module's answer is "pass" or "exempt <row>".
// Usage: node float-free.mjs --hub <integer-only.holo> [--tree <dir>] <file.wasm>...
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { blake3 } from "../../../hosts/web/vendor/prism-code/src/blake3.mjs";
import { loadArchive } from "../../../hosts/web/vendor/prism-code/src/index.mjs";

const GROUP = 16384, raw = (hex) => Buffer.from(hex, "hex");
const open = async (holo) => {
  const model = await loadArchive(new Uint8Array(readFileSync(holo)), {});
  if (model.identities?.verified !== true) throw new Error("the model is not the build it says it is");
  return async (words, ...bytes) => new TextDecoder().decode(await model.dispatch(Buffer.concat([Buffer.from(words), ...bytes])));
};
const groups = async (ask, bytes, from, step) => {
  const out = [];
  for (let g = from; g * GROUP < bytes.length; g += step) out.push([g, await ask(`/int/leaf/${g}/${bytes.length}/`, bytes.subarray(g * GROUP, (g + 1) * GROUP))]);
  return out;
};

if (!isMainThread) {
  const { holo, file, from, step } = workerData;
  parentPort.postMessage(await groups(await open(holo), readFileSync(file), from, step));
} else {
  const args = process.argv.slice(2), usage = "usage: node float-free.mjs --hub <integer-only.holo> [--tree <dir>] <file.wasm>...";
  if (args.shift() !== "--hub") throw new Error(usage);
  const holo = args.shift(), dir = args[0] === "--tree" ? args.splice(0, 2)[1] : undefined;
  if (!args.length) throw new Error(usage);
  const ask = await open(holo);

  const lowest = async (file, bytes, kappa) => {
    if (dir && existsSync(`${dir}/${kappa}`)) return readFileSync(`${dir}/${kappa}`, "utf8").split("\n");
    const step = Math.min(4, availableParallelism()), parts = await Promise.all(Array.from({ length: step }, (_, from) => new Promise((done, fail) => {
      new Worker(new URL(import.meta.url), { workerData: { holo, file, from, step } }).once("message", done).once("error", fail);
    })));
    const hashes = parts.flat().sort((a, b) => a[0] - b[0]).map(([, hash]) => hash);
    if (dir) { mkdirSync(dir, { recursive: true }); writeFileSync(`${dir}/${kappa}`, hashes.join("\n")); }
    return hashes;
  };
  // Every level of the file's tree but the top. A file of one group has no hash beside it.
  const tree = async (file, bytes, kappa) => {
    if (bytes.length <= GROUP) return [];
    const levels = [await lowest(file, bytes, kappa)];
    while (levels.at(-1).length > 2) {
      const below = levels.at(-1), above = [];
      for (let i = 0; i < below.length; i += 128) above.push(...(await ask("/int/pair/", ...below.slice(i, i + 128).map(raw))).match(/.{64}/g));
      levels.push(above);
    }
    return levels;
  };

  for (const file of args) {
    const bytes = readFileSync(file), kappa = Buffer.from(blake3(bytes)).toString("hex"), levels = await tree(file, bytes, kappa);
    let answer = await ask(`/int/open/${bytes.length}`);
    while (answer.startsWith("read ")) {
      const [, at, count, names, state] = answer.trim().split(" ");
      const hashes = names.slice(0, -1).split(",").filter(Boolean).map((name) => { const [level, index] = name.split("."); return raw(levels[level][index]); });
      answer = await ask(`/int/held/${kappa}/${bytes.length}/${state}/`, ...hashes, bytes.subarray(+at, +at + +count));
    }
    console.log(`${answer.trim()} ${file} ${kappa}`);
    if (!/^(pass$|exempt )/m.test(answer)) process.exitCode = 1;
  }
}
