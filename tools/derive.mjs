// Everything in this repository that is derived from sources, derived again by one command, so a merge never has a
// derived file resolved by hand. A kernel's holo, its pin in shell/kernels/kernel.json, its CONFORMANCE.md, the agent,
// voice and net kernels' rendered routers, shell/kernel-modules.json and the shell's bundles (built, never committed) are each a pure
// function of sources: when two branches both change them, the merge takes the base's and this derives them again.
//
//   node tools/derive.mjs [--base origin/main] [--resolve] [--check]
//   node tools/derive.mjs --compose <manifest.json> [--base origin/main] [--into <dir>]
//
//   --resolve  in a merge that stopped: take the base's side of every conflicted derived file (its sources are what
//              decide it, not either side's bytes), and stop if a conflict remains in a source a person must resolve.
//   --check    derive nothing; exit 1 naming each kernel whose sources differ from the base's while its pin does not.
//   --compose  a combined test build of many branches: a new worktree at the base (--into, or one beside this checkout
//              named by the manifest's κ), each listed commit merged into it in turn, sources only. A derived file that
//              conflicts is taken from the base, and when every branch is in, the composed tree's own derive writes them
//              all again. A branch whose sources conflict is left out, and its conflicting paths are reported. The
//              manifest is { "<branch or ref>": "<head commit>", ... }; exit 1 when a branch was left out.
//
// A kernel whose folder is the base's, byte for byte, keeps the base's holo and pin (the same sources build the same
// holo); any other kernel is rendered, built and verified by the pinned prism-code, and pinned. Building is fast when
// prism-code's proof store holds the proofs: Lean's kernel still judges every one.
//
// For CI, beside those:
//   --render   render the routers of the kernels this branch must build, and build nothing (derive.yml, before --kappa).
//   --kappa    print each kernel's κ as <name>=<hex>, and json=<all of them>, for $GITHUB_OUTPUT.
//   --reused <name> <κ>   print reused=true when a verified build of that κ is kept in the kernel's app/.prism.
//   --record   keep the record of each verified build of this run (KERNEL_KAPPA: --kappa's json, taken before building).
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArchive } from "../shell/vendor/prism-code/src/archive.mjs";
import { blake3Hex } from "../shell/vendor/prism-code/src/blake3.mjs";
import { scopedKappa } from "../.github/ci-kappa.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2);
const base = args.includes("--base") ? args[args.indexOf("--base") + 1] : "origin/main";
const sh = (cmd, argv, opts = {}) => execFileSync(cmd, argv, { cwd: ROOT, encoding: "utf8", ...opts });
const run = (cmd, argv, cwd = ROOT) => {
  const r = spawnSync(cmd, argv, { cwd, stdio: "inherit", shell: process.platform === "win32" });
  if (r.status !== 0) throw new Error(`${cmd} ${argv.join(" ")} (in ${cwd}) exited ${r.status}`);
};

/** The pinned kernels: where each is built from and the generator that renders its router, if one does. */
export const KERNELS = Object.freeze([
  { name: "launch", dir: ".", render: null, check: null },
  { name: "work", dir: "work", render: null, check: null },
  { name: "runtime", dir: "runtime", render: null, check: "runtime", router: "app/src/HolospaceRuntime.lex.tex" },
  { name: "agent", dir: "agent", render: "agent_kernel.py", check: "agent" },
  { name: "voice", dir: "voice", render: "voice_kernel.py", check: "voice" },
  { name: "net", dir: "net", render: "net_kernel.py", check: null },
  { name: "fleet", dir: "fleet", render: "fleet_kernel.py", check: "fleet" },
  { name: "names", dir: "names", render: "names_kernel.py", check: "names" },
  // Hologram's interface model: its one entry answers the desk word (the desk's step and view, shell/wm.mjs's model)
  // the panel word (the AI settings panel's step and view, shell/agent-panel.mjs's model) and the side word (the home
  // sidebar's step and view, shell/agents-side.mjs's model) and the card word (the agents list's card, shell/agents-roster.mjs's).
  { name: "ui", dir: "ui", render: null, check: null, words: ["desk", "panel", "side", "card", "window", "rules", "match", "wake", "means", "dock", "home", "rooms", "set", "fit", "keys"], holo: "kernels/hologram-ui.holo" },
]);

/** Paths that are derived, never resolved by hand (git pathspec globs, from the repository's root). */
export const DERIVED = Object.freeze([
  "shell/kernels/*.holo", "shell/kernels/kernel.json", "shell/kernel-modules.json", "shell/*.bundle.mjs",
  "CONFORMANCE.md", "*/CONFORMANCE.md",
  "agent/app/src/HolospaceAgent.lex.tex", "voice/app/src/HolospaceVoice.lex.tex", "net/app/src/HolospaceNet.lex.tex", "fleet/app/src/HolospaceFleet.lex.tex",
  "names/app/src/HolospaceNames.lex.tex",
]);
export const derived = (path) => DERIVED.some((glob) => new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*")}$`).test(path));

const pins = () => JSON.parse(readFileSync(join(ROOT, "shell/kernels/kernel.json"), "utf8"));
const entryOf = (json, name) => (name === "launch" ? json : json.onDemand.find((k) => k.name === name));
const baseFile = (path) => { try { return sh("git", ["show", `${base}:${path}`]); } catch { return null; } };
// The launch kernel's project is the repository's root: its model is app/, model/, features/ and prism.toml.
const sourcesOf = (dir) => (dir === "." ? ["app", "model", "features", "prism.toml"] : [dir]);
const sameAsBase = (dir) => sourcesOf(dir).every((p) => spawnSync("git", ["diff", "--quiet", base, "--", p], { cwd: ROOT }).status === 0);

function resolve() {
  const conflicted = sh("git", ["diff", "--name-only", "--diff-filter=U"]).split("\n").filter(Boolean);
  const mine = conflicted.filter(derived), theirs = conflicted.filter((p) => !derived(p));
  // This branch's side of kernel.json, read while the merge still holds it.
  const ourPins = mine.includes("shell/kernels/kernel.json") ? JSON.parse(sh("git", ["show", ":2:shell/kernels/kernel.json"])) : null;
  for (const path of mine) { sh("git", ["checkout", "--theirs", "--", path]); sh("git", ["add", "--", path]); }
  // The base's kernel.json does not know a kernel this branch added: its entry (where its holo lives, its words) is
  // carried over from this branch's side, and derive below builds and pins it.
  if (ourPins) {
    const json = pins();
    const added = (ourPins.onDemand ?? []).filter((k) => !json.onDemand.some((t) => t.name === k.name));
    if (added.length) {
      json.onDemand.push(...added);
      writeFileSync(join(ROOT, "shell/kernels/kernel.json"), `${JSON.stringify(json, null, 1)}\n`);
      sh("git", ["add", "--", "shell/kernels/kernel.json"]);
      console.log(`kernel.json: kept this branch's own kernels: ${added.map((k) => k.name).join(", ")}`);
    }
  }
  if (mine.length) console.log(`derived, taken from ${base} to be derived again: ${mine.join(", ")}`);
  if (theirs.length) { console.error(`resolve these sources first, then run this again:\n  ${theirs.join("\n  ")}`); process.exit(2); }
}

function check() {
  const now = pins(), was = JSON.parse(baseFile("shell/kernels/kernel.json") ?? "{}");
  const stale = KERNELS.filter((k) => !sameAsBase(k.dir) && entryOf(now, k.name)?.blake3 === entryOf(was, k.name)?.blake3);
  for (const k of stale) console.error(`${k.name}: its sources (${k.dir}) differ from ${base}'s and its pin does not: run node tools/derive.mjs`);
  process.exit(stale.length ? 1 : 0);
}

// A build's inputs, by κ: the kernel's sources as they stand (after its router is rendered) and the pinned prism-code,
// which carries LexLean. What the build writes back into the sources (CONFORMANCE.md, lexlean.lock) is left out of the
// κ and kept with the holo, so a merge that took the base's copies of them still finds the build its sources make. A
// kernel whose inputs a build on this machine already had is not built again: its holo, pin and written files come
// from the cache, the holo held to the label it was pinned at.
export const INPUTS_SCHEME = "holospace/derive-inputs/1";
const WRITTEN = (path) => /(^|\/)(CONFORMANCE\.md|lexlean\.lock)$/.test(path);
// Never in a gate: under CI (or HOLOSPACE_DERIVE_CACHE=off) every kernel whose sources differ from the base is built.
const CACHE = process.env.CI || process.env.HOLOSPACE_DERIVE_CACHE === "off" ? null : process.env.HOLOSPACE_DERIVE_CACHE ?? join(homedir(), ".cache", "holospace-derive");
const filesOf = (k) => [...new Set(sh("git", ["ls-files", "-co", "--exclude-standard", "-z", "--", ...sourcesOf(k.dir)]).split("\0").filter(Boolean))].filter((f) => existsSync(join(ROOT, f))).sort();
/** The κ of a kernel's build inputs. */
export function inputsOf(k, prismCode) {
  const lines = filesOf(k).filter((f) => !WRITTEN(f)).map((f) => `${f}\t${blake3Hex(readFileSync(join(ROOT, f)))}`);
  return `blake3:${blake3Hex(new TextEncoder().encode(`${INPUTS_SCHEME}\nkernel ${k.name}\nprism-code ${prismCode}\n${lines.join("\n")}\n`))}`;
}
function fromCache(entry, inputs) {
  if (!CACHE) return false;
  const at = join(CACHE, inputs.slice("blake3:".length));
  let pin;
  try { pin = JSON.parse(readFileSync(join(at, "pin.json"), "utf8")); } catch { return false; }
  const holo = readFileSync(join(at, "kernel.holo"));
  if (parseArchive(holo).kappa !== pin.blake3) return false;
  writeFileSync(join(ROOT, "shell", entry.holo), holo);
  for (const f of pin.files) writeFileSync(join(ROOT, f), readFileSync(join(at, "files", f)));
  Object.assign(entry, { blake3: pin.blake3, sha256: pin.sha256, vectors: pin.vectors });
  return true;
}
function toCache(k, entry, inputs) {
  if (!CACHE) return;
  const at = join(CACHE, inputs.slice("blake3:".length));
  const files = filesOf(k).filter(WRITTEN);
  for (const f of files) { mkdirSync(dirname(join(at, "files", f)), { recursive: true }); copyFileSync(join(ROOT, f), join(at, "files", f)); }
  mkdirSync(at, { recursive: true });
  copyFileSync(join(ROOT, "shell", entry.holo), join(at, "kernel.holo"));
  writeFileSync(join(at, "pin.json"), JSON.stringify({ blake3: entry.blake3, sha256: entry.sha256, vectors: entry.vectors, files }));
}

// What CI keeps of a kernel: its verified build, under the κ of that build's inputs, so a run with the same inputs
// fetches it instead of building and proving it again. pages.yml builds and verifies every kernel on main and keeps
// each there, from main only: a pull request's build is never evidence for another branch. derive.yml and pages on a
// pull request fetch it. The κ (scopedKappa, .github/ci-kappa.mjs) is of git's content address of the kernel's sources
// as they stand (its router already rendered, so a stale router never finds another router's build), what its build
// writes back among them (CONFORMANCE.md, lexlean.lock), the generator that renders its router and the modules that one
// imports (its pinned words come from there), and the tools the build ran on: prism-code, and the Node.js and zlib that
// ran it. The runner image is left out: prism-code runs in Node.js alone. A build is kept only when it left its sources
// as they were, so the sources a κ names are the ones its build proved.
export const PASS_SCHEME = "holospace/kernel-pass/1";
const WORDS_DIR = "tools/kernel-words";
const prismCodeOf = (root = ROOT) => JSON.parse(readFileSync(join(root, "shell/toolchain/listing.json"), "utf8")).prismCode.version;
/** The generator that renders a kernel's router, and every module of tools/kernel-words it imports. */
function generatorOf(k, root = ROOT) {
  if (!k.render) return [];
  const seen = new Set(), todo = [k.render];
  while (todo.length) {
    const file = todo.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const m of readFileSync(join(root, WORDS_DIR, file), "utf8").matchAll(/^(?:from\s+(\w+)\s+import|import\s+([\w ,]+))/gm)) {
      for (const mod of (m[1] ?? m[2]).split(",").map((s) => s.trim().split(/\s+/)[0])) if (existsSync(join(root, WORDS_DIR, `${mod}.py`))) todo.push(`${mod}.py`);
    }
  }
  return [...seen].sort().map((f) => `${WORDS_DIR}/${f}`);
}
// The launch kernel's build writes the repository's own CONFORMANCE.md, outside its sources.
const kappaPaths = (k, root = ROOT) => [...sourcesOf(k.dir), ...(k.dir === "." ? ["CONFORMANCE.md"] : []), ...generatorOf(k, root)];
/** git's tree of the working tree as it stands, ignored files left out, written from a copy of the index. */
function worktreeTree(root) {
  const tmp = mkdtempSync(join(tmpdir(), "derive-kappa-"));
  const index = resolvePath(root, execFileSync("git", ["rev-parse", "--git-path", "index"], { cwd: root, encoding: "utf8" }).trim());
  const env = { ...process.env, GIT_INDEX_FILE: join(tmp, "index") };
  const git = (...argv) => execFileSync("git", argv, { cwd: root, encoding: "utf8", env }).trim();
  try {
    if (existsSync(index)) copyFileSync(index, env.GIT_INDEX_FILE);
    git("add", "-A", "--", ".");
    return git("write-tree");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
const objectIdAt = (root, tree, path) => {
  const r = spawnSync("git", ["rev-parse", "--verify", "--quiet", `${tree}:${path}`], { cwd: root, encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : "absent";
};
export const toolsOf = (prismCode) => `prism-code ${prismCode} node ${process.versions.node} zlib ${process.versions.zlib}`;
/** Each kernel's κ, by name: blake3:<hex>. */
export function kernelKappas({ kernels = KERNELS, root = ROOT, prismCode = prismCodeOf(root) } = {}) {
  const tree = worktreeTree(root);
  return Object.fromEntries(kernels.map((k) => [k.name, scopedKappa({ scope: `kernel-${k.name}`, entries: kappaPaths(k, root).map((p) => [p, objectIdAt(root, tree, p)]), image: toolsOf(prismCode) })]));
}
const passFile = (k, root) => join(root, k.dir, "app/.prism/kernel-pass.json");
const sha256Of = (bytes) => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
const builtHolo = (k, entry, root = ROOT) => [join(root, k.dir, "app/.prism/build", basename(entry.holo)), join(root, k.dir, ".prism/build", basename(entry.holo))].find(existsSync);
/** The verified build kept for `kappa`: only when its record names this kernel and this κ and its holo is the bytes of its label. */
export function passOf(k, kappa, root = ROOT) {
  let pass;
  try { pass = JSON.parse(readFileSync(passFile(k, root), "utf8")); } catch { return null; }
  if (pass?.scheme !== PASS_SCHEME || pass.kernel !== k.name || pass.kappa !== kappa) return null;
  if (typeof pass.holo !== "string" || !pass.holo.startsWith("app/.prism/") || pass.holo.split("/").includes("..")) return null;
  const at = join(root, k.dir, pass.holo);
  if (!existsSync(at)) return null;
  const bytes = readFileSync(at);
  let label;
  try { label = parseArchive(bytes).kappa; } catch { return null; }
  return label === pass.blake3 && sha256Of(bytes) === pass.sha256 ? { ...pass, path: at } : null;
}
/** Keeps the record of a verified build of `kappa`, beside it in the kernel's app/.prism. */
export function keepPass(k, kappa, built, vectors, root = ROOT) {
  const bytes = readFileSync(built);
  const { GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: id, GITHUB_SHA: sha } = process.env;
  const pass = { scheme: PASS_SCHEME, kernel: k.name, kappa, holo: relative(join(root, k.dir), built).replace(/\\/g, "/"), blake3: parseArchive(bytes).kappa, sha256: sha256Of(bytes), vectors, built: id ? `${repo} run ${id} at ${sha}` : "a build on this machine" };
  writeFileSync(passFile(k, root), `${JSON.stringify(pass, null, 1)}\n`);
  return pass;
}
const hexOf = (kappa) => kappa.replace(/^blake3:/, "");

/** The words a router routes: each `(prim equal word 0x<hex> : Bool)` in it, in order, as text. */
export const routedWords = (source) => [...source.matchAll(/\(prim equal word 0x([0-9a-f]+) : Bool\)/g)].map((m) => Buffer.from(m[1], "hex").toString("utf8"));
/** A kernel's pinned words: its generator's WORDS, or the words its router routes. */
function pinWords(k, entry) {
  if (k.render) {
    const words = JSON.parse(/^WORDS = (\[.*\])$/m.exec(readFileSync(join(ROOT, WORDS_DIR, k.render), "utf8"))?.[1] ?? "null");
    if (words) entry.words = words;
  }
  if (k.router) entry.words = routedWords(readFileSync(join(ROOT, k.dir, k.router), "utf8"));
}
/** Whether derive builds this kernel: it is new, or its sources differ from the base's. */
const toBuild = (k, json) => !(entryOf(json, k.name)?.blake3 && sameAsBase(k.dir));
const render = (k) => { if (k.render) run("python", [join(WORDS_DIR, k.render), "."]); };

function derive() {
  const prismCode = prismCodeOf();
  const json = pins(), was = JSON.parse(baseFile("shell/kernels/kernel.json") ?? "{}");
  const tally = { built: [], reused: [], fetched: [], base: [] }, started = Date.now();
  for (const k of KERNELS) {
    // A kernel the pin file does not name yet is new on this branch: its entry is written here, after the last
    // on-demand kernel's, so no pin is ever written by hand. Its holo and its source are named as that one's are.
    if (!entryOf(json, k.name)) {
      const last = json.onDemand.at(-1);
      json.onDemand.push({ name: k.name, holo: k.holo ?? last.holo.replace(`-${last.name}-`, `-${k.name}-`), words: [], blake3: null, sha256: null, vectors: null, source: last.source.replace(`/${last.name}/`, `/${k.name}/`) });
    }
    const entry = entryOf(json, k.name);
    if (entry.blake3 !== null && sameAsBase(k.dir)) {
      // The base's sources build the base's holo: keep its bytes and its pin.
      const pinned = entryOf(was, k.name);
      if (pinned && pinned.blake3 !== entry.blake3) {
        Object.assign(entry, { blake3: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, ...(pinned.words ? { words: pinned.words } : {}) });
        sh("git", ["checkout", base, "--", `shell/${entry.holo}`]);
        console.log(`${k.name}: as ${base}`);
      }
      tally.base.push(k.name);
      continue;
    }
    render(k);
    if (k.check) run("python", [`${WORDS_DIR}/check.py`, "--kernel", k.check]);
    const dir = join(ROOT, k.dir);
    const inputs = inputsOf(k, prismCode);
    if (fromCache(entry, inputs)) {
      pinWords(k, entry);
      tally.reused.push(k.name);
      console.log(`${k.name}: inputs ${inputs.slice(0, 19)}... built before: reused, pinned at ${entry.blake3}`);
      continue;
    }
    // The build CI kept for this κ, when the workflow fetched one into app/.prism (pages.yml keeps them, from main).
    const kappa = kernelKappas({ kernels: [k], prismCode })[k.name];
    const pass = passOf(k, kappa);
    if (pass) {
      copyFileSync(pass.path, join(ROOT, "shell", entry.holo));
      Object.assign(entry, { blake3: pass.blake3, sha256: pass.sha256, vectors: pass.vectors });
      pinWords(k, entry);
      tally.fetched.push(k.name);
      console.log(`${k.name}: κ ${kappa} was built and verified by ${pass.built}: fetched, not rebuilt; pinned at ${pass.blake3}`);
      continue;
    }
    console.log(`${k.name}: κ ${kappa} has no kept build: building`);
    const build = spawnSync("npx", ["-y", `prism-code@${prismCode}`, "build", "--json"], { cwd: dir, encoding: "utf8", shell: process.platform === "win32", maxBuffer: 1 << 28 });
    const report = (() => { try { return JSON.parse(build.stdout); } catch { return null; } })();
    if (build.status !== 0 || !report?.ok) throw new Error(`${k.name}: prism-code build failed:
${build.stdout?.slice(-3000)}${build.stderr?.slice(-2000)}`);
    run("npx", ["-y", `prism-code@${prismCode}`, "verify"], dir);
    const built = builtHolo(k, entry);
    if (!built) throw new Error(`${k.name}: prism-code built no ${basename(entry.holo)}`);
    copyFileSync(built, join(ROOT, "shell", entry.holo));
    const bytes = readFileSync(built);
    const label = parseArchive(bytes).kappa;
    Object.assign(entry, { blake3: label, sha256: sha256Of(bytes), vectors: report.summary.vectorsPassed });
    if (k.words) entry.words = [...k.words];
    if (k.render) {
      const words = JSON.parse(/^WORDS = (\[.*\])$/m.exec(readFileSync(join(ROOT, "tools/kernel-words", k.render), "utf8"))?.[1] ?? "null");
      if (words) entry.words = words;
    }
    // A kernel with no generator: its words are the ones its router routes, read from the router itself, so a pin
    // taken from the base in a conflict (--resolve) cannot drop a word this branch added.
    pinWords(k, entry);
    toCache(k, entry, inputs);
    tally.built.push(k.name);
    console.log(`${k.name}: inputs ${inputs.slice(0, 19)}... built and pinned at ${label}`);
  }
  writeFileSync(join(ROOT, "shell/kernels/kernel.json"), `${JSON.stringify(json, null, 1)}\n`);
  console.log(`kernels: built ${tally.built.join(", ") || "none"}; fetched ${tally.fetched.join(", ") || "none"}; reused ${tally.reused.join(", ") || "none"}; as ${base} ${tally.base.join(", ") || "none"} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
  const shell = join(ROOT, "shell");
  run("node", ["kernel-modules.mjs"], shell);
  run("node", ["frame/build.mjs"], shell);
  run("node", ["bundle.mjs"], shell);
  run("node", ["precache.mjs"], shell);
  console.log("derived: pins and module labels written, commit them with the sources; bundles built, commit none.");
}

const kernelNamed = (name) => KERNELS.find((k) => k.name === name) ?? (() => { throw new Error(`${name} is no kernel`); })();

/** Whether a verified build of κ is kept in the kernel's app/.prism (a workflow fetched it there), said for $GITHUB_OUTPUT. */
function reused(name, kappa) {
  const k = kernelNamed(name), full = `blake3:${hexOf(kappa)}`, pass = passOf(k, full);
  console.error(pass ? `${name}: κ ${full} was built and verified by ${pass.built}: fetched, not rebuilt` : `${name}: κ ${full} has no kept build: built here`);
  console.log(`reused=${pass ? "true" : "false"}`);
}

/**
 * Keeps the record of each kernel this run built and verified, its κ as --kappa gave it before the build. Run only once
 * every gate passed. A kernel whose build changed its own sources (CONFORMANCE.md or lexlean.lock written anew) is not
 * recorded: its κ would name sources other than the ones its build proved.
 */
function record(before) {
  for (const [name, kappa] of Object.entries(before)) {
    const k = kernelNamed(name), entry = entryOf(pins(), name);
    // A record an earlier build left (the nearest kept build was fetched) is never carried under this κ.
    rmSync(passFile(k, ROOT), { force: true });
    const changed = sh("git", ["status", "--porcelain", "--untracked-files=no", "--", ...kappaPaths(k)]).trim();
    if (changed) { console.error(`${name}: its build changed its sources, so it is not kept:\n${changed}`); continue; }
    const report = (() => { try { return JSON.parse(readFileSync(join(ROOT, k.dir, "build.json"), "utf8")); } catch { return null; } })();
    const built = entry && builtHolo(k, entry);
    if (!report?.ok || !built || !existsSync(dirname(passFile(k, ROOT)))) { console.error(`${name}: not built in this run, so not kept`); continue; }
    const pass = keepPass(k, kappa, built, report.summary.vectorsPassed);
    console.log(`${name}: κ ${kappa} kept, its holo ${pass.blake3}`);
  }
}

// The base's kernel.json with every kernel either side adds beside it, so a kernel a branch adds keeps its entry (where
// its holo lives, its words) and derive builds and pins it; every pin of a kernel the base has is the base's, derived again.
export function mergedPins(baseJson, ...sides) {
  const json = structuredClone(baseJson);
  for (const side of sides) for (const k of side?.onDemand ?? []) if (!json.onDemand.some((t) => t.name === k.name)) json.onDemand.push(k);
  return json;
}

/**
 * A combined test build: a worktree at `base` with each listed commit merged in, in the manifest's order. Derived files
 * are never merged by hand: a conflicted one is taken from the base, and `derive(dir)` writes them all again once every
 * branch is in, committed as one more commit. Returns { into, merged: [ref], left: [{ ref, commit, paths }], head }.
 */
// The combined tree is a local test build: its commits are not signed and name no person.
const WHO = ["-c", "user.name=compose", "-c", "user.email=compose@localhost", "-c", "commit.gpgsign=false"];
export function compose({ repo = ROOT, base: at = base, refs, into, derive: deriveIn }) {
  const git = (argv, cwd = into) => execFileSync("git", argv, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const tryGit = (argv, cwd = into) => spawnSync("git", argv, { cwd, encoding: "utf8" });
  const baseCommit = git(["rev-parse", "--verify", `${at}^{commit}`], repo).trim();
  git(["worktree", "add", "--detach", into, baseCommit], repo);
  const merged = [], left = [];
  for (const [ref, commit] of Object.entries(refs)) {
    const named = tryGit(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]).stdout.trim();
    if (named && !named.startsWith(commit) && !commit.startsWith(named)) console.warn(`${ref} is at ${named.slice(0, 12)} here; merging the manifest's ${commit}`);
    const m = tryGit([...WHO, "merge", "--no-ff", "--no-edit", "-m", `compose: ${ref} (${commit.slice(0, 12)})`, commit]);
    if (m.status === 0) { merged.push(ref); continue; }
    const conflicted = git(["diff", "--name-only", "--diff-filter=U"]).split("\n").filter(Boolean);
    if (!conflicted.length) { tryGit(["merge", "--abort"]); throw new Error(`${ref}: git merge failed:\n${m.stderr}`); }
    const sources = conflicted.filter((p) => !derived(p));
    if (sources.length) {
      tryGit(["merge", "--abort"]);
      left.push({ ref, commit, paths: sources });
      continue;
    }
    for (const path of conflicted) {
      if (path === "shell/kernels/kernel.json") {
        const side = (n) => { const r = tryGit(["show", `:${n}:${path}`]); return r.status === 0 ? JSON.parse(r.stdout) : null; };
        const json = mergedPins(JSON.parse(git(["show", `${baseCommit}:${path}`])), side(2), side(3));
        writeFileSync(join(into, path), `${JSON.stringify(json, null, 1)}\n`);
      } else if (tryGit(["cat-file", "-e", `${baseCommit}:${path}`]).status === 0) git(["checkout", baseCommit, "--", path]);
      else git(["checkout", "--ours", "--", path]); // new on both sides: either, since it is derived again below
      git(["add", "--", path]);
    }
    git([...WHO, "commit", "--no-edit", "--quiet"]);
    console.log(`${ref}: derived, taken from the base to be derived again: ${conflicted.join(", ")}`);
    merged.push(ref);
  }
  deriveIn(into, baseCommit);
  git(["add", "-A"]); // what derive writes and git keeps is what derive means to be committed
  if (tryGit(["diff", "--cached", "--quiet"]).status !== 0) git([...WHO, "commit", "--quiet", "-m", "compose: derived again"]);
  return { into, merged, left, head: git(["rev-parse", "HEAD"]).trim() };
}

function composeMain() {
  const manifestPath = args[args.indexOf("--compose") + 1];
  const refs = JSON.parse(readFileSync(manifestPath, "utf8"));
  const kappa = blake3Hex(new TextEncoder().encode(JSON.stringify({ base, refs })));
  const into = resolvePath(args.includes("--into") ? args[args.indexOf("--into") + 1] : join(ROOT, "..", `${basename(resolvePath(ROOT))}-compose-${kappa.slice(0, 12)}`));
  if (existsSync(into)) { console.error(`${into} exists: this manifest was composed there already, or pass --into`); process.exit(2); }
  const started = Date.now();
  const result = compose({ refs, into, derive: (dir, baseCommit) => run("node", ["tools/derive.mjs", "--base", baseCommit], dir) });
  console.log(`composed in ${into} at ${result.head.slice(0, 12)} (${((Date.now() - started) / 1000).toFixed(1)} s): merged ${result.merged.join(", ") || "none"}`);
  for (const l of result.left) console.error(`left out ${l.ref} (${l.commit.slice(0, 12)}): its sources conflict in\n  ${l.paths.join("\n  ")}`);
  process.exit(result.left.length ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (args.includes("--compose")) composeMain();
  if (args.includes("--kappa")) {
    const all = kernelKappas();
    for (const [name, kappa] of Object.entries(all)) console.log(`${name}=${hexOf(kappa)}`);
    console.log(`json=${JSON.stringify(all)}`);
    process.exit(0);
  }
  if (args.includes("--reused")) { const at = args.indexOf("--reused"); reused(args[at + 1], args[at + 2] ?? ""); process.exit(0); }
  if (args.includes("--record")) { record(JSON.parse(process.env.KERNEL_KAPPA ?? "{}")); process.exit(0); }
  if (args.includes("--render")) { const json = pins(); for (const k of KERNELS) if (toBuild(k, json)) render(k); process.exit(0); }
  if (args.includes("--check")) check();
  if (args.includes("--resolve")) resolve();
  derive();
}
