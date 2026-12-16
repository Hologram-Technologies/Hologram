// LexLean module identities (lexlean-labels.mjs), held to the reference kernel's own vectors (UOR-Foundation/lexlean
// PR 651 at f9441b828a, kernel/EXAMPLE.md), then to the pinned kernels: every module of every pinned kernel holo has
// both labels, derived from its holo each time (kernel-modules.mjs) and never committed.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { conformsLinked, labelsOf, linkedRecord, moduleKappa, treeOf } from "../lexlean-labels.mjs";
import { kappa } from "../hash.mjs";
import { kernelModules } from "../kernel-modules.mjs";

const text = (b) => new TextDecoder().decode(b);
// EXAMPLE.md's seed: double(n) = n + n.
const DOUBLE = JSON.parse('{"declarations":[{"body":{"kind":"add","left":{"kind":"var","name":"n"},"right":{"kind":"var","name":"n"}},"kind":"definition","name":"double","parameters":[{"name":"n","type":{"kind":"nat"}}],"result":{"kind":"nat"}}],"spec":"lexlean/semantic-module/3"}');
const DOUBLE_TREE = "(3:mod 15:lexlean/ccmas/1 (3:str 25:lexlean/semantic-module/3) (4:call 10:definition (4:body (4:call 3:add (4:left (4:call 3:var (4:name (3:str 1:n)))) (5:right (4:call 3:var (4:name (3:str 1:n)))))) (4:name (3:str 6:double)) (10:parameters (4:list (3:obj (4:name (3:str 1:n)) (4:type (4:call 3:nat))))) (6:result (4:call 3:nat))))";
const DOUBLE_KAPPA = "blake3:bd1150ad2c09bc2fe9bee45cdc960cf01bc50db3e8c072fe3eb69b8940c40006";
const TEXT_IMPORT = "blake3:3cb9cd6d48e8aedd69a59d6ad1f10bf666411da9ac148e8dfeb36c4334964815";
const ends = (label, head, tail) => assert.ok(label.startsWith(`blake3:${head}`) && label.endsWith(tail), `${label} is not ${head}…${tail}`);

test("the module κ: EXAMPLE.md's tree, byte for byte, and its label", () => {
  assert.equal(text(treeOf(DOUBLE)), DOUBLE_TREE);
  assert.equal(text(treeOf(DOUBLE)).length, 331);
  assert.equal(moduleKappa(DOUBLE), DOUBLE_KAPPA);
  // Member order in the JSON is no part of the identity.
  const shuffled = JSON.parse(JSON.stringify({ spec: DOUBLE.spec, declarations: [Object.fromEntries(Object.entries(DOUBLE.declarations[0]).reverse())] }));
  assert.equal(moduleKappa(shuffled), DOUBLE_KAPPA);
  assert.throws(() => treeOf([3, 1, 2]), /no semantic module/);
  assert.throws(() => treeOf({ spec: DOUBLE.spec, declarations: [{ kind: "x", v: 1.5 }] }), /no integer/);
});

test("the linked κ: EXAMPLE.md's records One and Two, and their labels under both environments", () => {
  const one = linkedRecord({ body: DOUBLE_KAPPA, glossaries: ["lexlean.std.nat@1.2.0"] });
  assert.equal(text(one), `(6:linked 16:lexlean/linked/1 (4:body 71:${DOUBLE_KAPPA}) (8:glossary 21:lexlean.std.nat@1.2.0))`);
  const two = linkedRecord({ body: DOUBLE_KAPPA, glossaries: ["lexlean.std.nat@1.2.0"], imports: [["LexLeanStd.Text", TEXT_IMPORT]] });
  assert.equal(text(two), `(6:linked 16:lexlean/linked/1 (4:body 71:${DOUBLE_KAPPA}) (8:glossary 21:lexlean.std.nat@1.2.0) (6:import 15:LexLeanStd.Text 71:${TEXT_IMPORT}))`);
  ends(kappa(one), "e118", "f292");
  ends(kappa(two), "2ac5", "6193");
  // What Two imports changes: its linked κ moves to EXAMPLE.md's other label, One's does not.
  const other = linkedRecord({ body: DOUBLE_KAPPA, glossaries: ["lexlean.std.nat@1.2.0"], imports: [["LexLeanStd.Text", "blake3:5505" + "0".repeat(56) + "998d"]] });
  assert.notEqual(kappa(other), kappa(two));
  assert.throws(() => linkedRecord({ body: DOUBLE_KAPPA, imports: [["A", "sha256:" + "0".repeat(64)]] }), /no blake3 label/);
  assert.throws(() => linkedRecord({ body: DOUBLE_KAPPA, glossaries: ["g", "g"] }), /twice/);
});

test("conformsLinked: a record's shape, as the reference judges it", () => {
  const two = text(linkedRecord({ body: DOUBLE_KAPPA, glossaries: ["lexlean.std.nat@1.2.0"], imports: [["LexLeanStd.Text", TEXT_IMPORT]] }));
  assert.equal(conformsLinked(two), true);
  const head = `(6:linked 16:lexlean/linked/1 (4:body 71:${DOUBLE_KAPPA})`;
  for (const bad of [
    two.replace("lexlean/linked/1", "lexlean/linked/2"),                               // another version
    two.replace(`71:${TEXT_IMPORT}`, `71:${TEXT_IMPORT.replace("blake3:", "sha256:")}`), // another axis
    `${head} (8:glossary 1:b 1:a))`,                                                    // glossaries out of order
    `${head} (8:glossary 1:a 1:a))`,                                                    // a glossary twice
    `${head} (8:glossary) (6:import 1:b 71:${TEXT_IMPORT}) (6:import 1:a 71:${TEXT_IMPORT}))`, // imports out of order
    `${head} (8:glossary)`,                                                             // cut short
    `${head}  (8:glossary))`,                                                           // two spaces
    `${two}\n`,                                                                         // a byte after
    "(linked lexlean/linked/1)",                                                        // the token form
    "",
  ]) assert.equal(conformsLinked(bad), false, bad);
  assert.equal(conformsLinked(`${head} (8:glossary))`), true, "no glossary, no import");
});

test("every module of every pinned kernel has both labels, derived from the holos each time and never committed", async () => {
  // The labels are derived from the pinned holos, never stored (κ is regenerated, never kept by hand): a committed
  // kernel-modules.json is refused, and two derivations must agree byte for byte.
  const tracked = execFileSync("git", ["ls-files", "--", "kernel-modules.json"], { cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8" });
  assert.equal(tracked, "", "kernel-modules.json is derived: never commit it");
  const pins = JSON.parse(await readFile(new URL("../kernels/kernel.json", import.meta.url), "utf8"));
  const given = await kernelModules(pins);
  assert.equal(JSON.stringify(await kernelModules(pins)), JSON.stringify(given), "two derivations differ");
  for (const kernel of given.kernels) {
    assert.ok(kernel.modules.length > 0, kernel.name);
    for (const m of kernel.modules) { assert.match(m.kappa, /^blake3:[0-9a-f]{64}$/); assert.match(m.linked, /^blake3:[0-9a-f]{64}$/); }
  }
});

test("a module's linked κ moves with what it imports, and nothing else's does", () => {
  const snapshot = (body) => ({ modules: [
    { name: "A", semantic: { spec: "s", declarations: [{ kind: "k", v: body }] }, glossary: ["g@1"], imports: [] },
    { name: "B", semantic: { spec: "s", declarations: [{ kind: "k", v: 0 }] }, glossary: [], imports: ["A"] },
    { name: "C", semantic: { spec: "s", declarations: [{ kind: "k", v: 9 }] }, glossary: [], imports: [] },
  ] });
  const [a1, b1, c1] = labelsOf(snapshot(1)), [a2, b2, c2] = labelsOf(snapshot(2));
  assert.notEqual(a1.kappa, a2.kappa);
  assert.equal(b1.kappa, b2.kappa, "B's body did not change");
  assert.notEqual(b1.linked, b2.linked, "B imports A, which did");
  assert.deepEqual(c1, c2, "C imports nothing that changed");
  assert.throws(() => labelsOf({ modules: [{ name: "X", semantic: { spec: "s", declarations: [] }, imports: ["Y"] }] }), /does not hold/);
  assert.throws(() => labelsOf({ modules: [{ name: "X", semantic: { spec: "s", declarations: [] }, imports: ["X"] }] }), /cycle/);
});
