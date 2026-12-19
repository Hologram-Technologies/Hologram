// The κ a kernel's verified build is kept and fetched under (tools/derive.mjs kernelKappas, .github/actions/kernel-kappa),
// held in a repository made for the test: a change to the kernel's sources, to its generator or a module that one imports,
// a source not yet committed, or another prism-code each give another κ; a change anywhere else, or to a file git
// ignores, does not. And a kept build is reused only for its own κ, its own kernel, and a holo that is the bytes of its
// label. Planted: a κ that left out the generator's imports would let a changed router generator reuse the old build,
// and the third assertion of the first test refuses it; a reuse that skipped the label check would pin a corrupt holo,
// and the last test refuses it.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { kernelKappas, keepPass, passOf } from "../../../tools/derive.mjs";

const repo = fileURLToPath(new URL("../../../", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "kernel-kappa-"));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };
const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", env }).trim();
const put = (path, text) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text); };
const commit = (path, text) => { put(path, text); git("add", "-A"); git("commit", "-q", "-m", path); };

const fleet = { name: "fleet", dir: "model/network/fleet", render: "fleet_kernel.py", check: "fleet" };
const launch = { name: "launch", dir: "model/foundation/sandbox", render: null, check: null };
const kappa = (k = fleet, prismCode = "1.0.0") => kernelKappas({ kernels: [k], root: dir, prismCode })[k.name];

git("init", "-q", "-b", "main");
git("config", "core.autocrlf", "false");
put(".gitignore", "**/.prism/\n");
put("tools/kernel-words/fleet_kernel.py", "import json, sys\nfrom kgen import K, hexb\nWORDS = [\"fleet\"]\n");
put("tools/kernel-words/kgen.py", "import json\n");
put("tools/kernel-words/names_kernel.py", "from kgen import K\n");
put("model/network/fleet/app/src/Fleet.lex.tex", "fleet\n");
put("model/network/fleet/CONFORMANCE.md", "# fleet\n");
put("model/foundation/sandbox/app/src/Holospace.lex.tex", "launch\n");
put("model/foundation/sandbox/CONFORMANCE.md", "# launch\n");
commit("docs/a.md", "a\n");

test("a kernel's κ changes with its sources, its generator and what that imports, and prism-code; nothing else moves it", () => {
  const before = kappa();
  assert.match(before, /^blake3:[0-9a-f]{64}$/);
  commit("docs/a.md", "b\n");
  commit("tools/kernel-words/names_kernel.py", "from kgen import K, hexb\n");
  assert.equal(kappa(), before, "a document and another kernel's generator leave it");
  commit("tools/kernel-words/kgen.py", "import json, sys\n");
  const imported = kappa();
  assert.notEqual(imported, before, "a module the generator imports moves it");
  commit("tools/kernel-words/fleet_kernel.py", "import json, sys\nfrom kgen import K, hexb\nWORDS = [\"fleet\", \"cluster\"]\n");
  const generated = kappa();
  assert.notEqual(generated, imported, "the generator moves it");
  commit("model/network/fleet/CONFORMANCE.md", "# fleet, written again\n");
  assert.notEqual(kappa(), generated, "what its build writes back moves it");
  const committed = kappa();
  assert.notEqual(kappa(fleet, "1.0.1"), committed, "another prism-code moves it");
  put("model/network/fleet/app/.prism/build/x", "ignored\n");
  assert.equal(kappa(), committed, "a file git ignores leaves it");
  put("model/network/fleet/app/src/Router.lex.tex", "rendered, not yet committed\n");
  assert.notEqual(kappa(), committed, "a source as it stands, not as committed");
  rmSync(join(dir, "model/network/fleet/app/src/Router.lex.tex"));
  assert.equal(git("status", "--porcelain", "--untracked-files=no"), "", "the index is never touched");
});

test("the launch kernel's κ holds its own CONFORMANCE.md, which its build writes", () => {
  const before = kappa(launch);
  commit("model/network/fleet/app/src/Fleet.lex.tex", "fleet, changed\n");
  assert.equal(kappa(launch), before);
  commit("model/foundation/sandbox/CONFORMANCE.md", "# launch, written again\n");
  assert.notEqual(kappa(launch), before);
});

test("a kept build is reused only for its own κ and kernel, and only while its holo is the bytes of its label", () => {
  const pin = JSON.parse(readFileSync(join(repo, "hosts/web/kernels/kernel.json"), "utf8")).onDemand.find((k) => k.name === "fleet");
  const built = join(dir, "model/network/fleet/app/.prism/build/holospace-fleet-kernel.holo");
  mkdirSync(dirname(built), { recursive: true });
  copyFileSync(join(repo, "hosts", "web", pin.holo), built);
  const now = kappa();
  const pass = keepPass(fleet, now, built, pin.vectors, dir);
  assert.equal(pass.blake3, pin.blake3, "the record names the holo's own label");
  assert.equal(passOf(fleet, now, dir)?.blake3, pin.blake3);
  assert.equal(passOf(fleet, kappa(fleet, "1.0.1"), dir), null, "another κ");
  assert.equal(passOf({ ...fleet, name: "names" }, now, dir), null, "another kernel");
  const bytes = readFileSync(built);
  bytes[bytes.length - 1] ^= 1;
  writeFileSync(built, bytes);
  assert.equal(passOf(fleet, now, dir), null, "a holo that is not the bytes of its label");
});

// prism-code check holds the copies in model/foundation/sandbox to their template.lock; this holds the top ones to the copies.
test("AGENTS.md and VERIFICATION.md at the top are the ones the launch project's template.lock binds", () => {
  for (const file of ["AGENTS.md", "VERIFICATION.md"]) assert.deepEqual(readFileSync(join(repo, file)), readFileSync(join(repo, "model/foundation/sandbox", file)), file);
});
