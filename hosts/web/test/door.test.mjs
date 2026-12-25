// Two-way and one-way doors (HK-92, door.mjs): the table the shell reads is the agent kernel's spec, every case of the
// word's properties holds, an agent never writes Hologram's frozen core, and a promote can be undone exactly.
// Each test names the defect that would make it fail.
import assert from "node:assert/strict";
import test from "node:test";
import { readFile, readdir } from "node:fs/promises";
import { DOOR, decideDoor, doorTable, isCore, isCoreProject, projectName } from "../door.mjs";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { filesOf, openBranch, standingOf } from "../agent-branch.mjs";
import { kernels } from "./helpers.mjs";

const dec = new TextDecoder();
const spec = JSON.parse(await readFile(new URL("./specs/door.json", import.meta.url), "utf8"));

test("the shell's door table is the agent kernel's spec, rule for rule (one source: test/specs/door.json)", () => {
  assert.deepEqual(Object.fromEntries(spec.fields.map((f) => [f.name, f.values])), DOOR.fields);
  assert.deepEqual(Object.keys(DOOR.fields), spec.fields.map((f) => f.name), "the fields in the kernel's wire order");
  assert.deepEqual(spec.rules.map((r) => ({ when: Object.fromEntries(r.when.map((w) => [w.field, w.value])), then: r.then })), DOOR.rules);
  assert.ok(spec.rules.every((r) => r.when.every((w) => w.op === "is")));
  assert.equal(spec.otherwise, DOOR.otherwise);
  for (const e of spec.examples) assert.equal(doorTable(Object.fromEntries(spec.fields.map((f, i) => [f.name, e.request.split(" ")[i]]))), e.response, e.request);
});

test("every case of the door word's properties holds: no one-way door without consent, checks and an alternative; never the core by an agent; two-way doors at once", () => {
  const names = Object.keys(DOOR.fields);
  const all = names.reduce((acc, n) => acc.flatMap((a) => DOOR.fields[n].map((v) => ({ ...a, [n]: v }))), [{}]);
  assert.equal(all.length, 96);
  for (const p of spec.properties) {
    const matches = (f) => p.when.every((w) => f[w.field] === w.value);
    for (const f of all.filter(matches)) {
      const said = doorTable(f);
      if (p.kind === "never") assert.notEqual(said, p.then, `${p.id}: ${JSON.stringify(f)}`);
      else assert.equal(said, p.then, `${p.id}: ${JSON.stringify(f)}`);
    }
  }
  assert.equal(doorTable({ ...all[0], consent: "maybe" }), "invalid", "a fact the word does not know is not guessed");
});

test("the kernel answers first; only a pinned kernel that does not know the word yet leaves it to the table", async () => {
  const facts = { reversible: "no", core: "no", principal: "agent", consent: "none", checks: "passed", alternative: "offered" };
  assert.equal(await decideDoor(kernels, facts), "ask", "today's pinned kernel has no door word: the table answers");
  const knows = { agent: { decide: async () => "refuse" } };
  const answer = await decideDoor(new Proxy(kernels, { get: (k, name) => (name === "agent" ? knows.agent : k[name]) }), facts).catch(() => null);
  assert.ok(answer === "refuse" || answer === "ask", "a kernel that knows the word is asked (its answer stands)");
  assert.equal(await decideDoor(kernels, { ...facts, checks: "unknown" }), "invalid");
});

test("Hologram's frozen core: an agent never writes a kernel word or a template's bound file, even on its own branch", async () => {
  const live = createVfs();
  const w = (p, t) => { const at = `/workspace/${p}`; live.fs.mkdir(at.slice(0, at.lastIndexOf("/")), { recursive: true }); live.fs.writeFile(at, t); };
  w("prism.toml", '[application]\nname = "holospace"\n');
  w("model/foundation/agent/prism.toml", '[application]\nname = "holospace-agent-kernel"\n');
  w("model/foundation/interface/prism.toml", '[application]\nname = "hologram-ui"\n');
  w("apps/habits/prism.toml", '[application]\nname = "habits"\n');
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "door" });
  for (const path of ["model/foundation/agent/app/src/HolospaceSource.lex.tex", "app/src/Holospace.lex.tex", "model/foundation/interface/template.lock", "apps/habits/template.lock"]) {
    // A kernel's LexLean module reaches the door word, which refuses it. Any other core file is refused earlier, by
    // the source word, since an agent writes only LexLean modules; either way it is never written.
    const refusedBy = path.endsWith(".lex.tex") ? ["agent.door"] : ["agent.door", "agent.source"];
    await assert.rejects(branch.write(path, "x"), (e) => refusedBy.includes(e.code), path);
    assert.equal(branch.vfs.fs.exists(`/workspace/${path}`), false, path);
  }
  // Hologram's own interface model, and a person's app, stay the agent's to change.
  await branch.write("model/foundation/interface/app/src/AiSettingsSurface.lex.tex", "surface");
  await branch.write("apps/habits/app/src/App.lex.tex", "app");
  assert.equal(projectName('[application]\nname = "holospace-net-kernel"\n'), "holospace-net-kernel");
  assert.ok(isCoreProject("holospace-voice-kernel"));
  assert.equal(isCore("x/app/src/A.lex.tex", () => "x", () => "habits"), false);
});

test("the frozen core holds every kernel the shell pins, by its project's name, and no other project", async () => {
  const pinned = JSON.parse(await readFile(new URL("../kernels/kernel.json", import.meta.url), "utf8"));
  // Typed out, so a pin that is removed one day still leaves these refused.
  const always = ["holospace", "holospace-agent-kernel", "holospace-voice-kernel", "holospace-net-kernel", "holospace-runtime-kernel", "holospace-work-kernel"];
  const kernelProjects = new Set([...always, ...pinned.onDemand.map((kernel) => /^kernels\/(.+)\.holo$/.exec(kernel.holo)[1])]);
  const model = new URL("../../../model/", import.meta.url);
  const manifests = (await readdir(model, { recursive: true })).map((path) => path.replaceAll("\\", "/")).filter((path) => /^[^/]+\/[^/]+\/prism\.toml$/.test(path));
  const projects = await Promise.all(manifests.map(async (path) => projectName(await readFile(new URL(path, model), "utf8"))));
  for (const name of kernelProjects) {
    assert.ok(projects.includes(name), `${name} is pinned and is no project of the model`);
    const live = createVfs();
    live.fs.mkdir("/workspace/k", { recursive: true });
    live.fs.writeFile("/workspace/k/prism.toml", `[application]\nname = "${name}"\n`);
    const branch = await openBranch({ kernels, store: openStore(memoryBacking(new Map()), kernels), live, session: name });
    await assert.rejects(branch.write("k/app/src/A.lex.tex", "x"), (e) => e.code === "agent.door", name);
  }
  for (const name of ["habits", "hologram-ui", "holospace-", "my-holospace-net-kernel", null]) assert.equal(isCoreProject(name), false, String(name));
});

// Hologram's own repository has no project at its top: the launch project is in model/foundation/sandbox/.
const ownWorkspace = async (session) => {
  const live = createVfs();
  const w = (p, t) => { const at = `/workspace/${p}`; live.fs.mkdir(at.slice(0, at.lastIndexOf("/")), { recursive: true }); live.fs.writeFile(at, t); };
  w("AGENTS.md", "rules\n");
  w("model/foundation/sandbox/prism.toml", '[application]\nname = "holospace"\n');
  w("model/foundation/sandbox/app/src/Holospace.lex.tex", "launch\n");
  const branch = await openBranch({ kernels, store: openStore(memoryBacking(new Map()), kernels), live, session });
  return { branch, held: (path) => new TextDecoder().decode(branch.vfs.fs.readFile(`/workspace/${path}`)) };
};

test("in Hologram's own repository, an agent never changes the launch project in model/foundation/sandbox", async () => {
  const { branch, held } = await ownWorkspace("door-launch");
  const path = "model/foundation/sandbox/app/src/Holospace.lex.tex";
  await assert.rejects(branch.write(path, "x"), (e) => e.code === "agent.door");
  assert.equal(held(path), "launch\n");
});

test("in Hologram's own repository, an agent never writes AGENTS.md at the top", async () => {
  const { branch, held } = await ownWorkspace("door-agents");
  await assert.rejects(branch.write("AGENTS.md", "x"), (e) => e.code === "agent.source");
  assert.equal(held("AGENTS.md"), "rules\n");
});

test("a promote is a two-way door: the person's Undo puts the live tree back exactly, at once; Q has no tool to undo", async () => {
  const live = createVfs();
  live.fs.mkdir("/workspace/app/src", { recursive: true });
  live.fs.writeFile("/workspace/prism.toml", '[application]\nname = "habits"\n');
  live.fs.writeFile("/workspace/app/src/App.lex.tex", "before\n");
  live.fs.writeFile("/workspace/app/src/Old.lex.tex", "old\n");
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "undo" });
  await branch.write("app/src/App.lex.tex", "after\n");
  await branch.write("app/src/New.lex.tex", "new\n");
  await branch.remove("app/src/Old.lex.tex");
  await branch.judged("", async () => ({ status: 0 })); // its check passed
  const out = await branch.promote({ accept: true });
  assert.equal(out.answer, "apply");
  assert.match(out.undo, /^blake3:[0-9a-f]{64}$/);
  assert.equal(dec.decode(live.fs.readFile("/workspace/app/src/App.lex.tex")), "after\n");
  assert.equal(live.fs.exists("/workspace/app/src/Old.lex.tex"), false);
  // Undo is the person's own act (the panel's Undo), and itself a two-way door: it goes at once, with no second yes.
  // It names the files as they were kept; without them nothing is undone, as nothing says what it would write over.
  await assert.rejects(branch.undoPromote(out.undo), { code: "agent.conflict" });
  const as = standingOf(filesOf(live, "/workspace"));
  const undone = await branch.undoPromote(out.undo, { as });
  assert.equal(undone.answer, "apply");
  assert.equal(dec.decode(live.fs.readFile("/workspace/app/src/App.lex.tex")), "before\n");
  assert.equal(dec.decode(live.fs.readFile("/workspace/app/src/Old.lex.tex")), "old\n");
  assert.equal(live.fs.exists("/workspace/app/src/New.lex.tex"), false, "what the promote added is gone");
  await assert.rejects(branch.undoPromote(out.undo.replace(/.$/, (c) => (c === "0" ? "1" : "0")), { as: standingOf(filesOf(live, "/workspace")) }), (e) => e.code === "store.missing");
  const { TOOLS } = await import("../agent-tools.mjs");
  assert.ok(!Object.keys(TOOLS).some((name) => /undo|promote/.test(name)), "no tool of Q's undoes or promotes: the person does");
});

test("a Keep that accepts file by file is undone to the snapshot taken before it", async () => {
  const live = createVfs();
  live.fs.mkdir("/workspace/app/src", { recursive: true });
  live.fs.writeFile("/workspace/prism.toml", '[application]\nname = "habits"\n');
  live.fs.writeFile("/workspace/app/src/App.lex.tex", "before\n");
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "keep" });
  const before = await branch.snapshot();
  // As the review's Keep does: each accepted file lands in the live tree.
  live.fs.writeFile("/workspace/app/src/App.lex.tex", "kept\n");
  live.fs.writeFile("/workspace/app/src/Added.lex.tex", "added\n");
  const undone = await branch.undoPromote(before, { as: standingOf(filesOf(live, "/workspace")) });
  assert.equal(undone.answer, "apply");
  assert.equal(dec.decode(live.fs.readFile("/workspace/app/src/App.lex.tex")), "before\n");
  assert.equal(live.fs.exists("/workspace/app/src/Added.lex.tex"), false);
});
