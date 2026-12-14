// What a run of `shell test` is, decided by .github/ci-plan.sh from the event: held here against planted events, in
// a repository made for the test. A draft or stacked pull request costs the Node tests alone; a ready one into main,
// a request and a push to main run everything; a push to main that merges a head whose tree it equals, already tested
// whole, runs nothing. Planted: a merge whose tree differs, a head whose earlier run skipped its browsers, and a head
// with no run at all are each run whole.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { ciKappa } from "../../.github/ci-kappa.mjs";

const script = fileURLToPath(new URL("../../.github/ci-plan.sh", import.meta.url));
const bash = process.platform === "win32" ? "bash.exe" : "bash";
const dir = mkdtempSync(join(tmpdir(), "ci-plan-"));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" } }).trim();
const plan = (env) => {
  const out = join(dir, `out-${Math.random()}`);
  writeFileSync(out, "");
  execFileSync(bash, [script.replace(/\\/g, "/")], { cwd: dir, env: { ...process.env, GITHUB_OUTPUT: out.replace(/\\/g, "/"), GITHUB_STEP_SUMMARY: "/dev/null", REPO: "o/r", PASSED: "", ...env } });
  return Object.fromEntries(execFileSync(bash, ["-c", `cat '${out.replace(/\\/g, "/")}'`], { encoding: "utf8" }).trim().split("\n").map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));
};
const whole = (id, over = {}) => ["chromium, online and offline", "chromium, online and offline, x86-64 machine", "firefox, online and offline", "firefox, online and offline, x86-64 machine", "webkit, online and offline, part 1/3", "webkit, online and offline, part 2/3", "webkit, online and offline, part 3/3", "shell", "cold open and return, chromium, throttled"].map((name) => `${id}\t${name}\t${over[name] ?? "success"}`).join("\n");

// main, then a branch that holds main and adds a file; merged with a merge commit, the merge's tree is the branch's.
git("init", "-q", "-b", "main");
writeFileSync(join(dir, "a"), "a\n"); git("add", "."); git("commit", "-q", "-m", "a");
git("checkout", "-q", "-b", "feature");
writeFileSync(join(dir, "b"), "b\n"); git("add", "."); git("commit", "-q", "-m", "b");
const head = git("rev-parse", "HEAD");
git("checkout", "-q", "main"); git("merge", "-q", "--no-ff", "-m", "merge", "feature");
const same = git("rev-parse", "HEAD");

test("a pull request: a draft or a stacked one runs the Node tests alone; a ready one into main runs everything", () => {
  assert.deepEqual(Object.values(plan({ EVENT: "pull_request", DRAFT: "true", BASE: "main" })).slice(0, 2), ["true", "false"]);
  assert.deepEqual(Object.values(plan({ EVENT: "pull_request", DRAFT: "false", BASE: "phase1/home" })).slice(0, 2), ["true", "false"]);
  assert.deepEqual(Object.values(plan({ EVENT: "pull_request", DRAFT: "false", BASE: "main" })).slice(0, 2), ["true", "true"]);
  assert.deepEqual(Object.values(plan({ EVENT: "workflow_dispatch" })).slice(0, 2), ["true", "true"]);
});

test("a push to main that merges a head whose tree it equals, tested whole, runs nothing, and says which run", () => {
  const said = plan({ EVENT: "push", PRIOR_RUNS: whole(41) });
  assert.deepEqual([said.tests, said.browsers], ["false", "false"]);
  assert.ok(said.why.includes(head.slice(0, 7)) && said.why.includes("run 41"), said.why);
});

test("planted: a head never tested, one whose browsers were skipped or failed, and a merge whose tree differs are run whole", () => {
  const all = (env) => assert.deepEqual(Object.values(plan({ EVENT: "push", ...env })).slice(0, 2), ["true", "true"], JSON.stringify(env));
  all({ PRIOR_RUNS: "" });
  all({ PRIOR_RUNS: whole(41, { "webkit, online and offline, part 2/3": "skipped" }) });
  all({ PRIOR_RUNS: whole(41, { "firefox, online and offline": "failure" }) });
  all({ PRIOR_RUNS: "41\tshell\tsuccess" });
  // Two runs, one whole: the whole one is taken.
  assert.equal(plan({ EVENT: "push", PRIOR_RUNS: `${whole(40, { shell: "failure" })}\n${whole(42)}` }).tests, "false");
  // main moved before the merge: the merge's tree is not the head's.
  git("checkout", "-q", "-b", "late", head);
  writeFileSync(join(dir, "c"), "c\n"); git("add", "."); git("commit", "-q", "-m", "c");
  git("checkout", "-q", "main");
  writeFileSync(join(dir, "d"), "d\n"); git("add", "."); git("commit", "-q", "-m", "d");
  git("merge", "-q", "--no-ff", "-m", "merge late", "late");
  all({ PRIOR_RUNS: whole(43) });
  // A commit that is not a merge.
  writeFileSync(join(dir, "e"), "e\n"); git("add", "."); git("commit", "-q", "-m", "e");
  all({ PRIOR_RUNS: whole(44) });
  void same;
});

test("inputs a run already passed whole run nothing, on any event but a request; the κ is the tree's and the image's", () => {
  const tree = git("rev-parse", "HEAD^{tree}");
  const kappa = ciKappa({ tree, image: `${process.env.ImageOS ?? "local"} ${process.env.ImageVersion ?? "local"}` });
  assert.equal(plan({ EVENT: "pull_request", DRAFT: "false", BASE: "main" }).kappa, kappa);
  for (const env of [{ EVENT: "pull_request", DRAFT: "false", BASE: "main" }, { EVENT: "pull_request", DRAFT: "true", BASE: "main" }, { EVENT: "push" }]) {
    const out = plan({ ...env, PASSED: "123" });
    assert.deepEqual([out.tests, out.browsers], ["false", "false"], JSON.stringify(env));
    assert.match(out.why, /passed whole in run 123/);
  }
  // A request runs everything whatever passed: it is how a person asks for a run again.
  assert.deepEqual(Object.values(plan({ EVENT: "workflow_dispatch", PASSED: "123" })).slice(0, 2), ["true", "true"]);
  // Another tree is another κ, and another runner image too.
  assert.notEqual(ciKappa({ tree: "0".repeat(40), image: "ubuntu24 1" }), ciKappa({ tree: "1".repeat(40), image: "ubuntu24 1" }));
  assert.notEqual(ciKappa({ tree: "0".repeat(40), image: "ubuntu24 1" }), ciKappa({ tree: "0".repeat(40), image: "ubuntu24 2" }));
  assert.throws(() => ciKappa({ tree: "main", image: "x" }), /no git tree id/);
});

test("a ready pull request into main that changes documents alone runs the self-edit browser test alone", () => {
  const pr = (changed) => plan({ EVENT: "pull_request", DRAFT: "false", BASE: "main", CHANGED: changed });
  for (const changed of ["docs/A.md", "docs/A.md\nREADME.md", "docs/img/x.png\nmachine/NOTES.md"]) {
    const p = pr(changed);
    assert.deepEqual([p.tests, p.browsers, p.docs], ["false", "false", "true"], changed);
  }
  // Anything else, a document in shell/ or a kernel's derived CONFORMANCE.md among them, runs everything.
  for (const changed of ["docs/A.md\nshell/x.mjs", "shell/README.md", "runtime/CONFORMANCE.md", "CONFORMANCE.md", "tools/derive.mjs", ""]) {
    const p = pr(changed);
    assert.deepEqual([p.tests, p.browsers, p.docs], ["true", "true", "false"], JSON.stringify(changed));
  }
  // A draft that changes documents alone still runs the Node tests, as any draft does.
  assert.deepEqual(Object.values(plan({ EVENT: "pull_request", DRAFT: "true", BASE: "main", CHANGED: "docs/A.md" })).slice(0, 2), ["true", "false"]);
});

test("a ready pull request into main that changes the hub project or the engine alone runs the Node tests alone", () => {
  const pr = (changed) => plan({ EVENT: "pull_request", DRAFT: "false", BASE: "main", CHANGED: changed });
  for (const changed of ["hub/app/src/Hci/Vm.lex.tex", "hub/app/lexlean.lock\nhub/model/ids.toml", "dashboard/a.mjs\npayments/b.mjs\ntools/hub/hosts.py", "hub/x\n.github/workflows/hub-model.yml", "holohub/web/hub.mjs\nhub/app/src/Hub/Site.lex.tex", "holohub/model/ids.toml", ".github/foundation-once.sh\n.github/workflows/foundation-once.yml", "engine/app/src/Load/Gguf.lex.tex", "engine/app/lexlean.lock\nkernels-trial/tools/gguf_layout.py", "kernels-trial/x\n.github/workflows/r4-kernel-lift.yml", "engine/x\nhub/x"]) {
    const p = pr(changed);
    assert.deepEqual([p.tests, p.browsers, p.docs], ["true", "false", "false"], changed);
    assert.match(p.why, /hub project or the engine alone/);
  }
  // One path outside it, or one of this workflow's own three files, and everything runs.
  for (const changed of ["hub/x\nshell/x.mjs", "hub/x\nui/app/src/A.lex.tex", "hub/x\ntools/derive.mjs", "hub/x\n.github/ci-plan.sh", ".github/ci-kappa.mjs", "hub/x\n.github/workflows/shell-test.yml", "hubby/x", "holohubby/x", "holohub/x\nshell/x.mjs", "inference-router/x\nhub/x", "engine/x\nshell/x.mjs", "kernels-trial/x\nui/app/src/A.lex.tex", "engines/x", "kernels-trial-2/x", "engine/x\n.github/ci-plan.sh"]) {
    const p = pr(changed);
    assert.deepEqual([p.tests, p.browsers, p.docs], ["true", "true", "false"], changed);
  }
  // With documents beside the hub's files it is neither rule's: everything runs.
  assert.deepEqual(Object.values(pr("hub/x\ndocs/A.md")).slice(0, 2), ["true", "true"]);
});
