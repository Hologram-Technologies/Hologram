// Writes precache.json: every file the shell serves, and a version that is
// the SHA-256 of their paths and bytes. Run after any change: `npm run precache`.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, relative, resolve } from "node:path";
import { TOOLCHAIN } from "./toolchain-pin.mjs";

const root = fileURLToPath(new URL("./", import.meta.url));
// What the page loads. The worker and everything it imports are one file, worker.bundle.mjs (bundle.mjs);
// the page's own modules and the machine's worker are few and stay as they are.
// index.html is the root, the homepage that boots on a Plymouth theme (home.mjs, plymouth/hologram); console.html is the kernel console, the shell page.
// view.html is the page a View is mounted in (view.mjs, mountView); trusted-types.mjs the pages' Trusted Types policy.
const ROOT_FILES = ["index.html", "old-webview.js", "modern-syntax.js", "home.mjs", "home.css", "desktop.mjs", "get-app.mjs", "front-app.mjs", "linux-entry.mjs", "linux-agent.mjs", "machine/native-base.json", "machine/ubuntu-base.json", "machine-display.mjs", "machine-native-display.mjs", "wallpaper.mjs", "account.mjs", "login.mjs", "qr.mjs", "wm.mjs", "desk.mjs", "q.mjs", "q/orb.mjs", "q/commands.mjs", "q/orb-192.webp", "q/orb-512.webp", "device.mjs", "panels.mjs", "lockscreen.mjs", "polite-locks.mjs", "enterprise.mjs", "feedback.mjs", "frame/source/identity/prism-id.mjs", "plymouth.mjs", "favicon.svg", "console.html", "shell.css", "shell.mjs", "worker-start.mjs", "backing.mjs", "worker.bundle.mjs", "view.mjs", "view.html", "trusted-types.mjs", "workspace.mjs", "machine-worker.mjs", "machine-ca.mjs", "machine-tls.wasm", "machine-tls.mjs", "display-rows.mjs", "machine-pieces.mjs", "machine-net.mjs", "machine-v64-worker.mjs", "boot-themes.mjs", "plymouth-themes.mjs", "boot-splash.html", "boot-splash.mjs", "boot-splash.css", "plymouth/themes.json"];
const TREES = ["kernels", "vendor/xterm", "plymouth/hologram"];
// The page that opens one app in its own holospace (space.html). It imports the library as its own
// modules, not as the bundle, so every module it can reach is listed: a module the page loads before
// the worker controls it would otherwise never be kept, and the page itself is a navigation, which is
// answered only from a whole release. The store's worker is started by address, so it is named here. So is the storage
// rules app, which the store asks when saved work cannot be read (KN-53): kept at install, since the first time it is
// asked may be with no network.
const HOST_PAGE = ["space.html", "space-start.mjs", "space.bundle.mjs", "space.mjs", "view.html", "store-worker.bundle.mjs", "session-worker.bundle.mjs", "kappa-rules/kappa-storage.holo", "origin.wasm"];
// The agent-first home (agents.html), which the root opens: its page as one module, the chat panel it frames (the
// editor extension's own panel files) and the secret worker it starts by address.
const HOME_PAGE = ["agents.html", "agents-start.mjs", "agents.bundle.mjs", "agents-panel.html", "agents-panel.css", "agents-panel-shim.js", "ide-extension/media/panel.js", "ide-extension/media/panel.css", "secret-worker.bundle.mjs"];
// linux-entry.mjs asks the fleet kernel for a machine's size (api.mjs, fleet.mjs), loaded when first asked.
const HOST_ENTRIES = ["space.mjs", "linux-entry.mjs"];
// What runs a program (the WASI host's worker and jco) and the terminal (terminal.mjs and xterm): loaded only when
// first used, so a first visit keeps none of it. They are listed apart, under `later`, with their sums: a release does
// not fetch them, keeps each as it is first asked, and takes from a held release each whose bytes it already has, so a
// browser that has run a program can run it offline after a deploy too.
// The link between a person's devices (link.mjs, its streams and the net kernel's asker) is loaded when device sync
// starts, so it is listed here too.
// names.html (names-page.mjs, the names kernel) is opened only by a person who goes to it, so it is under `later` too:
// the page, each module only it loads and its kernel are kept when first asked, and a first visit fetches none of them.
// linux-view.html (linux-view.mjs) is the Linux view alone, which the window frame holds in the app: opened only when a
// person opens the Linux tab, so it is kept when first asked, with its style sheet.
// catalog.html (the GitHub page) and project.html (the page that runs a repository) are opened the same way; the
// project page starts the kernel worker and the Node worker by address, and the GitHub page fetches its style and model.
const LATER_PAGES = ["names.html", "names.css", "machines.html", "linux-view.html", "linux-view.css", "catalog.html", "project.html"];
const LATER_ENTRIES = ["names-page.mjs", "machines-page.mjs", "linux-view.mjs", "catalog-page.mjs", "project.mjs"];
const LATER_KERNELS = ["kernels/holospace-names-kernel.holo", "kernels/holospace-door-kernel.holo"];
// An outside agent and the Linux machine (home.mjs, "Connect an agent to Linux…"): the bridge's modules are one bundle,
// agent-page.bundle.mjs, loaded only when the person asks. The app's release is exactly these lists, so a file a page
// loads later and that is named in none of them is not in the app at all: the app answered "Failed to fetch
// dynamically imported module" for this one (test/release-imports.test.mjs holds every such import to these lists).
// holospace.bundle.mjs is the same kind: the library's bundle (bundle.mjs), which home.mjs loads for its boot check and
// the desk's runtime only when asked. It is 1.2 MB, so it is kept when first used and not fetched before the page is up.
// page is Hologram's home page (the frame's Browser tab opens page/index.html): 17 MB with its games and wallet, so it
// is kept as it is first asked, and a first visit fetches none of it.
// What the desktop app carries besides the lists here, read by its release alone (hosts/desktop/release.mjs): on the
// website these are fetched when asked, and every visitor downloads the names in precache.json, so they are not in them.
// The app serves only its release, so a file a page fetches by address and that is named nowhere is not in the app: the
// home page's check of its boot (home.mjs, verifyBoot, with Lean's kernel, reprove.mjs), and what a project needs, the
// starter, the catalogue and the interface kit, the builder, the editor's terminal, and the tables the voice and the
// local model read by a computed address (models/, taken whole). Every file of the builder is kept beside the shell and named by
// toolchain/listing.json and each piece of Hologram's own model at this commit by self/index.json (self.mjs), so those
// are read from them and never written by hand. A release without one of these stops, so a builder file that
// was not kept here would stop it too.
const BOOT_CHECK = ["home/app.holo", "home/app.holo.json", "lean-kernel/lean-kernel.mjs", "lean-kernel/lean-kernel.wasm.gz", "lean-kernel/base.ndjson.gz"];
const PROJECT_FILES = ["starter/app.holo", "starter/workspace.json", "catalogue.json", "plugins/surface-kit.holo", "self/index.json", "machine/base.json", "agent-panel.bundle.mjs"];
const PROJECT_ENTRIES = ["toolchain.mjs", "toolchain-job.mjs", "terminal-session.mjs", "voice-tts-worker.mjs", "wasi/jco-pin.mjs", "terminal.mjs"];
const hex = (label) => label.slice("blake3:".length);
export async function appFiles() {
  const listing = JSON.parse(await readFile(join(root, TOOLCHAIN.listing), "utf8"));
  const builder = Object.values(listing.files).map((file) => `${TOOLCHAIN.kept}${hex(file.kappa)}`);
  return [...new Set([...BOOT_CHECK, ...PROJECT_FILES, TOOLCHAIN.listing, ...builder, ...(await closure(PROJECT_ENTRIES)), ...(await walk(join(root, "models"))), ...(await walk(join(root, "plymouth", "themes"))), ...(await walk(join(root, "media"))), ...(await walk(join(root, "frame/source/frame/backdrops"))).map((file) => file.replace("source/frame", "published"))])];
}
// Every file of Hologram's own model at this commit, index and pieces, as self.mjs has just written them: the app's
// release takes the folder whole, so "Hologram itself" opens this version and not whatever main is that day.
export const ownModel = () => walk(join(root, "self"));
const LATER = [...LATER_PAGES, ...LATER_KERNELS, "linux", "media/archivo-latin.woff2", "media/d-din.woff2", "media/d-din-bold.woff2", "media/ARCHIVO-OFL.txt", "media/D-DIN-OFL.txt", "catalog.css", "catalog.lex.tex", "kernel-worker.bundle.mjs", "agent-page.bundle.mjs", "holospace.bundle.mjs", "wasi-worker.bundle.mjs", "wasi-jco.bundle.mjs", "wasi/jco", "terminal.mjs", "terminal/xterm", "page", "link.mjs", "kappa-stream.mjs", "net-kernel.mjs", "port-share.mjs"];
// The frame the page shows (frame/build.mjs): its pointer and modules, fetched by address, so named here. Its
// immersive photos are fetched only when that theme is chosen, and are not kept ahead.
const FRAME = "frame/published";

/** Every module reachable from `entries` by an import of a relative address written out as text, static or dynamic. A file the site does not have (prism-code's Node-only parts) is left out. */
export async function closure(entries) {
  const seen = new Set();
  const visit = async (file) => {
    if (seen.has(file) || !existsSync(file)) return;
    seen.add(file);
    const text = await readFile(file, "utf8");
    const named = [...text.matchAll(/\bfrom\s*['"](\.[^'"]+)['"]/g), ...text.matchAll(/(?:^|\n)\s*import\s*['"](\.[^'"]+)['"]/g), ...text.matchAll(/\bimport\(\s*['"](\.[^'"]+)['"]\s*\)/g)];
    for (const match of named) await visit(resolve(dirname(file), match[1]));
  };
  for (const entry of entries) await visit(join(root, entry));
  return [...seen].map((file) => relative(root, file).split("\\").join("/"));
}

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(path)));
    else out.push(relative(root, path).split("\\").join("/"));
  }
  return out;
}

/** The paths kept, sorted. It reads no generated file, so it answers before the bundles are built. */
export async function listed() {
  const frame = existsSync(join(root, FRAME)) ? (await walk(join(root, FRAME))).filter((file) => !file.startsWith(`${FRAME}/backdrops/`)) : [];
  return [...new Set([...ROOT_FILES, ...HOST_PAGE, ...HOME_PAGE, ...(await closure(HOST_ENTRIES)), ...frame, ...(await Promise.all(TREES.map((tree) => walk(join(root, tree))))).flat()])].filter((file) => !LATER_KERNELS.includes(file)).sort();
}

/** The paths kept when first used (LATER), sorted: those the site has (the bundles are made by bundle.mjs). */
export async function later() {
  const out = [];
  for (const path of LATER) {
    const at = join(root, path);
    if (!existsSync(at)) continue;
    if (path.includes(".")) out.push(path);
    else out.push(...(await walk(at)).filter((file) => !/\/LICENSE[^/]*$/.test(file)));
  }
  return [...new Set([...out, ...(await closure(LATER_ENTRIES))])].sort();
}

export async function precache() {
  const listedFiles = await listed();
  const laterFiles = (await later()).filter((file) => !listedFiles.includes(file));
  const files = [...listedFiles, ...laterFiles];
  const hash = createHash("sha256");
  // The SHA-256 of each file, by the name it is kept under: a later release copies from a held one
  // every file whose bytes have not changed, and fetches only the rest.
  const sums = {};
  // "./" is the page under the name a visitor navigates to.
  const name = (file) => (file === "index.html" ? "./" : `./${file}`);
  for (const file of files) {
    const bytes = await readFile(join(root, file));
    hash.update(file).update("\0").update(bytes).update("\0");
    sums[name(file)] = createHash("sha256").update(bytes).digest("hex");
  }
  return { version: hash.digest("hex").slice(0, 16), files: ["./", ...listedFiles.filter((f) => f !== "index.html").map((f) => `./${f}`)], later: laterFiles.map((f) => `./${f}`), sums };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const manifest = await precache();
  await writeFile(join(root, "precache.json"), JSON.stringify(manifest, null, 1) + "\n");
  console.log(`precache.json: ${manifest.files.length} files, version ${manifest.version}`);
}
