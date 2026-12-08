// Everything in this repository that is derived from sources, derived again by one command, so a merge never has a
// derived file resolved by hand. A kernel's holo, its pin in shell/kernels/kernel.json, its CONFORMANCE.md, the agent,
// voice and net kernels' rendered routers, shell/kernel-modules.json and the shell's committed bundles are each a pure
// function of sources: when two branches both change them, the merge takes the base's and this derives them again.
//
//   node tools/derive.mjs [--base origin/main] [--resolve] [--check]
//
//   --resolve  in a merge that stopped: take the base's side of every conflicted derived file (its sources are what
//              decide it, not either side's bytes), and stop if a conflict remains in a source a person must resolve.
//   --check    derive nothing; exit 1 naming each kernel whose sources differ from the base's while its pin does not.
//
// A kernel whose folder is the base's, byte for byte, keeps the base's holo and pin (the same sources build the same
// holo); any other kernel is rendered, built and verified by the pinned prism-code, and pinned. Building is fast when
// prism-code's proof store holds the proofs: Lean's kernel still judges every one.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArchive } from "../shell/vendor/prism-code/src/archive.mjs";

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
  // sidebar's step and view, shell/agents-side.mjs's model) and the card word (the agents list's card, shell/agents-roster.mjs's)
  // and the boot word (the boot page's progress, shell/boot.mjs's).
  // The run word (the run page, electron/run-page.mjs's model) and the talk word (the voice test page, voice-demo.mjs's).
  // The project word: the SDK's project page, project.mjs's model. The console word: the System Console's verdict.
  { name: "ui", dir: "ui", render: null, check: null, words: ["desk", "panel", "side", "card", "boot", "run", "talk", "project", "console"], holo: "kernels/hologram-ui.holo" },
]);

/** Paths that are derived, never resolved by hand (git pathspec globs, from the repository's root). */
export const DERIVED = Object.freeze([
  "shell/kernels/*.holo", "shell/kernels/kernel.json", "shell/kernel-modules.json", "shell/*.bundle.mjs",
  "CONFORMANCE.md", "*/CONFORMANCE.md",
  "agent/app/src/HolospaceAgent.lex.tex", "voice/app/src/HolospaceVoice.lex.tex", "net/app/src/HolospaceNet.lex.tex", "fleet/app/src/HolospaceFleet.lex.tex",
  "names/app/src/HolospaceNames.lex.tex",
]);
const derived = (path) => DERIVED.some((glob) => new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*")}$`).test(path));

const pins = () => JSON.parse(readFileSync(join(ROOT, "shell/kernels/kernel.json"), "utf8"));
const entryOf = (json, name) => (name === "launch" ? json : json.onDemand.find((k) => k.name === name));
const baseFile = (path) => { try { return sh("git", ["show", `${base}:${path}`]); } catch { return null; } };
// The launch kernel's project is the repository's root: its model is app/, model/, features/ and prism.toml.
const sourcesOf = (dir) => (dir === "." ? ["app", "model", "features", "prism.toml"] : [dir]);
const sameAsBase = (dir) => sourcesOf(dir).every((p) => spawnSync("git", ["diff", "--quiet", base, "--", p], { cwd: ROOT }).status === 0);

function resolve() {
  const conflicted = sh("git", ["diff", "--name-only", "--diff-filter=U"]).split("\n").filter(Boolean);
  const mine = conflicted.filter(derived), theirs = conflicted.filter((p) => !derived(p));
  for (const path of mine) { sh("git", ["checkout", "--theirs", "--", path]); sh("git", ["add", "--", path]); }
  if (mine.length) console.log(`derived, taken from ${base} to be derived again: ${mine.join(", ")}`);
  if (theirs.length) { console.error(`resolve these sources first, then run this again:\n  ${theirs.join("\n  ")}`); process.exit(2); }
}

function check() {
  const now = pins(), was = JSON.parse(baseFile("shell/kernels/kernel.json") ?? "{}");
  const stale = KERNELS.filter((k) => !sameAsBase(k.dir) && entryOf(now, k.name)?.blake3 === entryOf(was, k.name)?.blake3);
  for (const k of stale) console.error(`${k.name}: its sources (${k.dir}) differ from ${base}'s and its pin does not: run node tools/derive.mjs`);
  process.exit(stale.length ? 1 : 0);
}

/** The words a router routes: each `(prim equal word 0x<hex> : Bool)` in it, in order, as text. */
export const routedWords = (source) => [...source.matchAll(/\(prim equal word 0x([0-9a-f]+) : Bool\)/g)].map((m) => Buffer.from(m[1], "hex").toString("utf8"));

function derive() {
  const prismCode = JSON.parse(readFileSync(join(ROOT, "shell/toolchain/listing.json"), "utf8")).prismCode.version;
  const json = pins(), was = JSON.parse(baseFile("shell/kernels/kernel.json") ?? "{}");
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
      continue;
    }
    if (k.render) run("python", [join("tools/kernel-words", k.render), "."]);
    if (k.check) run("python", ["tools/kernel-words/check.py", "--kernel", k.check]);
    const dir = join(ROOT, k.dir);
    const build = spawnSync("npx", ["-y", `prism-code@${prismCode}`, "build", "--json"], { cwd: dir, encoding: "utf8", shell: process.platform === "win32", maxBuffer: 1 << 28 });
    const report = (() => { try { return JSON.parse(build.stdout); } catch { return null; } })();
    if (build.status !== 0 || !report?.ok) throw new Error(`${k.name}: prism-code build failed:
${build.stdout?.slice(-3000)}${build.stderr?.slice(-2000)}`);
    run("npx", ["-y", `prism-code@${prismCode}`, "verify"], dir);
    const built = [join(dir, "app/.prism/build", basename(entry.holo)), join(dir, ".prism/build", basename(entry.holo))].find(existsSync);
    if (!built) throw new Error(`${k.name}: prism-code built no ${basename(entry.holo)}`);
    copyFileSync(built, join(ROOT, "shell", entry.holo));
    const bytes = readFileSync(built);
    const kappa = parseArchive(bytes).kappa;
    Object.assign(entry, { blake3: kappa, sha256: `sha256:${createHash("sha256").update(bytes).digest("hex")}`, vectors: report.summary.vectorsPassed });
    if (k.words) entry.words = [...k.words];
    if (k.render) {
      const words = JSON.parse(/^WORDS = (\[.*\])$/m.exec(readFileSync(join(ROOT, "tools/kernel-words", k.render), "utf8"))?.[1] ?? "null");
      if (words) entry.words = words;
    }
    // A kernel with no generator: its words are the ones its router routes, read from the router itself, so a pin
    // taken from the base in a conflict (--resolve) cannot drop a word this branch added.
    if (k.router) entry.words = routedWords(readFileSync(join(dir, k.router), "utf8"));
    console.log(`${k.name}: built and pinned at ${kappa}`);
  }
  writeFileSync(join(ROOT, "shell/kernels/kernel.json"), `${JSON.stringify(json, null, 1)}\n`);
  const shell = join(ROOT, "shell");
  run("node", ["kernel-modules.mjs"], shell);
  run("node", ["frame/build.mjs"], shell);
  run("node", ["bundle.mjs"], shell);
  run("node", ["precache.mjs"], shell);
  console.log("derived: pins, module labels and bundles written; commit them with the sources.");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (args.includes("--check")) check();
  if (args.includes("--resolve")) resolve();
  derive();
}
