// float-free: may a WebAssembly module run in Hologram, which computes with whole numbers only? The model answers
// (model/network/hub/app/src/IntegerOnly/, joined in model/foundation/integer-only/src/Path.lex.tex). This file decides nothing; what it does, and the row for each:
//   names the module by the BLAKE3 of the file, computed here, which the exemption rows ask for (INT-04);
//   sends the bytes the model asks for, with the state it gave (INT-08, INT-09) and the hashes it names (INT-10). The model computes
//   the address from them and refuses what is not that file's, so wrong bytes or a wrong hash here can only be refused.
// That the state sent back is the one the model gave is not shown: INT-11, open.
// The hashes are the model's own answers, one for each 16,384 bytes. They are kept in <hashes>/<BLAKE3 of the file> and built
// only when that file has none yet, which takes minutes for a file of 8 MB.
// It prints the answer, the file and its BLAKE3, the key an exemption row would need, and exits 1 unless the answer is "pass" or "exempt <row>".
// Usage: node float-free.mjs <integer-only.holo> <hashes> <file.wasm>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { blake3 } from "../../../hosts/web/vendor/prism-code/src/blake3.mjs";
import { loadArchive } from "../../../hosts/web/vendor/prism-code/src/index.mjs";

const [holo, hashes, file] = process.argv.slice(2), GROUP = 16384;
const bytes = readFileSync(file), kappa = Buffer.from(blake3(bytes)).toString("hex"), kept = `${hashes}/${kappa}`;
const model = await loadArchive(new Uint8Array(readFileSync(holo)), {});
if (model.identities?.verified !== true) throw new Error("the model is not the build it says it is");
const ask = async (words, ...parts) => new TextDecoder().decode(await model.dispatch(Buffer.concat([Buffer.from(words), ...parts])));
const raw = (hex) => Buffer.from(hex, "hex");

if (!existsSync(kept)) {
  const built = [];
  for (let at = 0; at < bytes.length; at += GROUP) built.push(await ask(`/int/leaf/${at / GROUP}/${bytes.length}/`, bytes.subarray(at, at + GROUP)));
  mkdirSync(hashes, { recursive: true });
  writeFileSync(kept, built.join("\n"));
}
// Every level of the file's tree but the top, each made by the model from the one below.
const levels = [readFileSync(kept, "utf8").split("\n")];
while (levels.at(-1).length > 2) {
  const below = levels.at(-1), above = [];
  for (let i = 0; i < below.length; i += 128) above.push(...(await ask("/int/pair/", ...below.slice(i, i + 128).map(raw))).match(/.{64}/g));
  levels.push(above);
}

let answer = await ask(`/int/open/${bytes.length}`);
while (answer.startsWith("read ")) {
  const [, at, count, names, state] = answer.trim().split(" ");
  const beside = [...names.matchAll(/(\d+)\.(\d+)/g)].map(([, level, index]) => raw(levels[level][index]));
  answer = await ask(`/int/held/${kappa}/${bytes.length}/${state}/`, ...beside, bytes.subarray(+at, +at + +count));
}
console.log(`${answer.trim()} ${file} ${kappa}`);
if (!/^(pass$|exempt )/m.test(answer)) process.exitCode = 1;
