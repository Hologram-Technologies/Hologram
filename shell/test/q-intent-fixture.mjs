// What a model writes, from one intent, spec first, for test/q-intent.test.mjs: a capability's row in model/ids.toml,
// its scenario, the LexLean module with the theorem the row names, and the module in lexlean.toml's entrypoints. `name`
// is the module (Greeting, Welcome...), `id` the row's id prefix. Built and proved by the pinned prism-code.

export const intentFiles = (template, name, id) => {
  const lower = name.toLowerCase();
  const ids = `${template.ids.replace(/\n*$/, "\n")}\n[[id]]\nid = "${id}-01"\nlevel = "build"\nsuite = "app"\nstatement = "The ${lower} count is one"\ntheorems = ["${name}.${lower}_count_is_one"]\n`;
  const feature = `${template.feature.replace(/\n*$/, "\n")}\n  @${id}-01 @build\n  Scenario: The ${lower} count is one\n    Given the model in app/src/${name}.lex.tex\n    When prism-code check has Lean's kernel prove ${name}.${lower}_count_is_one\n    Then the ${lower} count is one\n`;
  const module = [
    `\\begin{lexlean}{${name}}`, "\\useglossary{lexlean.std.bool@1.2.0}", "\\useglossary{lexlean.std.nat@1.2.0}", "\\useglossary{prism.arch@1.0.0}",
    "\\title{Text application model}", "\\begin{semanticmodule}",
    `definition{name: ${lower}Count, parameters: [], result: Nat, body: 1}`, "",
    `theorem{\n  name: ${lower}_count_is_one,\n  parameters: [],\n  statement: ((${lower}Count) = 1),\n  proof: decide{},\n  axioms: [Quot.sound, propext]\n}`,
    "\\end{semanticmodule}", "\\end{lexlean}", "",
  ].join("\n");
  const toml = template.toml.replace(/entrypoints = \[([^\]]*)\]/, (_, list) => `entrypoints = [${[...list.split(",").map((x) => x.trim()).filter(Boolean), `"src/${name}.lex.tex"`].sort().join(", ")}]`);
  return { "app/model/ids.toml": ids, "app/features/suites/app.feature": feature, [`app/app/src/${name}.lex.tex`]: module, "app/app/lexlean.toml": toml };
};
