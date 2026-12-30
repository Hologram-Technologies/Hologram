// The proof-coverage check (.github/lexlean-proof-coverage.sh) on a tree made for the test.
// One planted file states a theorem and sits outside every proof step: the check must fail.
// The same tree without that file must pass. The planted file is not left in the product.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../../../.github/lexlean-proof-coverage.sh", import.meta.url));

function run(root) {
  try {
    const out = execFileSync("bash", [script, root], { encoding: "utf8" });
    return { code: 0, out };
  } catch (err) {
    return { code: err.status ?? 1, out: `${err.stdout ?? ""}${err.stderr ?? ""}` };
  }
}

test("a theorem file outside every proof step fails the coverage check, and the same tree without it passes", () => {
  const root = mkdtempSync(join(tmpdir(), "proof-coverage-"));
  try {
    mkdirSync(join(root, "model/foundation/legal/app/src"), { recursive: true });
    writeFileSync(join(root, "model/foundation/legal/app/src/TermsProofs.lex.tex"), "theorem{\n  name: kept,\n}\n");
    const clean = run(root);
    assert.equal(clean.code, 0, clean.out);
    mkdirSync(join(root, "uncovered"), { recursive: true });
    writeFileSync(join(root, "uncovered/Planted.lex.tex"), "theorem{\n  name: planted_uncovered,\n}\n");
    const planted = run(root);
    assert.notEqual(planted.code, 0, planted.out);
    assert.match(planted.out, /UNCOVERED uncovered\/Planted\.lex\.tex/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
