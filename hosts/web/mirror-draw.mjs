// mirror-draw.mjs: what a mirrored page may draw, as browser/app/src/MirrorDraw.lex.tex decides it. The model's two
// words are not written here: NODE_LIST and ATTR_LIST are their complete lists of answers, and openAnswers reads them.
// Those texts are mirror-draw-node.answers and mirror-draw-attr.answers, which Lean proves are the model's
// (tools/hub/hosts.py holds each file to the proof); test/mirror-draw.test.mjs holds the copies here to those files.
//   drawNode(kind) -> 0 draw, 1 drop, 2 a placeholder in its place
//   keepAttr(kind) -> 0 keep, 1 drop
// The page's own scripts run only in the engine that loaded it; the mirror draws what they produced and never runs one.
//
// The kind of a tag and of an attribute comes from the LexLean model MirrorDrawKind, projected to certified rust-std
// and compiled into origin.wasm. The handwritten classifier this replaces is in git at origin/main.
import { openAnswers } from "./browser-act.mjs";
import { loadModule } from "./wasm-load.mjs";

const module = await loadModule(new URL("./origin.wasm", import.meta.url), "blake3:8f91972c9e0e9822903d5bdea5960c5d5c45c26e2333fa369e609d47d5e391b7");
const encode = new TextEncoder();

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

const packed = (attrs) => encode.encode(attrs.map(([name, value]) => `${name}\0${value ?? ""}\0`).join(""));

/** The class of an element, by its tag and attributes ([[name, value]]). */
export function nodeKind(tag, attrs) {
  return module.call("node_kind", module.put(0, encode.encode(String(tag))), module.put(1, packed(attrs)))[0];
}

/** The class of an attribute. */
export function attrKind(name, value) {
  return module.call("attr_kind", module.put(0, encode.encode(String(name))), module.put(1, encode.encode(String(value ?? ""))))[0];
}
