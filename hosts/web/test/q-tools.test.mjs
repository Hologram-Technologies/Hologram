// Q's tools, held to what spec 8a.2 asks before any door to Q is public (docs/AGENTS-MCP.md 8i): a model folder is
// checked and built with its project's contract; every call is held to its tool's schema; prism_eval passes each
// request as it is; a verb that fails is the call's error. Each test names the defect that would make it fail. The
// whole contract, run by the pinned toolchain, is held in agents-gate.test.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { memoryBacking, openStore, labelOf } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { outcomeOf, wireText } from "../agent-surface.mjs";
import { qNext } from "../agent-q.mjs";
import { createShell, openHolospace, memoryBacking as holospaceBacking } from "../holospace.mjs";
import { kernels } from "./helpers.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder();
const caller = { granted: true, live: true, signed: true, bound: true, scope: "all", allowed: "write", consent: new Set() };

/** A branch over a workspace as prism-code init writes a template: prism.toml and the register at probe/, the model in probe/app/. */
async function world(exec) {
  const live = createVfs();
  const put = (path, text) => { const at = `/workspace/${path}`; live.fs.mkdir(at.slice(0, at.lastIndexOf("/")), { recursive: true }); live.fs.writeFile(at, text); };
  put("probe/prism.toml", "[app]\nname = \"probe\"\n");
  put("probe/model/ids.toml", "suite = \"app\"\n");
  put("probe/features/suites/app.feature", "Feature: app\n");
  put("probe/app/lexlean.toml", "[package]\nname = \"App\"\n");
  put("probe/app/src/App.lex.tex", "theorem{\n  name: answers_with_the_request,\n  statement: true,\n  proof: trivial\n}\n");
  put("loose/src/X.lex.tex", "% in no Prism project\n");
  const store = openStore(memoryBacking(new Map()), kernels);
  const branch = await openBranch({ kernels, store, live, session: "q" });
  return agentTools({ kernels, branch, store, exec });
}
const one = async (tools, name, input) => (await tools.call([{ id: name, name, input }], caller))[0];

test("check and build of a template's model folder run at its project, where the register is (spec 8a.2, 10.8)", async () => {
  const ran = [];
  const tools = await world(async (line) => { ran.push(line); return { status: 0, out: "{}", err: "" }; });
  for (const [name, dir] of [["prism.check", "probe/app"], ["prism.build", "probe/app/src"], ["prism.check", "probe"], ["prism.check", "loose"], ["prism.verify", "probe/app"]]) await one(tools, name, { dir });
  // Defect: <project>/app passed to prism-code as it is, where no model/ids.toml is, so R1 to R6 never run.
  assert.deepEqual(ran, ["'check' 'probe' '--json'", "'build' 'probe' '--json'", "'check' 'probe' '--json'", "'check' 'loose' '--json'", "'verify' 'probe/app' '--json'"]);
});

test("every call is held to its tool's schema: a name it does not take is refused by name, with why, and nothing runs", async () => {
  const ran = [];
  const tools = await world(async (line) => { ran.push(line); return { status: 0, out: "", err: "" }; });
  // Defect: list_files {"path"} answered with every file of the workspace, the argument dropped without a word.
  const byPath = await one(tools, "list_files", { path: "probe" });
  assert.equal(byPath.result.error, "tool.arguments");
  assert.equal(byPath.result.message, "list_files takes {dir?: string}: it does not take path, use only {dir}.");
  assert.ok((await one(tools, "list_files", { dir: "probe" })).result.every((p) => p.startsWith("probe/")));
  // Defect: prism_register answered ok and wrote a row with no failure or negative line, and the agent was never told.
  const rows = await one(tools, "prism.register", { dir: "probe", id: "APP-02", statement: "The app refuses nothing", theorems: ["App.answers_with_the_request"], failure: "refused: x", negative: "APP-02" });
  assert.equal(rows.result.error, "tool.arguments");
  assert.match(rows.result.message, /it does not take failure \(a public failure \(R5\) is the person's to register, not an agent's\), negative \(/);
  assert.equal((await one(tools, "read_file", { path: "probe/model/ids.toml" })).result, "suite = \"app\"\n", "nothing was registered");
  // Defect: prism_eval {"request"} (singular) answered nothing, as if no request were asked.
  assert.equal((await one(tools, "prism.eval", { dir: "probe/app", request: "x" })).result.error, "tool.arguments");
  assert.match((await one(tools, "restore", { n: "0" })).result.message, /n is a integer/);
  assert.match((await one(tools, "read_file", {})).result.message, /it needs path/);
  assert.deepEqual(ran, []);
});

test("prism_eval passes each request as it is, a step request's newline and 600 bytes included; a verb that fails is the call's error", async () => {
  const ran = [];
  const tools = await world(async (line) => { ran.push(line); return { status: 1, out: JSON.stringify({ schema: "prism/report/1", ok: false, diagnostics: [] }), err: "" }; });
  const long = "x".repeat(600);
  const out = await one(tools, "prism.eval", { dir: "probe/app", requests: ["s0\nclick", long] });
  // Defect: the requests quoted into one shell line, which the line word reads with its 512-byte limit and its rules.
  assert.deepEqual(ran, [[["cd", "probe/app"], ["eval", "s0\nclick", long, "--json"]], "cd /"]);
  assert.equal(out.result.status, 1);
  // Defect: a failed verb was a quiet result with a status, which an MCP client logs as a success.
  assert.equal(out.result.error, "verb.failed");
  assert.equal(out.result.report.ok, false, "the whole report is kept");
  assert.equal(outcomeOf(out).failed, true, "MCP's isError");
  assert.equal(outcomeOf({ answer: "ok", result: { status: 0, report: { ok: true } } }).failed, false);
});

test("the shell runs a verb given as its words: no line is read, the command word decides it, and eval's requests are not paths", async () => {
  const root = new URL("../", import.meta.url);
  const probe = new Uint8Array(await readFile(new URL("../fixtures/wasi/probe.wasm", import.meta.url)));
  const h = await openHolospace({ base: root, fetchBytes: async (url) => new Uint8Array(await readFile(fileURLToPath(url))), backing: holospaceBacking() });
  const space = await h.app({ address: labelOf(probe) });
  const toolchain = enc.encode("the toolchain");
  const spawned = [], cwds = [];
  const stream = (text) => new ReadableStream({ start(c) { if (text) c.enqueue(enc.encode(text)); c.close(); } });
  const shell = createShell({
    workspace: space.workspace, decide: kernels.command.decide, read: kernels.commandLine.decide, labelOf, spawn: () => assert.fail("no program of the table runs"),
    prism: { lookup: () => labelOf(toolchain), bytes: async () => toolchain, spawn: (name, args, { cwd }) => { spawned.push([name, ...args]); cwds.push(cwd); return { exit: Promise.resolve({ code: 0 }), output: stream("answered\n"), errors: stream("") }; } },
  });
  const run = async (line) => { const out = [], err = []; const r = await shell.run(line, { out: (b) => out.push(dec.decode(b)), err: (b) => err.push(dec.decode(b)) }); return { ...r, out: out.join(""), err: err.join("") }; };
  const long = "x".repeat(600);
  const words = await run([["eval", "--project", "app", "s0\nclick", long, "--json"]]);
  // Defect: "s0\nclick" taken for a path, refused as outside the workspace (the wrong cause), and 600 bytes refused as a line.
  assert.equal(words.status, 0, words.err);
  assert.equal(words.answers[0].line, "table yes inside");
  assert.equal(words.out, "answered\n");
  assert.deepEqual(spawned, [["eval", "--project", "app", "s0\nclick", long, "--json"]]);
  // eval's --project is still a path the command word is told of: one outside the workspace refuses the call.
  const outside = await run([["eval", "--project", "../elsewhere", "hello"]]);
  assert.equal(outside.status, 126);
  assert.equal(outside.answers[0].line, "table yes outside");
  // A line is still read by the line word, with its limit: only words given as words skip it.
  assert.equal((await run(`eval --project app '${long}'`)).status, 2);
  assert.equal(spawned.length, 1);
  // Word lists run in turn, each only if the one before succeeded, as `&&`: eval in its project folder, as the tool runs it
  // (prism-code eval finds the model from the folder's prism.toml; --project names a LexLean project, not a Prism one).
  assert.equal((await run([["mkdir", "app"]])).status, 0);
  const inProject = await run([["cd", "app"], ["eval", "s0\nclick", "--json"]]);
  assert.equal(inProject.status, 0, inProject.err);
  assert.deepEqual([spawned.at(-1), cwds.at(-1)], [["eval", "s0\nclick", "--json"], "app"]);
  await run([["cd", "/"]]);
  const nowhere = await run([["cd", "nowhere"], ["eval", "x"]]);
  assert.notEqual(nowhere.status, 0);
  assert.equal(spawned.length, 2, "a failed cd runs nothing after it");
});

test("what Q says after a refusal is what to do about it, with tools named as the agent calls them", async () => {
  const refusal = (error, message) => ({ answer: "ok", result: { error, message } });
  // Defect: a write to ../outside.lex.tex was refused, and Q's next step was lexlean_check {"project":".."}.
  const outside = qNext("write_file", { path: "../outside.lex.tex" }, refusal("agent.path", "not a path inside the workspace"));
  assert.match(outside, /inside your workspace/);
  assert.doesNotMatch(outside, /lexlean_check/);
  // Defect: a call that failed was followed by the next step of one that worked.
  assert.equal(qNext("write_file", { path: "app1/app/src/App.lex.tex" }, refusal("agent.conflict", "read it again")), null);
  assert.match(qNext("write_file", { path: "app1/app/src/App.lex.tex" }, { answer: "ok", result: { path: "x" } }), /lexlean_check \{"project":"app1"\}\.$/);
  // Defect: the refusal of a register named prism.register, which no agent can call; and a prism.toml was called prism_toml.
  const tools = await world(async () => ({ status: 0, out: "", err: "" }));
  const register = await one(tools, "write_file", { path: "probe/model/ids.toml", content: "x" });
  assert.match(register.result.message, /call prism_register$/);
  assert.match(qNext("write_file", { path: "probe/model/ids.toml" }, register), /prism_register/);
  assert.equal(wireText("prism.check in a folder with a prism.toml, prism.lock"), "prism_check in a folder with a prism.toml, prism_lock");
});
