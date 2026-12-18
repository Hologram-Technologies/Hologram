// Q learns a skill from a run that succeeded, the person keeps it, and the same kind of task is then done with fewer
// model calls and tool calls: measured by the scoreboard, not claimed (docs/Q-HARNESS.md, feature 2). The model's turns
// are recorded (no network, no key); prism-code's verbs are the pinned release, run in this process with Lean's kernel
// proving, as agent-tictactoe.test.mjs runs them. Needs the toolchain mirror (test/.toolchain) or the network.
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
import { openScoreboard, measure } from "../agent-scoreboard.mjs";
import { applies, readSkill, stepsWith, writeSkill } from "../skill.mjs";
import { readSurface } from "../surface.mjs";
import { openSkills, withSkills } from "../q-skills.mjs";
import { openStore } from "../store.mjs";
import { kernels } from "./helpers.mjs";

const skip = process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false;
const enc = new TextEncoder();
const dec = new TextDecoder();
const root = new URL("../", import.meta.url);
const MODEL = "zai-org/GLM-5.3-Flash";

const chunks = (...events) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("") + "data: [DONE]\n\n";
const tools = (...calls) => chunks(
  { choices: [{ index: 0, delta: { role: "assistant", tool_calls: calls.map(([id, name], index) => ({ index, id, type: "function", function: { name: name.replace(/\./g, "__"), arguments: "" } })) } }] },
  { choices: [{ index: 0, delta: { tool_calls: calls.map(([, , input], index) => ({ index, function: { arguments: JSON.stringify(input) } })) }, finish_reason: "tool_calls" }] },
  { choices: [], usage: { prompt_tokens: 40, completion_tokens: 12 } });
const say = (text) => chunks({ choices: [{ index: 0, delta: { content: text } }] }, { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] }, { choices: [], usage: { prompt_tokens: 50, completion_tokens: 6 } });

const SKILL = {
  module: "ScreenSkill", when: "A new screen of the app with a title and an add button", words: ["screen", "add"],
  steps: [{ tool: "surface.patch", input: "{\"path\":\"app/app/src/{{screen}}Surface.lex.tex\",\"module\":\"{{screen}}Surface\",\"patches\":[]}" }],
  examples: [{ goal: "a reading screen with an add button", applies: true }, { goal: "rename the app", applies: false }],
};

test("skills: the writer's module reads back as itself; a skill's own examples are its acceptance vectors", () => {
  const text = writeSkill(SKILL);
  assert.deepEqual(readSkill(text), SKILL);
  assert.throws(() => readSkill(text.replace("ScreenSkill", "ScreenSkil")), (e) => e.code === "skill.form");
  assert.equal(applies(SKILL, "Add a Reading screen"), true);
  assert.equal(applies(SKILL, "Add a test"), false);
  // Planted defect: a skill whose words do not answer its own examples is refused by its writer.
  assert.throws(() => writeSkill({ ...SKILL, words: ["screen"], examples: [...SKILL.examples, { goal: "a screen", applies: false }] }), (e) => e.code === "skill.examples");
  assert.deepEqual(stepsWith(SKILL, { screen: "Reading" })[0].input.path, "app/app/src/ReadingSurface.lex.tex");
  assert.throws(() => stepsWith(SKILL, {}), (e) => e.code === "skill.vars");
});

test("skills: Q learns from a run whose checks passed, the person keeps it, and the re-run is measured to take fewer calls", { skip, timeout: 1_800_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "q-skills-"));
  try {
    const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
    const load = async (bytes) => { const file = join(disk, `loader-${Math.random()}.mjs`); await writeFile(file, bytes); return (await import(pathToFileURL(file).href)).default; };
    const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null, reprove: pinnedReprover({ base: new URL("lean-kernel/", root), fetch: kernelFetch, load }) });
    const project = await h.project({ files: { "prism.project": enc.encode(`id = "${"c4".repeat(32)}"\n`) } });
    const toolchain = h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs") }) });
    const shell = project.shell({ toolchain });
    const live = createVfs();
    live.fs.mkdir("/workspace", { recursive: true });
    live.fs.writeFile("/workspace/prism.project", `id = "${"c4".repeat(32)}"\n`);
    const store = h.store;
    const replies = [];
    const sent = [];
    const fetch = async (url, init) => { sent.push(JSON.parse(dec.decode(init.body))); return new Response(replies.shift() ?? say("(none)"), { status: 200 }); };
    const vault = createVault({ kernels, storage: memoryStorage(), fetch });
    await vault.grant({ name: "featherless", host: "api.featherless.ai", route: "/v1/", header: "authorization", prefix: "Bearer ", value: "fl-test-not-real" });
    const sessionOn = (name, settings = {}) => openBranch({ kernels, store, live, session: name }).then((branch) => {
      const t = agentTools({ kernels, branch, store, exec: prismExec({ project, shell, branch }) });
      return agentSession({ kernels, vault, store, live, branch, tools: t, memo: createMemo({ kernels }), session: name, model: { provider: featherless, grant: { model: MODEL, secret: "featherless", providerClass: "standard" } }, settings: { allowed: "write", trust: "granted", ...settings } });
    });
    const board = openScoreboard(store);

    // The app exists and is kept: the person's own init.
    await personInit(h, toolchain, live, "app", "habits");

    // The first time: Q finds its way, a patch refused on the way, and checks the app.
    const first = await sessionOn("first");
    const HOME = "app/app/src/HomeSurface.lex.tex";
    replies.push(
      tools(["p1", "surface.patch", { path: HOME, module: "HomeSurface", patches: [{ add: { id: "home", parent: "nowhere", slot: "page" } }] }]),
      tools(["p2", "surface.patch", { path: HOME, module: "HomeSurface", patches: [{ add: { id: "home", parent: "", slot: "page" } }, { add: { id: "title", parent: "home", slot: "heading", text: "Habits" } }] }]),
      tools(["p3", "surface.patch", { path: HOME, patches: [{ add: { id: "add", parent: "home", slot: "button", text: "Add", variant: "brand", action: "add" } }] }]),
      tools(["c1", "prism.check", { dir: "app" }]),
      say("The Habits screen has a title and an add button, and the app checks."),
    );
    const goal1 = "Add a Habits screen with a title and an add button.";
    const one = await measure(first, goal1);
    assert.equal(one.out.calls.find((c) => c.id === "p1").result.error, "surface.parent", "the first try was refused");
    assert.equal(one.out.calls.find((c) => c.id === "c1").result.status, 0, JSON.stringify(one.out.calls.find((c) => c.id === "c1").result.report?.diagnostics));
    await board.keep({ task: "screen", model: MODEL, skills: [], cost: one.cost });
    assert.equal((await first.branch.promote({ accept: true })).answer, "apply", "the person keeps the change");

    // Q proposes a skill from that run: the model names it, and which literals vary.
    replies.push(say(JSON.stringify({ name: "ScreenSkill", when: "A new screen of the app with a title and an add button", words: ["screen", "add"], vars: { screen: "Home", title: "Habits" }, fits: ["Add a Reading screen with an add button"], not: ["Rename the app"] })));
    const proposal = await first.learn({ goal: goal1, calls: one.out.calls });
    assert.equal(proposal.path, "app/app/src/ScreenSkill.lex.tex");
    assert.deepEqual(proposal.skill.steps.map((st) => st.tool), ["surface.patch", "prism.check"], "the refused try and nothing that only read are in it; the two patches are one");
    assert.match(proposal.skill.steps[0].input, /\{\{screen\}\}Surface/);
    assert.match(proposal.skill.steps[0].input, /\{\{title\}\}/);

    // Without the person's yes it is not kept, though it checks and builds; with it, it is.
    const declined = await first.adopt(proposal, { consent: false });
    assert.equal(declined.answer, "ask");
    assert.deepEqual(declined.checks.map((c) => [c.tool, c.status]), [["lexlean_check", 0], ["prism.check", 0], ["prism.build", 0]], JSON.stringify(declined.checks));
    assert.equal(live.fs.exists(`/workspace/${proposal.path}`), false);
    const adopted = await first.adopt(proposal, { consent: true });
    assert.equal(adopted.answer, "load");
    assert.equal(live.fs.exists(`/workspace/${proposal.path}`), true, "kept in the live tree, as LexLean");
    assert.deepEqual((await first.skills()).map((k) => [k.name, k.adopted]), [["ScreenSkill", true]]);

    // The same kind of task again: Q is told of the skill and runs it in one call.
    const second = await sessionOn("second");
    replies.push(tools(["s1", "skill.run", { name: "ScreenSkill", vars: { screen: "Reading", title: "Reading list" } }]), say("Added the Reading screen with the skill; the app checks."));
    const goal2 = "Add a Reading screen with a title and an add button.";
    const two = await measure(second, goal2);
    assert.match(sent.at(-2).messages[0].content, /ScreenSkill: A new screen of the app with a title and an add button \(variables: screen, title\) \[fits this request\]/);
    const run = two.out.calls.find((c) => c.id === "s1");
    assert.equal(run.result.done, true, JSON.stringify(run.result));
    const reading = readSurface(dec.decode(second.branch.vfs.fs.readFile("/workspace/app/app/src/ReadingSurface.lex.tex")));
    assert.deepEqual(reading.elements.map((e) => [e.id, e.slot, e.text]), [["home", "page", ""], ["title", "heading", "Reading list"], ["add", "button", "Add"]]);
    await board.keep({ task: "screen", model: MODEL, skills: ["ScreenSkill"], cost: two.cost });

    // A skill the person never adopted is not offered: the same module, its record gone.
    const off = await sessionOn("off", { skills: false });
    assert.deepEqual(await off.skills(), []);

    const { without, with: withSkills } = await board.compare("screen");
    console.log(`scoreboard: without ${JSON.stringify(without.cost)}; with ${JSON.stringify(withSkills.cost)}`);
    assert.ok(withSkills.cost.modelCalls < without.cost.modelCalls, "fewer model calls");
    assert.ok(withSkills.cost.toolCalls < without.cost.toolCalls, "fewer tool calls");
    assert.equal(withSkills.cost.checksPassed, without.cost.checksPassed, "and the same checks passed");
  } finally { await rm(disk, { recursive: true, force: true }); }
});

/**
 * The app, begun as the home page begins one (agents.mjs projectFor): the person's own `init`, run by the shell in a
 * project of its own, its files then put in the live tree. (An agent's own init is refused by HK-92's frozen core,
 * which counts every template's bound files.)
 */
async function personInit(h, toolchain, live, dir, name) {
  const { walk } = await import("../workspace.mjs");
  const p = await h.project({ files: { "prism.project": new TextEncoder().encode(`id = "${"e5".repeat(32)}"\n`) } });
  const ran = await p.shell({ toolchain }).run(`init . --name ${name}`, { out: () => {}, err: () => {} });
  if (ran.status !== 0) throw new Error(`init: ${ran.status}`);
  for (const e of await walk(p.workspace, { path: "", limit: 5000 })) {
    if (e.dir || e.path === "prism.project") continue;
    const at = `/workspace/${dir}/${e.path}`;
    live.fs.mkdir(at.slice(0, at.lastIndexOf("/")), { recursive: true });
    live.fs.writeFile(at, await p.workspace.readFile(e.path));
  }
}

test("skills: a yes to a kept skill holds for that skill and those values, and other words for it are shown with its calls", async () => {
  const names = new Set(["web.follow", "web.open"]), ran = [];
  const kept = openSkills({ store: openStore(memoryBacking(new Map()), kernels), tools: () => names });
  const t = withSkills({ list: () => [{ name: "web.follow" }], call: async (calls) => calls.map((c) => { ran.push(c.input); return { id: c.id, name: c.name, answer: "ok", result: {} }; }), session: { tainted: false, principal: "agent" } }, { skills: kept });
  // A yes is kept with what its question showed: the calls, as text.
  const call = async (name, input, yesTo) => (await t.call([{ id: "x", name, input }], { allowed: "write", consent: new Map(yesTo ? [["x", JSON.stringify(yesTo)]] : []) }))[0];
  const label = await kept.save({ schema: "hologram.skill/1", words: [{ lit: "go" }, { hole: 0 }], calls: [{ tool: "web.follow", args: [{ name: "words", slot: { hole: 0 } }] }], from: "agent", tainted: false });
  const first = await call("skill.run", { words: "go docs" }, false);
  assert.equal(first.answer, "ask");
  assert.deepEqual(first.result.runs, [{ name: "web.follow", input: { words: "docs" } }]);
  // The yes was for "docs": the same call with another word is asked, not run.
  const other = await call("skill.run", { words: "go zig" }, first.result.runs);
  assert.equal(other.answer, "ask");
  assert.deepEqual(ran, []);
  assert.equal((await call("skill.run", { words: "go zig" }, other.result.runs)).answer, "ok");
  assert.deepEqual(ran, [{ words: "zig" }]);
  // A call that needs no yes, before one that does, waits for it too, and runs once.
  ran.length = 0;
  await kept.save({ schema: "hologram.skill/1", words: [{ lit: "read" }, { hole: 0 }], calls: [{ tool: "web.open", args: [{ name: "url", slot: { hole: 0 } }] }, { tool: "web.follow", args: [{ name: "words", slot: { hole: 0 } }] }], from: "agent", tainted: false });
  const both = await call("skill.run", { words: "read docs" }, false);
  assert.equal(both.answer, "ask");
  assert.deepEqual(both.result.ran, []);
  assert.deepEqual(ran, []);
  assert.equal((await call("skill.run", { words: "read docs" }, both.result.runs)).answer, "ok");
  assert.deepEqual(ran, [{ url: "docs" }, { words: "docs" }]);
  const alias = await call("skill.alias", { words: "my docs", label, as: "go docs" }, false);
  assert.equal(alias.answer, "ask");
  assert.deepEqual(alias.result.runs, [{ name: "web.follow", input: { words: "docs" } }]);
});
