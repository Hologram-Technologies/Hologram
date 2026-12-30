// docs/CURSOR-PARITY.md 1.16, the acceptance test: an agent, given "a tic-tac-toe app whose moves are proved legal",
// runs prism-code's init (whose template is the pinned toolchain's write), writes LexLean and only LexLean (the ID and
// its scenario are registered by the person; the agent's own writes of them are refused), sees the build fail, fixes the model, builds, replays the vectors, verifies
// and runs two moves, all through the agent loop (agent-session.mjs: every model call through the model word, every
// tool through the tool word, every write on the agent's branch). The model's turns are recorded (no network); the
// toolchain is the pinned release, with Lean's kernel proving in this process. The holo it builds is the one
// `npx prism-code@<pin> build` builds from the same files, byte for byte. Needs npx (npm's cache keeps the release).
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import test from "node:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TOOLCHAIN, labelOf, memoryBacking, openHolospace, pinnedReprover } from "../holospace.mjs";
import { inProcessHost } from "../toolchain.mjs";
import { mirrored } from "./toolchain-mirror.mjs";
import { createVfs } from "../vfs.mjs";
import { openBranch, filesOf } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { prismExec } from "../agent-prism.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { anthropic } from "../agent-providers.mjs";
import { createMemo } from "../agent-memo.mjs";
import { agentSession } from "../agent-session.mjs";
import { kernels } from "./helpers.mjs";

const skip = process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false;
const enc = new TextEncoder();
const dec = new TextDecoder();
const root = new URL("../", import.meta.url);

import { REGISTERS, tictactoe } from "./tictactoe-fixture.mjs";

const sse = (events) => events.map((d) => `event: ${d.type}\ndata: ${JSON.stringify(d)}\n\n`).join("");
const start = { type: "message_start", message: { usage: { input_tokens: 10, output_tokens: 0 } } };
const reply = (calls, text = "") => sse([start,
  ...(text ? [{ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }, { type: "content_block_stop", index: 0 }] : []),
  ...calls.flatMap(([id, name, input], i) => [{ type: "content_block_start", index: i + 1, content_block: { type: "tool_use", id, name: name.replace(/\./g, "__") } }, { type: "content_block_delta", index: i + 1, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } }, { type: "content_block_stop", index: i + 1 }]),
  { type: "message_delta", delta: { stop_reason: calls.length ? "tool_use" : "end_turn" }, usage: { output_tokens: 5 } }]);

test("1.16: an agent builds a tic-tac-toe app whose moves are proved legal, failing first, and its holo is npx's", { skip, timeout: 1_800_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "agent-ttt-"));
  try {
    const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
    const load = async (bytes) => { const file = join(disk, `loader-${Math.random()}.mjs`); await writeFile(file, bytes); return (await import(pathToFileURL(file).href)).default; };
    const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null, reprove: pinnedReprover({ base: new URL("lean-kernel/", root), fetch: kernelFetch, load }) });
    const project = await h.project({ files: { "prism.project": enc.encode(`id = "${"b8".repeat(32)}"\n`) } });
    const shell = project.shell({ toolchain: h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs") }) }) });
    const live = createVfs();
    live.fs.mkdir("/workspace", { recursive: true });
    live.fs.writeFile("/workspace/prism.project", `id = "${"b8".repeat(32)}"\n`);
    const store = h.store;
    const branch = await openBranch({ kernels, store, live, session: "ttt" });
    const tools = agentTools({ kernels, branch, store, exec: prismExec({ project, shell, branch }) });
    const read = (p) => dec.decode(branch.vfs.fs.readFile(`/workspace/${p}`));
    // Build output stays in the project the verbs run in (agent-prism.mjs); the agent reads its path from the report.
    let artifact = null;
    const built = () => artifact;

    const registers = {};
    const personWrites = (path, text) => branch.vfs.fs.writeFile(`/workspace/${path}`, text);
    // The model's turns, recorded: each written from what the agent has on its branch when it is asked.
    const turns = [
      () => reply([["t1", "prism.init", { dir: "app", name: "tictactoe" }]], "I'll start the app with prism-code init."),
      () => {
        const files = tictactoe(read("app/app/src/App.lex.tex"), read("app/model/ids.toml"), true);
        // The person registers the capability (the ID, the theorem that proves it, its scenario) on the branch the
        // agent works on: registers are the person's to write (HK-71), and the agent's writes of them below are refused.
        for (const path of REGISTERS) { registers[path] = read(path); personWrites(path, files[path].replace(/\n$/, "\n# registered by the person\n")); }
        return reply(Object.entries(files).map(([path, content], i) => [`w${i}`, "write_file", { path, content }]).concat([["b1", "prism.build", { dir: "app" }]]), "The model: a move is legal on the board's squares.");
      },
      () => reply([["w9", "write_file", { path: "app/app/src/App.lex.tex", content: read("app/app/src/App.lex.tex").replace("body: (target <? 9)", "body: ((target <? 9) && (cell =? 46))") }], ["b2", "prism.build", { dir: "app" }]], "Lean's kernel refused the theorem: the rule allowed a taken square. The square must be empty."),
      () => reply([["e1", "prism.eval", { dir: "app", requests: ["....X....4"], vectors: true }], ["v1", "prism.vectors", { holo: built() }], ["v2", "prism.verify", { dir: "app" }], ["r1", "prism.run", { dir: "app", input: "....X....4" }], ["r2", "prism.run", { dir: "app", input: ".........4" }]]),
      () => reply([], "Built and verified: a move is legal only to an empty square, proved for every square."),
    ];
    const prompts = [];
    const fetch = async (url, init) => {
      const body = JSON.parse(dec.decode(init.body));
      prompts.push(body);
      // What the model would read from the last build's result: the holo it wrote.
      for (const m of body.messages) for (const c of Array.isArray(m.content) ? m.content : []) {
        if (c.type === "tool_result") { try { artifact = JSON.parse(c.content)?.report?.summary?.artifact ?? artifact; } catch { /* not JSON */ } }
      }
      return new Response(turns.shift()(), { status: 200 });
    };
    const vault = createVault({ kernels, storage: memoryStorage(), fetch });
    await vault.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test" });
    const s = agentSession({ kernels, vault, store, live, branch, tools, memo: createMemo({ kernels }), session: "ttt", model: { provider: anthropic, grant: { model: "claude-opus-5-5", secret: "anthropic", providerClass: "standard" } }, settings: { allowed: "write" } });

    const out = await s.run("Make a tic-tac-toe app whose moves are proved legal.", { maxTurns: 8 });
    assert.equal(out.answer, "Built and verified: a move is legal only to an empty square, proved for every square.");
    const by = Object.fromEntries(out.calls.map((c) => [c.id, c]));
    assert.ok(out.calls.every((c) => c.answer === "ok"), "every call allowed by the tool word");
    assert.equal(by.t1.result.status, 0, by.t1.result.output);
    // The agent wrote the LexLean module; its writes of the two registers were refused, and they are the person's bytes.
    assert.deepEqual(by.w0.result, { written: "app/app/src/App.lex.tex" });
    assert.deepEqual([by.w1.result.error, by.w2.result.error], ["agent.source", "agent.source"]);
    for (const path of REGISTERS) assert.ok(read(path).endsWith("# registered by the person\n") && read(path) !== registers[path], path);
    assert.notEqual(by.b1.result.status, 0, "the broken model does not build");
    // 0.11.21 checks the examples before Lean's kernel: a taken square answered legal disagrees with the vector, so the
    // build stops at build.vectors and the theorem is not judged.
    assert.ok(by.b1.result.report.diagnostics.some((d) => d.code === "build.vectors" && /....X....4/.test(d.message) && /illegal/.test(d.message) && /legal/.test(d.message)), JSON.stringify(by.b1.result.report.diagnostics));
    assert.equal(by.b2.result.status, 0, JSON.stringify(by.b2.result.report?.diagnostics));
    assert.equal(by.b2.result.report.summary.theoremsVerified, 1);
    assert.deepEqual([by.b2.result.report.summary.vectorsPassed, by.b2.result.report.summary.vectorsTotal], [2, 2]);
    assert.equal(by.v1.result.status, 0, JSON.stringify(by.v1.result));
    assert.equal(by.v2.result.status, 0, JSON.stringify(by.v2.result));
    assert.equal(by.e1.result.report.summary.answers[0].response, "illegal", "eval: the model answers before any build is run");
    assert.equal(by.e1.result.report.summary.vectorsPassed, 2);
    assert.match(by.r1.result.output, /illegal/);
    assert.match(by.r2.result.output, /(^|[^l])legal/);
    // The model saw the refusal: the build's diagnostics went back to it as the tool's result.
    assert.ok(JSON.stringify(prompts[2]).includes("build.vectors"), "the failure reached the model");
    assert.equal(live.fs.exists("/workspace/app"), false, "the live tree never saw any of it");

    // The holo is npx's: the same files on disk, built by the pinned release.
    const npxDir = join(disk, "npx");
    for (const [path, bytes] of filesOf(branch.vfs, "/workspace/app")) {
      if (path.startsWith(".prism/") || path === "prism.project") continue;
      await mkdir(dirname(join(npxDir, path)), { recursive: true });
      await writeFile(join(npxDir, path), bytes);
    }
    await writeFile(join(npxDir, "prism.project"), branch.vfs.fs.readFile("/workspace/app/prism.project"));
    const ours = by.b2.result.report.summary;
    const theirs = JSON.parse(execSync(`npx -y prism-code@${TOOLCHAIN.prismCode} build . --json`, { cwd: npxDir, encoding: "utf8", timeout: 900_000 })).summary;
    assert.equal(ours.address, theirs.address, "the same holo");
    assert.equal(labelOf(new Uint8Array(await readFile(join(npxDir, theirs.artifact)))), ours.address, "npx's holo is that label, byte for byte");
  } finally { await rm(disk, { recursive: true, force: true }); }
});
