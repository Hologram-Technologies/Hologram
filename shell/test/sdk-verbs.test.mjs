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

const skip = process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false;
const enc = new TextEncoder();
const dec = new TextDecoder();
const root = new URL("../", import.meta.url);

test("eval and lock in the tab give npx's reports; the lock written is npx's", { skip, timeout: 1_800_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "sdk-verbs-"));
  try {
    const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
    const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
    const project = await h.project({ files: { "prism.project": enc.encode(`id = "${"d4".repeat(32)}"\n`) } });
    const shell = project.shell({ toolchain: h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs") }) }) });
    const line = async (text) => { const out = [], err = []; const r = await shell.run(text, { out: (b) => out.push(dec.decode(b)), err: (b) => err.push(dec.decode(b)) }); return { status: r.status, out: out.join(""), err: err.join("") }; };
    const npx = (args, cwd) => { try { return { status: 0, out: execSync(`npx -y prism-code@${TOOLCHAIN.prismCode} ${args}`, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 600_000 }) }; } catch (e) { return { status: e.status, out: String(e.stdout ?? "") }; } };
    const report = (text) => { const r = JSON.parse(text); delete r.durationMs; for (const a of r.summary?.answers ?? []) delete a.ms; return r; };
    assert.equal((await line("init app --name echo")).status, 0);
    // The same files on disk.
    const visit = async (dir) => { for (const e of await project.workspace.readDirectory(dir)) { const p = dir ? `${dir}/${e.name}` : e.name; if (e.dir) await visit(p); else { await mkdir(dirname(join(disk, "w", p)), { recursive: true }); await writeFile(join(disk, "w", p), await project.workspace.readFile(p)); } } };
    await visit("");
    const at = join(disk, "w", "app");

    const evalArgs = `eval hello "two words" --vectors --as-vector --json`;
    const [here, there] = [await line(`cd app && ${evalArgs}`), npx(evalArgs, at)];
    assert.equal(here.status, there.status, here.err);
    assert.deepEqual(report(here.out), report(there.out), "eval's report is npx's");
    assert.equal(report(here.out).summary.answers[0].response, "hello");

    const [lockHere, lockThere] = [await line("lock --check --json"), npx("lock --check --json", at)];
    assert.equal(lockHere.status, 0, lockHere.out + lockHere.err);
    assert.deepEqual(report(lockHere.out), report(lockThere.out), "lock --check's report is npx's");

    // current: true means the lock proposed here is, byte for byte, the one npx's init wrote.
    assert.equal(report(lockHere.out).summary.current, true);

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
