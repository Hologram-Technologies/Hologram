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

/**
 * `lexlean({ dir, args, overlay })` runs the pinned LexLean over the project at `dir` of the person's workspace and
 * gives { code, stdout, stderr, model } or null where there is no project. `explain(codes)` gives { explanations }.
 * `projectOf(path)` gives the folder of the project that holds a path, or null.
 * Gives check({ path, text }) -> { checked: false, reason } | { checked: true, ok, modules, diagnostics }, each
 * diagnostic { path, line, column, endLine, endColumn, code, severity, message, explanation }, lines and columns from 1.
 */
export function editorCheck({ lexlean, explain, projectOf }) {
  const meanings = new Map(); // a code's entry is a fact of the pinned LexLean: asked once
  return async function check({ path, text = null }) {
    const rel = String(path ?? "").replace(/^\/+/, "");
    if (rel === "" || rel.split("/").some((part) => part === ".." || part === ".")) return { checked: false, reason: "a path inside the workspace" };
    if (!rel.endsWith(".lex.tex")) return { checked: false, reason: "not a LexLean module" };
    const dir = await projectOf(rel);
    if (dir === null || dir === undefined) return { checked: false, reason: "no Prism project holds this file" };
    const inProject = dir === "" ? rel : rel.slice(dir.length + 1);
    const ran = await lexlean({ dir, args: ["--diagnostic-format", "json", "check", "--all"], overlay: typeof text === "string" ? [[inProject, enc.encode(text)]] : [] });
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
      return {
        path: joined(dir, ran.model, String(at.path ?? "")), code: String(d.code ?? ""), severity: d.severity === "warning" ? "warning" : "error", message: String(d.message ?? ""),
        line: at.line_start | 0 || 1, column: at.column_start | 0 || 1, endLine: at.line_end | 0 || at.line_start | 0 || 1, endColumn: at.column_end | 0 || at.column_start | 0 || 1,
        explanation: meanings.get(d.code) ?? null,
      };
    });
    return { checked: true, ok: result.success === true, modules: Array.isArray(result.modules) ? result.modules : [], diagnostics };
  };
}
