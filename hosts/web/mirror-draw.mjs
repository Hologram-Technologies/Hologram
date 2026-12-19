// mirror-draw.mjs: what a mirrored page may draw, as model/network/browser/app/src/MirrorDraw.lex.tex decides it. The model's two
// words are replayed here as tables (test/mirror-draw.test.mjs checks them against the model's vectors):
//   drawNode(kind) -> 0 draw, 1 drop, 2 a placeholder in its place
//   keepAttr(kind) -> 0 keep, 1 drop
// The page's own scripts run only in the engine that loaded it; the mirror draws what they produced and never runs one.
export const NODE = Object.freeze({ plain: 0, script: 1, frame: 2, plugin: 3, control: 4, sheet: 5, hint: 6 });
export const ATTR = Object.freeze({ plain: 0, handler: 1, scriptUrl: 2, inert: 3 });
const DRAW_NODE = Object.freeze([0, 1, 2, 1, 1, 0, 1]);
const KEEP_ATTR = Object.freeze([0, 1, 1, 1]);
export const drawNode = (kind) => (Number.isInteger(kind) && kind >= 0 && kind < DRAW_NODE.length ? DRAW_NODE[kind] : 1);
export const keepAttr = (kind) => (Number.isInteger(kind) && kind >= 0 && kind < KEEP_ATTR.length ? KEEP_ATTR[kind] : 1);

const SCRIPT = new Set(["script", "noscript"]);
const FRAME = new Set(["iframe", "frame", "frameset", "portal", "fencedframe"]);
const PLUGIN = new Set(["object", "embed", "applet"]);
const SHEET_REL = /(^|\s)stylesheet(\s|$)/i;

/** The class of an element, by its tag and attributes ([[name, value]]). */
export function nodeKind(tag, attrs) {
  if (SCRIPT.has(tag)) return NODE.script;
  if (FRAME.has(tag)) return NODE.frame;
  if (PLUGIN.has(tag)) return NODE.plugin;
  if (tag === "base" || (tag === "meta" && attrs.some(([k]) => k === "http-equiv"))) return NODE.control;
  if (tag === "link") return attrs.some(([k, v]) => k === "rel" && SHEET_REL.test(v)) ? NODE.sheet : NODE.hint;
  return NODE.plain;
}

/** The class of an attribute. */
export function attrKind(name, value) {
  const n = name.toLowerCase();
  if (n.startsWith("on")) return ATTR.handler;
  if (/^\s*(javascript|vbscript):/i.test(String(value ?? ""))) return ATTR.scriptUrl;
  if (n === "srcdoc" || n === "ping" || n === "action" || n === "formaction" || n === "nonce" || n === "autofocus") return ATTR.inert;
  return ATTR.plain;
}
