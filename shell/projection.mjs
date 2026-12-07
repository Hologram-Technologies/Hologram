// The live projection of surfaces (docs/prompts/TAURI-GPUI-PROMPT.md, step 1c): what a page draws is what LexLean
// checked, in real time, and only what an edit changed is drawn again.
//
// The source is the model's semantic snapshot (`lexlean snapshot --all`, `lexlean/semantic-snapshot/2`), which LexLean
// gives only for a model it accepts: each surface module's `surface` definition there is a term LexLean elaborated, a
// list of `SurfaceElement` records of string literals (surface.mjs writes it so). Reading that term is exact and takes
// microseconds; it never reads the module's text. So:
//   - an edit LexLean refuses has no snapshot, and the page keeps the last surface LexLean accepted (last good);
//   - each surface is named by the κ of its checked term, and one whose κ did not change is not drawn again (delta);
//   - every draw says which tier it came from: `checked` (LexLean accepted the model; its theorems are judged
//     alongside, each remembered by its Merkle key, docs/TAURI-GPUI.md) or `proved` once the caller says they passed.
//
// The certified tier (the model's own `serve` answering a surface's bytes, projected to Rust by LexLean) waits on
// prism-code's prover covering `utf8_encode` over a string; until then this is the projection, and checkSurface holds
// what it reads to the catalogue exactly as the writer does.
import { checkSurface } from "./surface.mjs";
import { kappa } from "./kernel.mjs";

const FIELDS = ["id", "parent", "slot", "text", "variant", "action"];
const enc = new TextEncoder();
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };

/** A surface's elements from its checked term: cons cells of records of string literals, ending in nil. */
function elementsOf(term, module) {
  const out = [];
  for (let t = term; ; t = t.tail) {
    if (t?.kind === "nil") return out;
    if (t?.kind !== "cons") refuse("projection.term", `${module}'s surface is a ${t?.kind ?? "missing"} term where a list is`);
    const r = t.head;
    if (r?.kind !== "record" || r.type?.name !== "SurfaceElement") refuse("projection.term", `${module}'s surface holds a ${r?.kind ?? "missing"} term where an element is`);
    const fields = new Map(r.fields.map((f) => [f.field, f.value]));
    out.push(Object.fromEntries(FIELDS.map((name) => {
      const v = fields.get(name);
      if (v?.kind !== "string") refuse("projection.term", `${module}'s element ${out.length} has ${name} as a ${v?.kind ?? "missing"} term, not a string`);
      return [name, v.value];
    })));
  }
}

/**
 * Every surface of a semantic snapshot: [{ module, kappa, elements }], in module order. A module is a surface when it
 * defines `surface : List SurfaceElement`. `kappa` names the checked term, so equal surfaces have equal labels.
 */
export function surfacesOf(snapshot) {
  if (!Array.isArray(snapshot?.modules)) refuse("projection.snapshot", "not a semantic snapshot");
  const out = [];
  for (const m of snapshot.modules) {
    const d = m.semantic?.declarations?.find((x) => x.kind === "definition" && x.name === "surface");
    if (!d || d.result?.kind !== "list" || d.result.element?.member?.name !== "SurfaceElement") continue;
    out.push({ module: m.name, kappa: kappa(enc.encode(JSON.stringify(d.body))), elements: checkSurface(elementsOf(d.body, m.name)) });
  }
  return out;
}

/**
 * Keeps a page's surfaces equal to the model's, drawing only what changed. `draw(module, elements, { tier, kappa })`
 * is the page's renderer (surface-render.mjs renderSurface keeps every unchanged node, so focus, caret and scroll
 * survive). `update(snapshot, { tier })` takes the snapshot of the model as it now is, or null when LexLean refused
 * the edit (nothing is drawn: the last good surface stays). Resolves { drawn, kept, ms }.
 */
export function liveSurfaces({ draw }) {
  const shown = new Map(); // module -> κ of the surface it shows
  return Object.freeze({
    update(snapshot, { tier = "checked" } = {}) {
      const t0 = performance.now();
      if (snapshot === null) return { drawn: [], kept: [...shown.keys()], ms: 0, lastGood: true };
      const drawn = [], kept = [];
      for (const s of surfacesOf(snapshot)) {
        if (shown.get(s.module) === s.kappa) { kept.push(s.module); continue; }
        draw(s.module, s.elements, { tier, kappa: s.kappa });
        shown.set(s.module, s.kappa);
        drawn.push(s.module);
      }
      return { drawn, kept, ms: performance.now() - t0, lastGood: false };
    },
    /** The κ each module's surface is drawn from: what a person or an agent asks to know which model is running. */
    showing: () => Object.fromEntries(shown),
  });
}
