// Fetches the @webcontainer/api release the bench drives, held to the integrity npm states for its tarball, and
// unpacks its dist/ into tools/bench/.cache/webcontainer-api/. Nothing here is shipped: the bench is a measurement, and
// WebContainers' own terms allow prototypes and measurements without a commercial licence.
import { createHash } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

export const WEBCONTAINER_API = Object.freeze({
  version: "1.6.4",
  tarball: "https://registry.npmjs.org/@webcontainer/api/-/api-1.6.4.tgz",
  integrity: "sha512-r9sHCXg1FcC1AMgppGwAc0vYWaQhqvg282cnsuPbJEzYnWifAdCVvg+8ngJUEHyHcomhJJp+/zuytite4ITHLw==",
});

const here = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(here, ".cache", "webcontainer-api");

/** The files of a tar archive, as { path: bytes } (regular files only). */
function untar(tar) {
  const files = new Map();
  for (let at = 0; at + 512 <= tar.length;) {
    const header = tar.subarray(at, at + 512);
    if (header.every((b) => b === 0)) break;
    const text = (from, length) => new TextDecoder().decode(header.subarray(from, from + length)).replace(/\0.*$/s, "");
    const name = text(345, 155) ? `${text(345, 155)}/${text(0, 100)}` : text(0, 100);
    const size = parseInt(text(124, 12).trim() || "0", 8);
    const type = String.fromCharCode(header[156] || 48);
    if (type === "0") files.set(name, tar.subarray(at + 512, at + 512 + size));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}

export async function fetchWebContainerApi() {
  const response = await fetch(WEBCONTAINER_API.tarball);
  if (!response.ok) throw new Error(`${WEBCONTAINER_API.tarball}: HTTP ${response.status}`);
  const gz = new Uint8Array(await response.arrayBuffer());
  const integrity = `sha512-${createHash("sha512").update(gz).digest("base64")}`;
  if (integrity !== WEBCONTAINER_API.integrity) throw new Error(`the tarball is not the pinned release: ${integrity}`);
  await rm(CACHE, { recursive: true, force: true });
  for (const [path, bytes] of untar(gunzipSync(gz))) {
    if (!path.startsWith("package/dist/")) continue;
    const out = join(CACHE, path.slice("package/dist/".length));
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, bytes);
  }
  return CACHE;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`@webcontainer/api ${WEBCONTAINER_API.version} in ${await fetchWebContainerApi()}`);
