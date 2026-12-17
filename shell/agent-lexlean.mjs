// LexLean in the editor (docs/HOLO-BUILD-PLAN.md, step 1.5): what LexLean says of a module as the person types it.
//
// The editor hands over a file's path and its text as it stands, saved or not. The project that holds the file is
// checked by LexLean alone (the pinned one, toolchain.mjs `lexlean`), with that text laid over the workspace's copy,
// and LexLean's own diagnostics come back with their places in the workspace and what each code means. Nothing is
// written, nothing is proved (Lean's kernel proves on a check or a build), and no model is called: it is the person's
// own file, read where it is.
const enc = new TextEncoder();
const CODE = /^LL[A-Z][0-9]{4}$/;
const joined = (...parts) => parts.filter((p) => p !== "" && p !== null && p !== undefined).join("/");

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const named = (message) => [...String(message).matchAll(/`([^`]+)`/g)].map((m) => m[1]);

/**
 * A diagnostic put where its cause is written, for the two the pinned LexLean places elsewhere
 * (docs/SELF-EDIT-STRESS.md; docs/LEXLEAN-IDE-TEST.md holds both as to-do tests of the toolchain):
 *   LLT4001, a name that is not bound: LexLean points at the first line of the declaration that uses it; the name's
 *            first use at or after that line, inside that declaration, is where it is written;
 *   LLR3005, an import of a module the project does not have: LexLean points at the manifest's first line; the
 *            module's own \importmodule line is where it is written.
 * Only in the module the editor handed over, whose text is known here, and only when the name is found: otherwise the
 * diagnostic is LexLean's as it was. One so placed says `placed: "shell"`, and keeps LexLean's place in `stated`.
 */
export function placed(d, rel, text) {
  if (text === null) return d;
  const lines = text.split("\n");
  const put = (line, column, length) => ({ ...d, path: rel, line: line + 1, column: column + 1, endLine: line + 1, endColumn: column + 1 + length, placed: "shell", stated: { path: d.path, line: d.line, column: d.column } });
  if (d.code === "LLT4001" && d.path === rel) {
    const [name] = named(d.message);
    if (!name) return d;
    const word = new RegExp(`(^|[^A-Za-z0-9_.'])${escaped(name)}(?![A-Za-z0-9_'])`);
    for (let i = d.line - 1; i < lines.length; i += 1) {
      const found = word.exec(lines[i]);
      if (found) return put(i, found.index + found[1].length, name.length);
      if (i > d.line - 1 && /^\}\s*$/.test(lines[i])) break; // the declaration ended
    }
    return d;
  }
  if (d.code === "LLR3005") {
    const [module, imported] = named(d.message);
    if (!imported || rel.split("/").pop() !== `${String(module).split(".").pop()}.lex.tex`) return d;
    const at = lines.findIndex((line) => line.includes(`\\importmodule{${imported}}`));
    return at < 0 ? d : put(at, lines[at].indexOf(imported), imported.length);
  }
  return d;
}

/** An editor's text laid over its file, or nothing where the file is read as it is saved. */
const laid = (path, text) => (typeof text === "string" ? [[path, enc.encode(text)]] : []);
const SNAPSHOT = ["snapshot", "--all"];

/**
 * `lexlean({ dir, args, overlay })` runs the pinned LexLean over the project at `dir` of the person's workspace and
 * gives { code, stdout, stderr, model } or null where there is no project. `explain(codes)` gives { explanations }.
 * `projectOf(path)` gives the folder of the project that holds a path, or null.
 * Gives check({ path, text }) -> { checked: false, reason } | { checked: true, ok, modules, diagnostics }, each
 * diagnostic { path, line, column, endLine, endColumn, code, severity, message, explanation }, lines and columns from 1.
 *
 * A file read as it is saved is asked for its snapshot first, the question the Preview asks (editorSnapshot): LexLean
 * gives one only for a model it accepts, and the project's saved files are most often the draft the Preview drew last,
 * so that answer is already held (toolchain.mjs lexleanOn) and no second pass waits in front of the next check. Where
 * there is none, or LexLean said anything beside it, it is asked for its check as before. Text being typed is checked.
 */
export function editorCheck({ lexlean, explain, projectOf }) {
  const meanings = new Map(); // a code's entry is a fact of the pinned LexLean: asked once
  return async function check({ path, text = null }) {
    const rel = String(path ?? "").replace(/^\/+/, "");
    if (rel === "" || rel.split("/").some((part) => part === ".." || part === ".")) return { checked: false, reason: "a path inside the workspace" };
    if (!rel.endsWith(".lex.tex")) return { checked: false, reason: "not a LexLean module" };
    const dir = await projectOf(rel);
    if (dir == null) return { checked: false, reason: "no Prism project holds this file" };
    const inProject = dir === "" ? rel : rel.slice(dir.length + 1);
    const overlay = laid(inProject, text);
    const held = overlay.length ? null : await lexlean({ dir, args: SNAPSHOT, overlay });
    if (held?.code === 0 && held.stderr === "") return { checked: true, ok: true, modules: JSON.parse(held.stdout).modules.map((m) => m.name), diagnostics: [] };
    const ran = await lexlean({ dir, args: ["--diagnostic-format", "json", "check", "--all"], overlay });
    if (!ran) return { checked: false, reason: "no Prism project holds this file" };
    let result = null;
    try { result = JSON.parse(ran.stdout); } catch { /* LexLean printed no command result */ }
    if (result?.spec !== "lexlean/command-result/1") return { checked: false, reason: String(ran.stderr || "LexLean gave no result").slice(0, 400) };
    const list = Array.isArray(result.diagnostics) ? result.diagnostics : [];
    const missing = [...new Set(list.map((d) => d?.code).filter((code) => CODE.test(code ?? "") && !meanings.has(code)))];
    if (missing.length && explain) {
      const said = await explain(missing).catch(() => null);
      for (const code of missing) meanings.set(code, said?.explanations?.[code] ?? null);
    }
    const diagnostics = list.map((d) => {
      const at = d.primary ?? {};
      return placed({
        path: joined(dir, ran.model, String(at.path ?? "")), code: String(d.code ?? ""), severity: d.severity === "warning" ? "warning" : "error", message: String(d.message ?? ""),
        line: at.line_start | 0 || 1, column: at.column_start | 0 || 1, endLine: at.line_end | 0 || at.line_start | 0 || 1, endColumn: at.column_end | 0 || at.column_start | 0 || 1,
        explanation: meanings.get(d.code) ?? null,
      }, rel, typeof text === "string" ? text : null);
    });
    return { checked: true, ok: result.success === true, modules: Array.isArray(result.modules) ? result.modules : [], diagnostics };
  };
}

/**
 * LexLean's semantic snapshot of the project that holds `path`, with `text` laid over that file when given: the
 * model as LexLean checked it, which the live projection draws from (projection.mjs; docs/prompts/TAURI-GPUI-PROMPT.md
 * step 1c). One LexLean run gives both its word and the model, since `snapshot` is `check`'s own pipeline. Resolves
 * the snapshot, null when LexLean refuses the model (the page keeps its last good drawing), or undefined when no
 * project holds the path.
 */
export function editorSnapshot({ lexlean, projectOf }) {
  return async function snapshot({ path, text = null }) {
    const rel = String(path ?? "").replace(/^\/+/, "");
    if (!rel.endsWith(".lex.tex") || rel.split("/").some((part) => part === ".." || part === ".")) return undefined;
    const dir = await projectOf(rel);
    if (dir == null) return undefined;
    const inProject = dir === "" ? rel : rel.slice(dir.length + 1);
    const ran = await lexlean({ dir, args: SNAPSHOT, overlay: laid(inProject, text) });
    if (!ran) return undefined;
    if (ran.code !== 0) return null;
    try { return JSON.parse(typeof ran.stdout === "string" ? ran.stdout : new TextDecoder().decode(ran.stdout)); } catch { return null; }
  };
}
