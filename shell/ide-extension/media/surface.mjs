// Surfaces (docs/AGENTS-INSIDE.md section 8): an interface as LexLean data, the same for Hologram and for every app in it.
//
// A surface is a LexLean module whose one definition `surface : List SurfaceElement` lists the interface's elements in
// order, each { id, parent, slot, text, variant, action }: a flat tree, each element naming its parent (Playground's
// "world" shape, which makes a move one field and a keyed redraw trivial). `slot` is a component of Prism's design
// catalogue (prism-code design, 0.11.14), so every surface is drawn by prism.css exactly as a hand-written Prism page
// is, and passes its design rules by construction; `variant` is that component's own variant; `action` is a request
// line the app's model answers (prism.invoke), never code.
//
// Nothing here is a second source: the module's text is the surface. `writeSurface` writes it in one canonical form,
// `readSurface` reads that form back (and refuses anything else), and LexLean checks it like any module. Q and the
// person change a surface only by patches (`applyPatch`), which the writer turns back into the module's text: what
// lands on a branch is LexLean, as the source rule requires (HK-71).

const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };

/**
 * The components a surface may use: Prism's catalogue names, the element each is drawn as (one the catalogue allows
 * for it), the attribute its variant sets and the variants it has, and whether it may hold children, text or an action.
 * Two plain elements, heading and text, are the page's own words in the catalogue's typography.
 */
export const CATALOG = Object.freeze({
  page: { tag: "main", kids: true },
  // A plain container, for a screen drawn inside a page that already has its <main> (a settings pane, a dialog's body).
  group: { tag: "div", kids: true, plain: true },
  toolbar: { tag: "header", kids: true },
  card: { tag: "section", kids: true, attr: "data-variant", variants: ["default", "muted"] },
  "card-header": { tag: "div", kids: true },
  "card-title": { tag: "h3", text: true },
  "card-description": { tag: "p", text: true },
  "card-content": { tag: "div", kids: true },
  "card-footer": { tag: "div", kids: true },
  list: { tag: "ul", kids: true },
  "list-item": { tag: "li", text: true, kids: true },
  button: { tag: "button", text: true, action: true, dom: true, attr: "data-variant", variants: ["default", "destructive", "outline", "secondary", "ghost", "link", "brand"] },
  // Forms: the page's controls in the catalogue's words. A control's element id is its DOM id too, so a label, a test
  // or the host finds it by name. A button with no action inside a form submits that form; the host answers the submit.
  form: { tag: "form", kids: true, plain: true, dom: true },
  label: { tag: "label", text: true, kids: true },
  input: { tag: "input", text: true, placeholder: true, dom: true, attr: "type", variants: ["text", "password", "number", "url", "search"] },
  select: { tag: "select", kids: true, dom: true, only: "option" },
  option: { tag: "option", text: true, action: true, value: true, plain: true, within: "select" },
  badge: { tag: "span", text: true, attr: "data-variant", variants: ["default", "secondary", "destructive", "outline", "ghost", "link", "success", "brand", "chip"] },
  stat: { tag: "div", kids: true, attr: "data-tone", variants: ["default", "success", "destructive", "brand"] },
  "stat-label": { tag: "p", text: true },
  "stat-value": { tag: "p", text: true },
  alert: { tag: "div", kids: true, attr: "data-variant", variants: ["default", "destructive", "success"] },
  "alert-title": { tag: "p", text: true },
  "alert-description": { tag: "p", text: true },
  empty: { tag: "div", text: true, kids: true },
  separator: { tag: "hr" },
  heading: { tag: "h2", text: true, plain: true },
  subheading: { tag: "h3", text: true, plain: true },
  text: { tag: "p", text: true, plain: true },
  // Where the page's host draws what it owns and the model does not yet hold (a live form, a list of the person's
  // keys): the surface places it, names it by its id, and never draws into it; a redraw leaves what is in it alone.
  region: { tag: "div", plain: true },
});

const ID = /^[a-z][a-z0-9-]{0,47}$/;
const MODULE = /^[A-Z][A-Za-z0-9]{0,62}$/;
const FIELDS = ["id", "parent", "slot", "text", "variant", "action"];
const TEXT_MOST = 2000;
const ACTION = /^[^\n\r]{1,400}$/;

/** A LexLean string literal: backslash, quote and newline escaped; any other control character refused. */
function literal(s) {
  if (/[\u0000-\u0009\u000b-\u001f\u007f]/.test(s)) refuse("surface.text", "a surface's text holds no control character but a line break");
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, "\\\"").replace(/\n/g, "\\n")}"`;
}
const unliteral = (s) => s.replace(/\\(["\\n])/g, (_, c) => (c === "n" ? "\n" : c));

/** Checks a surface's elements: one root, every parent before its children, the catalogue's rules. Gives them. */
export function checkSurface(elements) {
  if (!Array.isArray(elements) || elements.length === 0) refuse("surface.empty", "a surface has at least its root");
  const seen = new Map();
  elements.forEach((e, i) => {
    for (const f of FIELDS) if (typeof e?.[f] !== "string") refuse("surface.field", `element ${i} has no ${f}`);
    if (!ID.test(e.id)) refuse("surface.id", `${JSON.stringify(e.id)} is not an element id (a-z, 0-9 and -, from a letter)`);
    if (seen.has(e.id)) refuse("surface.id", `${e.id} is there twice`);
    const c = CATALOG[e.slot] ?? refuse("surface.slot", `${JSON.stringify(e.slot)} is not a component a surface may use: ${Object.keys(CATALOG).join(", ")}`);
    if (i === 0 ? e.parent !== "" : !seen.has(e.parent)) refuse("surface.parent", i === 0 ? "the first element is the root, with no parent" : `${e.id}'s parent ${JSON.stringify(e.parent)} is not before it`);
    if (i > 0 && !CATALOG[seen.get(e.parent).slot].kids) refuse("surface.parent", `${seen.get(e.parent).slot} ${e.parent} holds no elements`);
    if (i > 0 && CATALOG[seen.get(e.parent).slot].only && CATALOG[seen.get(e.parent).slot].only !== e.slot) refuse("surface.parent", `${seen.get(e.parent).slot} ${e.parent} holds only ${CATALOG[seen.get(e.parent).slot].only}s`);
    if (c.within && seen.get(e.parent)?.slot !== c.within) refuse("surface.parent", `${e.slot} ${e.id} belongs in a ${c.within}`);
    checkFields(e, i);
    seen.set(e.id, e);
  });
  return elements;
}

/**
 * The checks of one element's own fields (text, variant, action) against its component, which checkSurface makes of
 * every element. A renderer that has checked a surface whole checks again only the elements whose fields changed.
 */
export function checkFields(e, i) {
  for (const f of FIELDS) if (typeof e?.[f] !== "string") refuse("surface.field", `element ${i} has no ${f}`);
  const c = CATALOG[e.slot] ?? refuse("surface.slot", `${JSON.stringify(e.slot)} is not a component a surface may use: ${Object.keys(CATALOG).join(", ")}`);
  if (e.text !== "" && !c.text) refuse("surface.text", `${e.slot} ${e.id} holds no text`);
  if (e.text.length > TEXT_MOST) refuse("surface.text", `${e.id}'s text is over ${TEXT_MOST} characters`);
  if (e.variant !== "" && !(c.variants ?? []).includes(e.variant)) refuse("surface.variant", `${e.slot} has ${c.variants ? `the variants ${c.variants.join(", ")}` : "no variant"}, not ${JSON.stringify(e.variant)}`);
  if (e.action !== "" && !(c.action && ACTION.test(e.action))) refuse("surface.action", c.action ? `${e.id}'s action is one request line` : `${e.slot} ${e.id} takes no action`);
  return e;
}

/**
 * The surface module's text, in LexLean's one canonical spelling (lexlean fmt --check accepts it as written): the
 * structure's fields one a line, the definition's body one expression, a cons per element ending in nil.
 */
export function writeSurface({ module, elements }) {
  if (!MODULE.test(module ?? "")) refuse("surface.module", `${JSON.stringify(module)} is not a module name`);
  checkSurface(elements);
  const record = (e) => `(record SurfaceElement {${FIELDS.map((f) => `${f} := ${literal(e[f])}`).join(", ")}})`;
  const body = elements.reduceRight((rest, e) => `(cons ${record(e)} ${rest})`, "(nil SurfaceElement)");
  return [
    `\\begin{lexlean}{${module}}`,
    "\\useglossary{lexlean.std.bool@1.2.0}",
    "\\useglossary{lexlean.std.nat@1.2.0}",
    "\\useglossary{prism.arch@1.0.0}",
    "\\title{Text application model}",
    "\\begin{semanticmodule}",
    "structure{",
    "  name: SurfaceElement,",
    "  type_parameters: [],",
    "  parameters: [],",
    "  fields: [",
    FIELDS.map((f) => `    {name: ${f}, type: String}`).join(",\n"),
    "  ]",
    "}",
    "",
    "definition{",
    "  name: surface,",
    "  parameters: [],",
    "  result: (List SurfaceElement),",
    `  body: ${body}`,
    "}",
    "\\end{semanticmodule}",
    "\\end{lexlean}",
    "",
  ].join("\n");
}

const STRING = String.raw`"(?:[^"\\]|\\.)*"`;
const RECORD = new RegExp(String.raw`\(record SurfaceElement \{` + FIELDS.map((f) => `${f} := (${STRING})`).join(", ") + String.raw`\}\)`, "g");

/** Reads a module `writeSurface` wrote: { module, elements }. Anything else is refused: the writer's form is the one form. */
export function readSurface(text) {
  const src = String(text ?? "").replace(/\r\n/g, "\n");
  const module = /^\\begin\{lexlean\}\{([A-Za-z0-9]+)\}/.exec(src)?.[1] ?? refuse("surface.form", "not a LexLean module");
  const body = /^  body: (\(cons .*)$/m.exec(src)?.[1] ?? refuse("surface.form", "no surface definition in the writer's form");
  const elements = [...body.matchAll(RECORD)].map((m) => Object.fromEntries(FIELDS.map((f, i) => [f, unliteral(m[i + 1].slice(1, -1))])));
  let again = null;
  try { again = writeSurface({ module, elements }); } catch { /* refused below */ }
  if (again !== src.replace(/\n*$/, "\n")) refuse("surface.form", "not a surface in the writer's form: change it with surface.patch, which keeps it so");
  return { module, elements };
}

/** True when `text` is a surface module (by its definition), whether or not it is in the writer's form. */
export const isSurface = (text) => /\n  name: surface,\n  parameters: \[\],\n  result: \(List SurfaceElement\),\n/.test(String(text ?? "").replace(/\r\n/g, "\n"));

/**
 * One patch, or a list applied in order, to a surface's elements; gives the new list (the old one is not changed).
 *   { set: id, field: "text" | "variant" | "action" | "slot", value }
 *   { add: element, after?: id }      a new element; placed after `after`'s subtree, or as its parent's last child
 *   { move: id, parent, after?: id }  the element and everything under it
 *   { remove: id }                    the element and everything under it
 * The result is checked whole: a patch that would break the surface is refused and nothing changes.
 */
export function applyPatch(elements, patch) {
  let list = elements.map((e) => ({ ...e }));
  for (const p of Array.isArray(patch) ? patch : [patch]) list = applyOne(list, p);
  return checkSurface(list);
}

function subtree(list, id) {
  const ids = new Set([id]);
  for (const e of list) if (ids.has(e.parent)) ids.add(e.id);
  return list.filter((e) => ids.has(e.id));
}

function placeAt(list, block, parent, after) {
  const anchor = after ? list.find((e) => e.id === after) ?? refuse("surface.missing", `no element ${after}`) : null;
  if (anchor && anchor.parent !== parent) refuse("surface.parent", `${after} is not a child of ${parent}`);
  // A subtree is contiguous (each element follows its parent's subtree), so its last element ends it.
  if (!anchor && !list.some((e) => e.id === parent)) refuse("surface.missing", `no element ${parent}`);
  const last = subtree(list, anchor ? anchor.id : parent).at(-1);
  const at = list.indexOf(last) + 1;
  return [...list.slice(0, at), ...block, ...list.slice(at)];
}

function applyOne(list, p) {
  if (list.length === 0 && !p?.add) refuse("surface.empty", "a new surface starts by adding its root");
  const find = (id) => list.find((e) => e.id === id) ?? refuse("surface.missing", `no element ${id}`);
  if (typeof p?.set === "string") {
    if (!["text", "variant", "action", "slot"].includes(p.field)) refuse("surface.patch", "set changes text, variant, action or slot");
    find(p.set);
    return list.map((e) => (e.id === p.set ? { ...e, [p.field]: String(p.value ?? "") } : e));
  }
  if (p?.add && typeof p.add === "object") {
    const e = { id: "", parent: "", slot: "", text: "", variant: "", action: "", ...p.add };
    if (list.some((x) => x.id === e.id)) refuse("surface.id", `${e.id} is there already`);
    if (list.length === 0) return e.parent === "" ? [e] : refuse("surface.parent", "a new surface starts with its root, whose parent is \"\"");
    return placeAt(list, [e], e.parent, p.after);
  }
  if (typeof p?.move === "string") {
    const block = subtree(list, find(p.move).id);
    if (block.some((e) => e.id === p.parent)) refuse("surface.parent", `${p.move} cannot move under itself`);
    const rest = list.filter((e) => !block.includes(e));
    block[0] = { ...block[0], parent: String(p.parent ?? "") };
    return placeAt(rest, block, block[0].parent, p.after);
  }
  if (typeof p?.remove === "string") {
    if (list[0].id === p.remove) refuse("surface.parent", "the root stays");
    const gone = new Set(subtree(list, find(p.remove).id).map((e) => e.id));
    return list.filter((e) => !gone.has(e.id));
  }
  return refuse("surface.patch", `${JSON.stringify(p)} is not a patch: set, add, move or remove`);
}

/** What a surface draws, as Q and the person both see it: each element with its children, by id. */
export function treeOf(elements) {
  const nodes = new Map(elements.map((e) => [e.id, { ...e, children: [] }]));
  for (const e of elements.slice(1)) nodes.get(e.parent).children.push(nodes.get(e.id));
  return nodes.get(elements[0].id);
}
