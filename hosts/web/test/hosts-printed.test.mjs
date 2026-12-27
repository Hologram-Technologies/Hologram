// The hosts gate (tools/hub/hosts.py) on JavaScript a LexLean model prints: it counts as generated only when CI prints it
// again and compares it, and the model's register claims a theorem about the printed rule. Each case is a small
// repository made here, judged by the gate's own bytes; each planted defect takes away one thing the rule asks for.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { kappa } from "../hash.mjs";

const gate = fileURLToPath(new URL("../../../tools/hub/hosts.py", import.meta.url));
const prism = fileURLToPath(new URL("../vendor/prism-code", import.meta.url));
const python = process.platform === "win32" ? "python" : "python3";
const env = { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf8", PRISM_CODE_DIR: prism };
const SELF = "tools/hub/hosts.py", FILE = "web/rule.mjs";
const JS = "export const rule = (a) => (a > 1 ? 2 : 3);\n"; // one branch, the model's
const own = readFileSync(gate, "utf8").split("\n").length - 1;

const good = {
  file: JS,
  row: `[[host]]\nfile = "${FILE}"\ngenerated = true\nfrom = "m/app/src/Text.lex.tex"\ntheorem = "Proofs.same"\nprints = "file rule.mjs"\nkappa = "${kappa(new TextEncoder().encode(JS))}"\nchecked_by = "w.yml"\n`,
  ids: '[[id]]\nid = "R-1"\nlevel = "build"\ntheorems = ["Proofs.same"]\n',
  proof: "\\importmodule{Text}\ntheorem{\n  name: same,\n}\n",
  build: "      - name: build\n        working-directory: m\n        run: npx prism-code@1 build\n",
  print: `      - name: print\n        working-directory: m\n        run: |\n          npx prism-code@1 eval "file rule.mjs" --json > a.json\n          node x < a.json | cmp - "$W/${FILE}" || exit 1\n`,
};

const judge = (change = {}) => {
  const c = { ...good, ...change };
  const at = mkdtempSync(join(tmpdir(), "hosts-printed-"));
  test.after(() => rmSync(at, { recursive: true, force: true }));
  const put = (path, text) => { mkdirSync(dirname(join(at, path)), { recursive: true }); writeFileSync(join(at, path), text); };
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false", ...args], { cwd: at, stdio: ["ignore", "pipe", "ignore"] });
  git("init", "-q");
  mkdirSync(join(at, "tools/hub"), { recursive: true });
  cpSync(gate, join(at, SELF));
  put("model/network/hub/model/hosts.toml", "");
  git("add", "-A");
  const self = spawnSync(python, ["-I", join(at, SELF), "--write"], { cwd: at, encoding: "utf8", env }).stdout.match(/(\d+) tools\/hub\/hosts\.py/)[1];
  put("model/network/hub/model/hosts.toml", `[[capability]]\nid = "c"\n\n[[host]]\nfile = "${SELF}"\nbranches = ${self}\nlines = ${own}\nneeds = ["c"]\n\n${c.row}`);
  put(FILE, c.file); put("m/app/src/Text.lex.tex", ""); put("m/app/src/Proofs.lex.tex", c.proof); put("m/model/ids.toml", c.ids);
  put(".github/workflows/w.yml", `jobs:\n  a:\n    steps:\n${c.build}${c.print}`);
  git("add", "-A");
  const { status, stdout, stderr } = spawnSync(python, ["-I", join(at, SELF)], { cwd: at, encoding: "utf8", env });
  assert.equal(stderr, "");
  return { ok: status === 0, out: stdout };
};

test("JavaScript its model prints, compared in CI and with its theorem registered, is generated", () => {
  const { ok, out } = judge();
  assert.ok(ok, out);
});

const defects = {
  "edited by hand": [{ file: JS.replace("> 1", "> 2") }, /^KAPPA/m],
  "with no theorem named": [{ row: good.row.replace(/theorem.*\n/, "") }, /^UNPRINTED.*names its module/m],
  "whose theorem the register does not claim": [{ ids: "" }, /^UNPRINTED.*is no build ID's theorem/m],
  "whose theorem is only an open claim": [{ ids: good.ids.replace("build", "open") }, /^UNPRINTED.*is no build ID's theorem/m],
  "whose theorem is not stated": [{ proof: "\\importmodule{Text}\n" }, /^UNPRINTED.*states no theorem same/m],
  "whose theorem is about another module": [{ proof: good.proof.replace("{Text}", "{Other}") }, /^UNPRINTED.*does not import Text/m],
  "whose model CI does not build": [{ build: "" }, /^UNPRINTED.*no unconditional step that builds m/m],
  "that CI does not print again": [{ print: "" }, /^UNPRINTED.*no unconditional step that prints/m],
  "whose check is a comment": [{ print: good.print.replace(/^/gm, "#") }, /^UNPRINTED.*no unconditional step that prints/m],
  "whose check may be skipped": [{ print: good.print.replace("        run:", "        if: ${{ false }}\n        run:") }, /^UNPRINTED.*no unconditional step that prints/m],
  "whose check compares another file": [{ print: good.print.replace(`${FILE}"`, 'web/other.mjs"') }, /^UNPRINTED.*no unconditional step that prints/m],
};
for (const [name, [change, says]] of Object.entries(defects)) test(`JavaScript ${name} is refused`, () => {
  const { ok, out } = judge(change);
  assert.equal(ok, false, out);
  assert.match(out, says);
});
