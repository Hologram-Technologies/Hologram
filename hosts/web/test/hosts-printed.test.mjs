// The hosts gate (tools/hub/hosts.py) on JavaScript a LexLean model prints: it counts as generated only when the gate
// itself has the model proved and printed, now, and the theorem says that the printed rule is the model's. Each case is a
// small repository made here, judged by the gate's own bytes, and takes away one thing alone. prism-code is stood in for,
// so a case can say "the proof failed" with everything else in place; hub-hosts.yml runs the real one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { kappa } from "../hash.mjs";

const gate = fileURLToPath(new URL("../../../tools/hub/hosts.py", import.meta.url));
const blake3 = pathToFileURL(fileURLToPath(new URL("../vendor/prism-code/src/blake3.mjs", import.meta.url))).href;
const python = process.platform === "win32" ? "python" : "python3";
const run = promisify(execFile);
const SELF = "tools/hub/hosts.py", FILE = "web/rule.mjs";
const JS = "export const rule = (a) => (a > 1 ? 2 : 3);\n"; // one branch, the model's
const rowOf = (js, change = (x) => x) => change(`[[host]]\nfile = "${FILE}"\ngenerated = true\nfrom = "m/app/src/Text.lex.tex"\ntheorem = "Proofs.same"\nprints = "file rule.mjs"\nbranches = 0\nkappa = "${kappa(new TextEncoder().encode(js))}"\n`);
const theorem = (statement) => `\\importmodule{Rule}\n\\importmodule{Text}\ntheorem{\n  name: same,\n  parameters: [a : Nat, b : Nat],\n  statement: ${statement},\n  proof: reflexivity{}\n}\n`;

const good = {
  js: JS,
  row: rowOf(JS),
  ids: 'spec = "template/2"\n\n[[id]]\nid = "R-1"\nlevel = "build"\ntheorems = ["Proofs.same"]\n',
  proofs: theorem("((Text::read (Text::rule) a b) = (Rule::judge a b))"),
  text: "definition{\n  name: file,\n  body: (print (rule))\n}\n",
  app: '(if (prim equal request (prim utf8_encode "file rule.mjs" : Bytes) : Bool) then (Text::file) else 0x)\n',
  proved: true, // what `prism-code check` finds
  answer: JS, // what the model answers
};

const judge = async (t, change) => {
  const c = { ...good, ...change };
  const at = mkdtempSync(join(tmpdir(), "hosts-printed-"));
  t.after(() => rmSync(at, { recursive: true, force: true }));
  const put = (path, text) => { mkdirSync(dirname(join(at, path)), { recursive: true }); writeFileSync(join(at, path), text); };
  const env = { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf8", PRISM_CODE_DIR: join(at, "pc") };
  put("pc/package.json", '{"type":"module"}');
  put("pc/src/blake3.mjs", `export * from ${JSON.stringify(blake3)};\n`);
  put("pc/bin/prism-code.mjs", `const [verb, request] = process.argv.slice(2);
if (!process.cwd().endsWith("m")) process.exit(2);
console.log(JSON.stringify(verb === "check" ? { ok: ${c.proved} } : { ok: true, summary: { answers: [{ request, response: ${JSON.stringify(c.answer)} }] } }));\n`);
  mkdirSync(join(at, "tools/hub"), { recursive: true });
  copyFileSync(gate, join(at, SELF));
  await run("git", ["init", "-q"], { cwd: at });
  const ledger = (branches, lines) => `[[capability]]\nid = "c"\n\n[[host]]\nfile = "${SELF}"\nbranches = ${branches}\nlines = ${lines}\nneeds = ["c"]\n\n${c.row}`;
  put("model/network/hub/model/hosts.toml", ledger(self.branches, self.lines));
  put(FILE, c.js); put("m/app/src/Text.lex.tex", c.text); put("m/app/src/Rule.lex.tex", ""); put("m/app/src/Proofs.lex.tex", c.proofs); put("m/app/src/App.lex.tex", c.app); put("m/model/ids.toml", c.ids);
  await run("git", ["-c", "core.autocrlf=false", "add", "tools", "web", "m", "model"], { cwd: at });
  const { code, stdout, stderr } = await run(python, ["-I", join(at, SELF)], { cwd: at, env }).then((r) => ({ code: 0, ...r }), (e) => e);
  assert.equal(stderr, "");
  return { ok: code === 0, out: stdout };
};
// The gate's own row, as the real ledger has it: hub-hosts holds that row to the gate's bytes.
const mine = readFileSync(new URL("../../../model/network/hub/model/hosts.toml", import.meta.url), "utf8").match(/file = "tools\/hub\/hosts\.py"\nbranches = (\d+)\nlines = (\d+)/);
const self = { branches: Number(mine[1]), lines: Number(mine[2]) };

const by = (says) => new RegExp(`^UNPRINTED ${FILE}: .*${says}`, "m");
const cases = {
  "with every condition met is accepted": [{}, null],
  // The first condition alone is missing: the file is not what the model prints now.
  "the model does not print is refused": [{ answer: JS.replace("> 1", "> 2") }, by("its bytes are not what m prints")],
  "edited by hand, its new hash written in the ledger, is refused": [{ js: JS.replace("> 1", "> 2"), row: rowOf(JS.replace("> 1", "> 2")) }, by("its bytes are not what m prints")],
  // The second condition alone is missing: the model is not proved now.
  "whose model prism-code does not prove is refused": [{ proved: false }, by("does not prove m")],
  // Hand-written code carried through the model as text is not the model's.
  "carrying a hand-written decision as text is refused at the count of none": [{ text: `${good.text}definition{\n  name: foot,\n  body: (line "if (a) b();")\n}\n` }, /^CARRIED {2}web\/rule\.mjs: ledger 0, but the model carries text with 1 decisions/m],
  "carrying one as bytes is refused the same way": [{ text: `${good.text}definition{\n  name: foot,\n  body: 0x${Buffer.from("if (a) b();\n").toString("hex")}\n}\n` }, /^CARRIED {2}web\/rule\.mjs: ledger 0, but the model carries text with 1 decisions/m],
  "carrying one through a module it imports is refused the same way": [{ text: `\\importmodule{App}\n${good.text}`, app: `${good.app}(line "while (a) b();")\n` }, /^CARRIED {2}web\/rule\.mjs: ledger 0, but the model carries text with 1 decisions/m],
  "carrying one cut in two is refused the same way": [{ text: `${good.text}definition{\n  name: foot,\n  body: (cat "whi" "le (a) b();")\n}\n` }, /^CARRIED {2}web\/rule\.mjs: ledger 0, but the model carries text with 1 decisions/m],
  "carrying one that the ledger counts is accepted": [{ text: `${good.text}(line "if (a) b();")\n`, row: rowOf(JS, (r) => r.replace("branches = 0", "branches = 1")) }, null],
  // A label in place of either.
  "with no theorem named is refused": [{ row: rowOf(JS, (r) => r.replace(/theorem.*\n/, "")) }, by("names its module")],
  "whose theorem the register does not claim is refused": [{ ids: 'spec = "template/2"\n' }, by("is no build ID's theorem")],
  "whose theorem is only an open claim is refused": [{ ids: good.ids.replace("build", "open") }, by("is no build ID's theorem")],
  "whose theorem is not stated is refused": [{ proofs: "" }, by("states no theorem same")],
  "whose theorem is true of anything is refused": [{ proofs: theorem("(true = true)") }, by("does not say that Text's rule equals")],
  "whose theorem compares the printed rule with itself is refused": [{ proofs: theorem("((Text::read (Text::rule) a b) = (Text::judge a b))") }, by("could compare that rule with itself")],
  "whose theorem covers one input only is refused": [{ proofs: theorem("((Text::read (Text::rule) a 1) = (Rule::judge a 1))") }, by("for every input")],
  "whose theorem swaps two inputs is refused": [{ proofs: theorem("((Text::read (Text::rule) a b) = (Rule::judge b a))") }, by("for every input")],
  "whose printed module leans on the rule it is compared with is refused": [{ text: `\\importmodule{Rule}\n${good.text}` }, by("could compare that rule with itself")],
  "that prints another rule than the theorem's is refused": [{ text: good.text.replace("(rule)", "(other)") }, by("does not print rule")],
  "the app answers from elsewhere is refused": [{ app: good.app.replace("(Text::file)", "(Other::file)") }, by("does not answer")],
  "the app answers in two places is refused": [{ app: `${good.app}${good.app}` }, by("does not answer")],
};
for (const [name, [change, says]] of Object.entries(cases)) test(`JavaScript ${name}`, async (t) => {
  const { ok, out } = await judge(t, change);
  assert.equal(ok, says === null, out);
  if (says) assert.match(out, says);
});

// A printed file outside the hub's folders is in the repository's count. Were its carried decisions also in the hub's
// total at the base alone, a hub file could gain as many unseen.
test("the decisions a printed file carries leave no room for a hub file to grow", async (t) => {
  const at = mkdtempSync(join(tmpdir(), "hosts-printed-"));
  t.after(() => rmSync(at, { recursive: true, force: true }));
  const put = (path, text) => { mkdirSync(dirname(join(at, path)), { recursive: true }); writeFileSync(join(at, path), text); };
  const git = (...a) => run("git", ["-c", "core.autocrlf=false", "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...a], { cwd: at });
  const HUB = "tools/hub/x.mjs", hub = (n) => "if (a) b();\n".repeat(n);
  const ledger = (n) => `[[capability]]\nid = "c"\n\n[[host]]\nfile = "${SELF}"\nbranches = ${self.branches}\nlines = ${self.lines}\nneeds = ["c"]\n\n[[host]]\nfile = "${HUB}"\nbranches = ${n}\nlines = ${n}\nneeds = ["c"]\n\n${rowOf(JS, (r) => r.replace("branches = 0", "branches = 1"))}`;
  put("pc/package.json", '{"type":"module"}');
  put("pc/src/blake3.mjs", `export * from ${JSON.stringify(blake3)};\n`);
  put("pc/bin/prism-code.mjs", `console.log(JSON.stringify(process.argv[2] === "check" ? { ok: true } : { ok: true, summary: { answers: [{ response: ${JSON.stringify(JS)} }] } }));\n`);
  mkdirSync(join(at, "tools/hub"), { recursive: true });
  copyFileSync(gate, join(at, SELF));
  for (const [path, text] of [[FILE, JS], ["m/app/src/Text.lex.tex", `${good.text}(line "if (a) b();")\n`], ["m/app/src/Rule.lex.tex", ""], ["m/app/src/Proofs.lex.tex", good.proofs], ["m/app/src/App.lex.tex", good.app], ["m/model/ids.toml", good.ids], [HUB, hub(1)], ["model/network/hub/model/hosts.toml", ledger(1)]]) put(path, text);
  await git("init", "-q");
  await git("add", "tools", "web", "m", "model");
  await git("commit", "-qm", "base");
  put(HUB, hub(2)); put("model/network/hub/model/hosts.toml", ledger(2));
  const { stdout, code } = await run(python, ["-I", join(at, SELF), "--base", "HEAD"], { cwd: at, env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf8", PRISM_CODE_DIR: join(at, "pc") } }).catch((e) => e);
  assert.equal(code, 1, stdout);
  assert.match(stdout, /^ROSE {5}host branches 1 at HEAD, 2 now/m);
});
