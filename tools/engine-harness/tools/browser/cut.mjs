// Cuts a file into the UOR Containers block chain and a κ block list over it (hosts/web/kappa-tree.mjs), one file per
// block named by its CID, so a page can fetch the blocks by κ and check each one. Prints the list's root CID.
// Usage: node cut.mjs <file> <outdir>
import { openSync, readSync, fstatSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { toTreeStreaming } from "../../../../hosts/web/kappa-tree.mjs";

const [file, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const fd = openSync(file, "r"), size = fstatSync(fd).size;
const readRange = async (from, to) => { const b = Buffer.alloc(to - from); readSync(fd, b, 0, b.length, from); return new Uint8Array(b.buffer, b.byteOffset, b.length); };
let n = 0;
const t = performance.now();
const { root, chain, count } = await toTreeStreaming(size, readRange, (cid, bytes) => { writeFileSync(join(out, cid), bytes); n += 1; });
console.error(`cut: ${size} bytes into ${n} blocks and list nodes in ${((performance.now() - t) / 1000).toFixed(1)} s; chain ${chain}`);
console.log(root);
