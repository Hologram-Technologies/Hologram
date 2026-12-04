// A refusal that teaches (docs/HOLO-BUILD-PLAN.md, step 1.1): when prism-code's check refuses a model with one of
// LexLean's diagnostic codes, the agent's tool result carries what LexLean's own `explain` says of that code, so an
// agent that has never seen LexLean learns what the code means from the one result. `explain` is LexLean's command,
// run by the LexLean the toolchain pins; it is not a verb of prism-code, and check's own report is left as npx's.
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
import { agentTools, toolList } from "../agent-tools.mjs";
import { prismExec } from "../agent-prism.mjs";
import { kernels } from "./helpers.mjs";

const skip = process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false;
const enc = new TextEncoder();
const dec = new TextDecoder();
const root = new URL("../", import.meta.url);

test("a check LexLean refuses carries LexLean's explanation of each code; explain answers a code by itself", { skip, timeout: 900_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "agent-explain-"));
  try {
    const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
    const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
    const project = await h.project({ files: { "prism.project": enc.encode(`id = "${"c3".repeat(32)}"\n`) } });
    const shell = project.shell({ toolchain: h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs") }) }) });
    const live = createVfs();
    live.fs.mkdir("/workspace", { recursive: true });
    live.fs.writeFile("/workspace/prism.project", `id = "${"c3".repeat(32)}"\n`);
    const branch = await openBranch({ kernels, store: h.store, live, session: "explain-1" });
    const tools = agentTools({ kernels, branch, store: h.store, exec: prismExec({ project, shell, branch }) });
    const caller = { granted: true, live: true, signed: true, bound: true, scope: "all", allowed: "write", consent: new Set() };
    const call = async (name, input) => (await tools.call([{ id: name, name, input }], caller))[0];

    assert.ok(toolList().some((t) => t.name === "lexlean_explain"), "the tool is offered under lexlean-mcp's name");
    const init = await call("prism.init", { dir: "app", name: "explained" });
    assert.equal(init.result.status, 0, init.result.output);
    const listed = (await call("list_files", { dir: "app" })).result;
    const model = listed.find((p) => p.startsWith("app/app/src/") && p.endsWith(".lex.tex") && !p.includes("Foundation"));
    const text = (await call("read_file", { path: model })).result;

    // A model that checks carries no explanations: there is nothing to explain.
    const good = await call("prism.check", { dir: "app" });
    assert.equal(good.result.report.ok, true, JSON.stringify(good.result).slice(0, 1500));
    assert.equal(good.result.explanations, undefined);

    // A module LexLean refuses: its closing tag misspelt.
    assert.ok(text.includes("\end{semanticmodule}"), "the starter's module, as init writes it");
    await call("write_file", { path: model, content: text.replace("\end{semanticmodule}", "\endx{semanticmodule}") });
    const bad = await call("prism.check", { dir: "app" });
    assert.notEqual(bad.result.status, 0);
    assert.equal(bad.result.report.ok, false);
    const codes = bad.result.report.diagnostics.map((d) => d.code).filter((code) => /^LL[A-Z][0-9]{4}$/.test(code));
    assert.ok(codes.length > 0, `LexLean's own code in the report: ${JSON.stringify(bad.result.report.diagnostics).slice(0, 600)}`);
    // The report is check's own, with no member added: parity with npx is test/parity.test.mjs's, and holds.
    assert.deepEqual(Object.keys(bad.result.report).sort(), Object.keys(good.result.report).sort());
    assert.ok(bad.result.explanations, "the refusal carries its explanations");
    for (const code of new Set(codes)) {
      assert.equal(typeof bad.result.explanations[code], "string", code);
      assert.ok(bad.result.explanations[code].includes(code), `${code}'s own entry: ${bad.result.explanations[code].slice(0, 200)}`);
    }

    // By itself: a code LexLean knows, one it does not, and one that is not LexLean's shape (never put to LexLean).
    const one = await call("lexlean_explain", { codes: [codes[0], "LLZ9999", "proof.rejected"] });
    assert.equal(one.answer, "ok");
    assert.equal(typeof one.result.report.explanations[codes[0]], "string");
    assert.deepEqual(one.result.report.unknown, ["LLZ9999"]);
    assert.notEqual(one.result.status, 0, "a code LexLean does not know is not a success");

    // The shell's own line, as a person types it: text for a known code, usage for none.
    const out = [];
    const typed = await shell.run(`explain ${codes[0]}`, { out: (b) => out.push(dec.decode(b)), err: () => {} });
    assert.equal(typed.status, 0);
    assert.ok(out.join("").includes(codes[0]));
    assert.equal((await shell.run("explain", { out: () => {}, err: () => {} })).status, 64);
  } finally {
    await rm(disk, { recursive: true, force: true });
  }
});
