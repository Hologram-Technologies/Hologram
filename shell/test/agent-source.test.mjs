// The model is the one source of truth (docs/CURSOR-PARITY.md, Phase 4; HK-71 source). Where the workspace holds a
// Prism project, an agent writes only the model: a LexLean source is written; what is derived from it (a build, a
// generated client, under .prism/) and anything outside the project are refused before they reach the branch. A
// workspace with no Prism project is open, and even there nothing derived is written by an agent.
import assert from "node:assert/strict";
import test from "node:test";
import { createVfs } from "../vfs.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { openBranch, prismProjects, sourceKind, filesOf } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { kernels } from "./helpers.mjs";

const dec = new TextDecoder();
function tree(files) {
  const live = createVfs();
  for (const [path, text] of Object.entries(files)) {
    const at = `/workspace/${path}`;
    live.fs.mkdir(at.slice(0, at.lastIndexOf("/")), { recursive: true });
    live.fs.writeFile(at, text);
  }
  return live;
}
const PROJECT = { "app/prism.toml": "[app]\nname = \"app\"\n", "app/app/src/App.lex.tex": "model\n", "README.md": "notes\n" };
const caller = { granted: true, live: true, signed: true, bound: true, scope: "all", allowed: "write", consent: new Set() };

test("what a path is, where the model is the source", () => {
  const projects = prismProjects(filesOf(tree(PROJECT), "/workspace"));
  assert.deepEqual([...projects], ["app"]);
  assert.equal(sourceKind("app/app/src/App.lex.tex", projects), "model");
  assert.equal(sourceKind("app/prism.toml", projects), "model");
  assert.equal(sourceKind("app/.prism/build/app.holo", projects), "derived");
  assert.equal(sourceKind("app/.prism/generate/js/app.js", projects), "derived");
  assert.equal(sourceKind("README.md", projects), "other");
  assert.equal(sourceKind("scripts/legal.js", projects), "other");
});

test("HK-71: in a Prism workspace an agent writes the model, and nothing derived or outside it", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live: tree(PROJECT), session: "source" });
  await branch.write("app/app/src/App.lex.tex", "model, changed\n");
  assert.equal(dec.decode(branch.vfs.fs.readFile("/workspace/app/app/src/App.lex.tex")), "model, changed\n");
  await assert.rejects(branch.write("app/.prism/build/app.holo", "not built"), (e) => e.code === "agent.source" && e.answer === "refuse" && /derived from the model/.test(e.message));
  await assert.rejects(branch.write("app/.prism/generate/js/app.js", "edited"), (e) => e.code === "agent.source");
  await assert.rejects(branch.write("scripts/legal.js", "export const legal = () => true;\n"), (e) => e.code === "agent.source" && /outside the model/.test(e.message));
  await assert.rejects(branch.remove("README.md"), (e) => e.code === "agent.source");
  assert.equal(branch.vfs.fs.exists("/workspace/scripts/legal.js"), false, "nothing refused reached the branch");
  // A new project: its files are outside the model until its prism.toml declares it, which is model from the first write.
  await assert.rejects(branch.write("tool/src/T.lex.tex", "t\n"), (e) => e.code === "agent.source");
  await branch.write("tool/prism.toml", "[app]\nname = \"tool\"\n");
  await branch.write("tool/src/T.lex.tex", "t\n");
  assert.equal(dec.decode(branch.vfs.fs.readFile("/workspace/tool/src/T.lex.tex")), "t\n");
});

test("the agent's write_file tool gets the refusal as its answer, and the model's file is written", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live: tree(PROJECT), session: "tools" });
  const tools = agentTools({ kernels, branch, store });
  const [ok, derived] = await tools.call([
    { id: "a", name: "write_file", input: { path: "app/app/src/App.lex.tex", content: "x\n" } },
    { id: "b", name: "write_file", input: { path: "app/.prism/build/app.holo", content: "y" } },
  ], caller);
  assert.deepEqual([ok.answer, ok.result], ["ok", { written: "app/app/src/App.lex.tex" }]);
  // The tool ran, and its result is the refusal, which the model reads: change the model, and derive it again.
  assert.equal(derived.result.error, "agent.source");
  assert.match(derived.result.message, /derived from the model/);
  assert.equal(branch.vfs.fs.exists("/workspace/app/.prism/build/app.holo"), false);
});

test("a workspace with no Prism project is open to an agent, but nothing derived is written there either", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live: tree({ "src/legal.js": "a\n" }), session: "open" });
  await branch.write("src/legal.js", "b\n");
  await branch.write("scripts/new.js", "c\n");
  await assert.rejects(branch.write(".prism/build/x.holo", "z"), (e) => e.code === "agent.source");
});
