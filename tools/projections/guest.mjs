// The differential gate's JavaScript side (tools/projections/vectors.py): every case asked of
//   the runtime kernel's guest (prism-code's evaluator with the model's program, as the shell opens it), and
//   the certified WebAssembly module built from LexLean's Rust crates (hosts/desktop/projections/wasm),
// each answer held to the rule table's. Exits 1 on the first difference, naming it.
//
//   node tools/projections/guest.mjs <cases.json> [--holo <runtime.holo>] [--wasm <app-words.wasm>]
//
// Without --holo, the runtime kernel pinned in hosts/web/kernels/kernel.json is asked. A built holo given with --holo is
// asked under its own label: the gate is then about the model in this tree, not the pin.
import { readFile } from "node:fs/promises";
import { loadKernels, kappa } from "../../hosts/web/kernel.mjs";

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
const { cases } = JSON.parse(await readFile(args[0], "utf8"));
const shell = new URL("../../hosts/web/", import.meta.url);

const pinned = JSON.parse(await readFile(new URL("kernels/kernel.json", shell), "utf8")).onDemand.find((k) => k.name === "runtime");
const holoBytes = new Uint8Array(await readFile(flag("--holo") ?? new URL(pinned.holo, shell)));
const pin = flag("--holo") ? kappa(holoBytes) : pinned.blake3;
// The runtime kernel opened as the one holo: every word answers from it.
const kernels = (await loadKernels({ holoBytes, pin })).withVectors(null);

let wasm = null;
if (flag("--wasm")) {
  const bytes = await readFile(flag("--wasm"));
  const { instance } = await WebAssembly.instantiate(bytes, {});
  wasm = { label: kappa(new Uint8Array(bytes)), exports: instance.exports };
}

const enc = new TextEncoder();
const dec = new TextDecoder();
/** The certified module's dispatch: the request line in, the answer out (hosts/desktop/projections/wasm/src/lib.rs). */
function certified(word, line) {
  const e = wasm.exports;
  const input = enc.encode(`${word} ${line}`);
  const at = e.alloc(input.length);
  new Uint8Array(e.memory.buffer, at, input.length).set(input);
  const status = e.dispatch(at, input.length);
  if (status !== 0) return `<status ${status}>`;
  return dec.decode(new Uint8Array(e.memory.buffer, e.out_ptr(), e.out_len()).slice());
}

let asked = 0;
for (const c of cases) {
  const guest = await kernels[c.word].decide(c.line);
  if (guest !== c.reason) { console.error(`guest: ${c.word} "${c.line}" answered ${guest}, the rule table says ${c.reason}`); process.exit(1); }
  if (wasm) {
    const got = certified(c.word, c.line);
    if (got !== c.reason) { console.error(`certified wasm: ${c.word} "${c.line}" answered ${got}, the rule table says ${c.reason}`); process.exit(1); }
    if (c.labels) {
      const code = wasm.exports[`judge_${c.word}`](...c.labels.map(BigInt));
      if (Number(code) !== c.answer) { console.error(`certified wasm judge: ${c.word} ${JSON.stringify(c.labels)} answered ${code}, the rule table says ${c.answer}`); process.exit(1); }
    }
  }
  asked += 1;
}
console.log(`${asked} cases: the guest (${pin.slice(0, 19)}…)${wasm ? ` and the certified module (${wasm.label.slice(0, 19)}…)` : ""} equal the rule table on every one`);
