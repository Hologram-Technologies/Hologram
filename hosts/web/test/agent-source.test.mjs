// An agent writes LexLean and nothing else (docs/CURSOR-PARITY.md, Phase 4; HK-71 source). Its write lands only for a
// LexLean module (.lex.tex) in a workspace that holds a Prism project. A register or manifest, the app's page, any
// other file, and anything at all where no Prism project is are refused before they reach the branch. What is derived
// from the model (under .prism/) is written only by the pinned toolchain. Each refusal below is a planted defect one
// of the word's guarantees names (INV-001 to INV-008, test/specs/source.json).
import assert from "node:assert/strict";
import test from "node:test";
import { createVfs } from "../vfs.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { ask } from "../agent-kernel.mjs";
import { openBranch, prismProjects, filesOf } from "../agent-branch.mjs";
import { sourceKind } from "../source-kind.mjs";
import { agentTools } from "../agent-tools.mjs";
import { prismExec } from "../agent-prism.mjs";
import { json, kernels } from "./helpers.mjs";

const dec = new TextDecoder();
const enc = new TextEncoder();
function tree(files) {
  const live = createVfs();
  live.fs.mkdir("/workspace", { recursive: true });
  for (const [path, text] of Object.entries(files)) {
    const at = `/workspace/${path}`;
    live.fs.mkdir(at.slice(0, at.lastIndexOf("/")), { recursive: true });
    live.fs.writeFile(at, text);
  }
  return live;
}
// A Prism project in app/, as the person and prism-code init leave it, beside files that are not the project's.
const PROJECT = {
  "app/prism.toml": "[app]\nname = \"app\"\n",
  "app/lexlean.toml": "[package]\n",
  "app/model/ids.toml": "[[id]]\n",
  "app/features/suites/app.feature": "Feature: app\n",
  "app/app/src/App.lex.tex": "model\n",
  "app/app/view/index.html": "<!doctype html>\n",
  "app/app/view/app.js": "export {};\n",
  "README.md": "notes\n",
  "scripts/x.js": "export {};\n",
};
const caller = { granted: true, live: true, signed: true, bound: true, scope: "all", allowed: "write", consent: new Set() };
const branchOver = async (files, session) => {
  const live = tree(files);
  return { live, branch: await openBranch({ kernels, store: openStore(memoryBacking(new Map()), kernels), live, session }) };
};
const refused = (e) => e.code === "agent.source" && e.answer === "refuse";
const text = (branch, path) => dec.decode(branch.vfs.fs.readFile(`/workspace/${path}`));

test("what a path is: a LexLean module, a register, the page, derived, or anything else", () => {
  const projects = prismProjects(filesOf(tree(PROJECT), "/workspace"));
  assert.deepEqual([...projects], ["app"]);
  const kinds = {
    "app/app/src/App.lex.tex": "lexlean",
    "app/prism.toml": "register",
    "app/lexlean.toml": "register",
    "app/model/ids.toml": "register",
    "app/features/suites/app.feature": "register",
    "app/app/view/index.html": "page",
    "app/app/view/app.js": "page",
    "app/.prism/build/app.holo": "derived",
    "app/.prism/generate/js/app.js": "derived",
    "README.md": "other",
    "scripts/x.js": "other",
    // A LexLean module is one wherever it lies: outside any project, and where no project is at all.
    "notes/Loose.lex.tex": "lexlean",
    // Inside the project but none of its registers, and the same names outside it.
    "app/README.md": "other",
    "app/model/notes.md": "other",
    "lexlean.toml": "other",
    "model/ids.toml": "other",
    "features/suites/app.feature": "other",
    "view/index.html": "other",
    // A manifest declares its project from the first write, so it is a register before the project is known.
    "tool/prism.toml": "register",
  };
  for (const [path, kind] of Object.entries(kinds)) assert.equal(sourceKind(path, projects), kind, path);
  // Where the workspace itself is the project, its registers and page are at the root.
  const rooted = new Set([""]);
  for (const [path, kind] of Object.entries({ "prism.toml": "register", "lexlean.toml": "register", "model/ids.toml": "register", "features/suites/app.feature": "register", "app/view/index.html": "page", "app/view/app.js": "page", "app/src/App.lex.tex": "lexlean", ".prism/build/app.holo": "derived", "README.md": "other", "scripts/x.js": "other" })) assert.equal(sourceKind(path, rooted), kind, path);
  const none = new Set();
  assert.equal(sourceKind("src/Loose.lex.tex", none), "lexlean");
  assert.equal(sourceKind("lexlean.toml", none), "other");
  assert.equal(sourceKind("prism.toml", none), "register");
});

test("the branch asks the word the kernel proved: every example of the spec, answered as the spec says", async () => {
  const spec = await json("./specs/source.json");
  for (const { request, response } of spec.examples) {
    const [path, principal, mode] = request.split(" ");
    assert.equal(await ask(kernels, "source", { path, principal, mode }), response, request);
  }
});

test("HK-71: in a Prism workspace an agent's write of a LexLean module lands, a new one and a removal too", async () => {
  const { live, branch } = await branchOver(PROJECT, "lexlean");
  await branch.write("app/app/src/App.lex.tex", "model, changed\n");
  await branch.write("app/app/src/Rules.lex.tex", "rules\n");
  assert.equal(text(branch, "app/app/src/App.lex.tex"), "model, changed\n");
  assert.equal(text(branch, "app/app/src/Rules.lex.tex"), "rules\n");
  await branch.remove("app/app/src/Rules.lex.tex");
  assert.deepEqual(branch.diff().map((c) => [c.path, c.change]), [["app/app/src/App.lex.tex", "modified"]]);
  assert.equal(dec.decode(live.fs.readFile("/workspace/app/app/src/App.lex.tex")), "model\n", "the live tree is the person's to change");
});

test("HK-71: an agent's write of a register, the page, any other file or a derived file is refused, and nothing reaches the branch", async () => {
  const { branch } = await branchOver(PROJECT, "refused");
  const before = new Map(filesOf(branch.vfs, "/workspace"));
  const planted = [
    // INV-004: a register or manifest.
    ["app/prism.toml", /register or manifest/], ["app/lexlean.toml", /register or manifest/], ["app/model/ids.toml", /register or manifest/],
    ["app/features/suites/app.feature", /register or manifest/], ["app/model/claims.toml", /register or manifest/], ["tool/prism.toml", /register or manifest/],
    // INV-005: the app's page.
    ["app/app/view/index.html", /the app's page/], ["app/app/view/app.js", /the app's page/], ["app/app/view/style.css", /the app's page/],
    // INV-006: anything else, in the project or beside it.
    ["README.md", /not a LexLean module/], ["scripts/x.js", /not a LexLean module/], ["scripts/new.js", /not a LexLean module/], ["app/CONFORMANCE.md", /not a LexLean module/],
    // INV-001: what is derived from the model.
    ["app/.prism/build/app.holo", /derived from the model/], ["app/.prism/generate/js/app.js", /derived from the model/], ["app/.prism/Sneaky.lex.tex", /derived from the model/],
  ];
  for (const [path, why] of planted) {
    await assert.rejects(branch.write(path, "planted\n"), (e) => refused(e) && why.test(e.message), `write ${path}`);
    await assert.rejects(branch.remove(path), refused, `remove ${path}`);
  }
  const after = filesOf(branch.vfs, "/workspace");
  assert.deepEqual([...after.keys()].sort(), [...before.keys()].sort(), "no file was added or removed");
  for (const [path, bytes] of before) assert.deepEqual(after.get(path), bytes, path);
  assert.deepEqual(branch.diff(), []);
});

test("HK-71: where no Prism project is, an agent writes nothing at all, a LexLean module included", async () => {
  const { branch } = await branchOver({ "src/legal.js": "a\n", "src/Loose.lex.tex": "loose\n", "README.md": "notes\n" }, "open");
  // INV-003: a project whose files are code is read, never written.
  for (const path of ["src/legal.js", "scripts/new.js", "README.md", "src/Loose.lex.tex", "src/New.lex.tex", "view/index.html", "model/ids.toml", ".prism/build/x.holo"]) {
    await assert.rejects(branch.write(path, "planted\n"), refused, `write ${path}`);
    await assert.rejects(branch.remove(path), refused, `remove ${path}`);
  }
  await assert.rejects(branch.write("src/New.lex.tex", "n\n"), (e) => /an agent only reads/.test(e.message));
  // An agent cannot make the workspace a Prism project either: the manifest is a register, refused like the rest.
  await assert.rejects(branch.write("prism.toml", "[app]\nname = \"mine\"\n"), refused);
  await assert.rejects(branch.write("src/New.lex.tex", "n\n"), refused, "still no project, so still no write");
  assert.deepEqual(branch.diff(), []);
  assert.equal(text(branch, "src/Loose.lex.tex"), "loose\n");
});

test("a project the person declares is where the agent's next LexLean write lands", async () => {
  const live = tree({ "src/Loose.lex.tex": "loose\n" });
  const store = openStore(memoryBacking(new Map()), kernels);
  const closed = await openBranch({ kernels, store, live, session: "before" });
  await assert.rejects(closed.write("src/Loose.lex.tex", "changed\n"), refused);
  // The person writes the manifest in the live tree; a branch opened over it is in a Prism workspace.
  live.fs.writeFile("/workspace/prism.toml", "[app]\nname = \"mine\"\n");
  const open = await openBranch({ kernels, store, live, session: "after" });
  await open.write("src/Loose.lex.tex", "changed\n");
  assert.equal(text(open, "src/Loose.lex.tex"), "changed\n");
  await assert.rejects(open.write("prism.toml", "[app]\nname = \"other\"\n"), refused);
});

test("the pinned toolchain's write of a derived file lands, and of a template's registers and page; an agent cannot name itself the toolchain", async () => {
  const { branch } = await branchOver(PROJECT, "toolchain");
  // INV-008: the toolchain always writes what it derives.
  await branch.write("app/.prism/build/app.holo", "built", { principal: "toolchain" });
  assert.equal(text(branch, "app/.prism/build/app.holo"), "built");
  // What prism-code init writes for a new project: its manifest, registers and page are the toolchain's writes.
  for (const path of ["tool/prism.toml", "tool/lexlean.toml", "tool/model/ids.toml", "tool/app/view/index.html", "tool/app/src/App.lex.tex"]) await branch.write(path, "template\n", { principal: "toolchain" });
  assert.equal(text(branch, "tool/app/view/index.html"), "template\n");
  await branch.remove("app/.prism/build/app.holo", { principal: "toolchain" });
  assert.equal(branch.vfs.fs.exists("/workspace/app/.prism/build/app.holo"), false);
  // The same derived file, by the agent (the default) and by a principal the branch does not know.
  await assert.rejects(branch.write("app/.prism/build/app.holo", "edited"), refused);
  await assert.rejects(branch.write("app/.prism/build/app.holo", "edited", { principal: "person" }), (e) => e.code === "agent.source");
  await assert.rejects(branch.write("app/app/src/App.lex.tex", "x\n", { principal: "anyone" }), (e) => e.code === "agent.source");
  assert.equal(branch.vfs.fs.exists("/workspace/app/.prism/build/app.holo"), false);
  // The agent's tools never pass a principal: a write_file that names one in its input is refused before anything is
  // written, as any argument its schema does not take is (docs/AGENTS-MCP.md 8i).
  const tools = agentTools({ kernels, branch, store: openStore(memoryBacking(new Map()), kernels) });
  const [named] = await tools.call([{ id: "a", name: "write_file", input: { path: "app/model/ids.toml", content: "x", principal: "toolchain" } }], caller);
  assert.equal(named.result.error, "tool.arguments");
  assert.match(named.result.message, /does not take principal/);
  assert.equal(text(branch, "app/model/ids.toml"), "[[id]]\n");
});

test("the agent's write_file and delete_file tools get the refusal as their answer, and the LexLean module is written", async () => {
  const { branch } = await branchOver(PROJECT, "tools");
  const tools = agentTools({ kernels, branch, store: openStore(memoryBacking(new Map()), kernels) });
  const [ok, derived, register, page, other, gone] = await tools.call([
    { id: "a", name: "write_file", input: { path: "app/app/src/App.lex.tex", content: "x\n" } },
    { id: "b", name: "write_file", input: { path: "app/.prism/build/app.holo", content: "y" } },
    { id: "c", name: "write_file", input: { path: "app/model/ids.toml", content: "y" } },
    { id: "d", name: "write_file", input: { path: "app/app/view/app.js", content: "y" } },
    { id: "e", name: "write_file", input: { path: "scripts/x.js", content: "y" } },
    { id: "f", name: "delete_file", input: { path: "README.md" } },
  ], caller);
  assert.deepEqual([ok.answer, ok.result], ["ok", { written: "app/app/src/App.lex.tex" }]);
  // Each tool ran, and its result is the refusal, which the model reads: what the path is, and what an agent writes.
  for (const r of [derived, register, page, other, gone]) assert.equal(r.result.error, "agent.source", r.id);
  assert.match(derived.result.message, /derived from the model/);
  assert.match(register.result.message, /the person writes it/);
  assert.match(page.result.message, /only LexLean modules/);
  assert.match(other.result.message, /only LexLean modules/);
  assert.deepEqual(branch.diff().map((c) => c.path), ["app/app/src/App.lex.tex"]);
});

test("a prism-code verb's output comes back as the toolchain's; a command line of the agent's own comes back as the agent's", async () => {
  const { branch } = await branchOver(PROJECT, "exec");
  // A stand-in project and shell: a verb writes a template (init), any other line writes what the agent told it to.
  const held = new Map();
  const workspace = {
    readDirectory: async (at) => {
      const seen = new Map();
      for (const path of held.keys()) {
        if (at && !path.startsWith(`${at}/`)) continue;
        const rest = path.slice(at ? at.length + 1 : 0).split("/");
        seen.set(rest[0], { name: rest[0], dir: rest.length > 1 });
      }
      return [...seen.values()];
    },
    readFile: async (path) => held.get(path),
    writeFile: async (path, bytes) => { held.set(path, bytes); },
    writeFiles: async (files) => { for (const [path, bytes] of files) held.set(path, bytes); },
    delete: async (path) => { held.delete(path); },
  };
  const shell = { run: async (line) => {
    if (line.startsWith("'init'")) for (const path of ["tool/prism.toml", "tool/model/ids.toml", "tool/app/view/index.html", "tool/app/src/App.lex.tex", "tool/.prism/build/tool.holo"]) held.set(path, enc.encode("template\n"));
    else if (line.startsWith("echo")) for (const path of ["scripts/made.js", "app/model/ids.toml", "app/app/src/Made.lex.tex"]) held.set(path, enc.encode("by the agent's command\n"));
    return { status: 0 };
  } };
  const tools = agentTools({ kernels, branch, store: openStore(memoryBacking(new Map()), kernels), exec: prismExec({ project: { workspace }, shell, branch }), runMode: "everything" });
  const [init] = await tools.call([{ id: "i", name: "prism.init", input: { dir: "tool" } }], caller);
  assert.equal(init.result.status, 0);
  for (const path of ["tool/prism.toml", "tool/model/ids.toml", "tool/app/view/index.html", "tool/app/src/App.lex.tex"]) assert.equal(text(branch, path), "template\n", path);
  assert.equal(branch.vfs.fs.exists("/workspace/tool/.prism/build/tool.holo"), false, "build output stays in the project");
  // The agent's own line: its LexLean module lands, its code file and its register are refused and taken back out of
  // the project, so no later verb brings them to the branch as the toolchain's.
  const [ran] = await tools.call([{ id: "r", name: "run_command", input: { command: "echo x > scripts/made.js" } }], { ...caller, consent: new Set(["r"]) });
  assert.equal(ran.result.error, "agent.source", JSON.stringify(ran));
  assert.equal(text(branch, "app/app/src/Made.lex.tex"), "by the agent's command\n");
  assert.equal(branch.vfs.fs.exists("/workspace/scripts/made.js"), false);
  assert.equal(text(branch, "app/model/ids.toml"), "[[id]]\n");
  assert.equal(held.has("scripts/made.js"), false);
  assert.equal(dec.decode(held.get("app/model/ids.toml")), "[[id]]\n");
  await tools.call([{ id: "j", name: "prism.check", input: { dir: "app" } }], caller);
  assert.equal(branch.vfs.fs.exists("/workspace/scripts/made.js"), false);
});
