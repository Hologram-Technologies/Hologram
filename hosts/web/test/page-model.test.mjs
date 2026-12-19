// The home page carries the text of its model (page/model/*.lex.tex.txt); the one model proves it (model/network/hub/app/src/Home/Page).
// They are one model: the proved copy is the page's copy with the modules named under Home.Page, without the code-target
// clauses prism-code does not register, and without the one theorem whose proof kind it does not check (PAGE-15).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
const OPEN = "the_live_list_has_one_row_for_each_item";

function proved(name, text) {
  let out = text.replace(`{lexlean}{${name}}`, `{lexlean}{Home.Page.${name}}`)
    .replace("\importmodule{Content}", "\importmodule{Home.Page.Content}")
    .replace(/\bContent::/g, "Home.Page.Content::")
    .replace(/,\n  production: \{effects: \[[a-z, ]*\], targets: \[ts-std\]\}/g, "");
  const from = out.indexOf(`theorem{\n  name: ${OPEN},`);
  if (from >= 0) out = out.slice(0, from) + out.slice(out.indexOf("\n}\n", from) + 3).replace(/^\n/, "");
  return out;
}

for (const name of ["Model", "Content"]) {
  test(`the page's ${name} is the model the home app proves`, async () => {
    assert.equal(proved(name, await read(`../page/model/${name}.lex.tex.txt`)), await read(`../../../model/network/hub/app/src/Home/Page/${name}.lex.tex`));
  });
}

test("the theorem left out of the proved copy is the one registered open", async () => {
  assert.ok((await read("../page/model/Model.lex.tex.txt")).includes(`name: ${OPEN},`));
  assert.ok(!(await read("../../../model/network/hub/app/src/Home/Page/Model.lex.tex")).includes(OPEN));
  assert.match(await read("../../../model/foundation/home/model/ids.toml"), /id = "PAGE-15"\nlevel = "open"/);
});
