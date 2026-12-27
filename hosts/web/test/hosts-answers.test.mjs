// The hosts gate (tools/hub/hosts.py) on a rule shipped as its complete list of answers: it stands only when the gate itself
// has read the model's theorems, run its rule on every request and had the model proved, now. Every case is a small real
// project, judged by the real prism-code at PRISM_CODE_DIR (hub-hosts.yml gives it; without it nothing here runs, and each
// case says so), and takes away one thing alone. The cases named "Lean:" reach a proof; the others are refused before one.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { kappa } from "../hash.mjs";

const gate = fileURLToPath(new URL("../../../tools/hub/hosts.py", import.meta.url));
const tool = process.env.PRISM_CODE_DIR && join(process.env.PRISM_CODE_DIR, "bin", "prism-code.mjs");
const python = process.platform === "win32" ? "python" : "python3";
const env = { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf8", PRISM_TELEMETRY: "0" };
const run = (cmd, args, cwd) => promisify(execFile)(cmd, args, { cwd, env, maxBuffer: 1 << 26 });
const SELF = "tools/hub/hosts.py", LEDGER = "model/network/hub/model/hosts.toml", FILE = "web/rule.answers";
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
const define = (name, parameters, result, body) => `definition{\n  name: ${name},\n  parameters: [${parameters}],\n  result: ${result},\n  body: ${body}${result === "Bytes" ? ",\n  axioms: []" : ""}\n}\n\n`;
const bytes = (s) => `0x${Buffer.from(s, "latin1").toString("hex")}`;
const join2 = (...parts) => parts.reduceRight((rest, part) => `(prim append ${part} ${rest} : Bytes)`);
const claim = (name, parameters, statement, proof, axioms = "") => `theorem{\n  name: ${name},\n  parameters: [${parameters}],\n  statement: ${statement},\n  proof: ${proof},\n  axioms: [${axioms}]\n}\n\n`;
const AB = "a : Nat, b : Nat", GOOD = "1 1\n3321";
const digit = (a, b) => `(digit (Rule::judge ${a} ${b}))`;

const good = {
  table: "(if (a =? 0) then 3 else (if (b =? 0) then 2 else 1))",
  rule: "(table (atMost 1 a) (atMost 1 b))",
  ruleMore: "",
  digits: [digit(0, 0), digit(0, 1), digit(1, 0), digit(1, 1)],
  text: (whole) => whole,
  states: GOOD,
  said: (stated) => `((object) = ${stated})`,
  file: GOOD,
  most: "(if (most <=? n) then most else n)",
  kept: "((Rule::judge a b) = (Rule::table (Rule::atMost 1 a) (Rule::atMost 1 b)))",
  proof: "reflexivity{}",
  answersMore: "",
  row: (r) => r,
  app: (source) => source,
  last: async () => {}, // what is done to the finished project, before the gate reads it
};

const project = async (t, change) => {
  const c = { ...good, ...change };
  const at = mkdtempSync(join(tmpdir(), "hosts-answers-"));
  t.after(() => rmSync(at, { recursive: true, force: true, maxRetries: 5 }));
  const put = (path, body) => { mkdirSync(dirname(join(at, path)), { recursive: true }); writeFileSync(join(at, path), body); };
  // The model of prism-code's own template, without the template's rules for an app that ships.
  await run(process.execPath, [tool, "init", "made", "--no-skill", "--name", "m"], at);
  mkdirSync(join(at, "model/m"), { recursive: true });
  for (const kept of ["app", "prism.toml"]) cpSync(join(at, "made", kept), join(at, "model/m", kept), { recursive: true });
  const src = (name) => `model/m/app/src/${name}.lex.tex`;
  put(src("Rule"), module("Rule", [], define("atMost", "most : Nat, n : Nat", "Nat", c.most) + define("table", AB, "Nat", c.table) + define("judge", AB, "Nat", c.rule) + c.ruleMore));
  put(src("Answers"), module("Answers", ["Rule"], define("digit", "n : Nat", "Bytes", "(if (n =? 0) then 0x30 else (if (n =? 1) then 0x31 else (if (n =? 2) then 0x32 else (if (n =? 3) then 0x33 else 0x39))))")
    + define("object", "", "Bytes", c.text(join2(bytes("1 1\n"), ...c.digits))) + claim("every_answer", "", c.said(bytes(c.states)), "reflexivity{}") + c.answersMore));
  put(src("Kept"), module("Kept", ["Rule"], claim("every_answer_is_kept", AB, c.kept, c.proof)));
  put(src("App"), c.app(readFileSync(join(at, src("App")), "utf8")));
  const toml = readFileSync(join(at, "model/m/app/lexlean.toml"), "utf8"), listed = toml.replace('entrypoints = ["src/App.lex.tex"]', 'entrypoints = ["src/Answers.lex.tex", "src/App.lex.tex", "src/Kept.lex.tex"]');
  assert.notEqual(listed, toml);
  put("model/m/app/lexlean.toml", listed);
  await run(process.execPath, [tool, "lock", "--json"], join(at, "model/m")).catch((e) => assert.fail(e.stdout));
  put(FILE, c.file);
  await c.last({ at, put, model: join(at, "model/m") });
  const row = c.row(`[[host]]\nfile = "${FILE}"\ngenerated = true\nfrom = "model/m/app/src/Answers.lex.tex"\ntheorem = "Answers.every_answer"\nkept = "Kept.every_answer_is_kept"\nrule = "Rule.judge"\nkappa = "${kappa(new TextEncoder().encode(c.file))}"\n`);
  mkdirSync(join(at, "tools/hub"), { recursive: true });
  copyFileSync(gate, join(at, SELF));
  put(LEDGER, `[[capability]]\nid = "c"\n\n[[host]]\nfile = "${SELF}"\nbranches = ${mine[1]}\nlines = ${mine[2]}\nneeds = ["c"]\n\n${row}`);
  const git = (...a) => run("git", ["-c", "core.autocrlf=false", ...a], at);
  await git("init", "-q");
  await git("add", "tools", "web", "model");
  const { code = 0, stdout, stderr } = await run(python, ["-I", join(at, SELF)], at).catch((e) => e);
  assert.equal(stderr, "");
  return { ok: code === 0, out: stdout };
};

const by = (says) => new RegExp(`^UNPROVED ${FILE.replace(".", "\\.")}: .*${says}`, "m");
const both = (s) => ({ file: s, states: s });
const swapRow = (a, b) => ({ row: (r) => { assert.ok(r.includes(a)); return r.replace(a, b); } });
const swap = (text, a, b) => { assert.equal(text.split(a).length, 2, a); return text.replace(a, () => b); };
// An app that answers from another function than App.dispatch, which says what the gate would read of a right list.
const elsewhere = (source) => swap(swap(source, "\\importmodule{", "\\importmodule{Rule}\n\\importmodule{"), "theorem{", `${define("other", "request : Bytes", "Bytes", `(if ((Rule::judge 0 0) =? 0) then ${bytes("1 1\n0123")} else ${bytes("1111")})`)}theorem{`).replace('entryRoot := "PrismM.App.dispatch"', 'entryRoot := "PrismM.App.other"');
const FALSE = claim("wrong", "", "((object) = 0x31)", "reflexivity{}");
// The record a passing build leaves beside a model, written here for a model that no build judged.
const kept = async ({ model }) => {
  const { buildKeys, keepModel } = await import(pathToFileURL(join(process.env.PRISM_CODE_DIR, "src/journey/build-cache.mjs")));
  assert.ok(keepModel(join(model, "app"), buildKeys(model, join(model, "app"), { salt: "sources=true" }).model, { snapshotBytes: Buffer.from("{}"), proof: {}, theorems: [] }));
};
// A second project above app/, all of it true, where prism-code looks first.
const above = async ({ model, put }) => {
  for (const f of ["language", "src", "view", "lake-manifest.json", "lakefile.toml", "lean-toolchain", "lexlean.lock", "lexlean.toml"]) cpSync(join(model, "app", f), join(model, f), { recursive: true });
  put("model/m/src/Answers.lex.tex", swap(readFileSync(join(model, "src/Answers.lex.tex"), "utf8"), FALSE, ""));
  await run(process.execPath, [tool, "lock", "--project", ".", "--json"], model).catch((e) => assert.fail(e.stdout));
};
const refused = {
  "with no row": [{ row: () => "" }, /^MISSING {2}web\/rule\.answers: a list of answers ships only with a row/m],
  "with no theorem named": [swapRow('theorem = "Answers.every_answer"\n', ""), by("names its theorem")],
  "with no theorem of the numbers kept named": [swapRow('kept = "Kept.every_answer_is_kept"\n', ""), by("names its theorem")],
  "whose row names another module": [swapRow("src/Answers.lex.tex", "src/Rule.lex.tex"), by("names its theorem")],
  "whose theorem is not stated": [swapRow("Answers.every_answer", "Answers.no_such"), by("builds no one theorem Answers\\.no_such")],
  "whose theorem is a definition": [swapRow("Answers.every_answer", "Answers.object"), by("builds no one theorem Answers\\.object")],
  "edited, its new hash written in the ledger": [{ file: "1 1\n3322" }, by("its bytes are not the ones")],
  "with a line end added": [{ file: `${GOOD}\n` }, by("is not the last number listed")],
  "with an answer missing": [both("1 1\n332"), by("holds 3 answers for 4 requests")],
  "of more than 1,024 answers": [both(`1 512\n${"3".repeat(1026)}`), by("lists more than 1024 answers")],
  "whose theorem is true of anything": [{ said: (s) => `(${s} = ${s})` }, by("does not say that a text of its module")],
  "wrong in the file and the theorem alike, in one typed answer": [{ ...both("1 1\n3322"), digits: [...good.digits.slice(0, 3), "0x32"] }, by("does not come from Rule\\.judge")],
  "with one right answer typed, not asked of the rule": [{ digits: [...good.digits.slice(0, 3), "0x31"] }, by("does not come from Rule\\.judge")],
  "with its answers in another order": [{ ...both("1 1\n3231"), digits: [digit(0, 0), digit(1, 0), digit(0, 1), digit(1, 1)] }, by("asked for its own request")],
  "with two equal answers, each asked in the other's place": [{ digits: [digit(0, 1), digit(0, 0), digit(1, 0), digit(1, 1)] }, by("asked for its own request")],
  "that asks the rule once and types its answers behind the condition": [{ text: () => `(if ((Rule::judge 0 0) =? 9) then ${bytes("1 1\n9999")} else ${bytes(GOOD)})` }, by("asked for its own request")],
  "whose model is not under model/": [swapRow("model/m/app", "web/m/app"), by("under model/")],
  "whose model is reached by a way out of model/": [{ ...swapRow("model/m/app", "model/../web/m/app"), last: async ({ at, model }) => cpSync(model, join(at, "web/m"), { recursive: true }) }, by("under model/")],
  "made before the rule changed": [{ table: good.table.replace("then 2", "then 3") }, by("says 2 for Rule\\.judge\\(1, 0\\), and the model does not")],
  "whose other theorem is about another rule": [{ ruleMore: define("other", AB, "Nat", good.rule), kept: good.kept.replace("judge", "other") }, by("does not say that Rule\\.judge answers from each number kept")],
  "whose other theorem is true of anything": [{ kept: "((Rule::judge a b) = (Rule::judge a b))" }, by("does not keep input 1 to a last number")],
  "whose other theorem keeps one input only": [{ rule: "(table (atMost 1 a) b)", kept: "((Rule::judge a b) = (Rule::table (Rule::atMost 1 a) b))" }, by("does not keep input 2 to a last number")],
  "whose other theorem swaps two inputs": [{ kept: "((Rule::judge b a) = (Rule::table (Rule::atMost 1 b) (Rule::atMost 1 a)))" }, by("does not say that Rule\\.judge answers from each number kept")],
  "whose other theorem keeps one input in the other's place": [{ kept: "((Rule::judge a b) = (Rule::table (Rule::atMost 1 b) (Rule::atMost 1 a)))" }, by("does not keep input 1 to a last number")],
  "whose other theorem asks for one number only": [{ kept: "((Rule::judge a 0) = (Rule::table (Rule::atMost 1 a) (Rule::atMost 1 0)))" }, by("does not say that Rule\\.judge answers from each number kept")],
  "whose other theorem is of the form before this one": [{ ruleMore: define("breaks", AB, "Bool", "(not ((judge (atMost 1 a) (atMost 1 b)) =? (judge a b)))"), kept: "((Rule::breaks a b) = false)" }, by("does not say that Rule\\.judge answers from each number kept")],
  "whose other theorem stops at another number": [{ rule: "(table (atMost 1 a) (atMost 2 b))", kept: good.kept.replace("atMost 1 b", "atMost 2 b") }, by("keeps input 2 to another last number than the 1 listed")],
  "whose other theorem keeps nothing": [{ most: "(if (most <=? n) then n else n)" }, by("does not keep input 1 to a last number")],
  "whose app answers from another function than App.dispatch": [{ ...both("1 1\n3322"), text: () => bytes("1 1\n3322"), app: elsewhere }, by("from App.dispatch, its app's entry")],
  "whose false model has a kept build beside it": [{ answersMore: FALSE, last: kept }, by("prism-code check, run here, does not prove model/m")],
  "whose rule is not whole numbers to a whole number": [{ ruleMore: define("yes", AB, "Bool", "(a =? b)"), ...swapRow("Rule.judge", "Rule.yes") }, by("is not 2 whole numbers to a whole number")],
};
const proved = {
  "with every condition met is accepted": [{}, null],
  "whose rule changes past the last number listed is refused": [{ rule: `(if (b =? 5) then 2 else ${good.rule})`, proof: "linear_arithmetic{definitions: [Rule::atMost, Rule::judge, Rule::table]}" }, by("prism-code check, run here, does not prove model/m")],
  "whose text is not the bytes it states is refused": [{ text: (whole) => `(if ((Rule::judge 0 0) =? 3) then 0x31 else ${whole})` }, by("prism-code check, run here, does not prove model/m")],
  "beside a false theorem in the same model is refused": [{ answersMore: FALSE }, by("prism-code check, run here, does not prove model/m")],
  "whose false model has a true one in the folder above is refused": [{ answersMore: FALSE, last: above }, by("prism-code check, run here, does not prove model/m")],
};
describe("a rule's list of answers", { concurrency: 4, skip: tool ? false : "PRISM_CODE_DIR names no prism-code" }, () => {
  for (const [name, [change, says]] of [...Object.entries(refused).map(([n, c]) => [`a list ${n} is refused`, c]), ...Object.entries(proved).map(([n, c]) => [`Lean: a list ${n}`, c])]) test(name, async (t) => {
    const { ok, out } = await project(t, change);
    assert.equal(ok, says === null, out);
    if (says) assert.match(out, says);
  });
});
