// Repair at a failed check (agent-tools.mjs repairAfter; the repair word, HK-1033): a learned skill whose steps are
// rewrites is tried when lexlean_check fails on one module, before the result goes back. Held here, on the pinned
// toolchain run in this process with Lean's kernel proving: a rewrite is kept only when the module then checks and
// every theorem the project stated is still stated and proved; anything else leaves the branch exactly as it was; the
// result says what was repaired; the repair's calls are recorded as the harness's and are not learned from; at most
// three skills are tried and a repair is never repaired; a tainted session, an outside agent's session and a caller
// that may only read keep nothing. No model is called anywhere in this file.
// Needs the toolchain mirror (test/.toolchain) or the network.
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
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
import { checkSkill, stepsOf } from "../skill.mjs";
import { kernels } from "./helpers.mjs";

const skip = process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false;
const enc = new TextEncoder();
const root = new URL("../", import.meta.url);
const GOOD = "\\end{semanticmodule}";
const BAD = "\\endx{semanticmodule}";

test("a repair skill at a failed check: kept only when it checks and no theorem is lost, else the branch is as it was", { skip, timeout: 900_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "q-repair-"));
  try {
    const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
    const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
    const project = await h.project({ files: { "prism.project": enc.encode(`id = "${"e7".repeat(32)}"\n`) } });
    const shell = project.shell({ toolchain: h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs") }) }) });
    const live = createVfs();
    live.fs.mkdir("/workspace", { recursive: true });
    live.fs.writeFile("/workspace/prism.project", `id = "${"e7".repeat(32)}"\n`);
    const branch = await openBranch({ kernels, store: h.store, live, session: "repair-1" });
    const tools = agentTools({ kernels, branch, store: h.store, exec: prismExec({ project, shell, branch }) });
    const writer = { granted: true, live: true, signed: true, bound: true, scope: "all", allowed: "write", consent: new Set() };
    const reader = { ...writer, allowed: "read" };
    let n = 0;
    const many = (name, input, caller = writer, id = `c${++n}`) => tools.call([{ id, name, input }], caller);
    const call = async (...given) => (await many(...given)).find((r) => !r.within);

    assert.equal((await call("prism.init", { dir: "app", name: "tools" })).result.status, 0);
    // The template's model, with one more definition and a theorem about it that nothing else names: a rewrite can
    // drop that theorem and the project still checks and proves, so only the comparison of what was stated stands
    // between such a rewrite and being kept.
    const model = "app/app/src/App.lex.tex";
    const template = (await call("read_file", { path: model })).result;
    const at = template.indexOf("definition{\n  name: application,");
    assert.ok(at > 0 && template.includes(GOOD), "the template's model has its application record and ends as a module does");
    const theorem = "theorem{\n  name: echoKept_answers_with_the_request,\n  parameters: [request : Bytes],\n  statement: ((echoKept request) = request),\n  proof: simplify{\n    definitions: [echoKept]\n  },\n  axioms: []\n}\n\n";
    const text = template.slice(0, at) + "definition{\n  name: echoKept,\n  parameters: [request : Bytes],\n  result: Bytes,\n  body: request\n}\n\n" + theorem + template.slice(at);
    await call("write_file", { path: model, content: text });
    assert.equal((await call("prism.check", { dir: "app" })).result.status, 0, "the model with its added theorem checks and proves");
    const broken = text.replace(GOOD, BAD);
    const breakIt = () => call("write_file", { path: model, content: broken });
    const now = async () => (await call("read_file", { path: model })).result;

    // The failure, as LexLean reports it, with no skill: the result is LexLean's own and nothing is tried.
    await breakIt();
    const plain = await call("lexlean_check", { project: "app" });
    assert.equal(plain.result.status, 1);
    assert.equal("repair" in plain.result || "repaired" in plain.result, false);
    const code = plain.result.report.diagnostics[0].code;
    const word = code.toLowerCase();

    // Skills are a module's name, the words that must all be in the diagnostics, and steps: here, rewrites only.
    const rewrite = (find, replace) => ({ tool: "rewrite", input: JSON.stringify({ path: "{{path}}", find, replace }) });
    const skill = (module, steps, words = [word]) => ({ name: module, skill: checkSkill({ module, when: `LexLean answers ${code}`, words, steps, examples: [{ goal: `${words.join(" ")} here`, applies: true }, { goal: "something else", applies: false }] }) });
    const mends = skill("MendEndSkill", [rewrite(BAD, GOOD)]);
    const wrong = skill("WrongEndSkill", [rewrite(BAD, "\\endy{semanticmodule}")]);
    const loses = skill("LoseTheoremSkill", [rewrite(BAD, GOOD), rewrite(theorem, "")]);
    const other = skill("OtherSkill", [rewrite(BAD, GOOD)], ["nosuchword"]);
    let offered = [];
    tools.useSkills(async () => offered);

    // 1. A skill whose words are not in the diagnostics is not tried.
    offered = [other];
    const unfit = await call("lexlean_check", { project: "app" });
    assert.equal(unfit.result.status, 1);
    assert.equal("repair" in unfit.result, false);
    assert.equal(await now(), broken);

    // 2. A rewrite that does not make the module check: dropped, and the module is exactly as it was.
    offered = [wrong];
    const dropped = await call("lexlean_check", { project: "app" });
    assert.equal(dropped.result.status, 1);
    assert.deepEqual(dropped.result.repair.tried, [{ skill: "WrongEndSkill", answer: "drop" }]);
    assert.equal(await now(), broken, "rolled back whole");

    // 3. A second skill is tried after the first is dropped, and kept: the result is the passing check, and says so.
    offered = [wrong, mends];
    const all = await many("lexlean_check", { project: "app" }, writer, "kept");
    const kept = all.find((r) => !r.within);
    assert.equal(kept.result.status, 0, JSON.stringify(kept.result).slice(0, 800));
    assert.equal(kept.result.repaired.skill, "MendEndSkill");
    assert.equal(kept.result.repaired.path, model);
    assert.equal(kept.result.repaired.failed.diagnostics[0].code, code);
    assert.match(kept.result.repaired.note, /The check failed\. The learned skill MendEndSkill rewrote .* every theorem the project stated still stated and proved.* read it before you change it again/);
    assert.equal(await now(), text);
    // In the record: every call the repair made, marked as the harness's and as within the check; none is learned from.
    const inner = all.filter((r) => r.within === "kept");
    assert.deepEqual(inner.map((r) => [r.name, r.by]), [["write_file", "harness"], ["lexlean_check", "harness"], ["write_file", "harness"], ["lexlean_check", "harness"], ["prism.check", "harness"]]);
    assert.deepEqual(stepsOf(all, tools.effectOf).map((s) => s.name), ["lexlean_check"], "the run's own check only");

    // 4. Bounded: of four fitting skills three are tried, each checked once, and a repair's own check is not repaired.
    await breakIt();
    offered = [wrong, skill("WrongTwoSkill", [rewrite(BAD, "\\endz{semanticmodule}")]), skill("WrongThreeSkill", [rewrite(BAD, "\\endw{semanticmodule}")]), mends];
    const capped = await many("lexlean_check", { project: "app" });
    assert.deepEqual(capped.find((r) => !r.within).result.repair.tried.map((t) => t.answer), ["drop", "drop", "drop"]);
    assert.equal(capped.filter((r) => r.within && r.name === "lexlean_check").length, 3);
    assert.equal(await now(), broken);

    // 5. A rewrite that makes the module check by losing a theorem is never kept, and that skill writes here no more.
    offered = [loses];
    const lost = await many("lexlean_check", { project: "app" });
    assert.deepEqual(lost.find((r) => !r.within).result.repair.tried, [{ skill: "LoseTheoremSkill", answer: "drop" }]);
    assert.ok(lost.some((r) => r.within && r.name === "lexlean_check" && r.result.status === 0), "the module did check without its theorem");
    assert.equal(await now(), broken, "the theorem is back with the rest");
    const again = await many("lexlean_check", { project: "app" });
    assert.deepEqual(again.find((r) => !r.within).result.repair.tried, [{ skill: "LoseTheoremSkill", answer: "drop" }]);
    assert.equal(again.filter((r) => r.within).length, 0, "harm seen: nothing is written this time");

    // 6. A tainted session keeps nothing without the person's yes; with it, the repair is kept.
    offered = [mends];
    tools.session.tainted = true;
    const waits = await call("lexlean_check", { project: "app" });
    assert.equal(waits.result.status, 1);
    assert.deepEqual(waits.result.repair.tried, [{ skill: "MendEndSkill", answer: "ask" }]);
    assert.match(waits.result.repair.waiting, /waits for the person's yes; the module is as you left it/);
    assert.equal(await now(), broken);
    const yes = await call("lexlean_check", { project: "app" }, { ...writer, consent: new Set(["yes"]) }, "yes");
    assert.equal(yes.result.repaired?.skill, "MendEndSkill");
    assert.equal(await now(), text);
    tools.session.tainted = false;

    // 7. A session that serves an outside agent: the same.
    await breakIt();
    tools.session.principal = "outside";
    assert.deepEqual((await call("lexlean_check", { project: "app" })).result.repair.tried, [{ skill: "MendEndSkill", answer: "ask" }]);
    assert.equal(await now(), broken);
    delete tools.session.principal;

    // 8. A caller that may only read: the check runs, the rewrite is the tool word's to refuse, and nothing is written.
    const read = await many("lexlean_check", { project: "app" }, reader);
    const top = read.find((r) => !r.within);
    assert.equal(top.result.status, 1);
    assert.equal(top.result.repair.tried.length, 1);
    assert.notEqual(top.result.repair.tried[0].answer, "keep");
    assert.ok(read.filter((r) => r.within).every((r) => r.name === "write_file" && r.answer !== "ok"));
    assert.equal(await now(), broken);

    // 9. The model may also run such a skill itself: a rewrite step is a write the tool word decides.
    const ran = await call("skill.run", { name: "MendEndSkill", vars: { path: model } });
    assert.equal(ran.result.done, true, JSON.stringify(ran.result));
    assert.equal(await now(), text);
  } finally { await rm(disk, { recursive: true, force: true }); }
});
