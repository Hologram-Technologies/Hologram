// The scoped κ a workflow skips a build by (.github/ci-kappa.mjs --scope, .github/actions/kappa-pass): held here in a
// repository made for the test. A change outside the scope's paths leaves the κ as it was; a change inside any of them,
// a path that appears or disappears, another scope or another image each give another κ. Planted: a κ that ignored the
// content of a scoped path would let a changed build be skipped, and the second assertion below refuses it.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { scopedKappa } from "../../../.github/ci-kappa.mjs";

const script = fileURLToPath(new URL("../../../.github/ci-kappa.mjs", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "ci-kappa-"));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", ImageOS: "ubuntu24", ImageVersion: "1" };
const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", env }).trim();
const commit = (path, text) => { writeFileSync(join(dir, path), text); git("add", "-A"); git("commit", "-q", "-m", path); };
const kappa = (...paths) => execFileSync(process.execPath, [script, "--scope", "desktop", ...paths], { cwd: dir, encoding: "utf8", env }).trim();

git("init", "-q", "-b", "main");
mkdirSync(join(dir, "app")); mkdirSync(join(dir, "docs"));
commit("app/core.rs", "fn main() {}\n");
commit("docs/a.md", "a\n");

test("a change outside the scope leaves its κ, a change inside it does not", () => {
  const before = kappa("app", "ci.yml");
  assert.match(before, /^blake3:[0-9a-f]{64}$/);
  commit("docs/a.md", "b\n");
  assert.equal(kappa("app", "ci.yml"), before);
  commit("app/core.rs", "fn main() { run() }\n");
  assert.notEqual(kappa("app", "ci.yml"), before);
});

test("a scoped path that appears changes the κ; the order the paths are named in does not", () => {
  const before = kappa("app", "ci.yml");
  assert.equal(kappa("ci.yml", "app"), before);
  commit("ci.yml", "on: push\n");
  assert.notEqual(kappa("app", "ci.yml"), before);
});

test("another scope or another image is another κ, and a malformed id is refused", () => {
  const entries = [["app", "a".repeat(40)]];
  const k = scopedKappa({ scope: "desktop", entries, image: "ubuntu24 1" });
  assert.notEqual(scopedKappa({ scope: "mobile", entries, image: "ubuntu24 1" }), k);
  assert.notEqual(scopedKappa({ scope: "desktop", entries, image: "ubuntu24 2" }), k);
  assert.throws(() => scopedKappa({ scope: "desktop", entries: [["app", "HEAD"]], image: "x" }));
  assert.throws(() => scopedKappa({ scope: "Desktop!", entries, image: "x" }));
});

// The κ's paths are read from each workflow's own pull_request filter (filterPaths), so the two cannot drift apart.
import { readFileSync, readdirSync } from "node:fs";
import { filterPaths } from "../../../.github/ci-kappa.mjs";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));

test("a filter's globs are cut to their directory, negations dropped, both YAML forms read", () => {
  assert.deepEqual(filterPaths('on:\n  pull_request:\n    paths: ["hosts/web/**", "!hosts/web/**/*.md", "a/b/app*.json", "prism.toml"]\n'), ["hosts/web", "a/b", "prism.toml"]);
  assert.deepEqual(filterPaths('on:\n  workflow_dispatch:\n  pull_request:\n    types: [opened]\n    paths:\n      - "app/**"\n      - ".github/workflows/x.yml"\njobs:\n'), ["app", ".github/workflows/x.yml"]);
  assert.throws(() => filterPaths("on:\n  push:\n    paths: [\"a\"]\n"), /no pull_request/);
});

test("every workflow that asks kappa-pass names a pull_request filter it can read", () => {
  const dir = join(repoRoot, ".github/workflows");
  const users = readdirSync(dir).filter((f) => readFileSync(join(dir, f), "utf8").includes("./.github/actions/kappa-pass"));
  assert.ok(users.length >= 5, `kappa-pass is used by ${users.join(", ")}`);
  for (const f of users) {
    const text = readFileSync(join(dir, f), "utf8");
    assert.ok(filterPaths(text).length > 0, f);
    assert.ok(text.includes(`workflow: .github/workflows/${f}`), `${f} hands kappa-pass its own filter`);
  }
});

test("a mark counts only from a run of this repository's own code, never a fork's", () => {
  const action = readFileSync(join(repoRoot, ".github/actions/kappa-pass/action.yml"), "utf8");
  assert.match(action, /\.workflow_run\.head_repository_id == \$REPO_ID/);
  assert.match(action, /REPO_ID: \$\{\{ github\.repository_id \}\}/);
});
