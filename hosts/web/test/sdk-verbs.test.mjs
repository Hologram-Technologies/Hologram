// prism-code's `eval` and `lock` in the tab (docs/CURSOR-PARITY.md 2.12): the pinned release's own functions, run
// as jobs on the model's files, give the --json reports `npx prism-code@<pin>` gives on the same files, and the lock
// the tab writes is npx's, byte for byte. Needs npx (npm's cache keeps the release). PRISM_PARITY=0 skips it.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { TOOLCHAIN, memoryBacking, openHolospace } from "../holospace.mjs";
import { inProcessHost } from "../toolchain.mjs";
import { mirrored } from "./toolchain-mirror.mjs";
import { STARTER } from "./starter.mjs";

const skip = process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false;
const enc = new TextEncoder();
const dec = new TextDecoder();
const root = new URL("../", import.meta.url);

test("eval, lock, record, replay, defects and brief in the tab give npx's reports and bytes", { skip, timeout: 1_800_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "sdk-verbs-"));
  try {
    const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
    const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
    const project = await h.project({ files: { "prism.project": enc.encode(`id = "${"d4".repeat(32)}"\n`) } });
    const shell = project.shell({ toolchain: h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs") }) }) });
    const line = async (text) => { const out = [], err = []; const r = await shell.run(text, { out: (b) => out.push(dec.decode(b)), err: (b) => err.push(dec.decode(b)) }); return { status: r.status, out: out.join(""), err: err.join("") }; };
    const npx = (args, cwd) => { try { return { status: 0, out: execSync(`npx -y prism-code@${TOOLCHAIN.prismCode} ${args}`, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 600_000, env: { ...process.env, PRISM_HOME: join(disk, "prism-home") } }) }; } catch (e) { return { status: e.status, out: String(e.stdout ?? "") }; } };
    const report = (text) => { const r = JSON.parse(text); delete r.durationMs; for (const a of r.summary?.answers ?? []) delete a.ms; return r; };
    assert.equal((await line("init app --name echo")).status, 0);
    // The same files on disk.
    const visit = async (dir) => { for (const e of await project.workspace.readDirectory(dir)) { const p = dir ? `${dir}/${e.name}` : e.name; if (e.dir) await visit(p); else { await mkdir(dirname(join(disk, "w", p)), { recursive: true }); await writeFile(join(disk, "w", p), await project.workspace.readFile(p)); } } };
    await visit("");
    const at = join(disk, "w", "app");

    const evalArgs = `eval ${STARTER.accepted} ${STARTER.refused} --vectors --as-vector --json`;
    const [here, there] = [await line(`cd app && ${evalArgs}`), npx(evalArgs, at)];
    assert.equal(here.status, there.status, here.err);
    assert.deepEqual(report(here.out), report(there.out), "eval's report is npx's");
    assert.equal(report(here.out).summary.answers[0].response, STARTER.acceptedAnswer);
    assert.equal(report(here.out).summary.answers[1].response, STARTER.refusedAnswer);

    const [lockHere, lockThere] = [await line("lock --check --json"), npx("lock --check --json", at)];
    assert.equal(lockHere.status, 0, lockHere.out + lockHere.err);
    assert.deepEqual(report(lockHere.out), report(lockThere.out), "lock --check's report is npx's");

    // current: true means the lock proposed here is, byte for byte, the one npx's init wrote.
    assert.equal(report(lockHere.out).summary.current, true);

    // record and replay: on the same holo (each side builds it; parity.test.mjs holds the two to one label).
    const builtHere = JSON.parse((await line("build --json")).out).summary.artifact;
    const builtThere = JSON.parse(npx("build --json", at).out).summary.artifact;
    const [recHere, recThere] = [await line(`record ${builtHere}`), npx(`record ${builtThere}`, at)];
    assert.equal(recHere.status, 0, recHere.err);
    assert.equal(recHere.out, recThere.out, "the recording is npx's, byte for byte");
    await line(`record ${builtHere} --output rec.json`);
    await writeFile(join(at, "rec.json"), recThere.out);
    const replayed = [await line(`replay rec.json --image ${builtHere} --json`), npx(`replay rec.json --image ${builtThere} --json`, at)];
    assert.deepEqual(replayed.map((r) => r.status), [0, 0]);
    assert.equal(replayed[0].out, replayed[1].out, "replay's result is npx's, byte for byte");
    // A recording that says the app answered otherwise: both replays diverge, alike.
    const forged = JSON.stringify(JSON.parse(recThere.out), null, 0).replace(/"response":"6163636570746564"/, '"response":"6a656c6c6f"');
    await project.workspace.writeFile("app/forged.json", enc.encode(forged));
    await writeFile(join(at, "forged.json"), forged);
    const diverged = [await line(`replay forged.json --image ${builtHere} --json`), npx(`replay forged.json --image ${builtThere} --json`, at)];
    assert.deepEqual(diverged.map((r) => [r.status, JSON.parse(r.out).divergenceCount]), [[1, 1], [1, 1]]);

    // defects: a brief's defects planted and judged in the tab, with npx's results.
    const brief = [
      'schema = "prism/brief/1"', 'thesis = "An app that accepts a name of 3 to 20 bytes."', 'audience = "tests"', "",
      "[[defect]]", 'guarantee = "APP-01"', 'defect = "a name of any length is accepted"', 'file = "app/src/App.lex.tex"', 'find = "body: ((3 <=? size) && (size <=? 20))"', 'replace = "body: true"', "",
      "[[defect]]", 'guarantee = "APP-01"', 'defect = "a cosmetic edit"', 'file = "app/src/App.lex.tex"', `find = "\\\\title{Text application model}"`, `replace = "\\\\title{Text application model, edited}"`, "",
    ].join("\n");
    await project.workspace.writeFile("app/model/brief.toml", enc.encode(brief));
    await writeFile(join(at, "model", "brief.toml"), brief);
    const [defHere, defThere] = [await line("defects --json"), npx("defects --json", at)];
    assert.equal(defHere.status, defThere.status, defHere.err);
    assert.deepEqual(report(defHere.out).summary, report(defThere.out).summary, "defects' results are npx's");
    assert.equal(report(defHere.out).summary.results[0].caught, true, "the length rule broken is refused");
    assert.deepEqual(report(defHere.out).diagnostics.map((d) => d.code), report(defThere.out).diagnostics.map((d) => d.code));

    // brief: BRIEF.md from the registers, by prism-code's own readBrief and renderBrief, the defects' last run in it.
    const [briefHere, briefThere] = [await line("brief --json"), npx("brief --json", at)];
    assert.equal(briefHere.status, briefThere.status, briefHere.err);
    const { brief: _a, ...hereSummary } = report(briefHere.out).summary, { brief: _b, ...thereSummary } = report(briefThere.out).summary;
    assert.deepEqual(hereSummary, thereSummary, "brief's report is npx's");
    assert.equal(dec.decode(await project.workspace.readFile("app/BRIEF.md")), await readFile(join(at, "BRIEF.md"), "utf8"), "BRIEF.md is npx's, byte for byte");
    // Built as it is now: both say the guarantee is proved and not yet accepted (0.11.21's brief counts).
    await line("build --json"); npx("build --json", at);
    const [provedHere, provedThere] = [await line("brief --json"), npx("brief --json", at)];
    assert.deepEqual(
      [report(provedHere.out).summary, report(provedThere.out).summary].map((s) => [s.proved, s.notAccepted, s.changed, s.ruleOnly]),
      [[0, 1, 0, 1], [0, 1, 0, 1]],
    );
    assert.equal(dec.decode(await project.workspace.readFile("app/BRIEF.md")), await readFile(join(at, "BRIEF.md"), "utf8"));

    // lexlean.toml changed: both say the lock is stale, and both refuse what LexLean does not accept, alike.
    const toml = `app/${report(lockThere.out).summary.lockfile.replace(/lexlean\.lock$/, "lexlean.toml")}`;
    const changed = `${dec.decode(await project.workspace.readFile(toml))}\n# a comment\n`;
    await project.workspace.writeFile(toml, enc.encode(changed));
    await writeFile(join(disk, "w", toml), changed);
    const codes = (r) => [r.status, report(r.out).summary, report(r.out).diagnostics.map((d) => d.code)];
    assert.deepEqual(codes(await line("lock --check --json")), codes(npx("lock --check --json", at)), "a stale lock fails --check alike");
    assert.deepEqual(codes(await line("lock --json")), codes(npx("lock --json", at)), "and lock answers alike");
  } finally { await rm(disk, { recursive: true, force: true }); }
});
