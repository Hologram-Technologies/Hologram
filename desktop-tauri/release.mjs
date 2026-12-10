// The shell release the desktop app carries (docs/prompts/TAURI-GPUI-PROMPT.md 6.4, step 2a), so it opens offline on
// the same shell the site serves. The files are the ones the site's service worker keeps for offline use
// (shell/precache.json, `files` and `later`, written by `npm run precache`), each copied into dist/ beside a manifest,
// dist/release.json, that names every file by its κ (BLAKE3). The core is built over dist/: build.rs takes the
// manifest's own κ as the release root, and the core serves a file only when its bytes have the κ the manifest names
// (src/release.rs). Run after `npm run precache` in shell/:
//
//   node desktop-tauri/release.mjs           writes dist/ and prints the release root
//   node desktop-tauri/release.mjs --clean   removes it again (dist/ keeps only .gitkeep)
//
// Pages that run at an origin of their own, page.<κ> (window-frame-messenger.mjs), are carried under pages/<κ>/ and
// named in the same manifest; the core serves host page.<κ> from that folder and from nothing else. Messenger's view is
// built here from what shell/messenger/ carries (assemble.mjs, then check-carried.mjs, which must find no fault), when
// the shell has it; a development frame origin (MESSENGER_DEV_FRAMES) is refused in a release.
import { cp, mkdir, readFile, rm, writeFile, readdir, stat } from "node:fs/promises";
import { execFileSync } from "node:child_process";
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

/** The release's paths, as the site serves them (no leading "./"; the site's root is index.html). */
export function releasePaths(precache) {
  const all = [...(precache.files ?? []), ...(precache.later ?? [])].map((f) => (f === "./" ? "index.html" : f.replace(/^\.\//, "")));
  const paths = [...new Set(all)].sort();
  for (const p of paths) if (p === "" || p.startsWith("/") || p.split("/").some((part) => part === ".." || part === ".")) throw new Error(`a release path must be relative and plain: ${p}`);
  return paths;
}

/** The page the app opens: Hologram's window frame, which shows the chat (agents.html) and every other page inside it. */
export const ENTRY = "window-frame.html";

/** The manifest's bytes: one canonical form (sorted paths, no spacing), so its κ is the release's. */
export function manifestBytes(files, entry = ENTRY) {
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
  for (const page of [ENTRY, "agents.html"]) if (!files[page]) throw new Error(`the release has no ${page}, which the app opens`);
  for (const page of await ownPages()) {
    for (const path of await filesUnder(page.dir)) {
      const at = `pages/${page.kappa}/${path}`;
      if (at.split("/").some((part) => part === "" || part === ".." || part === ".")) throw new Error(`a page path must be relative and plain: ${at}`);
      const data = new Uint8Array(await readFile(join(page.dir, path)));
      files[at] = label(data);
      bytes += data.length;
      await mkdir(dirname(join(dist, at)), { recursive: true });
      await cp(join(page.dir, path), join(dist, at));
    }
    console.log(`page ${page.name}: page.${page.kappa}`);
  }
  const manifest = manifestBytes(files);
  await writeFile(join(dist, "release.json"), manifest);
  console.log(`release: ${Object.keys(files).length} files, ${(bytes / 1048576).toFixed(1)} MiB; root ${label(manifest)}`);
}

/** Every file under `dir`, as paths relative to it with "/" between parts, sorted. */
async function filesUnder(dir, at = "") {
  const out = [];
  for (const entry of await readdir(join(dir, at), { withFileTypes: true })) {
    const path = at ? `${at}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...(await filesUnder(dir, path)));
    else if (entry.isFile()) out.push(path);
  }
  return out.sort();
}

/** The pages with origins of their own this shell carries, each built and checked first: [{ name, kappa, dir }]. */
async function ownPages() {
  const messenger = join(shell, "messenger");
  if (!(await stat(join(messenger, "assemble.mjs")).catch(() => null))) return [];
  if (process.env.MESSENGER_DEV_FRAMES) throw new Error("MESSENGER_DEV_FRAMES is for development builds, never a release");
  const root = join(here, "..");
  execFileSync(process.execPath, [join(messenger, "assemble.mjs")], { cwd: root, stdio: ["ignore", "inherit", "inherit"] });
  const said = execFileSync(process.execPath, [join(messenger, "check-carried.mjs")], { cwd: root, encoding: "utf8" });
  // It exits 1 when it finds a fault, so execFileSync throws; its report, JSON, is the last thing it prints.
  const at = said.startsWith("{") ? 0 : said.lastIndexOf("\n{") + 1;
  const faults = JSON.parse(said.slice(at)).faults;
  if (!Array.isArray(faults) || faults.length) throw new Error(`Messenger's carried parts have faults: ${JSON.stringify(faults)}`);
  const { MESSENGER_KAPPA } = await import("../shell/window-frame-messenger.mjs");
  return [{ name: "messenger", kappa: MESSENGER_KAPPA, dir: join(messenger, "view") }];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
