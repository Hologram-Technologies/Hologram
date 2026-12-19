// One intent to a verified Prism app, and a second one measurably better (docs/Q-HARNESS.md section 9): Q prompts
// itself spec first until prism-code build passes; it learns a skill from that run; the skill is measured on a task
// held out from Q (kept by the person, never in the workspace, not the one it learned from); the improve word (HK-93)
// keeps it, here with no click because the person turned self-improvement on and it measured better; the next intent
// is done with fewer model and tool calls, and the person's gates are counted throughout. Recorded model turns; the
// pinned prism-code, with Lean's kernel proving, in this process.
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { memoryBacking, openHolospace, pinnedReprover } from "../holospace.mjs";
import { inProcessHost } from "../toolchain.mjs";
import { mirrored } from "./toolchain-mirror.mjs";
import { createVfs } from "../vfs.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { prismExec } from "../agent-prism.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { featherless } from "../agent-providers.mjs";
import { createMemo } from "../agent-memo.mjs";
import { agentSession } from "../agent-session.mjs";
import { ask } from "../agent-kernel.mjs";
import { measure, openScoreboard } from "../agent-scoreboard.mjs";
import { intentCalls } from "./q-intent-fixture.mjs";
import { kernels } from "./helpers.mjs";

const skip = process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false;
const enc = new TextEncoder();
const dec = new TextDecoder();
const root = new URL("../", import.meta.url);

const chunks = (...events) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("") + "data: [DONE]\n\n";
const tools = (...calls) => chunks(
  { choices: [{ index: 0, delta: { role: "assistant", tool_calls: calls.map(([id, name], index) => ({ index, id, type: "function", function: { name: name.replace(/\./g, "__"), arguments: "" } })) } }] },
  { choices: [{ index: 0, delta: { tool_calls: calls.map(([, , input], index) => ({ index, function: { arguments: JSON.stringify(input) } })) }, finish_reason: "tool_calls" }] },
  { choices: [], usage: { prompt_tokens: 40, completion_tokens: 12 } });
const say = (text) => chunks({ choices: [{ index: 0, delta: { content: text } }] }, { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }, { choices: [], usage: { prompt_tokens: 50, completion_tokens: 6 } });

test("one intent to a proved app, spec first until built; a skill measured on a held-out task and kept by the improve word; the next intent cheaper", { skip, timeout: 1_800_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "q-intent-"));
  try {
    const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
    const load = async (bytes) => { const file = join(disk, `loader-${Math.random()}.mjs`); await writeFile(file, bytes); return (await import(pathToFileURL(file).href)).default; };
    const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null, reprove: pinnedReprover({ base: new URL("lean-kernel/", root), fetch: kernelFetch, load }) });
    const toolchain = h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs") }) });
    const live = createVfs();
    live.fs.mkdir("/workspace", { recursive: true });
    live.fs.writeFile("/workspace/prism.project", `id = "${"a9".repeat(32)}"\n`);
    await personInit(h, toolchain, live, "app", "greet");
    const store = h.store;
    const read = (path) => dec.decode(live.fs.readFile(`/workspace/${path}`));
    const template = () => ({ app: read("app/app/src/App.lex.tex") });
    const writes = (files, tag) => Object.entries(files).map(([path, content], i) => [`${tag}${i}`, "write_file", { path, content }]);

    const scripts = [];
    const fetch = async (url, init) => {
      const body = JSON.parse(dec.decode(init.body));
      const first = JSON.stringify(body.messages.find((m) => m.role === "user")?.content ?? "");
      const script = scripts.find((s) => s.replies.length && first.includes(s.key) && (s.when?.(body) ?? true));
      return new Response(script?.replies.shift()?.() ?? say("(none)"), { status: 200 });
    };
    const vault = createVault({ kernels, storage: memoryStorage(), fetch });
    await vault.grant({ name: "featherless", host: "api.featherless.ai", route: "/v1/", header: "authorization", prefix: "Bearer ", value: "fl-test-not-real" });
    let projects = 0;
    const sessionOn = async (name, settings = {}) => {
      const branch = await openBranch({ kernels, store, live, session: name });
      let made = null;
      const exec = async (line, options) => (await (made ??= (async () => { projects += 1; const p = await h.project({ files: { "prism.project": enc.encode(`id = "${projects.toString(16).padStart(2, "0").repeat(32)}"\n`) } }); return prismExec({ project: p, shell: p.shell({ toolchain }), branch }); })()))(line, options);
      return agentSession({ kernels, vault, store, live, branch, tools: agentTools({ kernels, branch, store, exec }), memo: createMemo({ kernels }), session: name,
        model: { provider: featherless, grant: { model: "zai-org/GLM-5.3-Flash", secret: "featherless", providerClass: "standard" } }, settings: { allowed: "write", trust: "granted", selfImprove: true, ...settings } });
    };
    const board = openScoreboard(store);

    // 1. One intent. The model writes the spec and the model, says it is done, and is prompted on until build passes.
    const INTENT = "Make a greeting app: its greeting count is one, proved.";
    scripts.push({ key: INTENT, replies: [
      () => tools(...intentCalls(template(), "Greeting", "GREET", "w")),
      () => say("Wrote the spec and the model."),
      () => tools(["b1", "prism.build", { dir: "app" }]),
      () => say("Built: GREET-01 is proved by Lean's kernel."),
    ] });
    const first = await sessionOn("first");
    const one = await measure(first, INTENT, { until: "built" });
    assert.equal(one.out.built, true, "done when Lean's kernel accepted the spec");
    assert.equal(one.out.pushed, 1, "Q prompted itself on once, when the model stopped before building");
    const build = one.out.calls.find((c) => c.id === "b1");
    assert.equal(build.result.status, 0, JSON.stringify(build.result.report?.diagnostics));
    assert.equal(build.result.report.summary.theoremsVerified, 2);
    await board.keep({ task: "intent", model: "zai-org/GLM-5.3-Flash", skills: [], cost: one.cost });
    assert.equal((await first.branch.promote({ accept: true })).answer, "apply", "the person keeps the app");

    // 2. Q proposes a skill from that run.
    scripts.push({ key: "Make it a skill you can run again", replies: [() => say(JSON.stringify({ name: "CountAppSkill", when: "An app whose one capability is a count of one, proved", words: ["count", "one"], vars: { name: "Greeting", lower: "greeting", id: "GREET" }, fits: ["Make a farewell app: its farewell count is one, proved."], not: ["Rename the app"] }))] });
    const proposal = await first.learn({ goal: INTENT, calls: one.out.calls });
    assert.deepEqual(proposal.skill.steps.map((st) => st.tool), ["write_file", "prism.register", "prism.build"]);

    // 3. Measured on a task held out from Q: run without the skill and with it on trial, each on a fresh branch.
    const HELD = "Make a welcome app: its welcome count is one, proved.";
    const runHeld = async (task, { skill }) => {
      const s = await sessionOn(`held-${skill ? "with" : "without"}`, { trialSkill: skill });
      scripts.push({ key: task, when: (body) => JSON.stringify(body.messages[0]).includes(skill ? "CountAppSkill" : "Build from the person's intent") && (!!skill === JSON.stringify(body.messages[0]).includes("CountAppSkill")), replies: skill
        ? [() => tools(["k1", "skill.run", { name: "CountAppSkill", vars: { name: "Welcome", lower: "welcome", id: "WELCOME" } }]), () => say("Built with CountAppSkill.")]
        : [() => tools(...intentCalls(template(), "Welcome", "WELCOME", "x")), () => tools(["b2", "prism.build", { dir: "app" }]), () => say("Built.")] });
      return s.run(task, { until: "built" });
    };
    // Planted defect: the task Q learned from is no held-out task (Q has seen it), and the improve word refuses.
    const seen = await first.trial(proposal, { suite: [INTENT], run: async () => ({ turns: 0, calls: [] }), learnedFrom: INTENT });
    assert.equal(seen.seen, "yes");
    assert.equal((await first.adopt(proposal, { heldout: "better", seen: seen.seen })).answer, "refuse");
    const trial = await first.trial(proposal, { suite: [HELD], run: runHeld, board, learnedFrom: INTENT });
    console.log(`held out: without ${JSON.stringify(trial.rows[0].without)}; with ${JSON.stringify(trial.rows[0].with)}`);
    assert.deepEqual([trial.heldout, trial.seen], ["better", "no"]);

    // 4. The improve word keeps it with no click: checked, built, measured better, self-improvement on.
    const kept = await first.adopt(proposal, { heldout: trial.heldout, seen: trial.seen });
    assert.deepEqual([kept.answer, kept.by], ["load", "measured"], JSON.stringify(kept.checks));
    // With self-improvement off it would have waited for the person: the person's gate is the default.
    const off = await sessionOn("off", { selfImprove: false });
    assert.equal((await off.adopt(proposal, { heldout: "better", seen: "no" })).answer, "ask");
    // The standing yes keeps nothing a tainted session proposes, and nothing proposed in a session that serves an
    // outside agent: each waits for the person, whose own yes still keeps it.
    const tainted = await sessionOn("tainted");
    tainted.tools.session.tainted = true;
    assert.equal((await tainted.adopt(proposal, { heldout: "better", seen: "no" })).answer, "ask", "a tainted session, measured better, self-improvement on");
    const outside = await sessionOn("outside", { principal: "outside" });
    assert.equal((await outside.adopt(proposal, { heldout: "better", seen: "no" })).answer, "ask", "a session that serves an outside agent");
    // The extend word is told the consent there was: the standing yes as standing, the person's yes as fresh.
    const told = [];
    const hears = async (q) => { if (q.origin === "agent") told.push(q.consent); return ask(kernels, "extend", { proof: "unchecked", consent: "none", ...q }); };
    const heard = await sessionOn("heard", { extendDecide: hears });
    assert.equal((await heard.adopt(proposal, { heldout: "better", seen: "no" })).answer, "load");
    heard.tools.session.tainted = true;
    assert.equal((await heard.adopt(proposal, { consent: true, heldout: "better", seen: "no" })).answer, "load", "the person's yes keeps it, tainted or not");
    assert.deepEqual(told, ["standing", "fresh"]);

    // 5. The next intent, with the skill kept: fewer model calls and tool calls, the same checks, no gate.
    const NEXT = "Make a farewell app: its farewell count is one, proved.";
    scripts.push({ key: NEXT, replies: [() => tools(["n1", "skill.run", { name: "CountAppSkill", vars: { name: "Farewell", lower: "farewell", id: "FAREWELL" } }]), () => say("Built with CountAppSkill.")] });
    const second = await sessionOn("second");
    const two = await measure(second, NEXT, { until: "built" });
    assert.equal(two.out.built, true);
    await board.keep({ task: "intent", model: "zai-org/GLM-5.3-Flash", skills: ["CountAppSkill"], cost: two.cost });
    const { without, with: withSkill } = await board.compare("intent");
    console.log(`intent: first ${JSON.stringify(without.cost)}; second ${JSON.stringify(withSkill.cost)}`);
    assert.ok(withSkill.cost.modelCalls < without.cost.modelCalls);
    assert.ok(withSkill.cost.toolCalls <= without.cost.toolCalls);
    assert.equal(withSkill.cost.checksPassed, without.cost.checksPassed);
    assert.equal(withSkill.cost.gates, 0, "no gate for the person");
  } finally { await rm(disk, { recursive: true, force: true }); }
});

/** The person's own init, as the home page runs it (agents.mjs projectFor), its files put in the live tree. */
async function personInit(h, toolchain, live, dir, name) {
  const { walk } = await import("../workspace.mjs");
  const p = await h.project({ files: { "prism.project": enc.encode(`id = "${"e7".repeat(32)}"\n`) } });
  const ran = await p.shell({ toolchain }).run(`init . --name ${name}`, { out: () => {}, err: () => {} });
  if (ran.status !== 0) throw new Error(`init: ${ran.status}`);
  for (const e of await walk(p.workspace, { path: "", limit: 5000 })) {
    if (e.dir || e.path === "prism.project") continue;
    const at = `/workspace/${dir}/${e.path}`;
    live.fs.mkdir(at.slice(0, at.lastIndexOf("/")), { recursive: true });
    live.fs.writeFile(at, await p.workspace.readFile(e.path));
  }
}
