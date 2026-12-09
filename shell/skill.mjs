// Skills Q learns (docs/Q-HARNESS.md, feature 2): a skill is a LexLean module of the project's model,
// app/src/<Name>Skill.lex.tex, saying when it applies (its words, and goals it must and must not match: its own
// acceptance vectors) and the steps it takes, each a tool call. Hermes Agent keeps a learned skill as a Markdown file a
// model wrote and scans; here it is a model module written by one fixed writer, checked and built with its project
// before it is kept, and every step it takes is a tool call the kernel decides again each time it runs.
//
// As with surfaces, the module's text is the skill: `writeSkill` writes one canonical form, `readSkill` reads only
// that form back.

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const MODULE = /^[A-Z][A-Za-z0-9]{0,40}Skill$/;
const WORD = /^[a-z][a-z0-9-]{1,23}$/;
const VAR = /\{\{([a-z][a-z0-9]{0,23})\}\}/g;

/** A LexLean string literal, as surface.mjs writes one. */
function literal(s) {
  if (/[\u0000-\u0009\u000b-\u001f\u007f]/.test(s)) refuse("skill.text", "a skill's text holds no control character but a line break");
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, "\\\"").replace(/\n/g, "\\n")}"`;
}
const unliteral = (s) => s.replace(/\\(["\\n])/g, (_, c) => (c === "n" ? "\n" : c));

/** Checks a skill: { module, when, words, steps: [{ tool, input }], examples: [{ goal, applies }] }. Gives it. */
export function checkSkill(skill) {
  if (!MODULE.test(skill?.module ?? "")) refuse("skill.module", `${JSON.stringify(skill?.module)} is not a skill's module name (a capital, then letters and digits, ending Skill)`);
  if (typeof skill.when !== "string" || !skill.when.trim() || skill.when.length > 300) refuse("skill.when", "a skill says when it applies, in up to 300 characters");
  if (!Array.isArray(skill.words) || skill.words.length < 1 || skill.words.length > 12 || !skill.words.every((w) => WORD.test(w))) refuse("skill.words", "a skill has 1 to 12 lower-case words it applies to");
  if (!Array.isArray(skill.steps) || skill.steps.length < 1 || skill.steps.length > 24) refuse("skill.steps", "a skill takes 1 to 24 steps");
  for (const s of skill.steps) {
    if (!/^[a-z][a-z0-9_.-]{0,47}$/.test(s?.tool ?? "") || s.tool === "skill.run") refuse("skill.steps", `${JSON.stringify(s?.tool)} is not a step a skill may take`);
    if (typeof s.input !== "string") refuse("skill.steps", "a step's input is its JSON text");
    let input;
    try { input = JSON.parse(s.input.replace(VAR, "x")); } catch { refuse("skill.steps", `${s.tool}'s input is not JSON`); }
    if (s.tool === "rewrite") { const bad = checkRewrite(input); if (bad) refuse(bad.error, `a rewrite step: ${bad.message}`); }
  }
  if (!Array.isArray(skill.examples) || !skill.examples.some((e) => e.applies) || !skill.examples.some((e) => !e.applies)) refuse("skill.examples", "a skill has goals it applies to and goals it does not");
  for (const e of skill.examples) if (typeof e.goal !== "string" || !e.goal || typeof e.applies !== "boolean") refuse("skill.examples", "an example is a goal and whether the skill applies");
  const failing = skill.examples.filter((e) => applies(skill, e.goal) !== e.applies);
  if (failing.length) refuse("skill.examples", `the skill's words do not answer its own examples: ${failing.map((e) => JSON.stringify(e.goal)).join(", ")}`);
  return skill;
}

// A rewrite step with holes (docs/Q-HARNESS.md). A literal find repairs the same text written again; a hole lets a
// repair carry to the next module, where the names differ. A hole is written {{?name}} and stands for one LexLean
// name (letters, digits, _ ' .), never for an expression; the same hole is the same text everywhere. What binds it is
// declared in the step's input, `holes: { name: "token" | "declaration" | "diagnostic" }`:
//   token        bound where find matches. A find that still has a token hole must match exactly once.
//   diagnostic   bound from the failed check's diagnostics before find is matched: by `at[name]`, a text with that one
//                hole, or with no `at` from the one name the diagnostics quote.
//   declaration  bound by `at[name]` inside the declaration the mistake is in: the one `named` by a diagnostic hole,
//                else the one a diagnostic's line falls in. A diagnostic whose code LexLean does not place (LLT4001)
//                gives no line; with no declaration found nothing is written.
// A find whose holes are all bound before matching is literal text, and every occurrence is rewritten, as a find
// with no hole is. A bound hole matches whole names only. `scope: "declaration"` matches find only inside that
// declaration. Nothing here writes: `rewriteText` gives the module's new text or why not.
const N = "A-Za-z0-9_'.", HOLE = /\{\{\?([a-z][a-z0-9]{0,23})\}\}/g, esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const fail = (code, message) => ({ error: code, message }), holesIn = (s) => [...String(s ?? "").matchAll(HOLE)].map((m) => m[1]);
const whole = (inner) => `(?<![${N}])${inner}(?![${N}])`;

/** Refusals that need no module: decided when the skill is written. */
export function checkRewrite(input) {
  const { find, replace, holes = {}, at = {}, scope = "module", named } = input ?? {};
  if (typeof find !== "string" || !find || typeof replace !== "string") return fail("rewrite.form", "a rewrite names a path, the text to find and its replacement");
  if (!["module", "declaration"].includes(scope)) return fail("skill.holes", "scope is module or declaration");
  for (const [name, kind] of Object.entries(holes)) { if (!/^[a-z][a-z0-9]{0,23}$/.test(name) || !["token", "declaration", "diagnostic"].includes(kind)) return fail("skill.holes", `${name}: a hole is a token, a declaration or a diagnostic hole`);
    if (kind === "declaration" && typeof at[name] !== "string") return fail("skill.holes", `${name}: a declaration hole says where it binds`);
    if (kind === "token" && name in at) return fail("skill.holes", `${name}: a token hole binds in find`);
    if (kind === "token" && !holesIn(find).includes(name)) return fail("skill.holes", `${name}: a token hole must be in find`);
    if (name in at && (holesIn(at[name]).length !== 1 || holesIn(at[name])[0] !== name)) return fail("skill.holes", `${name}: its pattern holds that one hole`); }
  for (const name of new Set([...holesIn(find), ...holesIn(replace)])) if (!(name in holes)) return fail("skill.holes", `${name} is not declared`);
  if (named !== undefined && holes[named] !== "diagnostic") return fail("skill.holes", "the declaration is named by a diagnostic hole");
  for (const name of Object.keys(holes)) if (![...holesIn(find), ...holesIn(replace), named].includes(name)) return fail("skill.holes", `${name} is declared and never used`);
  for (const name of Object.keys(at)) if (!(name in holes)) return fail("skill.holes", `${name} has a pattern and is not declared`);
  return null;
}

/** A pattern with holes as a regular expression: bound holes as their text, the rest as one name each, repeats equal. */
function regexOf(pattern, bound, flags) {
  const seen = new Set(); let out = "", last = 0;
  for (const m of pattern.matchAll(HOLE)) { out += esc(pattern.slice(last, m.index)); last = m.index + m[0].length; const name = m[1];
    out += name in bound ? whole(esc(bound[name])) : seen.has(name) ? whole(`\\k<${name}>`) : whole(`(?<${name}>[${N}]+)`); seen.add(name); }
  return new RegExp(out + esc(pattern.slice(last)), flags);
}

// LexLean's codes whose line is not where the mistake is: the pinned LexLean places LLT4001 at the module's first
// declaration, whatever declaration holds it (test/lexlean-places.test.mjs). A line of such a diagnostic names nothing.
const UNPLACED = new Set(["LLT4001"]);
const lineOf = (d) => d?.line ?? d?.primary?.line_start;

/** A module's declarations: [{ from, to, name }], lines from 0 and \`to\` inclusive; null when one has no end. */
function declarationsOf(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^[a-z][a-z_]*\{/.test(lines[i])) continue;
    let to = i;
    const depth = (line) => [...line].reduce((n, c) => n + (c === "{" ? 1 : c === "}" ? -1 : 0), 0);
    if (depth(lines[i]) !== 0) { to = i + 1; while (to < lines.length && lines[to] !== "}" && !/^[a-z][a-z_]*\{/.test(lines[to]) && !lines[to].startsWith("\\end{")) to++; if (lines[to] !== "}") return null; }
    out.push({ from: i, to, name: /(?:^|[{\s])name:\s*([A-Za-z0-9_'.]+)\s*(?:,|\}|$)/m.exec(lines.slice(i, to + 1).join("\n"))?.[1] ?? null });
    i = to;
  }
  return out;
}
const span = (lines, d) => { const off = (n) => lines.slice(0, n).join("\n").length + (n ? 1 : 0); return [off(d.from), off(d.to) + lines[d.to].length]; };

/** The declaration a line (from 1) falls in: [start, end) character offsets; null when it falls in none or one has no end. */
export function declarationAt(text, line) {
  const lines = text.split("\n"), all = declarationsOf(lines), d = all?.find((x) => x.from <= line - 1 && line - 1 <= x.to);
  return d ? span(lines, d) : null;
}

/** The one declaration of that name: [start, end) character offsets; null when there is none, two, or one has no end. */
export function declarationNamed(text, name) {
  const lines = text.split("\n"), found = (declarationsOf(lines) ?? []).filter((x) => x.name === name);
  return found.length === 1 ? span(lines, found[0]) : null;
}

/**
 * The rewrite as the module's new text, { content }, or why not, { error, message }. \`diagnostics\` are the failed
 * check's for this module, as LexLean reports them: [{ code, message, primary: { path, line_start } }].
 */
export function rewriteText(input, text, diagnostics = []) {
  const bad = checkRewrite(input); if (bad) return bad;
  const { find, replace, holes = {}, at = {}, scope = "module", named } = input, bound = {};
  const needsRegion = scope === "declaration" || Object.values(holes).includes("declaration");
  if (!diagnostics.length && (needsRegion || Object.values(holes).includes("diagnostic"))) return fail("rewrite.diagnostic", "this rewrite binds from a failed check's diagnostics, and there is none here");
  const bind = (name, got) => { const distinct = [...new Set(got)]; if (!distinct.length) return fail("rewrite.nomatch", `${name} binds nothing`); if (distinct.length > 1) return fail("rewrite.ambiguous", `${name} could be ${distinct.join(" or ")}`); bound[name] = distinct[0]; return null; };
  const said = diagnostics.map((d) => String(d?.message ?? ""));
  for (const [name, kind] of Object.entries(holes)) { if (kind !== "diagnostic") continue;
    const no = bind(name, at[name] ? said.flatMap((m) => [...m.matchAll(regexOf(at[name], {}, "g"))].map((x) => x.groups[name])) : said.flatMap((m) => [...m.matchAll(new RegExp("`([" + N + "]+)`", "g"))].map((x) => x[1])));
    if (no) return no; }
  // The declaration: the one a diagnostic hole names, else the one a placed diagnostic's line falls in. Never a guess.
  let region = null;
  if (needsRegion) {
    const placed = diagnostics.find((d) => Number.isInteger(lineOf(d)) && !UNPLACED.has(d?.code));
    region = named ? declarationNamed(text, bound[named]) : placed ? declarationAt(text, lineOf(placed)) : null;
    if (!region) return fail("rewrite.nomatch", named ? `no one declaration is named ${bound[named]}` : "the diagnostics place the mistake in no declaration");
  }
  for (const [name, kind] of Object.entries(holes)) { if (kind !== "declaration") continue;
    const no = bind(name, [...text.slice(region[0], region[1]).matchAll(regexOf(at[name], {}, "g"))].map((x) => x.groups[name])); if (no) return no; }
  const free = [...new Set(holesIn(find))].filter((n) => !(n in bound)), [from, to] = scope === "declaration" ? region : [0, text.length], part = text.slice(from, to);
  const hits = [...part.matchAll(regexOf(find, bound, "g"))];
  if (!hits.length) return fail("rewrite.nomatch", "the module does not hold the text this rewrite replaces");
  if (free.length && hits.length > 1) return fail("rewrite.ambiguous", `the text with its holes is found ${hits.length} times`);
  const fill = (groups) => replace.replace(HOLE, (_, name) => bound[name] ?? groups?.[name] ?? "");
  const mended = part.replace(regexOf(find, bound, "g"), (...a) => fill(typeof a[a.length - 1] === "object" ? a[a.length - 1] : {}));
  return { content: text.slice(0, from) + mended + text.slice(to), bound: { ...bound, ...(hits[0].groups ?? {}) }, times: hits.length };
}

/** The goal's words, lower case. */
const wordsOf = (goal) => new Set(String(goal ?? "").toLowerCase().match(/[a-z][a-z0-9-]+/g) ?? []);

/** Whether a skill applies to a goal: every one of its words is in it. */
export function applies(skill, goal) {
  const have = wordsOf(goal);
  return skill.words.every((w) => have.has(w));
}

/** The variables a skill's steps take: {{name}} in any input. */
export const variablesOf = (skill) => [...new Set(skill.steps.flatMap((s) => [...s.input.matchAll(VAR)].map((m) => m[1])))].sort();

/** A skill's steps with its variables given, as tool calls. A variable not given is refused. */
export function stepsWith(skill, vars = {}) {
  return skill.steps.map((s, i) => {
    const text = s.input.replace(VAR, (_, name) => {
      if (typeof vars[name] !== "string") refuse("skill.vars", `the skill needs ${name}`);
      return JSON.stringify(vars[name]).slice(1, -1);
    });
    return { id: `step-${i + 1}`, name: s.tool, input: JSON.parse(text) };
  });
}

/** The module's text, in LexLean's one canonical spelling. */
export function writeSkill(skill) {
  checkSkill(skill);
  const list = (type, items) => items.reduceRight((rest, item) => `(cons ${item} ${rest})`, `(nil ${type})`);
  const steps = list("SkillStep", skill.steps.map((s) => `(record SkillStep {tool := ${literal(s.tool)}, input := ${literal(s.input)}})`));
  const examples = list("SkillExample", skill.examples.map((e) => `(record SkillExample {goal := ${literal(e.goal)}, applies := ${e.applies ? 1 : 0}})`));
  const words = list("String", skill.words.map(literal));
  const def = (name, result, body) => ["definition{", `  name: ${name},`, "  parameters: [],", `  result: ${result},`, `  body: ${body}`, "}"].join("\n");
  return [
    `\\begin{lexlean}{${skill.module}}`,
    "\\useglossary{lexlean.std.bool@1.2.0}",
    "\\useglossary{lexlean.std.nat@1.2.0}",
    "\\useglossary{prism.arch@1.0.0}",
    "\\title{Text application model}",
    "\\begin{semanticmodule}",
    "structure{\n  name: SkillStep,\n  type_parameters: [],\n  parameters: [],\n  fields: [\n    {name: tool, type: String},\n    {name: input, type: String}\n  ]\n}",
    "",
    "structure{\n  name: SkillExample,\n  type_parameters: [],\n  parameters: [],\n  fields: [\n    {name: goal, type: String},\n    {name: applies, type: Nat}\n  ]\n}",
    "",
    def("when", "String", literal(skill.when)),
    "",
    def("words", "(List String)", words),
    "",
    def("steps", "(List SkillStep)", steps),
    "",
    def("examples", "(List SkillExample)", examples),
    "\\end{semanticmodule}",
    "\\end{lexlean}",
    "",
  ].join("\n");
}

const STRING = String.raw`"(?:[^"\\]|\\.)*"`;
const body = (src, name) => new RegExp(String.raw`\n  name: ${name},\n  parameters: \[\],\n  result: [^\n]+,\n  body: ([^\n]*)\n`).exec(src)?.[1] ?? refuse("skill.form", `no ${name} in the writer's form`);
const strings = (text) => [...text.matchAll(new RegExp(STRING, "g"))].map((m) => unliteral(m[0].slice(1, -1)));

/** Reads a module `writeSkill` wrote. Anything else is refused. */
export function readSkill(text) {
  const src = String(text ?? "").replace(/\r\n/g, "\n");
  const module = /^\\begin\{lexlean\}\{([A-Za-z0-9]+)\}/.exec(src)?.[1] ?? refuse("skill.form", "not a LexLean module");
  const steps = [...body(src, "steps").matchAll(new RegExp(String.raw`\(record SkillStep \{tool := (${STRING}), input := (${STRING})\}\)`, "g"))].map((m) => ({ tool: unliteral(m[1].slice(1, -1)), input: unliteral(m[2].slice(1, -1)) }));
  const examples = [...body(src, "examples").matchAll(new RegExp(String.raw`\(record SkillExample \{goal := (${STRING}), applies := ([01])\}\)`, "g"))].map((m) => ({ goal: unliteral(m[1].slice(1, -1)), applies: m[2] === "1" }));
  const skill = { module, when: strings(body(src, "when"))[0] ?? "", words: strings(body(src, "words")), steps, examples };
  let again = null;
  try { again = writeSkill(skill); } catch { /* refused below */ }
  if (again !== src.replace(/\n*$/, "\n")) refuse("skill.form", "not a skill in the writer's form");
  return skill;
}

/** True when a path is where a skill module lives: a project's app/src/<Name>Skill.lex.tex. */
export const isSkillPath = (path) => /(^|\/)app\/src\/[A-Z][A-Za-z0-9]{0,40}Skill\.lex\.tex$/.test(path);

/**
 * The steps a run that succeeded took, kept for a skill: each write-class call that ran and did not fail, in order,
 * with consecutive patches of one surface joined into one (the attempts that were refused never ran, so are not here),
 * then the checks that passed. Reads, diffs and checkpoints are left out: the skill knows where it is going.
 */
export function stepsOf(calls, effectOf) {
  const kept = [];
  for (const c of calls) {
    if (c.answer !== "ok" || (c.result && typeof c.result === "object" && "error" in c.result)) continue;
    if (c.by === "harness") continue; // a repair's own calls (agent-tools.mjs repairAfter) are not the run's steps
    if (["checkpoint", "restore", "diff", "skill.run", "remember", "plugins.install"].includes(c.name)) continue;
    const check = c.name === "prism.check" || c.name === "lexlean_check" || c.name === "prism.build";
    if (check && c.result?.status !== 0) continue;
    if (!check && effectOf(c.name) !== "write") continue;
    const last = kept.at(-1);
    if (c.name === "surface.patch" && last?.name === "surface.patch" && last.input.path === c.input.path) {
      last.input = { ...last.input, patches: [...last.input.patches, ...c.input.patches] };
      continue;
    }
    kept.push({ name: c.name, input: structuredClone(c.input ?? {}) });
  }
  return kept;
}

/**
 * The steps as a skill's, with each literal the learner named turned into a variable: `vars` maps a variable's name to
 * the literal text it replaces (`{ title: "Habits" }` makes every "Habits" in an input {{title}}).
 */
export function generalise(steps, vars = {}) {
  const order = Object.entries(vars).filter(([k, v]) => /^[a-z][a-z0-9]{0,23}$/.test(k) && typeof v === "string" && v.length >= 2).sort((a, b) => b[1].length - a[1].length);
  return steps.map((s) => {
    let text = JSON.stringify(s.input);
    for (const [name, value] of order) text = text.split(JSON.stringify(value).slice(1, -1)).join(`{{${name}}}`);
    return { tool: s.name, input: text };
  });
}
