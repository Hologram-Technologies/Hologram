// Puts the one word list and the one model's folders where each project reads them: prism-code reads only a project's own folder
// (UOR-Foundation/PrismPM issue 974). Run once after a clone, and before a check or a build. Nothing placed is committed.
// The word list goes from here when prism-code supplies its own.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, readFileSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { kappa } from "../hosts/web/vendor/prism-code/src/blake3.mjs";

const git = (...args) => execFileSync("git", args, { cwd: new URL("..", import.meta.url) }).toString().trim().split("\n");
process.chdir(git("rev-parse", "--show-toplevel")[0]);
const ONE = "model/network/hub/app", WORDS = "language/prism.arch";
const label = kappa(Buffer.from(git("ls-files", `${ONE}/${WORDS}`).map((f) => `${kappa(readFileSync(f))} ${f}\n`).join("")));
assert.equal(label, "blake3:ef1eb2ce47f45ad86a7b992fcc6faab9bec786d7b392ae6fe0a5e6be7ec2d5f5", "the one word list is not the one the locks name");

// Not the projects the shell publishes from git (hosts/web/self-source.mjs): those keep their own word list until it can be left out there; nor integer-only,
// whose workflow INT-11 changes.
const rows = [
  ...["foundation/brand/app", "foundation/entry/app", "foundation/home/app", "foundation/legal/app", "foundation/onboarding/app",
    "foundation/skill/app", "foundation/strings/app", "network/browser/app", "network/hub/site/app", "storage/content-store"].map((to) => [WORDS, `model/${to}`]),
  ...["src/Hub", "src/Foundation", "lakefile.toml", "lake-manifest.json", "lean-toolchain", "prismpm.toml"].map((f) => [f, "model/network/hub/site/app"]),
  ...["Kappa/Release", "Kappa/Storage", "Kappa/Channel", "Kappa/StorageRoute", "Foundation/View/Text/V1/Model"].map((m) => [`src/${m}.lex.tex`, "model/storage/content-store"]),
  ["src/Home", "model/foundation/home/app"], ["src/Skill", "model/foundation/skill/app"], ["src/SurfaceKit", "model/foundation/ui-kit/app"],
];
assert.deepEqual(git("ls-files", ...rows.map(([f, to]) => `${to}/${f}`)), [""], "a placed file is committed: the model has one copy");
for (const [f, to] of rows) {
  rmSync(`${to}/${f}`, { recursive: true, force: true });
  cpSync(`${ONE}/${f}`, `${to}/${f}`, { recursive: true });
}
console.log(`placed ${rows.length} from ${ONE}`);
