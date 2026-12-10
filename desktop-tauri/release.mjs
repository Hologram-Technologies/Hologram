// The shell release the desktop app carries (docs/prompts/TAURI-GPUI-PROMPT.md 6.4, step 2a), so it opens offline on
// the same shell the site serves. The files are the ones the site's service worker keeps for offline use
// (shell/precache.json, `files` and `later`, written by `npm run precache`), each copied into dist/ beside a manifest,
// dist/release.json, that names every file by its κ (BLAKE3). The core is built over dist/: build.rs takes the
// manifest's own κ as the release root, and the core serves a file only when its bytes have the κ the manifest names
// (src/release.rs). Run after `npm run precache` in shell/:
//
//   node desktop-tauri/release.mjs           writes dist/ and prints the release root
//   node desktop-tauri/release.mjs --clean   removes it again (dist/ keeps only .gitkeep)
import { cp, mkdir, readFile, rm, writeFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { blake3Hex } from "../shell/hash.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const shell = join(here, "..", "shell");
const dist = join(here, "dist");
const label = (bytes) => `blake3:${blake3Hex(bytes)}`;
// The one file the repository keeps in dist/, so the core builds with no release at all (it then opens the site).
const KEEP = ".gitkeep";

async function clean() {
  for (const entry of await readdir(dist)) if (entry !== KEEP) await rm(join(dist, entry), { recursive: true, force: true });
}

/** What an app's own address is answered with in the app (src/hosts.rs): the preview site's files, and nothing else. */
export const APP_SITE = Object.freeze(["preview/site/index.html", "preview/site/__holospace-sw.js", "preview/site/__holospace/relay.html", "preview/site/__holospace/relay.mjs", "preview/site/__holospace/preview.mjs"]);

/** The release's paths, as the site serves them (no leading "./"; the site's root is index.html). */
export function releasePaths(precache) {
  const all = [...(precache.files ?? []), ...(precache.later ?? []), ...APP_SITE].map((f) => (f === "./" ? "index.html" : f.replace(/^\.\//, "")));
  const paths = [...new Set(all)].sort();
  for (const p of paths) if (p === "" || p.startsWith("/") || p.split("/").some((part) => part === ".." || part === ".")) throw new Error(`a release path must be relative and plain: ${p}`);
  return paths;
}

/** The manifest's bytes: one canonical form (sorted paths, no spacing), so its κ is the release's. */
export function manifestBytes(files, entry = "agents.html") {
  const sorted = Object.fromEntries(Object.keys(files).sort().map((p) => [p, files[p]]));
  return new TextEncoder().encode(JSON.stringify({ schema: "hologram/desktop-release/1", entry, files: sorted }));
}

async function main() {
  await clean();
  if (process.argv.includes("--clean")) return;
  const precache = JSON.parse(await readFile(join(shell, "precache.json"), "utf8"));
  const files = {};
  let bytes = 0;
  for (const path of releasePaths(precache)) {
    const data = new Uint8Array(await readFile(join(shell, path)));
    files[path] = label(data);
    bytes += data.length;
    await mkdir(dirname(join(dist, path)), { recursive: true });
    await cp(join(shell, path), join(dist, path));
  }
  if (!files["agents.html"]) throw new Error("the release has no agents.html, the page the app opens");
  const manifest = manifestBytes(files);
  await writeFile(join(dist, "release.json"), manifest);
  console.log(`release: ${Object.keys(files).length} files, ${(bytes / 1048576).toFixed(1)} MiB; root ${label(manifest)}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
