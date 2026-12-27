// Writes worker.bundle.mjs, the shell worker and everything it imports as one file;
// holospace.bundle.mjs, the library (holospace.mjs), and store-worker.bundle.mjs, the worker the
// library's store starts on a page, the same way; and library.json, which names every file another
// site needs to carry the library, each by its BLAKE3 label, so that site can hold them to it.
// A returning visit loads one module instead of about thirty, which is most of what a start costs.
// The bundle is made from the files in this repository and is not kept in it; what it leaves out are
// the parts of prism-code that only run under Node, which the worker never reaches.
//
// Two things differ from the sources as they are imported one by one:
//   - The vendored reader's blake3.mjs and sha256.mjs are taken from hash.mjs, the same digests with the
//     same exports, computed by the pinned WebAssembly module where the browser can run it. The vendored
//     files are not edited; only what their importers inside the bundle resolve to.
//   - HOLOSPACE_BUILD is the build's label: the BLAKE3 of a listing of every source file the library's
//     bundle is made of, each by its own label. A verdict receipt (receipt.mjs) is valid only for the build
//     that wrote it, so a change to any of those files makes every receipt from before it absent.
// Usage: node bundle.mjs   (needs npx; esbuild is pinned below)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { current, embeddedInputs, header, labelOf, readInputs, textOf } from "./bundle-inputs.mjs";
import { fetchJco } from "./wasi/fetch-jco.mjs";
import { fetchXterm } from "./terminal/fetch-xterm.mjs";

const ESBUILD = "esbuild@0.25.10";
const NODE_ONLY = ["node:*", "./node.mjs", "./images-namespace.mjs", "./check.mjs", "./attest.mjs", "./verify-closure.mjs"];
const root = fileURLToPath(new URL("./", import.meta.url));

// Every bundle, its entry, and the defines it is built with beyond the build's label. The shell page's worker; space.html's
// page (space.mjs and all it imports, one request where there were about seventy, each a step deeper than the last); the
// library another page imports in one request; the workers the library starts; and the WASI host's worker (wasi.mjs starts
// one per job) with the transpiler it imports on first use: jco's files, fetched and held to their pins (wasi/jco-pin.mjs),
// its core modules served beside it from wasi/jco/.
// The last is the worker a Prism app's own page opens its holo in (frame/source/site/guest-worker.mjs), which holohub.io
// serves in that file's place. It is written beside its source, so gethologram.ai does not publish it.
const BUNDLES = [["worker.mjs", "worker.bundle.mjs"], ["space.mjs", "space.bundle.mjs"], ["agents.mjs", "agents.bundle.mjs"], ["agent-tab-page.mjs", "agent-tab.bundle.mjs"], ["holospace.mjs", "holospace.bundle.mjs"], ["store-worker.mjs", "store-worker.bundle.mjs"], ["node-worker.mjs", "node-worker.bundle.mjs"], ["session-worker.mjs", "session-worker.bundle.mjs"], ["kernel-worker.mjs", "kernel-worker.bundle.mjs"], ["agent-panel.mjs", "agent-panel.bundle.mjs"], ["agent-page.mjs", "agent-page.bundle.mjs"], ["secret-worker.mjs", "secret-worker.bundle.mjs"], ["wasi-worker.mjs", "wasi-worker.bundle.mjs", { WASI_JCO_ENTRY: JSON.stringify("./wasi-jco.bundle.mjs") }], ["wasi-jco.mjs", "wasi-jco.bundle.mjs"], ["frame/source/site/guest-worker.mjs", "frame/source/site/guest-worker.bundle.mjs"]];

// Each bundle opens with its inputs and their κ (bundle-inputs.mjs): a bundle whose listed inputs give the same κ now is
// left as it is, byte for byte, and only a bundle whose inputs changed is built again.
const bundler = `${ESBUILD} ${labelOf(new Uint8Array(await readFile(fileURLToPath(import.meta.url))))}`;
// The build's label, from what the library's bundle is made of: from the files its bundle lists, when they still give
// its κ; otherwise esbuild finds them below.
const buildOf = (paths) => labelOf(new TextEncoder().encode(JSON.stringify({ schema: "holospace/build/1", sources: readInputs(root, paths).inputs })));
const remembered = (() => {
  let had;
  try { had = embeddedInputs(readFileSync(join(root, "holospace.bundle.mjs"))); } catch { return null; }
  if (!had || !readInputs(root, had.paths)) return null;
  const build = buildOf(had.paths);
  return current(root, { bundler, entry: "holospace.mjs", out: "holospace.bundle.mjs", define: { HOLOSPACE_BUILD: JSON.stringify(build) } }) ? build : null;
})();
const isCurrent = (build, [entry, out, extra = {}]) => current(root, { bundler, entry, out, define: { HOLOSPACE_BUILD: JSON.stringify(build), ...extra } });
// jco's files are inputs of the WASI bundles: fetched (held to their pins) before anything is judged current.
await fetchJco();
const allCurrent = remembered !== null && BUNDLES.every((b) => isCurrent(remembered, b));

// esbuild's plugin API is in its package, not its command: run again under npx with the pinned package on PATH. Not
// needed when every bundle is current: nothing is built.
if (!allCurrent && process.env.HOLOSPACE_BUNDLE !== "inner") {
  execFileSync("npx", ["--yes", "-p", ESBUILD, "node", "bundle.mjs"], { cwd: root, stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, HOLOSPACE_BUNDLE: "inner" } });
  process.exit(0);
}

let build = remembered;
const tally = { built: [], current: [] };
if (allCurrent) tally.current.push(...BUNDLES.map(([, out]) => out));
else {
  const esbuild = await (async () => {
    const version = ESBUILD.slice(ESBUILD.indexOf("@") + 1);
    for (const bin of (process.env.PATH ?? "").split(process.platform === "win32" ? ";" : ":")) {
      const at = join(dirname(bin), "esbuild", "package.json");
      if (bin.endsWith(`node_modules${sep}.bin`) && existsSync(at) && JSON.parse(await readFile(at, "utf8")).version === version) return import(pathToFileURL(join(dirname(at), "lib", "main.js")).href);
    }
    throw new Error(`${ESBUILD} is not on the PATH npx gave`);
  })();
  const HASH = join(root, "hash.mjs");
  const VENDORED = new Set([join(root, "vendor", "prism-code", "src", "blake3.mjs"), join(root, "vendor", "prism-code", "src", "sha256.mjs")]);
  // The vendored digests, wherever they are imported from, resolve to hash.mjs; hash.mjs itself takes the vendored ones as its fallback.
  const hashing = {
    name: "holospace-hash",
    setup(b) {
      b.onResolve({ filter: /(blake3|sha256)\.mjs$/ }, (args) => {
        const target = join(args.resolveDir, args.path);
        if (!VENDORED.has(target) || args.importer === HASH) return undefined;
        return { path: HASH };
      });
      // The frame's worker names prism-code by the folder a page serves it from; here it is the vendored one.
      b.onResolve({ filter: /^\.\/worker-runtime\// }, (args) => (args.importer === join(root, "frame", "source", "site", "guest-worker.mjs") ? { path: join(root, "vendor", "prism-code", "src", args.path.slice("./worker-runtime/".length)) } : undefined));
    },
  };
  const options = (entry, out, define = {}) => ({ entryPoints: [join(root, entry)], outfile: join(root, out), bundle: true, format: "esm", target: "es2022", logLevel: "warning", external: NODE_ONLY, plugins: [hashing], define, write: false, metafile: true });
  const pathsOf = (metafile) => Object.keys(metafile.inputs).map((p) => relative(root, join(root, p)).split(sep).join("/")).sort();
  if (build === null) {
    const probe = await esbuild.build(options("holospace.mjs", "holospace.bundle.mjs"));
    build = buildOf(pathsOf(probe.metafile));
  }
  for (const b of BUNDLES) {
    const [entry, out, extra = {}] = b;
    if (isCurrent(build, b)) { tally.current.push(out); continue; }
    const define = { HOLOSPACE_BUILD: JSON.stringify(build), ...extra };
    const result = await esbuild.build(options(entry, out, define));
    const paths = pathsOf(result.metafile);
    await writeFile(join(root, out), header(textOf(root, { bundler, entry, define, paths })) + result.outputFiles[0].text);
    tally.built.push(out);
  }
}
// The terminal's xterm.js, fetched and held to its pins (terminal/xterm-pin.mjs) into terminal/xterm/. It is in no
// bundle: terminal.mjs loads it when a terminal is first opened, and checks each file against its label again.
await fetchXterm();

/** The files a site copies to carry the library, in the folder it gives openHolospace as `base`. */
// The kernel holos are the ones the pin names: the Holospace kernel and each on-demand kernel beside it.
const pinnedKernels = JSON.parse(await readFile(new URL("kernels/kernel.json", import.meta.url), "utf8"));
const LIBRARY_FILES = ["holospace.bundle.mjs", "store-worker.bundle.mjs", "session-worker.bundle.mjs", "kappa-rules/kappa-storage.holo", "kernels/kernel.json", pinnedKernels.holo, ...(pinnedKernels.onDemand ?? []).map((kernel) => kernel.holo)];
const git = (...args) => { try { return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim(); } catch { return null; } };
const files = [];
for (const path of LIBRARY_FILES) {
  const bytes = new Uint8Array(await readFile(new URL(path, import.meta.url)));
  files.push({ path, blake3: labelOf(bytes), size: bytes.length });
}
const library = {
  schema: "holospace/library/1",
  repository: "https://github.com/Hologram-Technologies/holospace",
  // The commit the files were built from; `clean` is false when the tree held changes not in it.
  commit: git("rev-parse", "HEAD"),
  clean: git("status", "--porcelain") === "",
  entry: "holospace.bundle.mjs",
  // The label of the sources the library is built from: what a verdict receipt is bound to.
  build,
  // Where the library keeps bytes in the importing origin's storage, so another store there can keep clear.
  storage: { opfs: "holospace-store", cache: "holospace-store" },
  files,
};
await writeFile(new URL("library.json", import.meta.url), JSON.stringify(library, null, 1) + "\n");
console.log(`bundles: built ${tally.built.join(", ") || "none"}; inputs unchanged ${tally.current.length}; library.json written; build ${build}`);
