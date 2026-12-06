// Names the apt mirror apt-mirror.sh gathered: each file put into machine/dist/kappa/ under its BLAKE3 label, and the
// mirror's list ({ files: { <path the guest asks>: <label> } }, the form mirror-x64.mjs gives Alpine's) put there too.
// Its label is the machine record's `mirror`; machine-net.mjs serves the guest's port-80 requests from it.
//   node machine/debian/apt-mirror.mjs <mirror folder>       prints the list's label, writes machine/dist/apt-mirror.json
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { blake3Hex } from "../../vendor/prism-code/src/blake3.mjs";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const folder = process.argv[2];
await mkdir(at("../dist/kappa"), { recursive: true });
const put = async (bytes) => {
  const label = `blake3:${blake3Hex(new Uint8Array(bytes))}`;
  await writeFile(at(`../dist/kappa/${label.slice(7)}`), bytes);
  return label;
};
const files = {};
let bytes = 0;
for (const line of (await readFile(join(folder, "paths.txt"), "utf8")).split("\n").filter(Boolean)) {
  const [n, path] = line.split(" ");
  const content = await readFile(join(folder, "files", n));
  files[path] = await put(content);
  bytes += content.length;
}
const list = Buffer.from(JSON.stringify({ files: Object.fromEntries(Object.entries(files).sort()) }));
const label = await put(list);
const debs = Object.keys(files).filter((p) => p.endsWith(".deb")).length;
await writeFile(at("../dist/apt-mirror.json"), JSON.stringify({ label, files: Object.keys(files).length, debs, bytes }, null, 2) + "\n");
console.log(`apt mirror ${label}: ${Object.keys(files).length} files, ${debs} packages, ${(bytes / 1e6).toFixed(1)} MB`);
