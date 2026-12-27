// The hosts gate (tools/hub/hosts.py) on JavaScript a LexLean model prints: it counts as generated only when the gate
// itself has the model proved and printed, now, and the theorem says that the printed rule is the model's. Every case is a
// small real project, judged by the real prism-code at PRISM_CODE_DIR (hub-hosts.yml gives it; without it nothing here
// runs, and each case says so), and takes away one thing alone.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { kappa } from "../hash.mjs";

const gate = fileURLToPath(new URL("../../../tools/hub/hosts.py", import.meta.url));
const tool = process.env.PRISM_CODE_DIR && join(process.env.PRISM_CODE_DIR, "bin", "prism-code.mjs");
const python = process.platform === "win32" ? "python" : "python3";
const env = { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf8", PRISM_TELEMETRY: "0" };
const run = (cmd, args, cwd) => promisify(execFile)(cmd, args, { cwd, env, maxBuffer: 1 << 26 });
const SELF = "tools/hub/hosts.py", LEDGER = "model/network/hub/model/hosts.toml", FILE = "web/rule.mjs", HUB = "tools/hub/x.mjs";
// The gate's own row, as the real ledger has it: hub-hosts holds that row to the gate's bytes.
const mine = readFileSync(new URL("../../../" + LEDGER, import.meta.url), "utf8").match(/file = "tools\/hub\/hosts\.py"\nbranches = (\d+)\nlines = (\d+)/);

const module = (name, imports, body) => `\\begin{lexlean}{${name}}
\\useglossary{lexlean.std.bool@1.2.0}
\\useglossary{lexlean.std.nat@1.2.0}
\\useglossary{prism.arch@1.0.0}
${imports.map((m) => `\\importmodule{${m}}\n`).join("")}\\title{Text application model}
\\begin{semanticmodule}
${body}\\end{semanticmodule}
\\end{lexlean}
`;
const define = (name, parameters, result, body, more = "") => `definition{\n  name: ${name},\n  parameters: [${parameters}],\n  result: ${result},\n  body: ${body}${result === "Bytes" ? ",\n  axioms: [Quot.sound, propext]" : ""}${more}\n}\n\n`;
const text = (s) => `(prim utf8_encode ${JSON.stringify(s)} : Bytes)`;
const join2 = (...parts) => parts.reduceRight((rest, part) => `(prim append ${part} ${rest} : Bytes)`);
const judge = (name = "judge") => define(name, "a : Nat, b : Nat", "Nat", "(if (a =? 1) then 2 else 3)");
const claim = (statement, { name = "same", parameters = "a : Nat, b : Nat" } = {}) => `theorem{\n  name: ${name},\n  parameters: [${parameters}],\n  statement: ${statement},\n  proof: reflexivity{},\n  axioms: [Quot.sound, propext]\n}\n\n`;
const SAME = "((Text::read (Text::rule) a b) = (Rule::judge a b))";

const good = {
  rule: judge(),
  data: "(ctor Data.when 1 (ctor Data.answer 2) (ctor Data.answer 3))",
  print: join2("(show (rule))", text("\n")),
  printer: (body) => body,
  read: "(match data | Data.answer n => n | Data.when n yes no => (if (a =? n) then (read yes a b) else (read no a b)))",
  textImports: [],
  textMore: "",
  file: (print) => join2(text("export function rule(a, b) {\n  return "), print, text("}\n")),
  proofs: claim(SAME),
  app: "(Text::file)",
  listed: true, // the project lists the module of the proofs beside its app's
  proofsAt: "m/app/src/Proofs.lex.tex",
  branches: 0,
  row: (r) => r,
  js: (js) => js,
};

const project = async (t, change) => {
  const c = { ...good, ...change };
  const at = mkdtempSync(join(tmpdir(), "hosts-printed-"));
  t.after(() => rmSync(at, { recursive: true, force: true, maxRetries: 5 }));
  const put = (path, body) => { mkdirSync(dirname(join(at, path)), { recursive: true }); writeFileSync(join(at, path), body); };
  // The model of prism-code's own template, without the template's rules for an app that ships.
  await run(process.execPath, [tool, "init", "made", "--no-skill", "--name", "m"], at);
  mkdirSync(join(at, "m"));
  for (const kept of ["app", "prism.toml"]) cpSync(join(at, "made", kept), join(at, "m", kept), { recursive: true });
  const src = (name) => `m/app/src/${name}.lex.tex`;
  const digit = "(if (n =? 1) then 0x31 else (if (n =? 2) then 0x32 else (if (n =? 3) then 0x33 else 0x34)))";
  const show = c.printer(`(match data | Data.answer n => (digit n) | Data.when n yes no => ${join2(text("(a === "), "(digit n)", text(" ? "), "(show yes)", text(" : "), "(show no)", text(")"))})`);
  put(src("Rule"), module("Rule", [], c.rule));
  put(src("Text"), module("Text", c.textImports, `inductive{
  name: Data,
  type_parameters: [],
  parameters: [],
  constructors: [{name: answer, fields: [Nat]}, {name: when, fields: [Nat, Data, Data]}]
}

${define("read", "data : Data, a : Nat, b : Nat", "Nat", c.read, ",\n  recursive_argument: data")}${define("rule", "", "Data", c.data)}${define("digit", "n : Nat", "Bytes", digit)}${define("show", "data : Data", "Bytes", show, ",\n  recursive_argument: data")}${c.textMore}${define("file", "", "Bytes", c.file(c.print))}`));
  put(c.proofsAt, module("Proofs", ["Rule", "Text"], c.proofs));
  const app = readFileSync(join(at, src("App")), "utf8");
  const dispatch = app.replace("\\importmodule{", "\\importmodule{Text}\n\\importmodule{").replace(/body: request\n/, `body: (if (prim equal request ${text("file rule.mjs")} : Bool) then ${c.app} else request),\n  axioms: [Quot.sound, propext]\n`).replace(/theorem\{[\s\S]*?\n\}\n/, "");
  assert.notEqual(dispatch, app);
  put(src("App"), dispatch);
  const toml = readFileSync(join(at, "m/app/lexlean.toml"), "utf8");
  if (c.listed) put("m/app/lexlean.toml", toml.replace('entrypoints = ["src/App.lex.tex"]', 'entrypoints = ["src/App.lex.tex", "src/Proofs.lex.tex"]'));
  const says = async (...args) => JSON.parse((await run(process.execPath, [tool, ...args, "--json"], join(at, "m")).catch((e) => e)).stdout);
  await says("lock");
  const printed = (await says("eval", "file rule.mjs")).summary?.answers?.[0]?.response;
  if (!c.unread) assert.ok(printed, "the case's own model answers");
  const js = c.js(printed ?? "");
  put(FILE, js);
  const row = c.row(`[[host]]\nfile = "${FILE}"\ngenerated = true\nfrom = "m/app/src/Text.lex.tex"\ntheorem = "Proofs.same"\nprints = "file rule.mjs"\nbranches = ${c.branches}\nkappa = "${kappa(new TextEncoder().encode(js))}"\n`);
  mkdirSync(join(at, "tools/hub"), { recursive: true });
  copyFileSync(gate, join(at, SELF));
  const ledger = (hub) => put(LEDGER, `[[capability]]\nid = "c"\n\n[[host]]\nfile = "${SELF}"\nbranches = ${mine[1]}\nlines = ${mine[2]}\nneeds = ["c"]\n\n${hub ? `[[host]]\nfile = "${HUB}"\nbranches = ${hub}\nlines = ${hub}\nneeds = ["c"]\n\n` : ""}${row}`);
  ledger(0);
  const git = (...a) => run("git", ["-c", "core.autocrlf=false", "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...a], at);
  await git("init", "-q");
  await git("add", "tools", "web", "m", "model");
  const judged = async (...args) => {
    const { code = 0, stdout, stderr } = await run(python, ["-I", join(at, SELF), ...args], at).catch((e) => e);
    assert.equal(stderr, "");
    return { ok: code === 0, out: stdout };
  };
  return { put, git, ledger, judged, printed };
};

const by = (says) => new RegExp(`^UNPRINTED ${FILE}: .*${says}`, "m");
const typed = (s, parts = [text(s)]) => ({ file: (print) => good.file(join2(print, ...parts)) });
// Without a proof: each is refused for what the model says, before prism-code is asked to prove it.
const refused = {
  "with no theorem named": [{ row: (r) => r.replace(/theorem.*\n/, "") }, by("names its module")],
  "whose theorem is not stated": [{ proofs: claim(SAME, { name: "other" }) }, by("builds no one theorem")],
  "whose theorem's module the project does not build": [{ listed: false, proofsAt: "m/app/kept/Proofs.lex.tex" }, by("builds no one theorem")],
  "whose theorem is a definition of that name": [{ proofs: judge("same") }, by("builds no one theorem")],
  "whose theorem is stated twice, a good copy first": [{ proofs: claim(SAME) + claim("(a = a)"), unread: true }, by("LexLean does not accept the model|builds no one theorem")],
  "whose theorem is true of anything": [{ proofs: claim("(a = a)") }, by("does not say that Text's rule equals")],
  "whose theorem takes an input of a type with no values": [{ proofs: `inductive{\n  name: Never,\n  type_parameters: [],\n  parameters: [],\n  constructors: []\n}\n\n${claim(SAME, { parameters: "a : Nat, b : Nat, n : Never" })}`, unread: true }, by("LexLean does not accept the model|an input that is not a Nat or a Bool")],
  "whose theorem takes an input that is not a number or a yes or no": [{ proofs: claim(SAME, { parameters: "a : Nat, b : Nat, d : Text::Data" }) }, by("an input that is not a Nat or a Bool")],
  "whose theorem takes an input it does not judge by": [{ proofs: claim(SAME, { parameters: "a : Nat, b : Nat, c : Nat" }) }, by("for every input")],
  "whose theorem covers one input only": [{ proofs: claim("((Text::read (Text::rule) a 1) = (Rule::judge a 1))", { parameters: "a : Nat" }) }, by("for every input")],
  "whose theorem swaps two inputs": [{ proofs: claim("((Text::read (Text::rule) a b) = (Rule::judge b a))") }, by("for every input")],
  "whose theorem compares the printed rule with its own module": [{ textMore: judge("copy"), proofs: claim("((Text::read (Text::rule) a b) = (Text::copy a b))") }, by("does not say that Text's rule equals")],
  "whose printed module leans on the rule it is compared with": [{ textImports: ["Rule"] }, by("could compare that rule with itself")],
  "that prints another rule than the theorem's": [{ textMore: define("other", "", "Data", "(ctor Data.answer 4)"), print: join2("(show (other))", text("\n")) }, by("does not print rule")],
};
// These reach the proof, so prism-code proves the project first.
const proved = {
  "with every condition met is accepted": [{}, null],
  "whose theorem is false is refused": [{ data: good.data.replace("answer 3", "answer 4") }, by("prism-code check, run here, does not prove m")],
  "whose false theorem is in a module the project does not list is refused": [{ listed: false, data: good.data.replace("answer 3", "answer 4") }, by("prism-code check, run here, does not prove m")],
  "edited by hand, its new hash written in the ledger, is refused": [{ js: (js) => js.replace("a === 1", "a === 2") }, by("its bytes are not what m prints")],
  "that names the rule and drops it is refused": [{ textMore: define("drop", "data : Data, given : Bytes", "Bytes", "given"), print: `(drop (rule) ${text("(a > 1 ? 2 : 3);\n")})`, printer: (b) => b, app: join2("(Text::file)", text("")) }, by("still hand-written")],
  "the app answers from elsewhere is refused": [{ app: text("export const rule = 1;\n") }, by("does not hold the text of rule")],
  "that carries typed code beside the rule is refused at the count of none": [typed("if (a) b();\n"), by("ledger 0 branches, but 1 decisions")],
  "that carries code spelled byte by byte is refused the same way": [typed("", ["0x69", "0x66", "0x28", "0x61", "0x29", "0x3b", "0x0a"]), by("ledger 0 branches, but 1 decisions")],
  "whose printer adds code of its own is refused the same way": [{ textMore: define("dress", "data : Data", "Bytes", join2(text("(b && "), "(show data)", text(")"))), print: join2("(dress (rule))", text("\n")) }, by("ledger 0 branches, but 1 decisions")],
  "that carries code the ledger counts is accepted": [{ ...typed("if (a) b();\n"), branches: 1 }, null],
};
describe("JavaScript a model prints", { concurrency: 4, skip: tool ? false : "PRISM_CODE_DIR names no prism-code" }, () => {
  for (const [name, [change, says]] of [...Object.entries(refused).map(([n, c]) => [`${n} is refused`, c]), ...Object.entries(proved)]) test(name, async (t) => {
    const { judged } = await project(t, change);
    const { ok, out } = await judged();
    assert.equal(ok, says === null, out);
    if (says) assert.match(out, says);
  });
  // A printed file outside the hub's folders is in the repository's count. Were its own count also in the hub's total at
  // the base alone, a hub file could gain as many unseen.
  test("leaves no room for a hub file to grow", async (t) => {
    const { put, git, ledger, judged } = await project(t, { ...typed("if (a) b();\n"), branches: 1 });
    const hub = (n) => { put(HUB, "if (a) b();\n".repeat(n)); ledger(n); };
    hub(1);
    await git("add", "tools", "model");
    await git("commit", "-qm", "base");
    hub(2);
    const { ok, out } = await judged("--base", "HEAD");
    assert.equal(ok, false, out);
    assert.match(out, /^ROSE {5}host branches 1 at HEAD, 2 now/m);
  });
});
