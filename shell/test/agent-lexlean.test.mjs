// lexlean-mcp's tools, in the tab (docs/HOLO-BUILD-PLAN.md, step 1.2; decision D24): lexlean_check, lexlean_snapshot
// and lexlean_format answer with LexLean's own command result, from the LexLean the toolchain pins, over the files of
// the agent's branch, reading only. The tools this LexLean cannot carry out (a module from data, a lexicon read, a
// rewrite) say so by name, with what to use instead, and are not offered in the list.
// Needs the pinned toolchain's files once (test/.toolchain).
import assert from "node:assert/strict";
import test from "node:test";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { memoryBacking, openHolospace } from "../holospace.mjs";
import { inProcessHost } from "../toolchain.mjs";
import { mirrored } from "./toolchain-mirror.mjs";
import { createVfs } from "../vfs.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools, toolList, UNSUPPORTED } from "../agent-tools.mjs";
import { prismExec } from "../agent-prism.mjs";
import { kernels } from "./helpers.mjs";

const skip = process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false;
const enc = new TextEncoder();
const dec = new TextDecoder();
const root = new URL("../", import.meta.url);

test("lexlean-mcp's check, snapshot and format answer from the pinned LexLean, read only; the rest say why not", { skip, timeout: 900_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "agent-lexlean-"));
  try {
    const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
    const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
    const project = await h.project({ files: { "prism.project": enc.encode(`id = "${"d4".repeat(32)}"\n`) } });
    const shell = project.shell({ toolchain: h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs") }) }) });
    const live = createVfs();
    live.fs.mkdir("/workspace", { recursive: true });
    live.fs.writeFile("/workspace/prism.project", `id = "${"d4".repeat(32)}"\n`);
    const branch = await openBranch({ kernels, store: h.store, live, session: "lexlean-1" });
    const tools = agentTools({ kernels, branch, store: h.store, exec: prismExec({ project, shell, branch }) });
    const writer = { granted: true, live: true, signed: true, bound: true, scope: "all", allowed: "write", consent: new Set() };
    const reader = { ...writer, allowed: "read" };
    const call = async (name, input, caller = writer) => (await tools.call([{ id: name, name, input }], caller))[0];

    // Offered: what this LexLean answers. Not offered: what it cannot.
    const offered = toolList().map((t) => t.name);
    for (const name of ["lexlean_check", "lexlean_snapshot", "lexlean_format", "lexlean_explain"]) assert.ok(offered.includes(name), name);
    for (const name of Object.keys(UNSUPPORTED)) assert.ok(!offered.includes(name), `${name} is not offered`);

    assert.equal((await call("prism.init", { dir: "app", name: "tools" })).result.status, 0);
    const listed = (await call("list_files", { dir: "app" })).result;
    const model = listed.find((p) => p.startsWith("app/app/src/") && p.endsWith(".lex.tex") && !p.includes("Foundation"));
    const inModel = model.slice("app/app/".length);
    const text = (await call("read_file", { path: model })).result;

    // check: LexLean's own command result. A reader may ask it (Ask mode), where prism.check, which writes, may not.
    const checked = await call("lexlean_check", { project: "app" }, reader);
    assert.equal(checked.answer, "ok");
    assert.equal(checked.result.status, 0, JSON.stringify(checked.result).slice(0, 1200));
    assert.equal(checked.result.report.spec, "lexlean/command-result/1");
    assert.equal(checked.result.report.command, "check");
    assert.equal(checked.result.report.success, true);
    assert.ok(checked.result.report.modules.length > 0);
    assert.notEqual((await call("prism.check", { dir: "app" }, reader)).answer, "ok", "a reader is not given a tool that writes");

    // The selection: every module, or the files named; never both.
    const all = await call("lexlean_check", { project: "app", all: true });
    assert.ok(all.result.report.modules.length >= checked.result.report.modules.length);
    const one = await call("lexlean_check", { project: "app", files: [inModel] });
    assert.equal(one.result.report.success, true);
    assert.deepEqual(one.result.report.modules, checked.result.report.modules, "the entrypoint named is the default selection");
    assert.match((await call("lexlean_check", { project: "app", all: true, files: [inModel] })).result.error, /Invalid arguments/);

    // snapshot and format (compare only).
    const snap = await call("lexlean_snapshot", { project: "app" }, reader);
    assert.equal(snap.result.report.command, "snapshot");
    assert.equal(snap.result.report.success, true);
    const fmt = await call("lexlean_format", { project: "app", check_only: true }, reader);
    assert.equal(fmt.result.report.command, "fmt");
    assert.ok(fmt.result.report.success === true || fmt.result.report.diagnostics.every((d) => d.code === "LLL1003"), JSON.stringify(fmt.result.report).slice(0, 600));
    const rewrite = await call("lexlean_format", { project: "app" });
    assert.equal(rewrite.result.error, "notsupported");
    assert.match(rewrite.result.message, /lexlean#669/);

    // The shell's own line, as a person types it: LexLean itself, and its own refusal of a command that writes
    // (asked while the model still checks, so the refusal is of the write and of nothing else).
    const run = async (line) => { const out = []; const r = await shell.run(line, { out: (b) => out.push(dec.decode(b)), err: (b) => out.push(dec.decode(b)) }); return { status: r.status, text: out.join("") }; };
    const version = await run("lexlean --version");
    assert.equal(version.status, 0);
    assert.match(version.text, /^lexlean \d/);
    const build = await run("cd app && lexlean --diagnostic-format json build");
    assert.notEqual(build.status, 0);
    assert.match(build.text, /LLV7010/);

    // A module LexLean refuses: where, and what the code means, in the one result.
    await call("write_file", { path: model, content: text.replace("\\end{semanticmodule}", "\\endx{semanticmodule}") });
    const bad = await call("lexlean_check", { project: "app" });
    assert.equal(bad.result.status, 1);
    assert.equal(bad.result.report.success, false);
    const d = bad.result.report.diagnostics[0];
    assert.match(d.code, /^LL[A-Z][0-9]{4}$/);
    assert.equal(d.primary.path, inModel);
    assert.ok(Number.isInteger(d.primary.line_start) && Number.isInteger(d.primary.column_start));
    assert.equal(typeof bad.result.explanations?.[d.code], "string");

    // Nothing was written by any of these: the branch holds the module as the agent left it.
    assert.equal((await call("read_file", { path: model })).result, text.replace("\\end{semanticmodule}", "\\endx{semanticmodule}"));

    // What this LexLean cannot do is said by name, with the way that works.
    for (const name of ["lexlean_draft_assemble", "lexlean_lexicon_search", "lexlean_build"]) {
      const said = await call(name, { anything: true }, reader);
      assert.equal(said.answer, "ok", name);
      assert.equal(said.result.error, "notsupported", name);
      assert.equal(said.result.message, UNSUPPORTED[name]);
    }
    assert.match(UNSUPPORTED.lexlean_draft_assemble, /lexlean#666/);
    assert.match(UNSUPPORTED.lexlean_lexicon_search, /lexlean#667/);

  } finally {
    await rm(disk, { recursive: true, force: true });
  }
});
