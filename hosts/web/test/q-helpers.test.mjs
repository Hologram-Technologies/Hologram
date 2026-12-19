// Q splits a task across helpers (docs/Q-HARNESS.md, feature 3): an explorer reads, a modeller writes LexLean on its
// own branch, and Q merges the modeller's branch only once that LexLean checks, then checks the app on its own branch;
// the person still promotes Q's. The model's turns are recorded; prism-code's verbs and LexLean are the pinned release,
// run in this process, as agent-tictactoe.test.mjs runs them.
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

const module = (name, body) => [
  `\\begin{lexlean}{${name}}`, "\\useglossary{lexlean.std.bool@1.2.0}", "\\useglossary{lexlean.std.nat@1.2.0}", "\\useglossary{prism.arch@1.0.0}",
  "\\title{Text application model}", "\\begin{semanticmodule}", body, "\\end{semanticmodule}", "\\end{lexlean}", "",
].join("\n");
const GREETING = module("Greeting", "definition{name: greetingCount, parameters: [], result: Nat, body: 1}");
const BROKEN = module("Broken", "definition{name: broken, parameters: [], result: Nat, body: (1 +)}");

test("helpers: an explorer and a modeller; Q merges the modeller's checked LexLean, refuses a broken one, and the person keeps Q's branch", { skip, timeout: 1_800_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "q-helpers-"));
  try {
    const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
    const load = async (bytes) => { const file = join(disk, `loader-${Math.random()}.mjs`); await writeFile(file, bytes); return (await import(pathToFileURL(file).href)).default; };
    const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null, reprove: pinnedReprover({ base: new URL("lean-kernel/", root), fetch: kernelFetch, load }) });
    let projects = 0;
    const toolchain = h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs") }) });
    const live = createVfs();
    live.fs.mkdir("/workspace", { recursive: true });
    live.fs.writeFile("/workspace/prism.project", `id = "${"d7".repeat(32)}"\n`);
    const store = h.store;
    const EXPLORE = "Say which modules the app's model has.";
    const MODEL = "Write the module app/app/src/Greeting.lex.tex";
    const BREAK = "Write the module app/app/src/Broken.lex.tex";
    const scripts = {
      "Split this across helpers": [
        tools(["s1", "agents.start", { role: "explorer", goal: EXPLORE }], ["s2", "agents.start", { role: "modeller", goal: `${MODEL}, then check it.` }], ["s3", "agents.start", { role: "modeller", goal: `${BREAK}, then check it.` }]),
        tools(["w", "agents.wait", {}]),
        tools(["m1", "agents.merge", { id: "modeller-2" }], ["m2", "agents.merge", { id: "modeller-3" }]),
        tools(["c", "prism.check", { dir: "app" }]),
        say("Merged the modeller's Greeting, which checks; the broken module was not merged; the app checks."),
      ],
      [EXPLORE]: [tools(["e1", "list_files", { dir: "app/app/src" }]), say("App.lex.tex only.")],
      [MODEL]: [tools(["g1", "write_file", { path: "app/app/src/Greeting.lex.tex", content: GREETING }], ["g2", "lexlean_check", { project: "app", files: ["src/Greeting.lex.tex"] }]), say("Written; it checks.")],
      [BREAK]: [tools(["b1", "write_file", { path: "app/app/src/Broken.lex.tex", content: BROKEN }]), say("Written.")],
    };
    const fetch = async (url, init) => {
      const body = JSON.parse(dec.decode(init.body));
      const first = JSON.stringify(body.messages.find((m) => m.role === "user")?.content ?? "");
      const key = Object.keys(scripts).find((k) => first.includes(k));
      return new Response((key && scripts[key].shift()) ?? say("(none)"), { status: 200 });
    };
    const vault = createVault({ kernels, storage: memoryStorage(), fetch });
    await vault.grant({ name: "featherless", host: "api.featherless.ai", route: "/v1/", header: "authorization", prefix: "Bearer ", value: "fl-test-not-real" });
    const sessionOn = async (name) => {
      const branch = await openBranch({ kernels, store, live, session: name });
      // Each branch has a project holospace of its own, as the page gives one (agent-host.mjs execFor).
      const execOf = (b) => {
        let made = null;
        return async (line) => (await (made ??= (async () => {
          projects += 1;
          const p = await h.project({ files: { "prism.project": enc.encode(`id = "${projects.toString(16).padStart(2, "0").repeat(32)}"\n`) } });
          return prismExec({ project: p, shell: p.shell({ toolchain }), branch: b });
        })()))(line);
      };
      return agentSession({ kernels, vault, store, live, branch, tools: agentTools({ kernels, branch, store, exec: execOf(branch) }), memo: createMemo({ kernels }), session: name,
        model: { provider: featherless, grant: { model: "zai-org/GLM-5.3-Flash", secret: "featherless", providerClass: "standard" } }, settings: { allowed: "write", trust: "granted" },
        helperTools: (b) => agentTools({ kernels, branch: b, store, exec: execOf(b) }) });
    };
    await personInit(h, toolchain, live, "app", "greet");

    const q = await sessionOn("q");
    const t0 = performance.now();
    const out = await q.run("Split this across helpers: see what the model has, and add a Greeting module.", { maxTurns: 6 });
    const ms = Math.round(performance.now() - t0);
    assert.equal(out.answer, "Merged the modeller's Greeting, which checks; the broken module was not merged; the app checks.");
    const by = Object.fromEntries(out.calls.filter((c) => !c.within).map((c) => [c.id, c.result]));
    console.log(`helpers started in ${["s1", "s2", "s3"].map((id) => by[id].startMs).join(", ")} ms`);
    for (const id of ["s1", "s2", "s3"]) assert.ok(by[id].startMs < 200, `${id} started in ${by[id].startMs} ms`);
    assert.deepEqual(by.w.map((x) => [x.id, x.state, x.changed]), [["explorer-1", "done", []], ["modeller-2", "done", ["app/app/src/Greeting.lex.tex"]], ["modeller-3", "done", ["app/app/src/Broken.lex.tex"]]]);
    assert.deepEqual(by.m1, { id: "modeller-2", answer: "keep", merged: ["app/app/src/Greeting.lex.tex"] });
    assert.equal(by.m2.answer, "refuse", "the broken module did not check, so the delegate word keeps nothing");
    assert.equal(by.c.status, 0, JSON.stringify(by.c.report?.diagnostics));
    assert.equal(dec.decode(q.branch.vfs.fs.readFile("/workspace/app/app/src/Greeting.lex.tex")), GREETING);
    assert.equal(q.branch.vfs.fs.exists("/workspace/app/app/src/Broken.lex.tex"), false);
    assert.equal(live.fs.exists("/workspace/app/app/src/Greeting.lex.tex"), false, "the live tree waits for the person");
    assert.equal((await q.branch.promote({ accept: true })).answer, "apply");
    assert.equal(dec.decode(live.fs.readFile("/workspace/app/app/src/Greeting.lex.tex")), GREETING, "the person kept it");
    console.log(`helpers: split, run, merged and checked in ${ms} ms (recorded model, pinned toolchain)`);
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
