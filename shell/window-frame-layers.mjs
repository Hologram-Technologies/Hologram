// The frame's own layers, given to the model (the scene word, scene/app/src/Scene.lex.tex) whenever a place changes.
//
// The frame's pieces (the backdrop, Home, its tiles, the open page, a tile's window) are already layers with places:
// the browser composites them. This file reads each one's rectangle, asks the model with the list front first, and
// acts on the answer: a layer the model marks hidden (off the screen, or wholly behind one solid layer in front) is
// marked `data-layer="hidden"`, which the page's style turns into not drawn. The list's own name, the BLAKE3 of the
// words asked, is put on the root as `data-scene`: two frames with the same name have the same layers in the same
// places.
//
// It fails open. Until the model has answered for the places as they are now, every layer shows; a refusal or an
// error shows every layer. A layer is taken as solid only when its own style says so: a background with no
// transparency, full opacity and square corners. Anything else hides nothing.
import { blake3, toHex } from "./hash.mjs";
import { BIAS, MOST, layersAsk, layersRead } from "./kappa-layers.mjs";

const FAR = 16000, SIDE = 8192;
const whole = (n) => Math.round(n);

/** Whether a node covers every pixel of its own rectangle, by its computed style. */
export function solidOf(node, styleOf = globalThis.getComputedStyle) {
  if (typeof styleOf !== "function") return false;
  const s = styleOf(node);
  const m = /^rgba?\(([^)]+)\)$/.exec(s.backgroundColor ?? "");
  if (!m) return false;
  const parts = m[1].split(/[,/]/).map((p) => p.trim());
  const alpha = parts.length > 3 ? Number(parts[3]) : 1;
  const square = ["borderTopLeftRadius", "borderTopRightRadius", "borderBottomLeftRadius", "borderBottomRightRadius"].every((k) => parseFloat(s[k] ?? "0") === 0);
  return alpha === 1 && Number(s.opacity ?? 1) === 1 && square && (s.visibility ?? "visible") === "visible" && (s.backdropFilter ?? "none") === "none";
}

/**
 * `collect()` gives the frame's layers front first, each { key, node }. `soon()` asks again after the page has laid
 * itself out; `settle()` asks now and resolves when the answer is applied. `seen` is the last answer:
 * { name, layers: [{ key, x, y, w, h, hidden }] }.
 */
export function frameLayers({ root, ask, collect, width = () => globalThis.innerWidth, height = () => globalThis.innerHeight, styleOf = globalThis.getComputedStyle, later = (run) => setTimeout(run, 16) }) {
  let words = "", busy = false, again = false, queued = false, asks = 0, seen = null;
  const marked = new Set();
  const showAll = () => { for (const n of marked) delete n.dataset.layer; marked.clear(); };
  const read = () => {
    const W = whole(width()), H = whole(height());
    if (!(W >= 1 && H >= 1 && W <= SIDE && H <= SIDE)) return { list: [], said: "" };
    const list = [];
    for (const { key, node } of collect()) {
      if (list.length === MOST || typeof node?.getBoundingClientRect !== "function") continue;
      const r = node.getBoundingClientRect(), l = { key, node, x: whole(r.left), y: whole(r.top), w: whole(r.width), h: whole(r.height) };
      if (l.w < 1 || l.h < 1 || l.w > FAR || l.h > FAR || Math.abs(l.x) > FAR || Math.abs(l.y) > FAR || l.x + BIAS < 0 || l.y + BIAS < 0) continue;
      l.solid = solidOf(node, styleOf);
      list.push(l);
    }
    return { list, said: list.length ? layersAsk(W, H, list) : "" };
  };
  async function settle() {
    if (busy) { again = true; return; }
    const { list, said } = read();
    if (said === words) return;
    words = said; showAll(); seen = null;
    delete root.dataset.scene; delete root.dataset.layers;
    if (!said) return;
    busy = true;
    try {
      const plan = layersRead(await ask(said)); asks += 1;
      if (plan.length === list.length && words === said) {
        list.forEach((l, i) => { if (plan[i].hidden) { l.node.dataset.layer = "hidden"; marked.add(l.node); } });
        seen = { name: `blake3:${toHex(blake3(new TextEncoder().encode(said)))}`, layers: list.map((l, i) => ({ key: l.key, ...plan[i] })) };
        root.dataset.scene = seen.name; root.dataset.layers = `${list.length} ${marked.size}`;
      }
    } catch { showAll(); }
    busy = false;
    if (again) { again = false; await settle(); }
  }
  const soon = () => { if (queued) return; queued = true; later(() => { queued = false; settle(); }); };
  return { soon, settle, get seen() { return seen; }, get asks() { return asks; } };
}
