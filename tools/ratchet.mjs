// The shrink-only ratchet: counts the places hand-written code decides, outside the models, and fails when an
// area's count is above its ceiling in tools/ratchet/ceilings.json. A decision that belongs to Hologram is meant
// to be a proved word of a model; this holds the hand-written remainder to "no more than today".
//
//   node tools/ratchet.mjs            count, compare, exit 1 naming each area over its ceiling
//   node tools/ratchet.mjs --lower    write each ceiling down to today's count; never raises one
//   node tools/ratchet.mjs --files    also print the count of every file, largest first
//   node tools/ratchet.mjs --base <ref>   also fail when a ceiling is above <ref>'s, or an area is new since <ref>
//
// How the count is taken is in docs/RATCHET.md. It is a fixed rule over text, not a parse.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const CEILINGS = "tools/ratchet/ceilings.json";
export const SCHEMA = "hologram/ratchet/1";

/** Hand-written source by extension, and the language rule that reads it. */
const LANGUAGE = { mjs: "js", js: "js", cjs: "js", ts: "js", tsx: "js", rs: "rust", py: "python" };

/** Not counted: written by a tool, taken from another project, or never shipped as part of Hologram deciding. */
export const NOT_COUNTED = [
  /\.bundle\.mjs$/, // written by shell/bundle.mjs
  /(^|\/)vendor\//, // other projects' code, pinned
  /(^|\/)generated\//, // projected from a model
  /(^|\/)app\/view\//, // prism-code's template view
  /(^|\/)\.wrangler\//, // a deploy tool's output
  /(^|\/)(test|fixtures|bench|spike)\//, // tests, their inputs, measurements and trials
];

export const counted = (path) => path.split(".").pop() in LANGUAGE && !NOT_COUNTED.some((re) => re.test(path));
export const areaOf = (path) => (path.includes("/") ? path.split("/")[0] : ".");

/** The text with comments and the insides of string literals blanked, so a word in prose is never counted. */
export function codeOf(text, language) {
  const quotes = language === "js" ? ["`", '"', "'"] : language === "python" ? ['"""', "'''", '"', "'"] : ['"'];
  const line = language === "python" ? "#" : "//";
  let out = "", i = 0;
  while (i < text.length) {
    if (text.startsWith(line, i)) { while (i < text.length && text[i] !== "\n") i++; continue; }
    if (language !== "python" && text.startsWith("/*", i)) { const end = text.indexOf("*/", i + 2); i = end < 0 ? text.length : end + 2; out += " "; continue; }
    const quote = quotes.find((q) => text.startsWith(q, i));
    if (quote) {
      i += quote.length;
      while (i < text.length && !text.startsWith(quote, i)) i += text[i] === "\\" ? 2 : 1;
      i += quote.length; out += '""'; continue;
    }
    out += text[i++];
  }
  return out;
}

/** What counts as one decision, per language: a branch keyword or a choosing operator. */
const DECISION = {
  js: /\b(?:if|case|while)\b|&&|\|\||\?\?|\s\?\s/g,
  rust: /\b(?:if|match|while)\b|&&|\|\|/g,
  python: /\b(?:if|elif|while|and|or)\b/g,
};

export const decisionsIn = (text, language) => (codeOf(text, language).match(DECISION[language]) ?? []).length;

/** Each area's count, from path and text pairs. */
export function countAreas(files) {
  const areas = {};
  for (const [path, text] of files) {
    if (!counted(path)) continue;
    areas[areaOf(path)] = (areas[areaOf(path)] ?? 0) + decisionsIn(text, LANGUAGE[path.split(".").pop()]);
  }
  return areas;
}

/** The areas that fail: over their ceiling, or with no ceiling at all. */
export function over(areas, ceilings) {
  return Object.entries(areas)
    .filter(([area, count]) => !(area in ceilings) || count > ceilings[area])
    .map(([area, count]) => ({ area, count, ceiling: ceilings[area] ?? null }));
}

/** The gate shown to fail before it is trusted: a planted decision must be counted, and must be refused. */
export function selfCheck(files) {
  const failures = [];
  const expect = (what, got, want) => { if (got !== want) failures.push(`${what}: got ${got}, want ${want}`); };
  expect("a branch and a choosing operator", decisionsIn("if (a && b) { c(); }", "js"), 2);
  expect("words in a comment and a string", decisionsIn('// if a || b\nconst s = "if x && y"; /* while */', "js"), 0);
  expect("a ternary, not optional chaining", decisionsIn("const v = a ? b?.c : d;", "js"), 1);
  expect("rust", decisionsIn('match x { _ if y || z => 1, _ => 2 } // if\nlet s = "a && b";', "rust"), 3);
  expect("python", decisionsIn("if a and b:  # or c\n    s = 'if x or y'\nelif c: pass", "python"), 3);
  const base = countAreas([["shell/a.mjs", "if (x) y();"]]);
  const planted = countAreas([["shell/a.mjs", "if (x) y(); if (z) w();"]]);
  expect("a planted decision over the ceiling is refused", over(planted, base).length, 1);
  expect("an area with no ceiling is refused", over({ fresh: 1 }, {}).length, 1);
  expect("the same count passes", over(base, base).length, 0);
  expect("generated and vendored code is not counted", Object.keys(countAreas([["shell/x.bundle.mjs", "if (a) b();"], ["shell/vendor/v.mjs", "if (a) b();"]])).length, 0);
  if (!files.some(([path]) => path === "tools/ratchet.mjs")) failures.push("the gate does not count its own source");
  return failures;
}

function main() {
  const args = process.argv.slice(2);
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").filter(counted);
  const files = tracked.map((path) => [path, readFileSync(join(ROOT, path), "utf8")]);
  const failures = selfCheck(files);
  if (failures.length) { console.error(`ratchet: its own check failed, so it reports nothing:\n  ${failures.join("\n  ")}`); process.exit(2); }
  const record = JSON.parse(readFileSync(join(ROOT, CEILINGS), "utf8"));
  if (record.schema !== SCHEMA) { console.error(`ratchet: ${CEILINGS} is not ${SCHEMA}`); process.exit(2); }
  const areas = countAreas(files);
  if (args.includes("--files")) {
    const each = files.map(([path, text]) => [decisionsIn(text, LANGUAGE[path.split(".").pop()]), path]).sort((a, b) => b[0] - a[0]);
    for (const [count, path] of each) console.log(`${String(count).padStart(6)}  ${path}`);
  }
  if (args.includes("--lower")) {
    const raised = over(areas, record.ceilings);
    if (raised.length) { console.error(`ratchet: --lower never raises a ceiling; over: ${raised.map((r) => r.area).join(", ")}`); process.exit(1); }
    record.ceilings = Object.fromEntries(Object.keys(areas).sort().map((area) => [area, areas[area]]));
    writeFileSync(join(ROOT, CEILINGS), `${JSON.stringify(record, null, 1)}\n`);
  }
  for (const area of Object.keys(areas).sort()) console.log(`${area}: ${areas[area]} of ${record.ceilings[area] ?? "no ceiling"}`);
  const failed = over(areas, record.ceilings);
  if (args.includes("--base")) {
    // Shrink-only: against the base's ceilings, this branch's may be lower or the same, never higher or more.
    const ref = args[args.indexOf("--base") + 1];
    let was = null;
    try { was = JSON.parse(execFileSync("git", ["show", `${ref}:${CEILINGS}`], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })).ceilings; } catch { /* the base has no ratchet yet: nothing to compare */ }
    for (const f of was ? over(record.ceilings, was) : []) {
      failed.push(f);
      console.error(f.ceiling === null ? `ratchet: ${f.area} is a new area since ${ref}` : `ratchet: the ceiling of ${f.area} is raised from ${f.ceiling} to ${f.count} since ${ref}; a ceiling only goes down`);
    }
  }
  for (const f of over(areas, record.ceilings)) {
    console.error(f.ceiling === null
      ? `ratchet: ${f.area} has hand-written deciding code and no ceiling in ${CEILINGS}`
      : `ratchet: ${f.area} decides in ${f.count} places, ${f.count - f.ceiling} over its ceiling of ${f.ceiling}. Move the decision into a model, or remove as many elsewhere in ${f.area}.`);
  }
  console.log(`ratchet: ${files.length} files, ${Object.values(areas).reduce((a, b) => a + b, 0)} decisions, ${failed.length ? "over" : "within"} the ceilings`);
  process.exit(failed.length ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
