// float-free: may a WebAssembly module run in Hologram, which computes with whole numbers only? The model answers
// (model/network/hub/app/src/IntegerOnly/Walk.lex.tex). This file decides nothing; what it does, and the row for each:
//   reads the bytes the model asks for and sends them with the state the model gave (the walk and its cuts: INT-08, INT-09);
//   names the module by the BLAKE3 of the file, computed here, which the exemption rows ask for (INT-04).
// That the bytes sent are that file's, at the place asked for, is not shown by the model: INT-10, open.
// It prints the answer, the file and its BLAKE3, the key an exemption row would need, and exits 1 unless every module's answer is "pass" or "exempt <row>".
// Usage: node float-free.mjs --hub <integer-only.holo> <file.wasm>...
import { readFileSync } from "node:fs";
import { blake3 } from "../../../hosts/web/vendor/prism-code/src/blake3.mjs";
import { loadArchive } from "../../../hosts/web/vendor/prism-code/src/index.mjs";

const [flag, holo, ...files] = process.argv.slice(2);
if (flag !== "--hub" || !files.length) throw new Error("usage: node float-free.mjs --hub <integer-only.holo> <file.wasm>...");
const model = await loadArchive(new Uint8Array(readFileSync(holo)), {});
if (model.identities?.verified !== true) throw new Error("the model is not the build it says it is");
const ask = async (words, bytes = []) => new TextDecoder().decode(await model.dispatch(Buffer.concat([Buffer.from(words), Buffer.from(bytes)])));

for (const file of files) {
  const bytes = readFileSync(file), kappa = Buffer.from(blake3(bytes)).toString("hex");
  let answer = await ask(`/int/open/${bytes.length}`);
  while (answer.startsWith("read ")) {
    const [, at, count, state] = answer.trim().split(" ");
    answer = await ask(`/int/step/${kappa}/${bytes.length}/${state}/`, bytes.subarray(+at, +at + +count));
  }
  console.log(`${answer.trim()} ${file} ${kappa}`);
  if (!/^(pass$|exempt )/m.test(answer)) process.exitCode = 1;
}
