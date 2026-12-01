// The Prism loop as an agent runs it (docs/CURSOR-PARITY.md 1.16): prism-code's own init and check, from the pinned
// release, run on the agent's branch through the agent's tools, with Lean's kernel proving in this process. A planted
// defect (an unprovable change to the model) makes check fail with its diagnostic; restoring the checkpoint makes it
// pass again; the live tree is untouched throughout. Needs the pinned toolchain's files once (test/.toolchain).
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
import { agentTools } from "../agent-tools.mjs";
import { prismExec } from "../agent-prism.mjs";
import { kernels } from "./helpers.mjs";

const skip = process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false;
const enc = new TextEncoder();
const dec = new TextDecoder();
const root = new URL("../", import.meta.url);

test("an agent's tools run prism-code's init and check on its branch; a broken model fails check; restore makes it pass", { skip, timeout: 900_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "agent-prism-"));
  try {
    const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
    const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
    const project = await h.project({ files: { "prism.project": enc.encode(`id = "${"a7".repeat(32)}"\n`) } });
    const shell = project.shell({ toolchain: h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs") }) }) });
    const live = createVfs();
    live.fs.mkdir("/workspace", { recursive: true });
    live.fs.writeFile("/workspace/prism.project", `id = "${"a7".repeat(32)}"\n`);
    const store = h.store;
    const branch = await openBranch({ kernels, store, live, session: "prism-1" });
    const tools = agentTools({ kernels, branch, store, exec: prismExec({ project, shell, branch }) });
    const caller = { granted: true, live: true, signed: true, bound: true, scope: "all", allowed: "write", consent: new Set() };
    const call = async (name, input) => (await tools.call([{ id: name, name, input }], caller))[0];

    const init = await call("prism.init", { dir: "app", name: "tictactoe" });
    assert.equal(init.answer, "ok");
    assert.equal(init.result.status, 0, init.result.output);
    const listed = (await call("list_files", { dir: "app" })).result;
    assert.ok(listed.includes("app/prism.toml") && listed.some((p) => p.endsWith(".lex.tex")), listed.join(", "));
    const good = await call("prism.check", { dir: "app" });
    assert.equal(good.result.status, 0, JSON.stringify(good.result).slice(0, 2000));
    assert.equal(good.result.report.ok, true);
    const cp = await call("checkpoint", { note: "init, check passes" });

    // Planted defect: the starter's theorem made false.
    const model = listed.find((p) => p.startsWith("app/app/src/") && p.endsWith(".lex.tex") && !p.includes("Foundation"));
    const text = (await call("read_file", { path: model })).result;
    assert.ok(text.includes("statement: ((dispatch request) = request)"), "the starter's theorem, as init writes it");
    await call("write_file", { path: model, content: text.replace("statement: ((dispatch request) = request)", "statement: ((dispatch request) = 0x00)") });
    const bad = await call("prism.check", { dir: "app" });
    assert.notEqual(bad.result.status, 0);
    assert.equal(bad.result.report.ok, false);
    assert.ok(bad.result.report.diagnostics.length > 0);

    await call("restore", { n: cp.result.n });
    const again = await call("prism.check", { dir: "app" });
    assert.equal(again.result.report.ok, true);
    assert.equal(live.fs.exists("/workspace/app"), false, "the live tree never saw any of it");
  } finally { await rm(disk, { recursive: true, force: true }); }
});
