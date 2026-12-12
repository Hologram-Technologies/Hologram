// Skills made by rewriteFrom (skill.mjs), through the seam itself on the pinned toolchain run in this process. For each
// kind of mistake in test/holes/ a skill is made from one module's failing and passing texts and the diagnostics the
// vector records, then offered at the other module's failed check, where the names differ; the pinned LexLean checks
// and the repair word (HK-1033) decides. Held, in both directions: seven kinds are kept and the module is then that
// vector's own `after`, byte for byte; the title kind does not carry, and there nothing is written. No model is called.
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
import { checkSkill, rewriteFrom } from "../skill.mjs";
import { kernels } from "./helpers.mjs";

const skip = process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false;
const enc = new TextEncoder();
const root = new URL("../", import.meta.url);
const dir = new URL("./holes/", import.meta.url);
const vectors = readdirSync(dir).filter((name) => name.endsWith(".json")).sort().map((name) => ({ name, ...JSON.parse(readFileSync(new URL(name, dir), "utf8")) }));
// The vectors name their module Model; the project's model module is App.
const asApp = (text) => text.replace("{lexlean}{Model}", "{lexlean}{App}");
const PATH = "app/app/src/App.lex.tex";

test("a skill made from one module's fix repairs the other module of its kind at the seam, or writes nothing", { skip, timeout: 900_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "q-rewrite-from-seam-"));
  try {
    const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
    const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
    const project = await h.project({ files: { "prism.project": enc.encode(`id = "${"ea".repeat(32)}"\n`) } });
    const shell = project.shell({ toolchain: h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs") }) }) });
    const live = createVfs();
    live.fs.mkdir("/workspace", { recursive: true });
    live.fs.writeFile("/workspace/prism.project", `id = "${"ea".repeat(32)}"\n`);
    const branch = await openBranch({ kernels, store: h.store, live, session: "rewrite-from-seam-1" });
    const tools = agentTools({ kernels, branch, store: h.store, exec: prismExec({ project, shell, branch }) });
    const writer = { granted: true, live: true, signed: true, bound: true, scope: "all", allowed: "write", consent: new Set() };
    let n = 0;
    const many = (name, input) => tools.call([{ id: `c${++n}`, name, input }], writer);
    const call = async (...given) => (await many(...given)).find((r) => !r.within);
    const now = async () => (await call("read_file", { path: PATH })).result;
    let offered = [];
    tools.useSkills(async () => offered);
    assert.equal((await call("prism.init", { dir: "app", name: "tools" })).result.status, 0);

    const repaired = vectors.filter((v) => /^[0-9][0-9]-[a-z]+-[12][.]json$/.test(v.name));
    assert.equal(repaired.length, 16);
    const carried = [];
    for (const from of repaired) {
      const to = repaired.find((v) => v.kind === from.kind && v.name !== from.name);
      const made = rewriteFrom({ before: asApp(from.before), after: asApp(from.after), diagnostics: from.diagnostics });
      assert.equal(made.error, undefined, `${from.name}: ${made.message}`);
      const before = asApp(to.before);
      offered = [];
      await call("write_file", { path: PATH, content: before });
      offered = [{ name: made.skill.module, skill: checkSkill(made.skill) }];
      const out = await many("lexlean_check", { project: "app" });
      const top = out.find((r) => !r.within);
      if (from.kind === "title") {
        // The title's own words are part of what was replaced, so the step does not fit another title: nothing is written.
        assert.deepEqual(top.result.repair.tried, [{ skill: made.skill.module, answer: "drop", error: "rewrite.nomatch" }], from.name);
        assert.equal(out.filter((r) => r.within).length, 0, "no write was made");
        assert.equal(await now(), before);
        continue;
      }
      assert.equal(top.result.status, 0, `${from.name} -> ${to.name}: ${JSON.stringify(top.result.repair ?? top.result.report?.diagnostics ?? null).slice(0, 400)}`);
      assert.equal(top.result.repaired?.skill, made.skill.module);
      assert.equal(await now(), asApp(to.after), `${from.name} -> ${to.name}: the module is the vector's after`);
      carried.push(from.kind);
    }
    assert.deepEqual([...new Set(carried)].sort(), ["constant", "ctor", "equals", "measure", "minus", "nil", "reserved"]);
    assert.equal(carried.length, 14);
  } finally { await rm(disk, { recursive: true, force: true }); }
});
