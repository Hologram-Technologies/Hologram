// LexLean module identities (UOR-Foundation/lexlean PR 651, proposed, not yet accepted by its maintainer): two BLAKE3
// labels for each semantic module of a kernel, read from the pinned kernel's own snapshot, so nothing is run to get them.
//
//   module κ  the label of the module's code-module tree, canonical S-expressions under the mapping lexlean/ccmas/1.
//             It is of the module's body alone: other modules, the layout of its source, and its glossaries do not
//             change it.
//   linked κ  the label of a lexlean/linked/1 record: the body's κ, the glossaries it uses, and the linked κ of each
//             module it imports. It changes when its body, a glossary, or something it imports changes, and only then.
//
// Each format names its version (lexlean/ccmas/1, lexlean/linked/1, and the semantic module's own spec, which the tree
// states), so a pinned consumer sees a change of format as a change of label, never a silent one. The encoder is held
// to the vectors of the reference kernel's kernel/EXAMPLE.md (test/lexlean-labels.test.mjs).
import { kappa } from "./hash.mjs";

export const MAPPING = "lexlean/ccmas/1";
export const LINKED = "lexlean/linked/1";
const encoder = new TextEncoder();
const LABEL = /^blake3:[0-9a-f]{64}$/;

const refuse = (message) => { throw Object.assign(new Error(message), { code: "lexlean.label" }); };
const bytes = (text) => encoder.encode(text);
const concat = (parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const OPEN = bytes("("), CLOSE = bytes(")"), SPACE = bytes(" ");

/** An atom: its length in bytes, a colon, its bytes. */
export const atom = (content) => { const data = typeof content === "string" ? bytes(content) : content; return concat([bytes(`${data.length}:`), data]); };
/** A list: its parts between parentheses, one space apart. */
export const listed = (parts) => concat([OPEN, ...parts.flatMap((p, i) => (i ? [SPACE, p] : [p])), CLOSE]);

// Bytewise order of UTF-8, as the reference sorts keys and names.
const compareBytes = (a, b) => { const x = bytes(a), y = bytes(b); for (let i = 0; i < Math.min(x.length, y.length); i += 1) if (x[i] !== y[i]) return x[i] - y[i]; return x.length - y.length; };

function encode(value) {
  if (typeof value === "boolean") return listed([atom("bool"), atom(value ? "true" : "false")]);
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) refuse(`the module holds ${value}, which is no integer the tree can state exactly`);
    return listed([atom("int"), atom(String(value))]);
  }
  if (typeof value === "string") return listed([atom("str"), atom(value)]);
  if (Array.isArray(value)) return listed([atom("list"), ...value.map(encode)]);
  if (value === null || typeof value !== "object") refuse(`the module holds ${value === null ? "null" : typeof value}, which the tree does not state`);
  const keys = Object.keys(value).sort(compareBytes);
  if (typeof value.kind === "string") return listed([atom("call"), atom(value.kind), ...keys.filter((k) => k !== "kind").map((k) => listed([atom(k), encode(value[k])]))]);
  return listed([atom("obj"), ...keys.map((k) => listed([atom(k), encode(value[k])]))]);
}

/** The code-module tree of a parsed semantic module ({ spec, declarations }). */
export function treeOf(module) {
  const keys = module && typeof module === "object" && !Array.isArray(module) ? Object.keys(module).sort() : [];
  if (keys.join() !== "declarations,spec" || typeof module.spec !== "string" || !Array.isArray(module.declarations)) refuse("the value is no semantic module: it is { spec, declarations } and nothing else");
  return listed([atom("mod"), atom(MAPPING), encode(module.spec), ...module.declarations.map(encode)]);
}

/** The module κ: the label of its tree. */
export const moduleKappa = (module) => kappa(treeOf(module));

/**
 * The lexlean/linked/1 record of a module: `body` its module κ, `glossaries` the glossaries it uses ("id@version"),
 * `imports` [[name, linked κ], ...]. Glossaries and imports are put in bytewise order; a repeated one is refused.
 */
export function linkedRecord({ body, glossaries = [], imports = [] }) {
  if (!LABEL.test(body)) refuse(`the body ${body} is no blake3 label`);
  const gloss = [...glossaries].sort(compareBytes);
  const imps = [...imports].sort((a, b) => compareBytes(a[0], b[0]));
  gloss.forEach((g, i) => { if (i && g === gloss[i - 1]) refuse(`the glossary ${g} is stated twice`); });
  imps.forEach(([name, label], i) => {
    if (i && name === imps[i - 1][0]) refuse(`the import ${name} is stated twice`);
    if (!LABEL.test(label)) refuse(`the import ${name} has no blake3 label`);
  });
  return listed([atom("linked"), atom(LINKED), listed([atom("body"), atom(body)]), listed([atom("glossary"), ...gloss.map(atom)]), ...imps.map(([name, label]) => listed([atom("import"), atom(name), atom(label)]))]);
}

/** Parses canonical S-expression bytes into nested arrays of Uint8Array atoms; refuses anything else or anything after. */
function parse(data, at = 0) {
  const fail = () => refuse("the bytes are no canonical S-expression");
  if (data[at] === 0x28) {
    const items = []; at += 1;
    while (data[at] !== 0x29) {
      if (items.length) { if (data[at] !== 0x20) fail(); at += 1; }
      if (at >= data.length) fail();
      const [node, next] = parse(data, at); items.push(node); at = next;
    }
    return [items, at + 1];
  }
  let n = 0, start = at;
  while (data[at] >= 0x30 && data[at] <= 0x39) { n = n * 10 + (data[at] - 0x30); at += 1; }
  if (at === start || data[at] !== 0x3a || (data[start] === 0x30 && at - start > 1) || at + 1 + n > data.length) fail();
  return [data.slice(at + 1, at + 1 + n), at + 1 + n];
}

/**
 * Whether bytes are a lexlean/linked/1 record (the reference's valid_linked, which conformsLinked judges): groups of
 * atoms that write back to those bytes; a body with a label; the glossaries in order, none twice; then the imports, each
 * a name and a label, in the order of their names, none twice. It judges the record's shape only: that a κ in it is the
 * true κ of the module it names is established by hashing what it names, not here.
 */
export function conformsLinked(written) {
  const data = typeof written === "string" ? bytes(written) : written;
  const text = (b) => new TextDecoder("utf-8", { fatal: true }).decode(b);
  try {
    const [node, end] = parse(data);
    if (end !== data.length || !Array.isArray(node) || node.length < 4) return false;
    if (!(node[0] instanceof Uint8Array) || text(node[0]) !== "linked" || !(node[1] instanceof Uint8Array) || text(node[1]) !== LINKED) return false;
    const groups = node.slice(2);
    if (!groups.every((g) => Array.isArray(g) && g.length && g.every((a) => a instanceof Uint8Array))) return false;
    const [body, glossary, ...imports] = groups.map((g) => g.map(text));
    if (body.length !== 2 || body[0] !== "body" || !LABEL.test(body[1])) return false;
    if (glossary[0] !== "glossary" || glossary.slice(1).some((g, i, all) => i && compareBytes(all[i - 1], g) >= 0)) return false;
    let above = null;
    for (const g of imports) {
      if (g.length !== 3 || g[0] !== "import" || !LABEL.test(g[2]) || (above !== null && compareBytes(above, g[1]) >= 0)) return false;
      above = g[1];
    }
    const again = linkedRecord({ body: body[1], glossaries: glossary.slice(1), imports: imports.map((g) => [g[1], g[2]]) });
    return again.length === data.length && again.every((b, i) => b === data[i]);
  } catch { return false; }
}

/**
 * Both labels of every module of a prism-code snapshot (its `modules`: name, semantic, glossary, imports), imports
 * first. Gives [{ name, kappa, linked }] in the snapshot's order; an import the snapshot does not hold, or a cycle,
 * is refused.
 */
export function labelsOf(snapshot) {
  const byName = new Map(snapshot.modules.map((m) => [m.name, m]));
  const linked = new Map(), visiting = new Set();
  const visit = (name) => {
    if (linked.has(name)) return linked.get(name);
    const m = byName.get(name);
    if (!m) refuse(`a module imports ${name}, which the snapshot does not hold`);
    if (visiting.has(name)) refuse(`the modules import one another in a cycle through ${name}`);
    visiting.add(name);
    const body = moduleKappa(m.semantic);
    const label = kappa(linkedRecord({ body, glossaries: m.glossary ?? [], imports: (m.imports ?? []).map((i) => [i, visit(i).linked]) }));
    visiting.delete(name);
    linked.set(name, { name, kappa: body, linked: label });
    return linked.get(name);
  };
  return snapshot.modules.map((m) => visit(m.name));
}
