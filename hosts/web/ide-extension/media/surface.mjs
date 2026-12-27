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

// What a component may hold, carry and look like is the model's (model/foundation/interface/app/src/SurfaceRules.lex.tex).
// Each rule is here as its complete list of answers: the last number listed for each input, a line end, then one digit a
// question, 1 for yes. The model states each list beside the rule, and test/surface-rules.test.mjs holds these names and
// digits equal to the model's. A name's place is its number; the number after the last name stands for any other name.
export const SLOTS = Object.freeze(["",
  "page", "group", "toolbar", "card", "card-header", "card-title", "card-description", "card-content",
  "card-footer", "list", "list-item", "button", "form", "label", "input", "select", "option", "badge", "stat",
  "stat-label", "stat-value", "alert", "alert-title", "alert-description", "empty", "separator", "heading",
  "subheading", "text", "region",
]);
export const VARIANTS = Object.freeze([
  "", "default", "muted", "destructive", "outline", "secondary", "ghost", "link", "brand", "text", "password",
  "number", "url", "search", "success", "chip",
]);
export const ANSWERS = Object.freeze({
  // [the parent, or 0 for the root; the child]
  hold:
    "31 31\n" +
    "01111111111111111011111111111110011111111111111110111111111111100111111111111111101111111111111001111111111111" +
    "11101111111111111001111111111111111011111111111110011111111111111110111111111111100000000000000000000000000000" +
    "00000000000000000000000000000000000001111111111111111011111111111110011111111111111110111111111111100111111111" +
    "11111110111111111111100111111111111111101111111111111000000000000000000000000000000000011111111111111110111111" +
    "11111110011111111111111110111111111111100000000000000000000000000000000000000000000000000100000000000000000000" +
    "00000000000000000000000000000000000000000000000000000000000111111111111111101111111111111000000000000000000000" +
    "00000000000000000000000000000000000000000000011111111111111110111111111111100000000000000000000000000000000000" +
    "00000000000000000000000000000001111111111111111011111111111110000000000000000000000000000000000000000000000000" +
    "00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000" +
    "0000000000000000000000000000000000",
  // [the component; whether it has text; whether it has an action]
  carry:
    "31 1 1\n" +
    "00001000100010001000100010101010100010001000101011111000101010101000111110101000101010101000101010101010100010" +
    "101010101010000000",
  // [the component; the variant]
  look:
    "31 16\n" +
    "00000000000000000100000000000000001000000000000000010000000000000000111000000000000001000000000000000010000000" +
    "00000000010000000000000000100000000000000001000000000000000010000000000000000100000000000000001101111110000000" +
    "01000000000000000010000000000000000100000000111110001000000000000000010000000000000000110111111000001101101000" +
    "01000001001000000000000000010000000000000000110100000000001001000000000000000010000000000000000100000000000000" +
    "00100000000000000001000000000000000010000000000000000100000000000000001000000000000000000000000000000000",
});

/** A name's number in `names`; any name not there has the number after the last. */
function numbering(names) {
  const at = new Map(names.map((name, i) => [name, i]));
  return (name) => at.get(name) ?? names.length;
}
/** The rule a list of answers is: a number past the last one listed gets the same answer as the last. */
function rule(list) {
  const [head, digits] = list.split("\n");
  const last = head.split(" ").map(Number);
  return (...asked) => digits[asked.reduce((at, n, i) => at * (last[i] + 1) + Math.min(n, last[i]), 0)] === "1";
}
const slotNo = numbering(SLOTS), variantNo = numbering(VARIANTS);
const mayHold = rule(ANSWERS.hold), mayCarry = rule(ANSWERS.carry), mayLook = rule(ANSWERS.look);

/**
 * How each component is drawn: the element (one Prism's catalogue allows for it) and the attribute its variant sets.
 * Two plain elements, heading and text, are the page's own words in the catalogue's typography.
 */
const DRAWN = Object.freeze({
  page: { tag: "main" },
  // A plain container, for a screen drawn inside a page that already has its <main> (a settings pane, a dialog's body).
  group: { tag: "div", plain: true },
  toolbar: { tag: "header" },
  card: { tag: "section", attr: "data-variant" },
  "card-header": { tag: "div" },
  "card-title": { tag: "h3" },
  "card-description": { tag: "p" },
  "card-content": { tag: "div" },
  "card-footer": { tag: "div" },
  list: { tag: "ul" },
  "list-item": { tag: "li" },
  button: { tag: "button", dom: true, attr: "data-variant" },
  // Forms: the page's controls in the catalogue's words. A control's element id is its DOM id too, so a label, a test
  // or the host finds it by name. A button with no action inside a form submits that form; the host answers the submit.
  form: { tag: "form", plain: true, dom: true },
  label: { tag: "label" },
  input: { tag: "input", placeholder: true, dom: true, attr: "type" },
  select: { tag: "select", dom: true },
  option: { tag: "option", value: true, plain: true },
  badge: { tag: "span", attr: "data-variant" },
  stat: { tag: "div", attr: "data-tone" },
  "stat-label": { tag: "p" },
  "stat-value": { tag: "p" },
  alert: { tag: "div", attr: "data-variant" },
  "alert-title": { tag: "p" },
  "alert-description": { tag: "p" },
  empty: { tag: "div" },
  separator: { tag: "hr" },
  heading: { tag: "h2", plain: true },
  subheading: { tag: "h3", plain: true },
  text: { tag: "p", plain: true },
  // Where the page's host draws what it owns and the model does not yet hold (a live form, a list of the person's
  // keys): the surface places it, names it by its id, and never draws into it; a redraw leaves what is in it alone.
  region: { tag: "div", plain: true },
});

/** The components a surface may use: how each is drawn, and what the model lets it hold, carry and look like. */
export const CATALOG = Object.freeze(Object.fromEntries(Object.entries(DRAWN).map(([slot, drawn]) => {
  const no = slotNo(slot), variants = VARIANTS.slice(1).filter((v) => mayLook(no, variantNo(v)));
  return [slot, Object.freeze({
    ...drawn, kids: SLOTS.some((child) => mayHold(no, slotNo(child))), text: mayCarry(no, 1, 0), action: mayCarry(no, 0, 1),
    ...(variants.length ? { variants } : {}),
  })];
})));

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

/** The number of an element's component, refused when the model has no such component. */
function known(e) {
  const no = slotNo(e.slot);
  if (!mayCarry(no, 0, 0)) refuse("surface.slot", `${JSON.stringify(e.slot)} is not a component a surface may use: ${SLOTS.slice(1).join(", ")}`);
  return no;
}
/** What a component holds, in words, for a refusal. */
const held = (parent) => `it holds ${SLOTS.filter((child) => mayHold(slotNo(parent), slotNo(child))).join(", ") || "no elements"}`;

/** Checks a surface's elements: one root, every parent before its children, the catalogue's rules. Gives them. */
export function checkSurface(elements) {
  if (!Array.isArray(elements) || elements.length === 0) refuse("surface.empty", "a surface has at least its root");
  const seen = new Map();
  elements.forEach((e, i) => {
    checkFields(e, i);
    if (!ID.test(e.id)) refuse("surface.id", `${JSON.stringify(e.id)} is not an element id (a-z, 0-9 and -, from a letter)`);
    if (seen.has(e.id)) refuse("surface.id", `${e.id} is there twice`);
    if (i === 0 ? e.parent !== "" : !seen.has(e.parent)) refuse("surface.parent", i === 0 ? "the first element is the root, with no parent" : `${e.id}'s parent ${JSON.stringify(e.parent)} is not before it`);
    const parent = seen.get(e.parent)?.slot ?? "";
    if (!mayHold(slotNo(parent), slotNo(e.slot))) refuse("surface.parent", `${e.slot} ${e.id} may not be ${parent ? `in ${parent} ${e.parent}` : "the root"}: ${held(parent)}`);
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
  const no = known(e), { variants } = CATALOG[e.slot];
  if (!mayCarry(no, Number(e.text !== ""), 0)) refuse("surface.text", `${e.slot} ${e.id} holds no text`);
  if (e.text.length > TEXT_MOST) refuse("surface.text", `${e.id}'s text is over ${TEXT_MOST} characters`);
  if (!mayLook(no, variantNo(e.variant))) refuse("surface.variant", `${e.slot} has ${variants ? `the variants ${variants.join(", ")}` : "no variant"}, not ${JSON.stringify(e.variant)}`);
  if (!mayCarry(no, 0, Number(e.action !== ""))) refuse("surface.action", `${e.slot} ${e.id} takes no action`);
  if (e.action !== "" && !ACTION.test(e.action)) refuse("surface.action", `${e.id}'s action is one request line`);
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
