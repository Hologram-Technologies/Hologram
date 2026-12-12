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
  // A rename: find is one hole and nothing else. A name the replace brings in that the rewritten text already holds
  // could be taken for that other one, and the module might still check: nothing is written.
  if (find.replace(HOLE, "") === "" && holesIn(find).length === 1) {
    const taken = (replace.replace(HOLE, " ").match(new RegExp("[" + N + "]+", "g")) ?? []).find((name) => regexOf(`{{?x}}`, { x: name }, "").test(part));
    if (taken) return fail("rewrite.ambiguous", `the text already holds a ${taken}`);
  }
  const fill = (groups) => replace.replace(HOLE, (_, name) => bound[name] ?? groups?.[name] ?? "");
  const mended = part.replace(regexOf(find, bound, "g"), (...a) => fill(typeof a[a.length - 1] === "object" ? a[a.length - 1] : {}));
  return { content: text.slice(0, from) + mended + text.slice(to), bound: { ...bound, ...(hits[0].groups ?? {}) }, times: hits.length };
}

// A rewrite step from two texts of one module (docs/Q-HARNESS.md). `rewriteFrom` takes the module as it failed a
// check, the diagnostics of that check, and the module as it then passed, and gives a skill with one rewrite step
// that turns the first text into the second, or says why not. It is text in, skill out: it runs no check and no
// model. The step is as small as the difference allows, and the names the module itself declares are holes, so the
// step can fit a module where those names differ:
//   - the lines that differ are compared token by token; the step covers the changed tokens and one or two tokens
//     around them, or, when the same small change is made several times, that one change;
//   - a name the diagnostics quote is a diagnostic hole; another declared name in `find` is a token hole; a declared
//     name that only the new text holds is bound from the declaration when the mistake's declaration can be found
//     (by a placed diagnostic's line, or by a name the diagnostics quote), and is otherwise kept as text;
//   - a quoted name replaced by one other name everywhere is a rename of that name.
// A candidate is returned only if `rewriteText` with it turns `before` into `after` exactly. That shows the step
// repeats this one change; whether it is right for another module is for the check there to say.
const TOKENS = /[A-Za-z0-9_'.]+|\s+|[^\sA-Za-z0-9_'.]/g;
const tokensOf = (text) => text.match(TOKENS) ?? [];
const isSpace = (t) => /^\s+$/.test(t), isName = (t) => /^[A-Za-z_][A-Za-z0-9_'.]*$/.test(t);
const SAID_LITTLE = new Set(["phase", "link", "semantic", "notation"]);
// Bounds: a module is at most the agent's file limit, 4 MiB; a step's find and its replace are each at most 400
// characters. It makes one step or none: none when the texts differ in a theorem (rewrite.theorem), when no one step
// gives the second text (rewrite.none), or when the diagnostic gives no word besides its code (rewrite.words).
// The lines that differ are compared token by token only when each side is at most 4000 tokens: one place is far
// smaller, and the comparison's table is the product of the two.
const MODULE_MOST = 4 * 1024 * 1024, STEP_MOST = 400, TOKENS_MOST = 4000;

/** What changed between two token lists: [{ a, aEnd, b, bEnd }], a's [a, aEnd) became b's [b, bEnd). */
function editsOf(A, B) {
  const n = A.length, m = B.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0, open = null;
  const close = () => { if (open) { out.push({ ...open, aEnd: i, bEnd: j }); open = null; } };
  while (i < n || j < m) {
    if (i < n && j < m && A[i] === B[j]) { close(); i++; j++; continue; }
    open ??= { a: i, b: j };
    if (j < m && (i === n || L[i][j + 1] >= L[i + 1][j])) j++; else i++;
  }
  close();
  return out;
}

/** The names a module declares: after `name:`, and the binders of a parameter list. */
function declaredIn(text) {
  const out = new Set();
  for (const m of text.matchAll(/(?:^|[{\s])name:\s*([A-Za-z_][A-Za-z0-9_']*)/gm)) out.add(m[1]);
  for (const m of text.matchAll(/[[,]\s*([A-Za-z_][A-Za-z0-9_']*)\s*:/g)) out.add(m[1]);
  return out;
}

/** Where a diagnostic hole binds: the quoted name with the two words before it, or after it when none come before. */
function saidAt(messages, name, hole) {
  for (const message of messages) {
    const at = message.indexOf("`" + name + "`"); if (at < 0) continue;
    const before = message.slice(0, at).split(" ").filter(Boolean).slice(-2), after = message.slice(at + name.length + 2).split(" ").filter(Boolean).slice(0, 2);
    const usable = (words) => words.length > 0 && !words.join(" ").includes("`") && !words.join(" ").includes("{{");
    if (usable(before)) return `${before.join(" ")} \`{{?${hole}}}\``;
    if (usable(after)) return `\`{{?${hole}}}\` ${after.join(" ")}`;
  }
  return null;
}

/**
 * A skill with one rewrite step that turns `before` into `after`, from the failed check's `diagnostics`
 * ([{ code, message, primary: { path, line_start } }]): { skill }, or { error, message } when none is found.
 */
export function rewriteFrom({ before, after, diagnostics = [] } = {}) {
  if (typeof before !== "string" || typeof after !== "string" || before === after) return fail("rewrite.same", "two different texts of one module are needed");
  if (!diagnostics.length || typeof diagnostics[0]?.code !== "string") return fail("rewrite.diagnostic", "the failed check's diagnostics are needed");
  if (before.length > MODULE_MOST || after.length > MODULE_MOST) return fail("rewrite.size", "a module is at most 4 MiB");
  const theorems = (text) => { const lines = text.split("\n"), all = declarationsOf(lines); return all === null ? null : all.filter((d) => lines[d.from].startsWith("theorem{")).map((d) => lines.slice(d.from, d.to + 1).join("\n")).join("\n\n"); };
  if (theorems(before) === null || theorems(before) !== theorems(after)) return fail("rewrite.theorem", "the two texts differ in a theorem, or a declaration has no end: no step is made that changes what the project states");
  const messages = diagnostics.map((d) => String(d?.message ?? "")), quoted = new Set(messages.flatMap((m) => [...m.matchAll(new RegExp("`([" + N + "]+)`", "g"))].map((x) => x[1])));
  const declared = declaredIn(before);
  const named = (t) => isName(t) && (quoted.has(t) || declared.has(t) || declared.has(t.split(".")[0]));
  const x = before.split("\n"), y = after.split("\n");
  let i = 0; while (i < x.length && i < y.length && x[i] === y[i]) i++;
  let p = x.length, q = y.length; while (p > i && q > i && x[p - 1] === y[q - 1]) { p--; q--; }
  // The declaration the change is in, and how a step can find it again: by a placed diagnostic's line, or by a name.
  const span = declarationAt(before, Math.min(i + 1, x.length)), same = (s) => s && span && s[0] === span[0] && s[1] === span[1];
  const placed = diagnostics.find((d) => Number.isInteger(lineOf(d)) && !UNPLACED.has(d?.code));
  const byLine = Boolean(placed) && same(declarationAt(before, lineOf(placed))), byName = byLine ? null : [...quoted].find((name) => same(declarationNamed(before, name))) ?? null;
  const inside = span && (byLine || byName) && p <= before.slice(0, span[1]).split("\n").length ? before.slice(span[0], span[1]) : null;

  /** A find and a replace as a step's input, the module's names made holes; `bindNew` binds new names from the declaration. */
  const stepOf = (find, replace, bindNew) => {
    const holes = {}, at = {}, hole = new Map(), letters = "abcdefghijklmnopqrstuvwxyz";
    const take = (name, kind) => { const h = letters[hole.size] ?? `h${hole.size}`; hole.set(name, h); holes[h] = kind; return h; };
    for (const t of tokensOf(find)) if (named(t) && !hole.has(t)) { if (quoted.has(t)) { const h = take(t, "diagnostic"), where = saidAt(messages, t, h); if (where) at[h] = where; } else take(t, "token"); }
    for (const t of tokensOf(replace)) {
      if (!named(t) || hole.has(t)) continue;
      if (quoted.has(t)) { const h = take(t, "diagnostic"), where = saidAt(messages, t, h); if (where) at[h] = where; continue; }
      if (!bindNew || !inside) continue;
      const T = tokensOf(inside), k = T.indexOf(t); if (k < 0) continue;
      let l = k - 1; while (l >= 0 && isSpace(T[l])) l--; let r = k + 1; while (r < T.length && isSpace(T[r])) r++;
      if (l < 0 || r >= T.length || named(T[l]) || named(T[r])) continue;
      const h = take(t, "declaration"); at[h] = `${T.slice(l, k).join("")}{{?${h}}}${T.slice(k + 1, r + 1).join("")}`;
    }
    const put = (text) => tokensOf(text).map((t) => (hole.has(t) ? `{{?${hole.get(t)}}}` : t)).join("");
    const input = { find: put(find), replace: put(replace), ...(Object.keys(holes).length ? { holes } : {}), ...(Object.keys(at).length ? { at } : {}) };
    if (inside) { input.scope = "declaration"; if (byName) { let h = hole.get(byName); if (!h) { h = take(byName, "diagnostic"); input.holes = holes; const where = saidAt(messages, byName, h); if (where) { at[h] = where; input.at = at; } } input.named = h; } }
    return input;
  };

  const candidates = [];
  // A rename: one quoted name became one other name, everywhere it stood.
  { const A = tokensOf(before), B = tokensOf(after), pairs = new Set();
    if (A.length === B.length) { for (let k = 0; k < A.length; k++) if (A[k] !== B[k]) pairs.add(`${A[k]}\n${B[k]}`);
      if (pairs.size === 1) { const [was, now] = [...pairs][0].split("\n"); if (quoted.has(was) && isName(now)) { const where = saidAt(messages, was, "a"); candidates.push({ find: "{{?a}}", replace: now, holes: { a: "diagnostic" }, ...(where ? { at: { a: where } } : {}) }); } } } }
  // The lines that differ, with the line after them for something to hold on to, token by token.
  const tail = p < x.length ? `\n${x[p]}` : "", A = tokensOf(x.slice(i, p).join("\n") + tail), B = tokensOf(y.slice(i, q).join("\n") + tail), edits = A.length > TOKENS_MOST || B.length > TOKENS_MOST ? [] : editsOf(A, B);
  const around = (first, last, k) => {
    let s = first.a, n = 0; while (s > 0 && n < k) { s--; if (!isSpace(A[s])) n++; }
    let e = last.aEnd; n = 0; while (e < A.length && n < k) { if (!isSpace(A[e])) n++; e++; }
    return [A.slice(s, e).join(""), B.slice(first.b - (first.a - s), last.bEnd + (e - last.aEnd)).join("")];
  };
  if (edits.length) {
    const each = edits.map((e) => around(e, e, 1));
    if (edits.length > 1 && each.every(([f, r]) => f === each[0][0] && r === each[0][1])) candidates.push(stepOf(each[0][0], each[0][1], true), stepOf(each[0][0], each[0][1], false));
    for (const k of [2, 1, 3]) { const [f, r] = around(edits[0], edits[edits.length - 1], k); if (f) candidates.push(stepOf(f, r, true), stepOf(f, r, false)); }
    candidates.push(stepOf(A.join(""), B.join(""), true), stepOf(A.join(""), B.join(""), false));
  }
  const PATH = "x.lex.tex", step = candidates.find((c) => c.find.length <= STEP_MOST && c.replace.length <= STEP_MOST && !checkRewrite({ path: PATH, ...c }) && rewriteText({ path: PATH, ...c }, before, diagnostics).content === after);
  if (!step) return fail("rewrite.none", "no one rewrite step turns the first text into the second");
  // The skill: the code and the message's own words say when it fits.
  const code = diagnostics[0].code, plain = messages[0].replace(/`[^`]*`/g, " ").toLowerCase();
  const said = [...new Set(plain.match(/[a-z][a-z0-9-]+/g) ?? [])].filter((w) => w.length >= 4 && w.length <= 24 && !SAID_LITTLE.has(w)).map((w, k) => [w, k]).sort((u, v) => v[0].length - u[0].length || u[1] - v[1]).slice(0, 3).map(([w]) => w);
  const mine = new Set([...declared, ...quoted].flatMap((name) => name.toLowerCase().split(".")));
  const words = [code.toLowerCase(), ...said.filter((w) => !mine.has(w))].filter((w, k, all) => WORD.test(w) && all.indexOf(w) === k);
  if (words.length < 2) return fail("rewrite.words", "the diagnostic says nothing but its code: a skill never fits on a code alone");
  const input = JSON.stringify({ path: "{{path}}", ...step });
  let sum = 2166136261; for (const ch of input) sum = Math.imul(sum ^ ch.codePointAt(0), 16777619) >>> 0;
  const cap = (w) => w[0].toUpperCase() + w.slice(1).replace(/[^A-Za-z0-9]/g, "");
  const module = `${words.map(cap).join("").slice(0, 28)}${sum.toString(16).padStart(8, "0").slice(0, 4).toUpperCase()}RepairSkill`;
  const skill = { module, when: `LexLean answers ${code}: ${messages[0].replace(/`[^`]*`/g, "a name").slice(0, 200)}`, words, steps: [{ tool: "rewrite", input }], examples: [{ goal: `${words.join(" ")} here`, applies: true }, { goal: "something else", applies: false }] };
  try { return { skill: checkSkill(skill) }; } catch (error) { return fail(error?.code ?? "skill.form", error?.message ?? "the skill could not be written"); }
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
