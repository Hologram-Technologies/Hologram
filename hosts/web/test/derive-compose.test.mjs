// A combined test build (node tools/derive.mjs --compose): many branches merged at the base, sources only. A derived file
// (a bundle, a pin) is never merged by hand: a conflicted one is taken from the base and derived again once every branch
// is in, and a branch whose sources conflict is left out, its paths reported.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { compose, derived, mergedPins } from "../../../tools/derive.mjs";

const git = (cwd, ...argv) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@localhost", "-c", "commit.gpgsign=false", ...argv], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const put = (dir, path, text) => { mkdirSync(join(dir, path, ".."), { recursive: true }); writeFileSync(join(dir, path), text); };
// The fixture's derive: its one bundle is the concatenation of the sources it is made of.
const bundleOf = (dir) => ["hosts/web/a.mjs", "hosts/web/b.mjs"].map((p) => readFileSync(join(dir, p), "utf8")).join("");

test("the derived paths are the ones derive writes", () => {
  for (const p of ["hosts/web/agent-page.bundle.mjs", "hosts/web/kernels/kernel.json", "hosts/web/kernel-modules.json", "hosts/web/kernels/holospace-kernel.holo", "model/foundation/agent/CONFORMANCE.md"]) assert.ok(derived(p), p);
  for (const p of ["hosts/web/agent-page.mjs", "tools/derive.mjs", "hosts/web/sub/x.bundle.mjs"]) assert.ok(!derived(p), p);
});

test("pins: the base's, with every kernel either side adds", () => {
  const base = { holo: "k.holo", onDemand: [{ name: "agent", blake3: "base" }] };
  const json = mergedPins(base, { onDemand: [{ name: "agent", blake3: "ours" }, { name: "x", blake3: "ours-x" }] }, { onDemand: [{ name: "y", blake3: "theirs-y" }] });
  assert.deepEqual(json.onDemand.map((k) => `${k.name}:${k.blake3}`), ["agent:base", "x:ours-x", "y:theirs-y"]);
});

test("compose merges sources, takes conflicted derived files from the base, derives again, and reports real conflicts", () => {
  const top = mkdtempSync(join(tmpdir(), "compose-"));
  const repo = join(top, "repo");
  try {
    mkdirSync(repo);
    git(repo, "init", "-q", "-b", "main");
    git(repo, "config", "core.autocrlf", "false");
    put(repo, "hosts/web/a.mjs", "a\n");
    put(repo, "hosts/web/b.mjs", "b\n");
    put(repo, "notes.txt", "one\ntwo\nthree\n");
    put(repo, "hosts/web/x.bundle.mjs", "a\nb\n");
    git(repo, "add", "-A");
    git(repo, "commit", "-q", "-m", "base");
    const branch = (name, files) => {
      git(repo, "checkout", "-q", "-b", name, "main");
      for (const [p, t] of Object.entries(files)) put(repo, p, t);
      put(repo, "hosts/web/x.bundle.mjs", bundleOf(repo)); // each branch derived its own bundle, as a branch does
      git(repo, "commit", "-q", "-am", name);
      return git(repo, "rev-parse", "HEAD").trim();
    };
    const refs = {
      "feature/a": branch("feature/a", { "hosts/web/a.mjs": "a changed\n" }),
      "feature/b": branch("feature/b", { "hosts/web/b.mjs": "b changed\n" }),
      "feature/clash": branch("feature/clash", { "notes.txt": "one\nTWO by clash\nthree\n" }),
      "feature/notes": branch("feature/notes", { "notes.txt": "one\nTWO by notes\nthree\n" }),
    };
    git(repo, "checkout", "-q", "main");
    let derivedIn = null;
    const into = join(top, "combined");
    const result = compose({ repo, base: "main", refs, into, derive: (dir) => { derivedIn = dir; put(dir, "hosts/web/x.bundle.mjs", bundleOf(dir)); } });
    assert.deepEqual(result.merged, ["feature/a", "feature/b", "feature/clash"]);
    assert.deepEqual(result.left.map((l) => [l.ref, l.paths]), [["feature/notes", ["notes.txt"]]], "the one real conflict, by path");
    assert.equal(derivedIn, into);
    assert.equal(readFileSync(join(into, "hosts/web/x.bundle.mjs"), "utf8"), "a changed\nb changed\n", "the bundle derived from the combined sources");
    assert.equal(git(into, "status", "--porcelain"), "", "everything committed");
    assert.equal(git(into, "log", "-1", "--format=%s").trim(), "compose: derived again");
    assert.equal(git(into, "diff", "--name-only", "--diff-filter=U"), "", "no conflict left in the tree");
  } finally {
    try { git(repo, "worktree", "remove", "--force", join(top, "combined")); } catch {}
    rmSync(top, { recursive: true, force: true });
  }
});
