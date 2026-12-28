// What a run of `shell test` is, decided by .github/ci-plan.sh from the event: held here against planted events, in
// a repository made for the test. A draft or stacked pull request costs the Node tests alone; a ready one into main
// and a push to main run the Node tests and Chromium, less what a kept pass on the same inputs stands for; a request and
// the daily run alone run Firefox and WebKit too, and reuse nothing.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { ciKappa } from "../../../.github/ci-kappa.mjs";
import { selfKeep } from "../self-source.mjs";

const script = fileURLToPath(new URL("../../../.github/ci-plan.sh", import.meta.url));
const bash = process.platform === "win32" ? "bash.exe" : "bash";
const dir = mkdtempSync(join(tmpdir(), "ci-plan-"));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" } }).trim();
const plan = (env) => {
  const out = join(dir, `out-${Math.random()}`);
  writeFileSync(out, "");
  execFileSync(bash, [script.replace(/\\/g, "/")], { cwd: dir, env: { ...process.env, GITHUB_OUTPUT: out.replace(/\\/g, "/"), GITHUB_STEP_SUMMARY: "/dev/null", REPO: "o/r", PASSED: "", NODE_PASSED: "", BROWSERS_PASSED: "", ...env } });
  return Object.fromEntries(execFileSync(bash, ["-c", `cat '${out.replace(/\\/g, "/")}'`], { encoding: "utf8" }).trim().split("\n").map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));
};
// main, then a branch that holds main and adds a file; merged with a merge commit, the merge's tree is the branch's.
git("init", "-q", "-b", "main");
writeFileSync(join(dir, "a"), "a\n"); git("add", "."); git("commit", "-q", "-m", "a");
git("checkout", "-q", "-b", "feature");
writeFileSync(join(dir, "b"), "b\n"); git("add", "."); git("commit", "-q", "-m", "b");
const tested = plan({ EVENT: "pull_request", DRAFT: "false", BASE: "main", CHANGED: "b" }).kappa;
git("checkout", "-q", "main"); git("merge", "-q", "--no-ff", "-m", "merge", "feature");

test("a pull request: a draft or a stacked one runs the Node tests alone; a ready one into main runs Chromium too", () => {
  assert.deepEqual(Object.values(plan({ EVENT: "pull_request", DRAFT: "true", BASE: "main" })).slice(0, 2), ["true", "false"]);
  assert.deepEqual(Object.values(plan({ EVENT: "pull_request", DRAFT: "false", BASE: "phase1/home" })).slice(0, 2), ["true", "false"]);
  assert.deepEqual(Object.values(plan({ EVENT: "pull_request", DRAFT: "false", BASE: "main" })).slice(0, 2), ["true", "true"]);
  assert.deepEqual(Object.values(plan({ EVENT: "workflow_dispatch" })).slice(0, 2), ["true", "true"]);
});

test("a merge has the κ its pull request was tested under when its tree is the same, and another when main had moved", () => {
  const said = plan({ EVENT: "push" });
  assert.equal(said.kappa, tested, "the merge is the tree that was tested: its kept pass is found");
  assert.deepEqual([said.tests, said.browsers, said.whole], ["true", "true", "true"], "and with no pass kept, it runs");
  git("checkout", "-q", "-b", "late", "feature");
  writeFileSync(join(dir, "c"), "c\n"); git("add", "."); git("commit", "-q", "-m", "c");
  const late = plan({ EVENT: "pull_request", DRAFT: "false", BASE: "main", CHANGED: "c" }).kappa;
  git("checkout", "-q", "main");
  writeFileSync(join(dir, "d"), "d\n"); git("add", "."); git("commit", "-q", "-m", "d");
  git("merge", "-q", "--no-ff", "-m", "merge late", "late");
  assert.notEqual(plan({ EVENT: "push" }).kappa, late);
});

test("inputs a run already passed whole run nothing, on any event but a request; the κ is the tree's and the image's", () => {
  const tree = git("rev-parse", "HEAD^{tree}");
  const kappa = ciKappa({ tree, image: `${process.env.ImageOS ?? "local"} ${process.env.ImageVersion ?? "local"} node ${process.version}` });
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
  for (const changed of ["docs/A.md\nshell/x.mjs", "hosts/web/README.md", "model/compute/runtime/CONFORMANCE.md", "CONFORMANCE.md", "tools/derive.mjs", ""]) {
    const p = pr(changed);
    assert.deepEqual([p.tests, p.browsers, p.docs], ["true", "true", "false"], JSON.stringify(changed));
  }
  // A draft that changes documents alone runs nothing; one file more, or a base that is not main, and it runs the Node tests.
  const draft = (changed, base = "main") => { const p = plan({ EVENT: "pull_request", DRAFT: "true", BASE: base, CHANGED: changed }); return [p.tests, p.browsers, p.docs, p.whole, p.others]; };
  assert.deepEqual(draft("docs/A.md"), ["false", "false", "false", "false", "false"]);
  for (const args of [["docs/A.md\nhosts/web/x.mjs"], [""], ["docs/A.md", "phase1/home"]]) assert.deepEqual(draft(...args), ["true", "false", "false", "false", "false"], JSON.stringify(args));
});

test("Firefox and WebKit run on a request and daily alone, whatever passed; no pull request or push starts them", () => {
  for (const kept of [{}, { PASSED: "1" }, { NODE_PASSED: "7", BROWSERS_PASSED: "8" }]) {
    for (const event of ["workflow_dispatch", "schedule"]) { const p = plan({ EVENT: event, ...kept }); assert.deepEqual([p.tests, p.browsers, p.others], ["true", "true", "true"], event); }
    for (const env of [{ EVENT: "push" }, { EVENT: "pull_request", DRAFT: "false", BASE: "main", CHANGED: "hosts/web/x.mjs" }, { EVENT: "pull_request", DRAFT: "false", BASE: "main", CHANGED: ".github/workflows/shell-test.yml" }, { EVENT: "pull_request", DRAFT: "true", BASE: "main", CHANGED: "hosts/web/x.mjs" }]) assert.equal(plan({ ...env, ...kept }).others, "false", JSON.stringify(env));
  }
  const workflow = readFileSync(new URL("../../../.github/workflows/shell-test.yml", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const job = (name) => workflow.slice(workflow.indexOf(`\n  ${name}:\n`) + 1).split(/\n(?= {2}[\w-]+:\n)/)[0];
  const engines = (name) => [...new Set([...job(name).matchAll(/- \{ browser: (\w+)/g)].map((m) => m[1]))];
  assert.deepEqual([engines("browsers"), engines("others")], [["chromium"], ["firefox", "webkit"]]);
  assert.match(job("others"), /if: \$\{\{ needs\.plan\.outputs\.others == 'true' \}\}/);
  assert.match(job("others"), /\n {4}steps: \*browser-steps\n/, "the same steps as Chromium's");
  // The judge refuses a run whose Firefox or WebKit was asked for and did not pass, and asks nothing when it was not.
  const [, text] = /name: Every job the plan asked for passed\n[\s\S]*?run: \|\n((?: {10}.*\n)+)/.exec(workflow);
  const judge = (env) => { try { execFileSync(bash, ["-c", text.replace(/^ {10}/gm, "")], { stdio: "ignore", env: { ...process.env, PLAN: "success", NODE: "success", SHELL_JOB: "success", BROWSER_JOBS: "success", COLD: "success", TESTS: "true", BROWSERS: "true", DOCS: "false", SELF_EDIT: "skipped", ...env } }); return true; } catch { return false; } };
  assert.equal(judge({ OTHERS: "false", OTHER_JOBS: "skipped" }), true);
  assert.equal(judge({ OTHERS: "true", OTHER_JOBS: "success" }), true);
  for (const result of ["failure", "skipped", "cancelled"]) assert.equal(judge({ OTHERS: "true", OTHER_JOBS: result }), false, result);
});

// The seven heavy workflows. A draft starts none of their jobs: each begins at a job that a draft skips, and no job past it
// runs by `always()` without asking the same.
test("a draft pull request starts no heavy workflow, and marking it ready does", () => {
  for (const name of ["hub-model", "r4-kernel-lift", "desktop-tauri", "projections", "arm64-model", "machine-model", "hub-runner"]) {
    const text = readFileSync(new URL(`../../../.github/workflows/${name}.yml`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
    assert.match(text, /\n {2}pull_request:\n(?: {4}#.*\n)* {4}types: \[opened, synchronize, reopened, ready_for_review\]\n/, name);
    const jobs = text.slice(text.indexOf("\njobs:\n") + 7).split(/\n(?= {2}[\w-]+:\n)/).filter((job) => /^ {2}[\w-]+:\n/m.test(job));
    for (const job of jobs) {
      const [, own] = /^ {2}([\w-]+):\n/m.exec(job);
      const cond = /^ {4}if: (.*)$/m.exec(job)?.[1] ?? "";
      const asks = cond.includes("github.event.pull_request.draft != true") || /github\.event_name == 'schedule'/.test(cond);
      if (!/^ {4}needs: /m.test(job) || /always\(\)|cancelled\(\)|failure\(\)/.test(cond)) assert.ok(asks, `${name}: ${own}`);
    }
  }
});

test("a ready pull request into main that changes the hub project or the engine alone runs the Node tests alone", () => {
  const pr = (changed) => plan({ EVENT: "pull_request", DRAFT: "false", BASE: "main", CHANGED: changed });
  for (const changed of ["model/network/hub/app/src/Hci/Vm.lex.tex", "model/network/hub/app/lexlean.lock\nmodel/network/hub/model/ids.toml", "services/dashboard/a.mjs\nservices/payments/b.mjs\ntools/hub/hosts.py", "model/network/hub/x\n.github/workflows/hub-model.yml", "services/holohub/web/hub.mjs\nmodel/network/hub/app/src/Hub/Site.lex.tex", "services/holohub/model/ids.toml", ".github/foundation-once.sh\n.github/workflows/foundation-once.yml", "model/compute/engine/app/src/Load/Gguf.lex.tex", "model/compute/engine/app/lexlean.lock\ntools/engine-harness/tools/gguf_layout.py", "tools/engine-harness/x\n.github/workflows/r4-kernel-lift.yml", "model/compute/engine/x\nmodel/network/hub/x", "deploy/releases/bafkrei", "deploy/releases/a\ndeploy/releases/b"]) {
    const p = pr(changed);
    assert.deepEqual([p.tests, p.browsers, p.docs], ["true", "false", "false"], changed);
    assert.match(p.why, /hub project or the engine alone/);
  }
  // One path outside it, or one of this workflow's own three files, and everything runs.
  for (const changed of ["model/network/hub/x\nhosts/web/x.mjs", "model/network/hub/x\nmodel/foundation/interface/app/src/A.lex.tex", "model/network/hub/x\ntools/derive.mjs", "model/network/hub/x\n.github/ci-plan.sh", ".github/ci-kappa.mjs", "model/network/hub/x\n.github/workflows/shell-test.yml", "model/network/hubby/x", "services/holohubby/x", "services/holohub/x\nhosts/web/x.mjs", "inference-router/x\nmodel/network/hub/x", "model/compute/engine/x\nhosts/web/x.mjs", "tools/engine-harness/x\nmodel/foundation/interface/app/src/A.lex.tex", "model/compute/engines/x", "tools/engine-harness-2/x", "model/compute/engine/x\n.github/ci-plan.sh", "deploy/releases/a\ndeploy/release-channel.json", "deploy/worker/route.mjs", "deploy/releases/a\nhosts/web/x.mjs"]) {
    const p = pr(changed);
    assert.deepEqual([p.tests, p.browsers, p.docs], ["true", "true", "false"], changed);
  }
  // With documents beside the hub's files it is neither rule's: everything runs.
  assert.deepEqual(Object.values(pr("model/network/hub/x\ndocs/A.md")).slice(0, 2), ["true", "true"]);
});

// The judge of the workflow (qualification), run as it is written, with gh answering what a run's artifacts are named.
test("only a pass at the first try is kept: not a re-run's, not one with a second try in a job, not one that cannot be read", () => {
  const workflow = readFileSync(new URL("../../../.github/workflows/shell-test.yml", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const [, text] = /id: first\n[\s\S]*?run: \|\n((?: {10}.*\n)+)/.exec(workflow);
  const keep = (attempt, gh) => {
    const said = execFileSync(bash, ["-c", `gh() { ${gh}; }\nGITHUB_OUTPUT=$(mktemp); GITHUB_STEP_SUMMARY=/dev/null; ATTEMPT=${attempt}; ARTIFACTS=x\n${text.replace(/^ {10}/gm, "")}\ncat "$GITHUB_OUTPUT"`], { encoding: "utf8" });
    return said.trim();
  };
  assert.equal(keep(1, "echo"), "keep=true\nnode=true");
  assert.equal(keep(2, "echo"), "keep=false\nnode=false", "failed, run again, passed");
  assert.equal(keep(1, "echo flaky-firefox-2"), "keep=false\nnode=true", "a browser test passed on its second try: the Node tests did not");
  assert.equal(keep(1, "return 1"), "keep=false\nnode=true", "GitHub did not answer");
  // Every mark is asked of that step, the Node tests' of the first attempt alone, and every job that gives a test a
  // second try says when it did. No Node test is given one.
  const marks = [...workflow.matchAll(/- name: The κ of [^\n]*mark\n(?: {8}.*\n)*? {8}if: (.*)\n/g)].map((m) => m[1]);
  assert.equal(marks.length, 3);
  assert.deepEqual(marks.map((mark) => /steps\.first\.outputs\.(\w+) == 'true'/.exec(mark)?.[1]), ["node", "keep", "keep"]);
  assert.match(marks[0], /needs\.node\.result == 'success'/);
  assert.equal([...workflow.matchAll(/run: npm run test:browser/g)].length, [...workflow.matchAll(/FLAKY_FILE: /g)].length);
});

test("the Node tests are left out where they passed on these inputs, and the browsers on what they read, never on a request", () => {
  const ready = { EVENT: "pull_request", DRAFT: "false", BASE: "main", CHANGED: "hosts/web/x.mjs" };
  const said = (env) => { const p = plan(env); return [p.tests, p.browsers, p.whole]; };
  assert.deepEqual(said(ready), ["true", "true", "true"]);
  assert.deepEqual(said({ ...ready, NODE_PASSED: "7" }), ["false", "true", "true"]);
  assert.deepEqual(said({ ...ready, BROWSERS_PASSED: "8" }), ["true", "false", "true"]);
  assert.deepEqual(said({ ...ready, NODE_PASSED: "7", BROWSERS_PASSED: "8" }), ["false", "false", "true"]);
  assert.match(plan({ ...ready, NODE_PASSED: "7", BROWSERS_PASSED: "8" }).why, /in run 7, kept as blake3:[0-9a-f]{64}: reused.* in run 8, kept as blake3:[0-9a-f]{64}: reused/);
  assert.deepEqual(said({ EVENT: "push", NODE_PASSED: "7" }), ["false", "true", "true"]);
  assert.deepEqual(said({ EVENT: "workflow_dispatch", NODE_PASSED: "7", BROWSERS_PASSED: "8" }), ["true", "true", "true"]);
  assert.deepEqual(said({ EVENT: "schedule", PASSED: "6", NODE_PASSED: "7", BROWSERS_PASSED: "8" }), ["true", "true", "true"], "the daily run reuses nothing");
  // A run that leaves its browsers out by what it is, a draft or the hub's, never counts as whole.
  assert.deepEqual(said({ ...ready, DRAFT: "true" }), ["true", "false", "false"]);
  assert.deepEqual(said({ ...ready, CHANGED: "model/network/hub/x" }), ["true", "false", "false"]);
  assert.deepEqual(said({ ...ready, CHANGED: "docs/A.md", NODE_PASSED: "7" }), ["false", "false", "false"]);
});

// browsers-tree.sh, run over a repository made here that holds one file of every kind.
const UNREAD = ["model/network/hub", "services/payments", "services/dashboard", "services/holohub", "tools/hub", "model/compute/engine", "tools/engine-harness", "deploy/releases"];
const OWN = ["ci-plan.sh", "ci-kappa.mjs", "browsers-tree.sh", "workflows/shell-test.yml"].map((name) => `.github/${name}`);
const trimmer = fileURLToPath(new URL("../../../.github/browsers-tree.sh", import.meta.url)).replace(/\\/g, "/");
const unread = [...UNREAD.map((dir) => `${dir}/a b`), ".github/workflows/other.yml"];
const readable = [...OWN, "hosts/web/x", "model/foundation/interface/x", "docs/d", "deploy/worker/w", "deploy/release-channel.json", "tools/x", "model/network/hubby/x", "hosts/web/hub/x"];
const repository = () => {
  const at = mkdtempSync(join(tmpdir(), "ci-tree-"));
  test.after(() => rmSync(at, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd: at, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" } }).trim();
  const put = (path, text) => { mkdirSync(join(at, path, ".."), { recursive: true }); writeFileSync(join(at, path), text); git("add", "-A"); git("commit", "-q", "-m", "a"); };
  const trim = (...args) => execFileSync(bash, [trimmer, ...args], { cwd: at, encoding: "utf8" }).trim();
  git("init", "-q");
  for (const path of [...unread, ...readable]) put(path, path);
  return { at, git, put, trim };
};

// The installer's own plan step (desktop-tauri.yml), run as it is written, over a repository made here.
test("a ready pull request that changes hosts/web/ alone builds no installer; one file of the app's own, or main, does", () => {
  const workflow = readFileSync(new URL("../../../.github/workflows/desktop-tauri.yml", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const [, text] = / {6}- id: plan\n[\s\S]*?run: \|\n((?: {10}.*\n)+)/.exec(workflow);
  const { at, git, put } = repository();
  const build = (event, change, skip = "") => {
    change();
    const out = join(at, "..", `installer-${Math.random()}`);
    execFileSync(bash, ["-e", "-o", "pipefail", "-c", text.replace(/^ {10}/gm, "")], { cwd: at, stdio: "ignore", env: { ...process.env, EVENT: event, REF: event === "push" ? "refs/heads/main" : "refs/pull/1/merge", SKIP: skip, PASSED: "", GITHUB_OUTPUT: out.replace(/\\/g, "/"), GITHUB_STEP_SUMMARY: "/dev/null" } });
    const said = readFileSync(out, "utf8");
    rmSync(out);
    return { build: /^build=(.*)$/m.exec(said)[1], platforms: JSON.parse(/^matrix=(.*)$/m.exec(said)[1]).length };
  };
  const web = () => put("hosts/web/x", `web ${Math.random()}`);
  assert.deepEqual(build("pull_request", web), { build: "false", platforms: 1 });
  assert.deepEqual(build("push", web), { build: "true", platforms: 1 }, "main builds it after the merge");
  assert.deepEqual(build("workflow_dispatch", web), { build: "true", platforms: 5 });
  assert.deepEqual(build("push", web, "true"), { build: "false", platforms: 1 }, "inputs that passed");
  const own = ["hosts/desktop/src-tauri/src/main.rs", "model/foundation/interface/app/src/HologramWindow.lex.tex", "model/foundation/interface/app/src/HologramBrowser.lex.tex", ".github/workflows/desktop-tauri.yml", ".github/actions/boot-app/action.yml"];
  for (const path of own) assert.equal(build("pull_request", () => put(path, `a long enough text for a move, ${path}\n`.repeat(4))).build, "true", path);
  assert.equal(build("pull_request", () => { git("mv", "hosts/desktop/src-tauri/src/main.rs", "hosts/web/main.rs"); git("commit", "-q", "-m", "move"); }).build, "true", "a file moved out of the app");
  // The boot app's sources are inputs as hosts/web/ is: a ready pull request that changes one alone builds nothing.
  const sources = ["model/foundation/home/**", "model/network/hub/app/src/Home/**", "model/network/hub/app/language/prism.arch/**", "tools/place.mjs"];
  assert.equal(build("pull_request", () => put("tools/place.mjs", `placer ${Math.random()}`)).build, "false");
  // The filter names those paths, hosts/web/ and those sources and no other, so a path added to it is added to the step too.
  const [, paths] = /\n {2}pull_request:\n[\s\S]*? {4}paths: (\[.*\])\n/.exec(workflow);
  assert.deepEqual(JSON.parse(paths).sort(), ["hosts/desktop/**", "hosts/web/**", ".github/actions/boot-app/**", ...sources, ...own.slice(1, -1)].sort());
});

test("the browsers' κ moves with every file they may read, and only with those; the plan's paths are the same ones", () => {
  const { git, put, trim } = repository();
  let tree = trim();
  assert.deepEqual(git("ls-tree", "-r", "--name-only", tree).split("\n").sort(), [...readable].sort());
  for (const path of [...unread, "model/network/hub/new/file"]) { put(path, `changed ${path}`); assert.equal(trim(), tree, path); }
  for (const path of [...readable, "new/folder"]) { put(path, `changed ${path}`); const now = trim(); assert.notEqual(now, tree, path); tree = now; }
  assert.equal(git("status", "--porcelain"), "", "the checkout and its index are left as they were");
  // The script's rule for a pull request and this tree name the same paths.
  const alone = (path) => plan({ EVENT: "pull_request", DRAFT: "false", BASE: "main", CHANGED: path }).browsers === "false";
  assert.deepEqual([...unread, ...readable].filter((path) => path !== "docs/d" && alone(path)).sort(), [...unread].sort());
  // The κ is of that tree: the plan's own is the one its repository's trimmed tree gives.
  const image = `${process.env.ImageOS ?? "local"} ${process.env.ImageVersion ?? "local"} node ${process.version}`;
  const own = execFileSync(bash, [trimmer], { cwd: dir, encoding: "utf8" }).trim();
  assert.equal(plan({ EVENT: "push" }).browsersKappa, ciKappa({ tree: own, image }));
});

test("no file the site publishes of Hologram's own model, which the self-edit test opens, is one the browsers' κ leaves out", () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const names = (tree) => execFileSync("git", ["ls-tree", "-r", "-z", "--name-only", "--full-tree", tree], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").filter(Boolean);
  const seen = new Set(names(execFileSync(bash, [trimmer], { cwd: root, encoding: "utf8" }).trim()));
  const kept = names("HEAD").filter((path) => selfKeep(path, 1));
  assert.ok(kept.length > 500, `${kept.length} files are kept`);
  assert.deepEqual(kept.filter((path) => !seen.has(path)), []);
});

test("every browser job first takes away what the browsers' κ leaves out, and only that", () => {
  const workflow = readFileSync(new URL("../../../.github/workflows/shell-test.yml", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  for (const job of ["browsers", "cold-open", "self-edit"]) {
    const text = workflow.slice(workflow.indexOf(`\n  ${job}:\n`) + 1).split(/\n(?= {2}[\w-]+:\n)/)[0];
    const steps = text.split(/\n {6}- /).slice(1);
    assert.match(steps[2], /run: bash \.github\/browsers-tree\.sh --take-away/, `${job}: right after its checkout and Node.js`);
  }
  const { at, trim } = repository();
  trim("--take-away");
  assert.deepEqual(unread.filter((path) => existsSync(join(at, path))), []);
  assert.deepEqual(readable.filter((path) => !existsSync(join(at, path))), []);
});
