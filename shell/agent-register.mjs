// A capability registered from the model (HK-71; AGENTS.md R3). An agent writes only LexLean modules, so it cannot
// write a project's registers. What it can do is say which theorems of the model prove which claim, and the row in
// model/ids.toml and its scenario in features/suites/ are then written here, in the template's own form, as the
// toolchain's write: the same row and scenario for the same claim, whoever asks. Nothing here decides whether the
// claim holds: prism-code check refuses a row unless Lean's kernel proves every theorem it names.
//
// Only what the model already states can be registered: each theorem named must be stated by a module of the project.
// Only a `build` row is written (constructed here and proved): no imported fact, no measured claim, no public failure;
// those are the person's to register.

const ID = /^[A-Z][A-Z0-9]{0,15}-[0-9]{2,4}$/;
const THEOREM = /^([A-Z][A-Za-z0-9_]*(?:\.[A-Z][A-Za-z0-9_]*)*)\.([a-z_][A-Za-z0-9_]*)$/;
// One line of prose that is the same text in a TOML string and in a scenario's title: no quote, backslash or control.
const LINE = /^[^\u0000-\u001f\u007f"\\]{1,300}$/;
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const join = (dir, path) => (dir === "" || dir === "." ? path : `${dir.replace(/\/$/, "")}/${path}`);

/** The folder of a project's LexLean model: prism.toml's [model] source, else the one folder under it with a lexlean.toml, else itself. */
export function modelFolder(files, dir) {
  const manifest = files.get(join(dir, "prism.toml"));
  if (manifest === undefined) refuse("register.project", `${dir || "."} holds no prism.toml: it is not a Prism project`);
  const model = /^\[model\]\s*$([\s\S]*?)(?=^\[|$(?![\s\S]))/m.exec(manifest)?.[1] ?? "";
  const source = /^source\s*=\s*"([^"\n]*)"/m.exec(model)?.[1] ?? null;
  if (source !== null && files.has(join(join(dir, source), "lexlean.toml"))) return join(dir, source);
  const under = [...files.keys()].filter((path) => path.endsWith("/lexlean.toml") && path.slice(0, -"/lexlean.toml".length).split("/").length === (dir === "" || dir === "." ? 1 : dir.split("/").length + 1) && (dir === "" || dir === "." || path.startsWith(`${dir}/`)));
  if (under.length === 1) return under[0].slice(0, -"/lexlean.toml".length);
  if (files.has(join(dir, "lexlean.toml"))) return dir === "." ? "" : dir;
  return refuse("register.project", `${dir || "."} has no LexLean project (a folder with lexlean.toml) to take theorems from`);
}

/** The scenario of a claim, as the template writes one. */
function scenario({ id, statement, theorems, modules, then }) {
  return [
    `  @${id} @build`,
    `  Scenario: ${statement}`,
    ...modules.map((path, i) => `    ${i === 0 ? "Given" : "And"} the model in ${path}`),
    `    When prism-code check has Lean's kernel prove ${theorems.join(", ")}`,
    `    Then ${then}`,
  ].join("\n");
}

/**
 * The registers with the claim in them. `files` is path -> text for the workspace's files (the agent's branch), `dir`
 * the project folder. Gives { writes: [[path, text]], id, suite, replaced }: what the toolchain writes, and whether a
 * row of that ID was there and is written again. Refuses, by name, an ID, a statement or a theorem it cannot write.
 */
export function registered(files, { dir = "", id, statement, theorems, then = null }) {
  dir = String(dir ?? "").replace(/^\/+|\/+$/g, "");
  if (dir === ".") dir = "";
  if (!ID.test(String(id ?? ""))) refuse("register.id", `${JSON.stringify(id)} is not an ID: letters and digits, a hyphen, then two to four digits, as APP-02`);
  if (!LINE.test(String(statement ?? "")) || String(statement).trim() !== statement) refuse("register.statement", "the statement is one line of plain prose, at most 300 characters, with no quote or backslash");
  const outcome = then === null || then === undefined ? statement.charAt(0).toLowerCase() + statement.slice(1) : String(then);
  if (!LINE.test(outcome) || outcome.trim() !== outcome) refuse("register.statement", "the outcome is one line of plain prose, at most 300 characters, with no quote or backslash");
  if (!Array.isArray(theorems) || theorems.length === 0 || theorems.length > 32 || new Set(theorems).size !== theorems.length) refuse("register.theorems", "a claim names between 1 and 32 theorems, each once");
  const model = modelFolder(files, dir);
  const modules = [];
  for (const name of theorems) {
    const parts = THEOREM.exec(String(name));
    if (!parts) refuse("register.theorems", `${JSON.stringify(name)} is not a theorem's name, written Module.name`);
    const path = join(model, `src/${parts[1].split(".").join("/")}.lex.tex`);
    const source = files.get(path);
    if (source === undefined) refuse("register.theorems", `${name}: the model has no module ${parts[1]} (${path})`);
    if (!new RegExp(`(^|\\n)theorem\\{\\s*\\n\\s*name: ${parts[2]},`).test(source)) refuse("register.theorems", `${name}: ${path} states no theorem of that name`);
    const shown = dir === "" ? path : path.slice(dir.length + 1);
    if (!modules.includes(shown)) modules.push(shown);
  }
  const idsPath = join(dir, "model/ids.toml");
  const ids = files.get(idsPath);
  if (ids === undefined) refuse("register.project", `${idsPath} is not there: the project has no ID register`);
  const suite = /^suite\s*=\s*"([a-z0-9][a-z0-9-]*)"/m.exec(ids)?.[1] ?? "app";
  const featurePath = join(dir, `features/suites/${suite}.feature`);
  const feature = files.get(featurePath);
  if (feature === undefined) refuse("register.project", `${featurePath} is not there: the suite ${suite} has no feature file`);

  const row = `[[id]]\nid = "${id}"\nlevel = "build"\nsuite = "${suite}"\nstatement = "${statement}"\ntheorems = [${theorems.map((t) => `"${t}"`).join(", ")}]\n`;
  // A row is its [[id]] line to the line before the next [[id]], or the end.
  const rows = ids.split(/^(?=\[\[id\]\]\s*$)/m);
  const at = rows.findIndex((block) => block.startsWith("[[id]]") && new RegExp(`^id\\s*=\\s*"${id}"\\s*$`, "m").test(block));
  const existing = at >= 0 ? rows[at] : null;
  if (existing !== null && !/^level\s*=\s*"build"\s*$/m.test(existing)) refuse("register.id", `${id} is registered at another level, which is the person's to change`);
  if (existing !== null && /^(failure|negative)\s*=/m.test(existing)) refuse("register.id", `${id} registers a public failure, which is the person's to change`);
  const nextIds = existing !== null
    ? rows.map((block, i) => (i === at ? row + (i < rows.length - 1 ? "\n" : "") : block)).join("")
    : `${ids.replace(/\n*$/, "\n")}\n${row}`;

  const block = scenario({ id, statement, theorems, modules, then: outcome });
  // A scenario is its tag line to the blank line before the next tag line, or the end.
  const lines = feature.replace(/\n*$/, "").split("\n");
  const start = lines.findIndex((line) => new RegExp(`^\\s*@${id}(\\s|$)`).test(line));
  let nextFeature;
  if (start >= 0) {
    let end = lines.findIndex((line, i) => i > start && /^\s*@[A-Z]/.test(line));
    if (end < 0) end = lines.length;
    while (end > start && lines[end - 1].trim() === "") end -= 1;
    nextFeature = [...lines.slice(0, start), ...block.split("\n"), ...lines.slice(end)].join("\n") + "\n";
  } else nextFeature = `${lines.join("\n")}\n\n${block}\n`;
  if (existing !== null && start < 0) refuse("register.id", `${id} has a row and no scenario in ${featurePath}: the register is the person's to mend`);
  return { writes: [[idsPath, nextIds], [featurePath, nextFeature]], id, suite, replaced: existing !== null };
}
