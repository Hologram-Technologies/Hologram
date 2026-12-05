// What a model does from one intent, for test/q-intent.test.mjs, under the source word (HK-71): it writes only the
// LexLean model, adding to the template's App module a definition and the theorem that proves it, then registers the
// claim with prism.register, which writes its row in model/ids.toml and its scenario as the toolchain's. `name` is the
// thing counted (Greeting, Welcome...), `tag` the calls' id prefix. Every intent registers its claim as APP-02, which
// prism.register writes again when it is registered already: a skill replays the whole App module with its variables
// filled in, so the row it registers stays the one the module proves. Built and proved by the pinned prism-code.

export const intentCalls = (template, name, _id, tag) => {
  const lower = name.toLowerCase();
  const end = "\\end{semanticmodule}";
  const at = template.app.lastIndexOf(end);
  if (at < 0) throw new Error("the template's App module has no semantic module");
  const added = [
    `definition{name: ${lower}Count, parameters: [], result: Nat, body: 1}`, "",
    `theorem{\n  name: ${lower}_count_is_one,\n  parameters: [],\n  statement: ((${lower}Count) = 1),\n  proof: decide{},\n  axioms: [Quot.sound, propext]\n}`, "",
  ].join("\n");
  const app = `${template.app.slice(0, at)}${added}${template.app.slice(at)}`;
  return [
    [`${tag}0`, "write_file", { path: "app/app/src/App.lex.tex", content: app }],
    [`${tag}1`, "prism.register", { dir: "app", id: "APP-02", statement: `The ${lower} count is one`, theorems: [`App.${lower}_count_is_one`] }],
  ];
};
