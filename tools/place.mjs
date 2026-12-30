// Puts the one word list, the one model's folders and the template's page where each project reads them: prism-code reads only a
// project's own folder (UOR-Foundation/PrismPM issue 974). Run once after a clone, and before a check or a build. Nothing placed is committed.
// The word list goes from here when prism-code supplies its own.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, readFileSync, rmSync } from "node:fs";

const git = (...args) => { const ran = spawnSync("git", args, { cwd: new URL("..", import.meta.url), encoding: "utf8" }); const stop = () => { console.error("git is needed to place shared files. Install git, then run node tools/place.mjs again."); process.exit(1); }; const boom = () => { throw Object.assign(new Error(`git ${args.join(" ")} failed`), ran); }; const ok = () => ran.stdout.trim().split("\n"); return ({ ENOENT: stop, undefined: () => [boom, ok][Number(ran.status === 0)]() })[`${ran.error?.code}`](); };
process.chdir(git("rev-parse", "--show-toplevel")[0]);
const ONE = "model/network/hub/app", PAGE = "model/foundation/ui-kit/app", WORDS = "language/prism.arch", MACHINE = "model/compute/arm64/app";

// Not the projects the shell publishes from git (hosts/web/self-source.mjs): those keep their own copies until they can be left out there;
// nor foundation/integer-only.
const words = ["foundation/brand/app", "foundation/entry/app", "foundation/home/app", "foundation/legal/app", "foundation/onboarding/app",
  "foundation/skill/app", "foundation/strings/app", "network/browser/app", "network/hub/site/app", "storage/content-store", "compute/arm64/app"].map((to) => `model/${to}`);
const rows = [
  ...words.map((to) => [WORDS, to]),
  ...["src/Hub", "src/Foundation", "lakefile.toml", "lake-manifest.json", "lean-toolchain", "prismpm.toml"].map((f) => [f, "model/network/hub/site/app"]),
  ...["Kappa/Release", "Kappa/Storage", "Kappa/Channel", "Kappa/Unreadable", "Kappa/StorageRoute", "Foundation/View/Text/V1/Model"].map((m) => [`src/${m}.lex.tex`, "model/storage/content-store"]),
  ["src/Kappa/Container.lex.tex", MACHINE], ["src/Kappa/Made.lex.tex", MACHINE], ["src/Kappa/Object.lex.tex", MACHINE],
  ["src/Foundation/Text.lex.tex", MACHINE], ["src/Foundation/Bytes.lex.tex", MACHINE], ["src/Foundation/View/Text/V1/Model.lex.tex", MACHINE],
  ["src/Home", "model/foundation/home/app"], ["src/Skill", "model/foundation/skill/app"], ["src/SurfaceKit", "model/foundation/ui-kit/app"],
  ...["foundation/home", "foundation/onboarding", "foundation/skill", "foundation/strings", "network/browser"].map((to) => ["view/app.js", `model/${to}/app`, PAGE]),
  ...["home", "onboarding", "skill", "strings"].map((to) => ["view/index.html", `model/foundation/${to}/app`, PAGE]),
];

// LexLean's tree hash (lexlean-tree-v1): each file, sorted by path, framed by the lengths of its path and its bytes.
const size = (n, bytes) => Buffer.from(n.toString(16).padStart(bytes * 2, "0"), "hex");
const tree = createHash("sha256").update("lexlean-tree-v1\0");
for (const path of git("ls-files", `${ONE}/${WORDS}`).map((f) => f.slice(`${ONE}/${WORDS}/`.length)).sort()) {
  const bytes = readFileSync(`${ONE}/${WORDS}/${path}`);
  tree.update(size(Buffer.byteLength(path), 4)).update(path).update(size(bytes.length, 8)).update(bytes);
}
const named = new RegExp(`id = "prism\\.arch"\n[^[]*tree_sha256 = "${tree.digest("hex")}"\n`);
for (const to of words) assert.match(readFileSync(`${to}/lexlean.lock`, "utf8"), named, `the one word list is not the one ${to}/lexlean.lock names`);

assert.deepEqual(git("ls-files", ...rows.map(([f, to]) => `${to}/${f}`)), [""], "a placed file is committed: the model has one copy");
for (const [f, to, from = ONE] of rows) {
  rmSync(`${to}/${f}`, { recursive: true, force: true });
  cpSync(`${from}/${f}`, `${to}/${f}`, { recursive: true });
}
console.log(`placed ${rows.length} from ${ONE} and ${PAGE}`);
