// A capability registered from the model (agent-register.mjs; HK-71; AGENTS.md R3). An agent writes only LexLean
// modules, so the registers are not its to write: it says which theorems of the model prove which claim, and the
// toolchain writes the row and its scenario in the template's form. Held here: the rows written; each thing refused
// by name; and, with prism-code's own init and check, that a workspace with nothing in it is taken from empty to a
// second proved capability by an agent that writes nothing but a LexLean module.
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
import { modelFolder, registered } from "../agent-register.mjs";
import { kernels } from "./helpers.mjs";

const skip = process.env.PRISM_PARITY === "0" ? "PRISM_PARITY=0" : false;
const enc = new TextEncoder();
const root = new URL("../", import.meta.url);

const IDS = `# model/ids.toml\n\nspec = "template/2"\n\n[[id]]\nid = "APP-01"\nlevel = "build"\nsuite = "app"\nstatement = "The app answers every request with the request itself"\ntheorems = ["App.answers_with_the_request"]\n`;
const FEATURE = `Feature: app\n\n  The app in app/.\n\n  @APP-01 @build\n  Scenario: The app answers every request with the request itself\n    Given the model in app/src/App.lex.tex\n    When prism-code check has Lean's kernel prove App.answers_with_the_request\n    Then the answer to every request is that request, byte for byte\n`;
const MODEL = `\\begin{lexlean}{App}\ntheorem{\n  name: answers_with_the_request,\n  statement: true\n}\n\ntheorem{\n  name: echo_is_the_request,\n  statement: true\n}\n\\end{lexlean}\n`;
const project = (more = {}) => new Map(Object.entries({ "app/prism.toml": "[app]\nname = \"app\"\n", "app/app/lexlean.toml": "spec = \"lexlean/project/1\"\n", "app/app/src/App.lex.tex": MODEL, "app/app/src/Rules/Legal.lex.tex": "theorem{\n  name: holds,\n  statement: true\n}\n", "app/model/ids.toml": IDS, "app/features/suites/app.feature": FEATURE, ...more }));
const claim = { dir: "app", id: "APP-02", statement: "The echo answers with the request", theorems: ["App.echo_is_the_request"] };

test("a claim is written as the template writes one: a build row and its scenario, after what is there", () => {
  const made = registered(project(), claim);
  assert.deepEqual([made.id, made.suite, made.replaced, made.writes.map(([path]) => path)], ["APP-02", "app", false, ["app/model/ids.toml", "app/features/suites/app.feature"]]);
  const [[, ids], [, feature]] = made.writes;
  assert.equal(ids, `${IDS}\n[[id]]\nid = "APP-02"\nlevel = "build"\nsuite = "app"\nstatement = "The echo answers with the request"\ntheorems = ["App.echo_is_the_request"]\n`);
  assert.equal(feature, `${FEATURE}\n  @APP-02 @build\n  Scenario: The echo answers with the request\n    Given the model in app/src/App.lex.tex\n    When prism-code check has Lean's kernel prove App.echo_is_the_request\n    Then the echo answers with the request\n`);
  // The same claim, asked again, is the same bytes: nothing of who asked or when is in them.
  assert.deepEqual(registered(project(), claim).writes, made.writes);
});

test("an ID already registered is written again in place, and theorems of two modules name both", () => {
  const once = new Map([...project(), ...registered(project(), claim).writes]);
  const again = registered(once, { ...claim, statement: "The echo and the rule hold", theorems: ["App.echo_is_the_request", "Rules.Legal.holds"], then: "both are proved" });
  assert.equal(again.replaced, true);
  const [[, ids], [, feature]] = again.writes;
  assert.equal(ids.match(/^\[\[id\]\]$/gm).length, 2, "two rows, not three");
  assert.ok(ids.startsWith(IDS), "the first row is untouched");
  assert.match(ids, /statement = "The echo and the rule hold"\ntheorems = \["App.echo_is_the_request", "Rules.Legal.holds"\]\n$/);
  assert.equal(feature.match(/@APP-02 @build/g).length, 1);
  assert.ok(feature.startsWith(FEATURE));
  assert.match(feature, /    Given the model in app\/src\/App\.lex\.tex\n    And the model in app\/src\/Rules\/Legal\.lex\.tex\n    When prism-code check has Lean's kernel prove App\.echo_is_the_request, Rules\.Legal\.holds\n    Then both are proved\n$/);
  // The first row written again too, in place, with the second left as it was.
  const first = registered(once, { ...claim, id: "APP-01", statement: "The app echoes", theorems: ["App.answers_with_the_request"] });
  assert.match(first.writes[0][1], /id = "APP-01"\nlevel = "build"\nsuite = "app"\nstatement = "The app echoes"[\s\S]*id = "APP-02"[\s\S]*statement = "The echo answers with the request"/);
  assert.match(first.writes[1][1], /@APP-01 @build\n  Scenario: The app echoes\n[\s\S]*\n\n  @APP-02 @build\n  Scenario: The echo answers with the request\n/);
});

test("each thing that cannot be registered is refused by name, and nothing is written", () => {
  const no = (given, code, files = project()) => assert.throws(() => registered(files, { ...claim, ...given }), (error) => error.code === code, `${JSON.stringify(given)} is ${code}`);
  no({ id: "app-02" }, "register.id");
  no({ id: "APP02" }, "register.id");
  no({ id: "APP-02\"\nlevel = \"open" }, "register.id");
  // Planted defects: text that would end the TOML string or the scenario's line and write a row of its own.
  no({ statement: "x\"\ntheorems = []\n[[id]]\nid = \"APP-09" }, "register.statement");
  no({ statement: "two\nlines" }, "register.statement");
  no({ statement: "a back\\slash" }, "register.statement");
  no({ statement: " padded " }, "register.statement");
  no({ statement: "" }, "register.statement");
  no({ then: "ends\n  @APP-09 @build" }, "register.statement");
  no({ theorems: [] }, "register.theorems");
  no({ theorems: ["App.echo_is_the_request", "App.echo_is_the_request"] }, "register.theorems");
  no({ theorems: ["echo_is_the_request"] }, "register.theorems");
  no({ theorems: ["App.not_stated_anywhere"] }, "register.theorems");
  no({ theorems: ["Missing.holds"] }, "register.theorems");
  no({ theorems: ["App.echo_is_the_request\"]\nlevel = \"open"] }, "register.theorems");
  no({ dir: "elsewhere" }, "register.project");
  no({}, "register.project", new Map([...project()].filter(([path]) => path !== "app/model/ids.toml")));
  no({}, "register.project", new Map([...project()].filter(([path]) => path !== "app/features/suites/app.feature")));
  // A row at another level, or one that registers a public failure, is the person's to change.
  no({ id: "APP-01" }, "register.id", project({ "app/model/ids.toml": IDS.replace('level = "build"', 'level = "open"') }));
  no({ id: "APP-01" }, "register.id", project({ "app/model/ids.toml": `${IDS}failure = "refused"\nnegative = "APP-01"\n` }));
});

test("where a project's model is", () => {
  assert.equal(modelFolder(project(), "app"), "app/app");
  assert.equal(modelFolder(project({ "app/prism.toml": "[model]\nsource = \"app\"\n" }), "app"), "app/app");
  assert.equal(modelFolder(new Map([["prism.toml", ""], ["lexlean.toml", ""]]), ""), "");
  assert.throws(() => modelFolder(new Map([["a/x.txt", ""]]), "a"), { code: "register.project" });
});

test("from an empty workspace to a second proved capability, an agent writing nothing but a LexLean module", { skip, timeout: 900_000 }, async () => {
  const disk = await mkdtemp(join(tmpdir(), "agent-register-"));
  try {
    const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
    const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: memoryBacking(), locks: null });
    const made = await h.project({ files: { "prism.project": enc.encode(`id = "${"b3".repeat(32)}"\n`) } });
    const shell = made.shell({ toolchain: h.toolchain({ fetchBytes: mirrored, kernelFetch, host: await inProcessHost({ dir: join(disk, ".jobs") }) }) });
    const live = createVfs();
    live.fs.mkdir("/workspace", { recursive: true });
    live.fs.writeFile("/workspace/prism.project", `id = "${"b3".repeat(32)}"\n`);
    const branch = await openBranch({ kernels, store: h.store, live, session: "register-1" });
    const tools = agentTools({ kernels, branch, store: h.store, exec: prismExec({ project: made, shell, branch }) });
    const caller = { granted: true, live: true, signed: true, bound: true, scope: "all", allowed: "write", consent: new Set() };
    const call = async (name, input) => (await tools.call([{ id: name, name, input }], caller))[0];

    // Nothing here yet: an agent's write is refused, a LexLean module's too. What it can do is init, the toolchain's.
    const early = await call("write_file", { path: "app/app/src/App.lex.tex", content: "x\n" });
    assert.equal(early.result.error, "agent.source");
    const init = await call("prism.init", { dir: "app", name: "echo" });
    assert.equal(init.result.status, 0, init.result.output);

    // The model: one more rule and the theorem that holds it. The one file the agent writes.
    const path = "app/app/src/App.lex.tex";
    const text = (await call("read_file", { path })).result;
    const at = text.indexOf("definition{\n  name: application,");
    assert.ok(at > 0, "the starter's model, as init writes it");
    const rule = "definition{\n  name: echo,\n  parameters: [request : Bytes],\n  result: Bytes,\n  body: request\n}\n\ntheorem{\n  name: echo_is_the_request,\n  parameters: [request : Bytes],\n  statement: ((echo request) = request),\n  proof: simplify{\n    definitions: [echo]\n  },\n  axioms: []\n}\n\n";
    assert.deepEqual((await call("write_file", { path, content: text.slice(0, at) + rule + text.slice(at) })).result, { written: path });

    // The registers are not the agent's to write, and the tool that registers the claim writes them as the toolchain's.
    const idsBefore = (await call("read_file", { path: "app/model/ids.toml" })).result;
    const byHand = await call("write_file", { path: "app/model/ids.toml", content: `${idsBefore}\n[[id]]\nid = "APP-02"\n` });
    assert.equal(byHand.result.error, "agent.source");
    assert.equal((await call("read_file", { path: "app/model/ids.toml" })).result, idsBefore, "nothing of the refused write is on the branch");
    // Planted defect: a theorem the model does not state is refused before anything is written.
    const unstated = await call("prism.register", { dir: "app", id: "APP-02", statement: "The echo answers with the request", theorems: ["App.echo_is_something_else"] });
    assert.equal(unstated.result.error, "register.theorems");
    assert.equal((await call("read_file", { path: "app/model/ids.toml" })).result, idsBefore);
    const registeredNow = await call("prism.register", { dir: "app", id: "APP-02", statement: "The echo answers with the request", theorems: ["App.echo_is_the_request"] });
    assert.deepEqual(registeredNow.result, { registered: "APP-02", suite: "app", replaced: false, written: ["app/model/ids.toml", "app/features/suites/app.feature"] });

    // The register changed, so CONFORMANCE.md is no longer its generation, and check says so by name (R1) until build,
    // the toolchain's, writes it again.
    const stale = await call("prism.check", { dir: "app" });
    assert.deepEqual(stale.result.report?.diagnostics?.map((d) => d.code), ["contract.conformance"], JSON.stringify(stale.result).slice(0, 3000));
    const built = await call("prism.build", { dir: "app" });
    assert.equal(built.result.status, 0, JSON.stringify(built.result).slice(0, 3000));
    // prism-code's own check takes the registers as written: two IDs, two scenarios, both theorems proved, no violation.
    const checked = await call("prism.check", { dir: "app" });
    assert.equal(checked.result.status, 0, JSON.stringify(checked.result).slice(0, 3000));
    const summary = checked.result.report.summary;
    assert.deepEqual([summary.idsRegistered, summary.scenarios, summary.theoremsVerified, summary.theoremsDeclared, summary.contractViolations], [2, 2, 2, 2, 0]);

    // Planted defect: the theorem made false. The row stands, and check refuses it: registering proves nothing.
    const now = (await call("read_file", { path })).result;
    await call("write_file", { path, content: now.replace("statement: ((echo request) = request)", "statement: ((echo request) = 0x00)") });
    const refused = await call("prism.check", { dir: "app" });
    assert.notEqual(refused.result.status, 0);
    assert.equal(refused.result.report.ok, false);
    // The live tree was never written.
    assert.equal(live.fs.exists("/workspace/app"), false);
  } finally { await rm(disk, { recursive: true, force: true }); }
});
