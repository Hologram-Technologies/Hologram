// Verified speculation (docs/CURSOR-PARITY.md 2.10, HK-38): three candidate models for the tic-tac-toe app, one
// correct and two wrong, each checked by the pinned prism-code in its own scratch tree, side by side. Only the correct
// one is badged verified, and it ranks first; a verdict shown against another tree is never verified; two
// candidates that make the same tree are checked once.
import assert from "node:assert/strict";
import test from "node:test";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { TOOLCHAIN, memoryBacking, openHolospace } from "../holospace.mjs";
import { inProcessHost } from "../toolchain.mjs";
import { mirrored } from "./toolchain-mirror.mjs";
import { createVfs } from "../vfs.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { prismExec } from "../agent-prism.mjs";
import { speculate, claimOf } from "../agent-speculate.mjs";
import { REGISTERS, tictactoe } from "./tictactoe-fixture.mjs";
import { kernels } from "./helpers.mjs";

const skip = process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false;
const enc = new TextEncoder();
const dec = new TextDecoder();
const root = new URL("../", import.meta.url);
const ID = `id = "${"c9".repeat(32)}"\n`;

test("2.10: of three candidates, only the one whose own check passed is verified, and it ranks first", { skip, timeout: 1_800_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "speculate-"));
  try {
    const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
    const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
    const host = await inProcessHost({ dir: join(disk, ".jobs") });
    const toolchain = h.toolchain({ fetchBytes: mirrored, kernelFetch, host });
    // The base: prism-code init on the agent's branch.
    const project = await h.project({ files: { "prism.project": enc.encode(ID) } });
    const live = createVfs();
    live.fs.mkdir("/workspace", { recursive: true });
    live.fs.writeFile("/workspace/prism.project", ID);
    const branch = await openBranch({ kernels, store: h.store, live, session: "spec" });
    const tools = agentTools({ kernels, branch, store: h.store, exec: prismExec({ project, shell: project.shell({ toolchain }), branch }) });
    const [init] = await tools.call([{ id: "i", name: "prism.init", input: { dir: "app", name: "tictactoe" } }], { granted: true, live: true, signed: true, bound: true, scope: "all", allowed: "write", consent: new Set() });
    assert.equal(init.result.status, 0, init.result.output);
    const read = (p) => dec.decode(branch.vfs.fs.readFile(`/workspace/${p}`));
    const whole = (wrong) => tictactoe(read("app/app/src/App.lex.tex"), read("app/model/ids.toml"), wrong);
    // A candidate is an agent's edit, so it is LexLean and nothing else (HK-71); the registers every candidate is
    // judged against (the ID, the theorem that proves it, its scenario) are the person's, put on the branch first.
    const model = (files) => ({ "app/app/src/App.lex.tex": files["app/app/src/App.lex.tex"] });
    const good = model(whole(false)), broken = model(whole(true));
    for (const path of REGISTERS) branch.vfs.fs.writeFile(`/workspace/${path}`, whole(false)[path]);
    const garbled = { "app/app/src/App.lex.tex": good["app/app/src/App.lex.tex"].replace("body: ((target <? 9) && (cell =? 46))", "body: ((target <? 9) && (cell =? ))") };

    // Each tree judged in a project of its own: prism-code build --json (check, Lean's kernel, the vectors), by the pinned toolchain.
    let checks = 0;
    const check = async (files) => {
      checks += 1;
      // A project is named by its prism.project id: each scratch tree gets its own, from the tree's own κ.
      const own = new Map(files);
      own.set("prism.project", enc.encode(`id = "${(await import("../agent-branch.mjs")).treeLabelOf(files).label.slice(7)}"\n`));
      const p = await h.project({ files: Object.fromEntries(own) });
      const out = [], errs = [];
      const r = await p.shell({ toolchain }).run("build app --json", { out: (b) => out.push(dec.decode(b)), err: (b) => errs.push(dec.decode(b)) });
      // A build that printed no report says why on its error stream: that is the failure, as it was said.
      if (!out.join("").trim()) throw new Error(`build answered ${r.status} with no report: ${errs.join("").slice(0, 600)}`);
      const report = JSON.parse(out.join(""));
      return { ok: r.status === 0 && report.ok === true, toolchain: TOOLCHAIN.label, report };
    };
    const t0 = performance.now();
    const ranked = await speculate({ kernels, branch, candidates: [{ id: "broken", files: broken }, { id: "garbled", files: garbled }, { id: "good", files: good }, { id: "good-again", files: good }], check, pinned: TOOLCHAIN.label });
    const ms = performance.now() - t0;
    assert.deepEqual(ranked.map((r) => [r.id, r.claim]), [["good", "verified"], ["good-again", "verified"], ["broken", "failed"], ["garbled", "failed"]], JSON.stringify(ranked.map((r) => [r.id, r.report?.error ?? r.report?.diagnostics?.map((d) => d.code + ": " + String(d.message).slice(0, 120))])));
    assert.equal(checks, 3, "two candidates with one tree are checked once");
    // 0.11.21 refuses the broken rule at the vector that a taken square answers legal, before the theorem is judged.
    assert.ok(ranked[2].report.diagnostics.some((d) => d.code === "build.vectors" && /....X....4/.test(d.message)), JSON.stringify(ranked[2].report.diagnostics));
    // A badge shown against another tree is never verified, though the verdict passed.
    assert.equal(await claimOf(kernels, { shown: ranked[2].tree, verdict: ranked[0].verdict, pinned: TOOLCHAIN.label }), "unverified");
    assert.equal(await claimOf(kernels, { shown: ranked[0].tree, verdict: { ...ranked[0].verdict, toolchain: "blake3:" + "0".repeat(64) }, pinned: TOOLCHAIN.label }), "unverified", "another toolchain's verdict");
    assert.equal(await claimOf(kernels, { shown: ranked[0].tree, verdict: ranked[0].verdict, pinned: TOOLCHAIN.label }), "verified");
    console.log(`# three trees checked side by side in ${ms.toFixed(0)} ms`);
  } finally { await rm(disk, { recursive: true, force: true }); }
});
