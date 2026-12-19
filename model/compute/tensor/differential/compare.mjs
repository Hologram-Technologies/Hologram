// The model's projected κ, chunk κ and .holo seal against the shell's JavaScript, which follows the UOR Containers
// specification. Usage: node model/compute/tensor/differential/compare.mjs <kappa_diff binary>. Exit 1 on any difference.
import { toBlocks } from "../../../../hosts/web/kappa-blocks.mjs";
import { labelOfCid } from "../../../../hosts/web/kappa-cid.mjs";
import { blake3, toHex } from "../../../../hosts/web/hash.mjs";
import { execFileSync } from "node:child_process";
const bin = process.argv[2];
const pattern = (n, seed) => { const b = new Uint8Array(n); let x = seed; for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) >>> 0; b[i] = x >>> 24; } return b; };
const sizes = [0, 1, 5, 1023, 1024, 1025, 65536, 262143, 262144, 262145, 524288, 600000, 786433];
let fail = 0;
for (const n of sizes) {
  const bytes = pattern(n, n + 7);
  const [k, c] = execFileSync(bin, { input: bytes, maxBuffer: 1 << 20 }).toString().trim().split(" ");
  const jk = labelOfCid(toBlocks(bytes).root).label, jc = `blake3:${toHex(blake3(bytes))}`;
  const ok = k === jk && c === jc; if (!ok) fail++;
  console.log(ok ? "same" : "DIFFERS", n, k.slice(0, 24), jk.slice(0, 24));
}
// The .holo seal: a frame hologram-compute wrote, and the same with one byte changed.
const holo = Buffer.from("484f4c4f040000000100080000000000000022000000000000000200000000000000686963718fa1c20608568dce0a6b85972c479a85f585191314fefaff4fcf338f0198", "hex");
const sealed = execFileSync(bin, { input: holo }).toString().trim().split(" ")[2];
holo[35] ^= 1; const broken = execFileSync(bin, { input: holo }).toString().trim().split(" ")[2];
console.log("seal", sealed, "tampered", broken); if (sealed !== "true" || broken !== "false") fail++;
process.exit(fail ? 1 : 0);
