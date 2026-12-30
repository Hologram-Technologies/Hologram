// mirror-draw.mjs: what a mirrored page may draw, as browser/app/src/MirrorDraw.lex.tex decides it. The model's two
// words are not written here: NODE_LIST and ATTR_LIST are their complete lists of answers, and openAnswers reads them.
// Those texts are mirror-draw-node.answers and mirror-draw-attr.answers, which Lean proves are the model's
// (tools/hub/hosts.py holds each file to the proof); test/mirror-draw.test.mjs holds the copies here to those files.
//   drawNode(kind) -> 0 draw, 1 drop, 2 a placeholder in its place
//   keepAttr(kind) -> 0 keep, 1 drop
// The page's own scripts run only in the engine that loaded it; the mirror draws what they produced and never runs one.
import { openAnswers } from "./browser-act.mjs";

export const NODE = Object.freeze({ plain: 0, script: 1, frame: 2, plugin: 3, control: 4, sheet: 5, hint: 6 });
export const ATTR = Object.freeze({ plain: 0, handler: 1, scriptUrl: 2, inert: 3 });
export const NODE_LIST = "6\n0121101";
export const ATTR_LIST = "3\n0111";
const drawListed = openAnswers(NODE_LIST);
const keepListed = openAnswers(ATTR_LIST);
// A kind that is not a whole number from 0 up is dropped, as it was when these answers were a table. A whole number
// past the last one listed is read as the last one, which the model already drops.
const listed = (answer) => (kind) => (Number.isSafeInteger(kind) && kind >= 0 ? answer(kind) : 1);
export const drawNode = listed(drawListed);
export const keepAttr = listed(keepListed);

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
