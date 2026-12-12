// The vectors of test/holes/ through the seam itself (agent-tools.mjs repairAfter), on the pinned toolchain run in this
// process: each positive vector's `before` is written as the project's model module, the pinned LexLean checks it, the
// vector's skill is offered, and the repair word (HK-1033) decides. Held: LexLean's diagnostics are the ones the vector
// records (code, message, path and line), the rewrite is kept, and the module is then the vector's `after`, byte for
// byte. And the pair whose words cannot tell them apart: the wrong skill's rewrite does not check and is dropped with
// the module as it was, and the right skill, tried next, repairs. No model is called.
// Needs the toolchain mirror (test/.toolchain) or the network.
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { memoryBacking, openHolospace } from "../holospace.mjs";
import { inProcessHost } from "../toolchain.mjs";
import { mirrored } from "./toolchain-mirror.mjs";
import { createVfs } from "../vfs.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { prismExec } from "../agent-prism.mjs";
import { checkSkill } from "../skill.mjs";
import { kernels } from "./helpers.mjs";

const skip = process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false;
const enc = new TextEncoder();
const root = new URL("../", import.meta.url);
const dir = new URL("./holes/", import.meta.url);
const vectors = readdirSync(dir).filter((name) => name.endsWith(".json")).sort().map((name) => ({ name, ...JSON.parse(readFileSync(new URL(name, dir), "utf8")) }));
// The vectors name their module Model; the project's model module is App.
const asApp = (text) => text.replace("{lexlean}{Model}", "{lexlean}{App}");
const PATH = "app/app/src/App.lex.tex";

test("every repair vector is kept at the seam by the pinned LexLean, and the module is then the vector's own", { skip, timeout: 900_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "q-holes-seam-"));
  try {
    const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
    const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
    const project = await h.project({ files: { "prism.project": enc.encode(`id = "${"e9".repeat(32)}"\n`) } });
    const shell = project.shell({ toolchain: h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs") }) }) });
    const live = createVfs();
    live.fs.mkdir("/workspace", { recursive: true });
    live.fs.writeFile("/workspace/prism.project", `id = "${"e9".repeat(32)}"\n`);
    const branch = await openBranch({ kernels, store: h.store, live, session: "holes-seam-1" });
    const tools = agentTools({ kernels, branch, store: h.store, exec: prismExec({ project, shell, branch }) });
    const writer = { granted: true, live: true, signed: true, bound: true, scope: "all", allowed: "write", consent: new Set() };
    let n = 0;
    const many = (name, input) => tools.call([{ id: `c${++n}`, name, input }], writer);
    const call = async (...given) => (await many(...given)).find((r) => !r.within);
    const now = async () => (await call("read_file", { path: PATH })).result;
    let offered = [];
    tools.useSkills(async () => offered);
    assert.equal((await call("prism.init", { dir: "app", name: "tools" })).result.status, 0);

    const repaired = vectors.filter((v) => /^\d\d-[a-z]+-[12]\.json$/.test(v.name));
    assert.equal(repaired.length, 16);
    for (const v of repaired) {
      const before = asApp(v.before), after = asApp(v.after);
      offered = [];
      await call("write_file", { path: PATH, content: before });
      const plain = await call("lexlean_check", { project: "app" });
      assert.equal(plain.result.status, 1, v.name);
      // What the pinned LexLean says is what the vector records: the rewrite was held to these in q-holes.test.mjs.
      const shape = (d) => ({ code: d.code, message: d.message, path: d.primary?.path, line: d.line ?? d.primary?.line_start });
      assert.deepEqual(plain.result.report.diagnostics.map(shape), v.diagnostics.map(shape), v.name);
      offered = [{ name: v.skill.module, skill: checkSkill(v.skill) }];
      const kept = await call("lexlean_check", { project: "app" });
      assert.equal(kept.result.status, 0, `${v.name}: ${JSON.stringify(kept.result.repair ?? kept.result.report?.diagnostics ?? null).slice(0, 400)}`);
      assert.equal(kept.result.repaired?.skill, v.skill.module, v.name);
      assert.equal(await now(), after, `${v.name}: the module is the vector's after`);
    }

    // Two kinds LexLean reports in the same words. The wrong skill alone: its rewrite does not check, and is dropped.
    const pair = vectors.find((v) => v.name.endsWith("edge-two-kinds-same-words.json"));
    const right = vectors.find((v) => v.name.endsWith("-measure-1.json"));
    const wrong = { name: pair.skill.module, skill: checkSkill(pair.skill) };
    const fits = { name: right.skill.module, skill: checkSkill(right.skill) };
    assert.notEqual(wrong.name, fits.name);
    await call("write_file", { path: PATH, content: asApp(pair.before) });
    offered = [wrong];
    const dropped = await many("lexlean_check", { project: "app" });
    assert.deepEqual(dropped.find((r) => !r.within).result.repair.tried, [{ skill: wrong.name, answer: "drop" }]);
    assert.ok(dropped.some((r) => r.within && r.name === "write_file" && r.answer === "ok"), "the wrong skill did rewrite the module");
    assert.equal(await now(), asApp(pair.before), "and the module is as it was");
    // Both offered, the wrong one first: it is dropped, and the right one then repairs.
    offered = [wrong, fits];
    const both = await call("lexlean_check", { project: "app" });
    assert.equal(both.result.status, 0);
    assert.equal(both.result.repaired.skill, fits.name);
    assert.equal(await now(), asApp(right.after));
  } finally { await rm(disk, { recursive: true, force: true }); }
});
