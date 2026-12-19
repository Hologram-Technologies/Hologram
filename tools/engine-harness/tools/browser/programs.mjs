// Publishes the engine's programs as κ objects for the tab: each program (a WebAssembly file) is cut into the UOR
// Containers block chain with a block list (hosts/web/kappa-tree.mjs), one file per block named by its CID, and one
// manifest block links them all under the engine's model (model/compute/engine/README.md says what else each one holds):
//   { kind: "hologram.engine-programs/1", model: <the model's semantic id>, programs: { <name>: Link(block list) } }
// The tab is given only the manifest's CID; it checks the manifest and every block of every program it loads.
// Usage: node programs.mjs <outdir> <model semantic id> <name>=<file> ...   (prints the manifest's CID)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { toTree } from "../../../../hosts/web/kappa-tree.mjs";
import { encode, cidOfBlock, Link } from "../../../../hosts/web/kappa-blocks.mjs";

const [out, model, ...pairs] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const programs = {};
for (const pair of pairs) {
  const [name, file] = pair.split("=");
  const { root, blocks } = toTree(new Uint8Array(readFileSync(file)));
  for (const [cid, bytes] of blocks) writeFileSync(join(out, cid), bytes);
  programs[name] = new Link(root);
  console.error(`programs: ${name} ${readFileSync(file).length} bytes as ${blocks.size} blocks, list ${root}`);
}
const manifest = encode({ kind: "hologram.engine-programs/1", model, programs });
const cid = cidOfBlock(manifest);
writeFileSync(join(out, cid), manifest);
console.log(cid);
