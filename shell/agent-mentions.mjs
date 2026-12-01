// Cursor's @ context, as pack items (docs/CURSOR-PARITY.md 1.4; HK-26). A mention says what the person pointed at;
// this turns it into the items buildPack puts to the context word one by one, so nothing a mention names reaches a
// prompt unless the word admits it: a folder's ignored or secret-bearing file is refused like a file named alone.
//
//   { file, lines? }   a file, or lines [from, to] of it (1-based, inclusive)
//   { folder }         the files under a folder, at most FOLDER_MOST, in path order
//   { code }           where a symbol is defined: a function, class, const, def, fn, func, type, or a LexLean
//                      definition or theorem; each place found, at most CODE_MOST, as its lines
//   { terminal }       the text the holospace's terminal printed last (the caller gives it; the IDE never does)
//   { diagnostics }    the IDE's problems: [{ path, line, severity, message }]
//   { git }            the agent branch's changes against the live tree it started from, and its checkpoints
//
// Searching for a symbol reads no ignored or secret-bearing file, so not even a line number comes from one.
import { filesOf } from "./agent-branch.mjs";
import { insideOf, isSecretClass, workspaceIgnores } from "./agent-context.mjs";

export const FOLDER_MOST = 50;
export const CODE_MOST = 5;
const BLOCK_MOST = 80;
const dec = new TextDecoder();
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Lines where `name` is defined, for each language this knows: a regular expression per file kind. */
function definitionOf(name) {
  const n = escape(name);
  return [
    [/\.(m?[jt]sx?|cjs)$/, new RegExp(`^\\s*(?:export\\s+(?:default\\s+)?)?(?:async\\s+)?(?:function\\*?\\s+${n}\\b|class\\s+${n}\\b|(?:const|let|var)\\s+${n}\\s*=|(?:interface|type|enum)\\s+${n}\\b)`)],
    [/\.py$/, new RegExp(`^\\s*(?:async\\s+)?(?:def|class)\\s+${n}\\b`)],
    [/\.rs$/, new RegExp(`^\\s*(?:pub(?:\\([^)]*\\))?\\s+)?(?:fn|struct|enum|trait|type|const|static|mod)\\s+${n}\\b`)],
    [/\.go$/, new RegExp(`^\\s*(?:func(?:\\s*\\([^)]*\\))?\\s+${n}\\b|type\\s+${n}\\b)`)],
    [/\.lex\.tex$/, new RegExp(`(?:^|[{,\\s])name:\\s*${n}\\s*[,}]`)],
    [/\.lean$/, new RegExp(`^\\s*(?:@\\[[^\\]]*\\]\\s*)?(?:private\\s+|protected\\s+)?(?:def|theorem|lemma|structure|inductive|abbrev|instance)\\s+${n}\\b`)],
  ];
}

/** The block a definition starts: back to the line that opens it (LexLean), on to the next blank line. */
function blockAt(lines, at, path) {
  let from = at;
  if (path.endsWith(".lex.tex")) while (from > 0 && !/^\w+\{/.test(lines[from]) && lines[from - 1].trim() !== "") from -= 1;
  let to = at;
  while (to + 1 < lines.length && to - from + 1 < BLOCK_MOST && lines[to + 1].trim() !== "") to += 1;
  return [from + 1, to + 1];
}

/** Where `name` is defined in the workspace: [{ path, lines }], at most CODE_MOST, ignored and secret files unread. */
export function findSymbol(vfs, name, { root = "/workspace" } = {}) {
  if (!/^[A-Za-z_$][\w$]{0,199}$/.test(String(name))) return [];
  const ignored = workspaceIgnores(vfs.fs, root);
  const kinds = definitionOf(name);
  const out = [];
  for (const [path, bytes] of [...filesOf(vfs, root)].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (out.length >= CODE_MOST) break;
    if (ignored(path) || isSecretClass(path)) continue;
    const re = kinds.find(([file]) => file.test(path))?.[1];
    if (!re) continue;
    const lines = dec.decode(bytes).split("\n");
    for (let i = 0; i < lines.length && out.length < CODE_MOST; i += 1) if (re.test(lines[i])) out.push({ path, lines: blockAt(lines, i, path) });
  }
  return out;
}

const diagnosticText = (list) => list.slice(0, 500).map((d) => `${String(d.path ?? "")}:${Number(d.line) || 0}: ${String(d.severity ?? "error")}: ${String(d.message ?? "").slice(0, 500)}`).join("\n");

/**
 * The pack items for a request's mentions. `branch` is the agent's branch (its files and its diff); `root` the
 * workspace. A mention this does not know is left out and named in `unknown`. Gives { items, files, unknown }:
 * `files` are the workspace paths the items name, which the rules' globs are matched against (HK-33).
 */
export function resolveMentions(mentions, { branch, root = "/workspace" }) {
  const items = [], unknown = [];
  const seen = new Set();
  const add = (item) => { const key = JSON.stringify(item.path !== undefined ? [item.path, item.lines ?? null] : [item.name]); if (!seen.has(key)) { seen.add(key); items.push(item); } };
  for (const m of mentions ?? []) {
    if (typeof m === "string") add({ path: m });
    else if (m && typeof m.file === "string") {
      const lines = Array.isArray(m.lines) && m.lines.length === 2 && m.lines.every((n) => Number.isSafeInteger(n) && n > 0) && m.lines[0] <= m.lines[1] ? [m.lines[0], m.lines[1]] : null;
      add(lines ? { path: m.file, lines } : { path: m.file });
    } else if (m && typeof m.folder === "string") {
      const rel = insideOf(root, m.folder);
      if (rel === null) { add({ path: m.folder }); continue; } // outside: the context word refuses it by name
      const under = [...filesOf(branch.vfs, root).keys()].filter((p) => !rel || p.startsWith(`${rel}/`)).sort().slice(0, FOLDER_MOST);
      for (const p of under) add({ path: p });
    } else if (m && typeof m.code === "string") {
      for (const at of findSymbol(branch.vfs, m.code, { root })) add({ path: at.path, lines: at.lines });
    } else if (m && typeof m.terminal === "string") add({ name: "@terminal", text: m.terminal.slice(-65536) });
    else if (m && Array.isArray(m.diagnostics)) add({ name: "@diagnostics", text: diagnosticText(m.diagnostics) });
    else if (m && m.git === true) {
      // The list of changes names paths only; each changed file's content comes as its own item, for the word.
      const diff = branch.diff();
      const changes = diff.map((d) => `${d.change} ${d.path}`).join("\n") || "no changes";
      const points = branch.checkpoints().map((c) => `${c.n}: ${c.note}`).join("\n");
      add({ name: "@git", text: `Changes on the agent's branch against the live tree:\n${changes}${points ? `\n\nCheckpoints:\n${points}` : ""}` });
      for (const d of diff.filter((c) => c.change !== "deleted").slice(0, FOLDER_MOST)) add({ path: d.path });
    } else unknown.push(m);
  }
  return { items, files: [...new Set(items.filter((i) => typeof i.path === "string").map((i) => i.path))], unknown };
}
