// html.mjs: the HTML5 vocabulary of the fixed renderer, as tables. A model names an element, an attribute, a token or
// an event by its position here, never by text. What is not in a table cannot be drawn. This file is the fixed half;
// the model's half is the same tables as types (see Html.lex.tex.txt). Two hand-kept copies: nothing binds them yet.
//
// Left out on purpose: script, style, iframe, object, embed, link, meta, base, template, slot, foreignObject, use,
// a, img, video, audio, source, track (links and media stay the older kinds: granted hosts and labelled bytes).

const HTML = ["div", "span", "p", "main", "section", "article", "header", "footer", "nav", "aside", "search", "hgroup", "address",
  "figure", "figcaption", "details", "summary", "dialog", "form", "fieldset", "legend", "label", "input", "select", "option",
  "optgroup", "textarea", "button", "output", "progress", "meter", "datalist", "time", "data", "mark", "em", "strong", "small",
  "code", "pre", "kbd", "samp", "var", "abbr", "cite", "q", "blockquote", "sub", "sup", "s", "u", "bdi", "bdo", "wbr", "br", "hr",
  "ul", "ol", "li", "menu", "dl", "dt", "dd", "table", "caption", "thead", "tbody", "tfoot", "tr", "th", "td", "colgroup", "col",
  "ruby", "rt", "rp", "h1", "h2", "h3", "h4", "h5", "h6"];
const SVG = ["svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan", "title", "desc",
  "defs", "linearGradient", "radialGradient", "stop", "clipPath", "mask"];
/** code -> [element name, 1 when in the SVG namespace]. New names are added at the end so numbers never move. */
export const TAGS = Object.freeze([...HTML.map((n) => [n, 0]), ...SVG.map((n) => [n, 1])]);

// The constructors of `Attr`, in the model's order. The constructor is the kind of value: what the renderer does with it.
export const ATTR_SHAPES = Object.freeze([
  { name: "flag", fields: ["nat"] },                  // code                  present or absent
  { name: "num", fields: ["nat", "nat"] },            // code, number          written as decimal text
  { name: "tok", fields: ["nat", "nat"] },            // code, token           one word of that attribute's closed list
  { name: "txt", fields: ["nat", "string"] },         // code, text            set as an attribute value, never parsed as markup
  { name: "ref", fields: ["nat", "nat"] },            // code, number          an id or a name; the renderer writes the letters
  { name: "addr", fields: ["nat", "nat", "string"] }, // code, host index, path  (in the type; no attribute uses it yet)
  { name: "kappa", fields: ["nat", "string"] },       // code, blake3 label      (in the type; no attribute uses it yet)
  { name: "on", fields: ["nat", "nat", "nat"] },      // event kind, model event, argument
  { name: "tone", fields: ["nat", "nat"] },           // style property, token
  { name: "key", fields: ["nat"] },                   // a number that names this element across trees
]);
export const [FLAG, NUM, TOK, TXT, REF, ADDR, KAPPA, ON, TONE, KEY] = ATTR_SHAPES.keys();

const ONOFF = ["false", "true"];
const PAINT = ["none", "currentColor", "var(--ink)", "var(--soft)", "var(--accent)", "var(--wash)", "var(--a1)", "var(--a2)", "var(--a3)", "var(--a4)"];
/** code -> [attribute name, kind of value, the closed list for a token]. One name may appear under two kinds. */
export const ATTRS = Object.freeze([
  ["open", FLAG], ["required", FLAG], ["disabled", FLAG], ["checked", FLAG], ["hidden", FLAG], ["multiple", FLAG], ["readonly", FLAG],
  ["inert", FLAG], ["selected", FLAG], ["novalidate", FLAG], ["reversed", FLAG],
  ["min", NUM], ["max", NUM], ["step", NUM], ["value", NUM], ["low", NUM], ["high", NUM], ["optimum", NUM], ["rows", NUM], ["cols", NUM],
  ["colspan", NUM], ["rowspan", NUM], ["maxlength", NUM], ["minlength", NUM], ["size", NUM], ["start", NUM], ["tabindex", NUM],
  ["width", NUM], ["height", NUM], ["x", NUM], ["y", NUM], ["cx", NUM], ["cy", NUM], ["r", NUM], ["rx", NUM], ["ry", NUM],
  ["x1", NUM], ["y1", NUM], ["x2", NUM], ["y2", NUM], ["stroke-width", NUM], ["aria-level", NUM], ["aria-valuenow", NUM],
  ["type", TOK, ["text", "search", "email", "url", "tel", "number", "range", "date", "time", "datetime-local", "month", "week", "color", "checkbox", "radio"]],
  ["type", TOK, ["button", "submit", "reset"]],
  ["autocomplete", TOK, ["off", "on", "name", "email", "tel", "url", "street-address", "postal-code", "country", "bday", "one-time-code"]],
  ["inputmode", TOK, ["none", "text", "decimal", "numeric", "tel", "search", "email", "url"]],
  ["enterkeyhint", TOK, ["enter", "done", "go", "next", "previous", "search", "send"]],
  ["dir", TOK, ["ltr", "rtl", "auto"]], ["wrap", TOK, ["soft", "hard"]], ["scope", TOK, ["row", "col", "rowgroup", "colgroup"]],
  ["popover", TOK, ["auto", "manual"]], ["popovertargetaction", TOK, ["toggle", "show", "hide"]],
  ["draggable", TOK, ONOFF], ["spellcheck", TOK, ONOFF], ["translate", TOK, ["no", "yes"]],
  ["role", TOK, ["group", "region", "status", "alert", "log", "img", "list", "listitem", "toolbar", "tablist", "tab", "tabpanel", "switch", "separator", "presentation", "note", "feed", "timer"]],
  ["aria-live", TOK, ["off", "polite", "assertive"]], ["aria-current", TOK, ["false", "page", "step", "location", "date", "time", "true"]],
  ["aria-expanded", TOK, ONOFF], ["aria-selected", TOK, ONOFF], ["aria-pressed", TOK, ONOFF], ["aria-hidden", TOK, ONOFF], ["aria-busy", TOK, ONOFF],
  ["aria-orientation", TOK, ["horizontal", "vertical"]],
  ["fill", TOK, PAINT], ["stroke", TOK, PAINT], ["stroke-linecap", TOK, ["butt", "round", "square"]], ["text-anchor", TOK, ["start", "middle", "end"]],
  ["aria-label", TXT], ["placeholder", TXT], ["value", TXT], ["title", TXT], ["lang", TXT], ["datetime", TXT], ["pattern", TXT], ["label", TXT],
  ["d", TXT], ["points", TXT], ["viewBox", TXT], ["transform", TXT], ["aria-valuetext", TXT],
  ["id", REF], ["for", REF], ["name", REF], ["list", REF], ["form", REF], ["popovertarget", REF], ["aria-labelledby", REF],
  ["aria-describedby", REF], ["aria-controls", REF], ["headers", REF],
]);
/** Attributes the renderer sets as a live property, compared with the element and not with the last tree. */
export const LIVE = new Set(["value", "checked", "open"]);

/** DOM event kinds a model may ask for. The renderer adds the listener; no handler is ever written as text. */
export const EVENT_KINDS = Object.freeze(["click", "input", "change", "submit", "toggle", "drop"]);

/** Style: property -> [class stem, tokens]. A model picks a token; the class is defined in the page's own stylesheet. */
export const TONES = Object.freeze([
  ["lay", ["flow", "stack", "row", "cluster", "grid", "split", "center"]],
  ["gap", ["0", "1", "2", "3", "4"]],
  ["pad", ["0", "1", "2", "3", "4"]],
  ["face", ["plain", "raised", "sunk", "accent", "glass"]],
  ["type", ["body", "lede", "title", "display", "mono", "small", "label", "hero"]],
  ["enter", ["none", "fade", "rise", "scale"]],
  ["move", ["none", "pulse", "drift", "reveal"]],
  ["round", ["0", "1", "2", "3"]],
  ["wide", ["narrow", "text", "wide", "full"]],
  ["stick", ["none", "top"]],
  ["snap", ["none", "x"]],
  ["layer", ["none", "stage", "back", "over"]],
]);

// The constructors of `Draw`: a display list for a canvas. Coordinates are whole scene units.
export const DRAW_SHAPES = Object.freeze([
  { name: "ink", fields: ["nat", "nat"] },                       // colour token, opacity in hundredths
  { name: "rect", fields: ["nat", "nat", "nat", "nat"] },        // x, y, width, height
  { name: "disc", fields: ["nat", "nat", "nat"] },               // x, y, radius
  { name: "line", fields: ["nat", "nat", "nat", "nat", "nat"] }, // x1, y1, x2, y2, width
  { name: "words", fields: ["nat", "nat", "nat", "string"] },    // x, y, size, text
  { name: "glow", fields: ["nat", "nat", "nat"] },               // x, y, radius: the ink fading to nothing at the edge
  { name: "blend", fields: ["nat"] },                            // 0 paint over, 1 add light
]);
/** Steps of a light node (kind 16): a small stack program the renderer turns into one GPU program, run for every
 *  screen pixel. Places are in the node's own units (its width and height); the picture covers its box at any size. */
export const PAINT_SHAPES = Object.freeze([
  { name: "rings", fields: ["nat", "nat", "nat", "nat"] },  // push: waves around (x, y), pitch, phase in thousandths of a pitch
  { name: "glow", fields: ["nat", "nat", "nat"] },          // push: light at (x, y) fading over radius
  { name: "curve", fields: ["nat", "nat", "nat"] },         // push: a line through the points so far, from x1 (first point) back to x0, thickness
  { name: "join", fields: ["nat"] },                        // pop two, push one: 0 multiply, 1 add, 2 the larger
  { name: "gain", fields: ["nat"] },                        // pop, push it times n thousandths
  { name: "edge", fields: ["nat", "nat"] },                 // pop, push 0 below lo, 1 above hi (thousandths), smooth between
  { name: "ink", fields: ["nat", "nat"] },                  // pop, add it to the picture in this colour token at this opacity (hundredths)
  { name: "point", fields: ["nat"] },                       // one more height for the next curve
]);
export const INKS = Object.freeze(["ink", "soft", "accent", "wash", "a1", "a2", "a3", "a4", "paper"]);

/** Names to codes, for a hand-written tree. A model would use its own named constants instead. */
export const codes = (() => {
  const tag = Object.fromEntries(TAGS.map(([n], i) => [n, i]));
  const attr = [{}, {}, {}, {}, {}];
  ATTRS.forEach(([n, kind, tokens], i) => { if (!(n in attr[kind])) attr[kind][n] = i; else attr[kind][`${n}2`] = i; void tokens; });
  const tone = Object.fromEntries(TONES.map(([n], i) => [n, i]));
  return { tag, attr, tone, event: Object.fromEntries(EVENT_KINDS.map((n, i) => [n, i])), ink: Object.fromEntries(INKS.map((n, i) => [n, i])) };
})();
