// Pins the preview site (site/): writes manifest.mjs (each file's SHA-256 and BLAKE3, which a Holospace tab holds a
// zone's files to) and worker/files.mjs (the same bytes, carried in the Cloudflare Worker so it answers with no fetch
// of its own). The bytes published to IPFS are site/ as it stands; `node preview/build.mjs --check` says whether the
// pins are up to date with it, and changes nothing.
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { blake3Hex } from "../hash.mjs";
import { FILES } from "./route.mjs";

const at = (path) => new URL(path, import.meta.url);
const check = process.argv.includes("--check");
const manifest = {};
const bodies = {};
for (const path of Object.keys(FILES)) {
  const bytes = new Uint8Array(await readFile(at(`./site${path}`)));
  manifest[path] = { size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), blake3: await blake3Hex(bytes) };
  bodies[path] = new TextDecoder().decode(bytes);
}
const header = "// Written by preview/build.mjs from preview/site/: do not edit.\n";
const manifestText = `${header}export const PROTOCOL = "holospace-preview/1";\nexport const MANIFEST = Object.freeze(${JSON.stringify(manifest, null, 2)});\n`;
const filesText = `${header}export const BODIES = Object.freeze(${JSON.stringify(bodies, null, 2)});\n`;
const targets = [["./manifest.mjs", manifestText], ["./worker/files.mjs", filesText]];
let stale = [];
for (const [path, text] of targets) {
  const now = await readFile(at(path), "utf8").catch(() => null);
  if (now !== text) { stale.push(path); if (!check) await writeFile(at(path), text); }
}
if (check && stale.length) { console.error(`out of date with preview/site: ${stale.join(", ")} (run node preview/build.mjs)`); process.exit(1); }
console.log(check ? "preview pins are up to date" : `wrote ${stale.length ? stale.join(", ") : "nothing (up to date)"}`);
