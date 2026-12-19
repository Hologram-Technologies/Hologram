// require() of an ES module, as Node 22.12 and on do it: the module runs synchronously and require() gives its
// namespace. Here the module's text is rewritten to CommonJS by the positions es-module-lexer finds (the same lexer
// the ES loader uses): each static import becomes a require() of the same specifier, each export a getter on the
// namespace (so exports stay live: a value the module changes later is the value read), import.meta the module's own,
// `export *` every name of the other module but default. A module with top-level await cannot run synchronously:
// ERR_REQUIRE_ASYNC_MODULE, as in Node.
//
// Not as Node: an imported binding is the value at the time the import runs, not a live view of the other module (a
// cycle that reads a name before its module has set it sees undefined); and a module both required and imported is
// two instances, one from each loader.
import { parse } from "../vendor/es-module-lexer/lexer.minimal.js";

export const ESM_NAMESPACE = Symbol.for("holospace.esm.namespace");

const HEAD = [
  '"use strict";',
  // The module's own names (it may declare require, __dirname or __filename itself, as ES modules often do) live in a
  // block of their own below; what the rewrite needs is held under names of its own.
  "const __hrequire = require, __hfile = __filename, __hdir = __dirname;",
  "const __ns = module.exports = Object.create(null);",
  'Object.defineProperty(__ns, Symbol.toStringTag, { value: "Module" });',
  'Object.defineProperty(__ns, Symbol.for("holospace.esm.namespace"), { value: true });',
  "const __get = (key, read) => Object.defineProperty(__ns, key, { enumerable: true, configurable: true, get: read });",
  // A CommonJS module imported: its module.exports is the default export and its own names are named exports.
  'const __interop = (m) => (m !== null && m !== undefined && m[Symbol.for("holospace.esm.namespace")] ? m : Object.assign(Object.create(null), m, { default: m }));',
  'const __star = (m) => { for (const key of Object.keys(m)) if (key !== "default" && !Object.prototype.hasOwnProperty.call(__ns, key)) __get(key, () => m[key]); };',
].join(" ");

const DECLARATION = /^export\s+(?:async\s+function\s*\*?|function\s*\*?|class|const|let|var)\b/;
const BRACES = /^export\s*\{[^}]*$/;

/** `source`, an ES module at `filename`, as the body of a CommonJS module that gives the same namespace. */
export function esmToCommonJS(source, filename) {
  const [imports, exported] = parse(source, filename);
  const edits = [];
  const getters = [];
  const reexportSpans = [];
  let n = 0, meta = false;
  const quote = (name) => JSON.stringify(name);
  for (const i of imports) {
    if (i.d === -2) { edits.push([i.s, i.e, "__importMeta"]); meta = true; continue; }
    if (i.d !== -1) continue; // a dynamic import() is the loader's, as in any CommonJS module
    const statement = source.slice(i.ss, i.se);
    const id = `__i${n++}`;
    const load = `const ${id} = __interop(__hrequire(${quote(i.n)}));`;
    if (statement.startsWith("export")) {
      reexportSpans.push([i.ss, i.se]);
      let m;
      if ((m = /^export\s*\*\s*as\s+([\w$]+|"[^"]*"|'[^']*')\s*from/.exec(statement))) getters.push([m[1].replace(/^["']|["']$/g, ""), `${id}`]);
      else if (/^export\s*\*\s*from/.test(statement)) { edits.push([i.ss, i.se, `${load} __star(${id});`]); continue; }
      else if ((m = /^export\s*\{([^}]*)\}\s*from/.exec(statement))) {
        for (const part of m[1].split(",").map((p) => p.trim()).filter(Boolean)) {
          const [from, as = from] = part.split(/\s+as\s+/).map((x) => x.trim().replace(/^["']|["']$/g, ""));
          getters.push([as, `${id}[${quote(from)}]`]);
        }
      }
      edits.push([i.ss, i.se, load]);
      continue;
    }
    const clause = /^import\s*([\s\S]*?)\s*from\s*["']/.exec(statement)?.[1];
    if (clause === undefined) { edits.push([i.ss, i.se, `__hrequire(${quote(i.n)});`]); continue; }
    const binds = [];
    let rest = clause.trim();
    const def = /^([\w$]+)\s*(?:,|$)/.exec(rest);
    if (def) { binds.push(`const ${def[1]} = ${id}.default;`); rest = rest.slice(def[0].length).trim(); }
    const ns = /^\*\s*as\s+([\w$]+)/.exec(rest);
    if (ns) binds.push(`const ${ns[1]} = ${id};`);
    const named = /^\{([^}]*)\}/.exec(rest);
    if (named) {
      const pairs = named[1].split(",").map((p) => p.trim()).filter(Boolean).map((part) => {
        const [from, as = from] = part.split(/\s+as\s+/).map((x) => x.trim());
        return `${/^["']/.test(from) ? from : quote(from)}: ${as}`;
      });
      if (pairs.length) binds.push(`const { ${pairs.join(", ")} } = ${id};`);
    }
    edits.push([i.ss, i.se, `${load} ${binds.join(" ")}`]);
  }
  const insideReexport = (at) => reexportSpans.some(([a, b]) => at >= a && at < b);
  const removed = new Set();
  for (const e of [...exported].sort((a, b) => a.s - b.s)) {
    if (insideReexport(e.s)) continue;
    // `export { a, b as default, c }`: the default is one name of a list, exported like the others, not `export default <expression>`.
    const inList = e.n === "default" && Boolean(e.ln) && /^export\s*\{[^}]*$/.test(source.slice(source.lastIndexOf("export", e.s - 1), e.s));
    if (e.n === "default" && !inList) {
      const at = source.lastIndexOf("export", e.s - 1);
      if (e.ln && e.ls >= 0 && e.ls > e.e) { edits.push([at, e.e, ""]); getters.push(["default", e.ln]); }
      else { edits.push([at, e.e, "const __default ="]); getters.push(["default", "__default"]); }
      continue;
    }
    const local = e.ln ?? e.n;
    getters.push([e.n, local]);
    const at = source.lastIndexOf("export", (e.ls >= 0 ? e.ls : e.s) - 1);
    if (at < 0 || removed.has(at)) continue;
    const between = source.slice(at, e.ls >= 0 ? e.ls : e.s);
    if (BRACES.test(between)) {
      const close = source.indexOf("}", e.s);
      const end = source[close + 1] === ";" ? close + 2 : close + 1;
      edits.push([at, end, ""]);
      removed.add(at);
    } else if (DECLARATION.test(between)) {
      edits.push([at, at + "export".length, ""]);
      removed.add(at);
    }
  }
  edits.sort((a, b) => b[0] - a[0]);
  let body = source;
  for (const [s, e, text] of edits) body = body.slice(0, s) + text + body.slice(e);
  const lines = [HEAD];
  if (meta) lines.push('const __importMeta = { url: __hrequire("url").pathToFileURL(__hfile).href, filename: __hfile, dirname: __hdir, resolve: (s) => __hrequire("url").pathToFileURL(__hrequire.resolve(s)).href };');
  lines.push("{");
  // As Node marks a required namespace with a default export, for code compiled to CommonJS that reads it.
  if (getters.some(([name]) => name === "default") && !getters.some(([name]) => name === "__esModule")) getters.unshift(["__esModule", "true"]);
  for (const [name, read] of getters) lines.push(`__get(${quote(name)}, () => ${read});`);
  // One line of preamble, so the module's own lines keep their numbers in a stack trace.
  return `${lines.join(" ")}${body}
}`;
}

/** Whether `body`, which did not compile as a function body, compiles as an async one: its top-level await. */
export function isTopLevelAwait(body) {
  const params = ["exports", "require", "module", "__filename", "__dirname"];
  try { new Function(...params, body); return false; } catch { /* not as a plain body: perhaps as an async one */ }
  const AsyncFunction = (async () => {}).constructor;
  try { new AsyncFunction(...params, body); return true; } catch { return false; }
}
