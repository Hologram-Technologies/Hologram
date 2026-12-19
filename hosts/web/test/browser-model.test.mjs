// Hologram's Browser has one canonical model, model/network/browser/app/src/. Until the desktop core's judge is projected from
// there (projections.yml, window-judge), model/foundation/interface/app/src/ keeps a copy of the two modules the core links; they must stay
// the same text, so the judge the core obeys is the one model/network/browser/ proves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
for (const name of ["HologramBrowser", "QHands", "QHandsProofs"]) {
  test(`model/foundation/interface/'s ${name} is the Browser's own`, async () => {
    assert.equal(await read(`../../../model/foundation/interface/app/src/${name}.lex.tex`), await read(`../../../model/network/browser/app/src/${name}.lex.tex`));
  });
}
