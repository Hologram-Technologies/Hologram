// The proof-coverage rule: a .lex.tex that states a theorem is covered by a proof step or named on the exempt list.
// One planted file states a theorem outside every proof step: the rule must fail. The planted file is not left in the product.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const exempt = (file) =>
  file.startsWith("hosts/web/test/") || file.startsWith("hosts/web/fixtures/") || file.startsWith("docs/prototypes/") || file.startsWith("tools/engine-harness/test/");

const covered = (file) =>
  /^(model\/(foundation\/(legal|strings|screen|sandbox|agent|voice|door|skill|onboarding|home|interface|ui-kit|entry|brand|integer-only)|compute\/(workspace|runtime|arm64|engine|machine|tensor|kept-proofs)|network\/(networking|fleet|names|browser|hub)|storage\/(keep-proofs|content-store))\/|hosts\/web\/(messenger\/(model|search-rule)|shared\/lexlean)\/)/.test(file);

function walk(root, dir = "") {
  const out = [];
  for (const name of readdirSync(join(root, dir))) {
    const rel = dir ? `${dir}/${name}` : name;
    if (statSync(join(root, rel)).isDirectory()) out.push(...walk(root, rel));
    else if (rel.endsWith(".lex.tex")) out.push(rel);
  }
  return out;
}

function uncovered(root) {
  return walk(root).filter((file) => /^theorem\{/m.test(readFileSync(join(root, file), "utf8")) && !exempt(file) && !covered(file));
}

test("a theorem file outside every proof step fails the coverage rule, and the same tree without it passes", () => {
  const root = mkdtempSync(join(tmpdir(), "proof-coverage-"));
  try {
    mkdirSync(join(root, "model/foundation/legal/app/src"), { recursive: true });
    writeFileSync(join(root, "model/foundation/legal/app/src/TermsProofs.lex.tex"), "theorem{\n  name: kept,\n}\n");
    assert.deepEqual(uncovered(root), []);
    mkdirSync(join(root, "uncovered"), { recursive: true });
    writeFileSync(join(root, "uncovered/Planted.lex.tex"), "theorem{\n  name: planted_uncovered,\n}\n");
    assert.deepEqual(uncovered(root), ["uncovered/Planted.lex.tex"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
