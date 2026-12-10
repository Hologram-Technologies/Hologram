// render.mjs: the fixed renderer. It turns a tree in the closed vocabulary into DOM and does nothing else.
//
// What it guarantees by how it is written (audited and tested, not proved):
//   - Text reaches the page only through text nodes and attribute setters. There is no innerHTML, no
//     insertAdjacentHTML, no document.write and no eval in this file, so text from a model cannot become markup.
//   - A link's address is built from a host on the granted list, chosen by index. An index outside the list
//     renders as a refused link with no address.
//   - Media bytes are used only after their BLAKE3 label equals the label the tree names (media.mjs).
//   - Every subtree is named by the BLAKE3 label of its content. On a new tree, a subtree whose label is unchanged
//     keeps its DOM nodes untouched, so a playing video or a typed field survives edits elsewhere.
//
// The constructor numbers below are the order of `Node`'s constructors in the model. That order is a contract.
import { Blake3, toHex } from "./vendor/prism-code-0.11.14/src/blake3.mjs";
import { recordAddress } from "./kappa.mjs";
import { TAGS, ATTRS, ATTR_SHAPES, DRAW_SHAPES, EVENT_KINDS, TONES, INKS, LIVE, FLAG, NUM, TOK, TXT, REF, ON, TONE, KEY } from "./html.mjs";

export const VOCABULARY = Object.freeze([
  { name: "text", fields: ["nat", "string"] },
  { name: "heading", fields: ["nat", "string"] },
  { name: "image", fields: ["string", "nat", "nat", "nat", "string"] },
  { name: "video", fields: ["string", "nat", "nat", "nat", "nat", "string", "nat", "string"] },
  { name: "audio", fields: ["string", "nat", "nat", "string"] },
  { name: "font", fields: ["string", "nat", "nat"] },
  { name: "link", fields: ["nat", "string", "children"] },
  { name: "button", fields: ["nat", "nat", "nat", "string"] },
  { name: "stamp", fields: ["nat", "nat"] },
  { name: "field", fields: ["nat", "string", "string", "string"] },
  { name: "box", fields: ["nat", "nat", "nat", "children"] },
  { name: "embed", fields: ["nat", "string", "string"] },
  { name: "media", fields: ["nat", "nat", "string", "nat", "nat", "nat", "nat", "string", "nat", "string"] },
  { name: "place", fields: ["nat", "nat"] },                       // 13: kept for CONTRACT.md section 10 item 2; drawn as an empty box here
  { name: "el", fields: ["nat", "string", "attrs", "children"] },   // 14: element code, own text, attributes, children (html.mjs)
  { name: "scene", fields: ["nat", "nat", "string", "draws"] },     // 15: width, height, description, display list (html.mjs)
]);
const SUB = { attrs: ATTR_SHAPES, draws: DRAW_SHAPES };
const SVG_NS = "http://www.w3.org/2000/svg";
const CONTROLS = new Set(["input", "select", "textarea", "meter", "progress"]);
// media: one node for everything that plays. Fields: form, kind (0 sound, 1 film), address, code, width, height, seconds,
// poster address, poster format, title. The address is always a κ with its kind written. Form 0 (held): `blake3:` of the
// file's bytes, code its format. Form 3 (the source's own player): `blake3:` of the item's record under the app's profile (kappa.mjs),
// code the provider; the record is looked up by that address and re-hashed before anything is drawn, so a tree never
// carries a source's own id. Other forms are refused here.
// embed: a player run by a named provider inside its own frame. The model gives a provider number and an id, never an address.
const PROVIDERS = [{ name: "YouTube", id: /^[A-Za-z0-9_-]{11}$/, address: (id) => `https://www.youtube-nocookie.com/embed/${id}` }];
const [TEXT, HEADING, IMAGE, VIDEO, AUDIO, FONT, LINK, BUTTON, STAMP, FIELD, BOX, EMBED, MEDIA, PLACE, EL, SCENE] = VOCABULARY.keys();
// role -> [element, class, ARIA role]
const ROLES = [["div", "page"], ["header", "bar"], ["div", "grid"], ["article", "card"], ["article", "lead"], ["aside", "side"], ["section", "part"],
  ["ol", "list"], ["li", "item"], ["figure", "figure"], ["article", "tile"], ["footer", "foot"], ["div", "table", "table"], ["div", "row", "row"], ["div", "cell", "cell"],
  ["div", "stack"], ["article", "mini"], ["article", "entry"], ["aside", "weather"], ["div", "day"], ["nav", "tabs"],
  ["section", "briefs"], ["article", "brief"], ["article", "pop"], ["nav", "explore"], ["article", "hero"], ["div", "over"], ["div", "turner"], ["div", "slide"], ["div", "dots"], ["article", "story"]];
const STYLES = ["body", "summary", "caption", "credit", "kicker", "brand", "note", "label", "label c1", "label c2", "label c3", "label c4", "label c5", "label c6", "label c7", "label c8", "also"];
const LABEL = /^blake3:[0-9a-f]{64}$/;
/** A media node in the shape of the older kind that draws it, or null when its form is not drawn here. */
function drawnAs(n) {
  const [form, kind, name, code, wide, high, seconds, poster, posterFormat, title] = n.f;
  if (form === 0 && kind === 1) return { c: 3, f: [name, code, wide, high, seconds, poster, posterFormat, title] };
  if (form === 0 && kind === 0) return { c: 4, f: [name, code, seconds, title] };
  if (form === 3) return { c: 11, f: [code, name, title] };
  return null;
}
const enc = new TextEncoder();
const two = (n) => String(n).padStart(2, "0");

export class NotInVocabulary extends Error {}

// ---- 1. the value the model returned -> a labelled tree ----
// A node's label is BLAKE3 over its constructor number, its own fields and the labels of its children.
const LABELS = new Map();   // own text + child labels -> { raw, k }
function labelled(value, counter) {
  if (value === null || typeof value !== "object" || !Number.isInteger(value.c) || !VOCABULARY[value.c]) throw new NotInVocabulary("a node is not one of the vocabulary's constructors");
  const shape = VOCABULARY[value.c];
  const f = [], kids = [];
  const h = new Blake3();
  let own = String(value.c);
  shape.fields.forEach((kind, at) => {
    const v = value[`f${at}`];
    if (kind === "nat") { if (typeof v !== "bigint") throw new NotInVocabulary(`${shape.name}: field ${at} is not a number`); f.push(Number(v)); own += `\u0000${v}`; }
    else if (kind === "string") { if (typeof v !== "string") throw new NotInVocabulary(`${shape.name}: field ${at} is not text`); f.push(v); own += `\u0000${v.length}:${v}`; }
    else if (SUB[kind]) {
      // A list of small constructor values (attributes, drawing steps): numbers and text only, no children.
      const items = [];
      for (let x = v; x !== null; x = x.t) {
        if (typeof x !== "object" || !("h" in x)) throw new NotInVocabulary(`${shape.name}: ${kind} are not a list`);
        const item = x.h, sub = item === null || typeof item !== "object" ? undefined : SUB[kind][item.c];
        if (!sub) throw new NotInVocabulary(`${shape.name}: one of the ${kind} is not one of its constructors`);
        const g = []; own += `\u0001${item.c}`;
        sub.fields.forEach((k, j) => {
          const w = item[`f${j}`];
          if (k === "nat") { if (typeof w !== "bigint") throw new NotInVocabulary(`${sub.name}: field ${j} is not a number`); g.push(Number(w)); own += `\u0000${w}`; }
          else { if (typeof w !== "string") throw new NotInVocabulary(`${sub.name}: field ${j} is not text`); g.push(w); own += `\u0000${w.length}:${w}`; }
        });
        items.push({ c: item.c, f: g });
      }
      own += "\u0002"; f.push(items);
    }
    else for (let x = v; x !== null; x = x.t) { if (typeof x !== "object" || !("h" in x)) throw new NotInVocabulary(`${shape.name}: children are not a list`); kids.push(labelled(x.h, counter)); }
  });
  // Compute once: a piece with the same own text and the same children has the same label, so it is looked up, not hashed again.
  let key = own; for (const kid of kids) key += kid.k;
  let named = LABELS.get(key);
  if (!named) {
    h.update(enc.encode(own));
    for (const kid of kids) h.update(kid.raw);
    const raw = h.digest(32);
    named = { raw, k: toHex(raw) };
    if (LABELS.size > 60000) LABELS.clear();
    LABELS.set(key, named);
  } else counter.reused = (counter.reused ?? 0) + 1;
  counter.n += 1;
  return { c: value.c, f, kids, raw: named.raw, k: named.k, el: null };
}

// ---- 2. checks on this exact tree (a test of one tree, not a proof about all of them) ----
function check(tree, hosts, fragment = false) {
  const bad = { alt: [], heading: [], host: [], label: [], span: [] };
  let last = 0, images = 0, headings = 0, links = 0, media = 0, placed = 0;
  const walk = (n, columns) => {
    if (n.c === IMAGE) { images++; media++; if (n.f[4].trim() === "") bad.alt.push(n.f[0].slice(7, 19)); if (!LABEL.test(n.f[0])) bad.label.push(n.f[0].slice(0, 24)); }
    if (n.c === VIDEO) { media += 2; if (!LABEL.test(n.f[0])) bad.label.push(n.f[0].slice(0, 24)); if (!LABEL.test(n.f[5])) bad.label.push(n.f[5].slice(0, 24)); }
    if (n.c === EMBED) { const p = PROVIDERS[n.f[0]]; if (!p || !p.id.test(n.f[1])) bad.label.push(`embed ${n.f[0]}:${n.f[1].slice(0, 14)}`); }
    if (n.c === MEDIA) {
      const v = drawnAs(n);
      if (!v) bad.label.push(`media form ${n.f[0]}`);
      else if (v.c === EMBED) { if (!LABEL.test(n.f[2])) bad.label.push(n.f[2].slice(0, 24)); }
      else { media += v.c === VIDEO ? 2 : 1; if (!LABEL.test(n.f[2])) bad.label.push(n.f[2].slice(0, 24)); if (v.c === VIDEO && !LABEL.test(n.f[7])) bad.label.push(n.f[7].slice(0, 24)); }
    }
    if (n.c === AUDIO || n.c === FONT) { media++; if (!LABEL.test(n.f[0])) bad.label.push(n.f[0].slice(0, 24)); }
    if (n.c === HEADING) { headings++; const level = n.f[0]; if (level < 1 || level > 6 || level > last + 1) bad.heading.push(`h${level} after h${last}: ${n.f[1].slice(0, 30)}`); last = level; }
    if (n.c === LINK) { links++; if (n.f[0] >= hosts.length) bad.host.push(`host ${n.f[0]}`); }
    if (n.c === BOX && columns > 0) { placed++; if (n.f[2] > columns || n.f[2] < 1) bad.span.push(`span ${n.f[2]} in ${columns} columns`); }
    const inner = n.c === BOX && n.f[0] === 2 ? n.f[1] : 0;
    for (const kid of n.kids) walk(kid, inner);
  };
  walk(tree, 0);
  const row = (name, n, list) => ({ name, ok: list.length === 0, detail: list.length === 0 ? `${n} checked` : list.slice(0, 3).join("; ") });
  // HTML5 kinds (14, 15). Tests of this one tree; each is written so it could be a claim over the model's own types.
  const h = { vocab: [], ref: [], main: [], named: [], scene: [], nest: [] };
  let els = 0, attrs = 0, refs = 0, controls = 0, scenes = 0, mains = 0, nested = 0;
  const ids = new Map(), wanted = [], labelFor = new Set(), unnamed = [];
  const PARENT = { li: ["ul", "ol", "menu"], summary: ["details"], option: ["select", "datalist", "optgroup"], legend: ["fieldset"], figcaption: ["figure"], dt: ["dl"], dd: ["dl"], tr: ["table", "thead", "tbody", "tfoot"], td: ["tr"], th: ["tr"] };
  const html = (n, parent, inLabel) => {
    let tag = null;
    if (n.c === SCENE) { scenes++; if (n.f[2].trim() === "") h.scene.push(`scene ${n.f[0]} by ${n.f[1]}`); }
    if (n.c === EL) {
      els++; tag = TAGS[n.f[0]]?.[0] ?? null;
      if (!tag) h.vocab.push(`element ${n.f[0]}`);
      if (tag === "main") mains++;
      if (PARENT[tag]) { nested++; if (!PARENT[tag].includes(parent)) h.nest.push(`${tag} inside ${parent ?? "a node of another kind"}`); }
      let id = null, named = inLabel;
      for (const a of n.f[2]) {
        attrs++;
        if (a.c === ON) { if (!EVENT_KINDS[a.f[0]]) h.vocab.push(`event kind ${a.f[0]}`); continue; }
        if (a.c === TONE) { if (TONES[a.f[0]]?.[1][a.f[1]] === undefined) h.vocab.push(`style ${a.f[0]}:${a.f[1]}`); continue; }
        if (a.c === KEY) continue;
        const def = ATTRS[a.f[0]];
        if (!def || def[1] !== a.c) { h.vocab.push(`attribute ${a.f[0]} as ${ATTR_SHAPES[a.c].name}`); continue; }
        if (a.c === TOK && def[2][a.f[1]] === undefined) h.vocab.push(`${def[0]} token ${a.f[1]}`);
        if (a.c === REF) {
          if (def[0] === "id") { id = a.f[1]; if (ids.has(id)) h.ref.push(`id ${id} twice`); ids.set(id, tag); }
          else if (def[0] !== "name") { refs++; wanted.push([def[0], a.f[1]]); if (def[0] === "for") labelFor.add(a.f[1]); if (def[0] === "aria-labelledby") named = true; }
        }
        if (def[0] === "aria-label" && a.f[1].trim() !== "") named = true;
      }
      if (CONTROLS.has(tag)) { controls++; if (!named) unnamed.push([tag, id]); }
    }
    for (const kid of n.kids) html(kid, tag, inLabel || tag === "label");
  };
  html(tree, null, false);
  for (const [name, id] of wanted) if (!ids.has(id)) h.ref.push(`${name} names id ${id}, which no element has`);
  for (const [tag, id] of unnamed) if (id === null || !labelFor.has(id)) h.named.push(`${tag}${id === null ? "" : ` ${id}`} has no label`);
  if (!fragment && els > 0 && mains !== 1) h.main.push(`${mains} main elements`);
  const more = els + scenes === 0 ? [] : [
    row("Every element, attribute, token and event is in the vocabulary, each attribute through its own kind of value", els + attrs, h.vocab),
    row("Ids are unique and every reference names an id on the page", ids.size + refs, h.ref),
    ...(fragment ? [] : [row("The page has exactly one main landmark", mains, h.main)]),   // a test of a whole page; a fragment drawn into a card skips it
    row("Every form control has a label a person can read", controls, h.named),
    row("Every list item, option, summary and table cell sits inside its own kind of parent", nested, h.nest),
    row("Every drawn scene has a description", scenes, h.scene),
  ];
  return [...more,
    row("Every image has alternative text", images, bad.alt),
    row("Heading levels never skip going down the page", headings, bad.heading),
    row("Every link names a host on the granted list", links, bad.host),
    row("Every media element carries a well-formed BLAKE3 label", media, bad.label),
    row("Every box placed in a grid spans no more columns than the grid has", placed, bad.span),
  ];
}

// ---- 3. DOM ----
export function createRenderer(mount, { hosts, media, onEvent, items = null, scope = "n", fragment = false }) {
  let dragged = null;                       // the key of the element being dragged, kept here and never read from the drag's data
  mount.addEventListener("dragstart", (ev) => {
    const from = ev.target instanceof Element ? ev.target.closest("[draggable=true]") : null;
    dragged = from?._key ?? null;
    if (ev.dataTransfer) { ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", String(dragged ?? "")); }
  });
  // What each event kind sends to the model as text. Order as EVENT_KINDS.
  const SENDS = [
    () => "",
    (ev) => String(ev.target.value ?? ""),
    (ev) => (ev.target.type === "checkbox" || ev.target.type === "radio" ? (ev.target.checked ? "1" : "0") : String(ev.target.value ?? "")),
    (ev, e) => { ev.preventDefault(); return JSON.stringify([...new FormData(e)].filter(([, v]) => typeof v === "string")); },
    (ev, e) => (e.open ? "1" : "0"),
    (ev) => { ev.preventDefault(); const k = dragged; dragged = null; return k === null ? null : String(k); },
  ];
  let current = null;                       // the labelled tree now on screen
  const stats = { nodes: 0, kept: 0, updated: 0, made: 0, removed: 0 };
  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const size = (n) => { let s = 1; for (const k of n.kids) s += size(k); return s; };
  const kind = (n) => n.c === EL ? `e${n.f[0]}` : n.c === BOX ? `b${n.f[0]}` : n.c === HEADING ? `h${n.f[0]}` : n.c === TEXT ? `t${n.f[0]}` : `c${n.c}`;

  function address(host, path) {
    if (host >= hosts.length) return null;
    const url = new URL(`https://${hosts[host]}/`);
    const cut = path.indexOf("?"), way = cut < 0 ? path : path.slice(0, cut);
    url.pathname = `/${way.replace(/^\/+/, "")}`;       // the setters escape; the host cannot change
    if (cut >= 0) url.search = path.slice(cut + 1);
    return url.host === hosts[host] ? url.href : null;
  }

  function make(n) {
    stats.made += 1;
    let e;
    switch (n.c) {
      case TEXT: e = el("p", `t ${STYLES[n.f[0]] ?? "body"}`); e.textContent = n.f[1]; break;
      case HEADING: e = el(`h${Math.min(6, Math.max(1, n.f[0]))}`); e.textContent = n.f[1]; break;
      case IMAGE: e = el("div", "media image"); setImage(e, n); break;
      case VIDEO: e = el("div", "media video"); setVideo(e, n); break;
      case AUDIO: e = el("div", "audio"); setAudio(e, n); break;
      case FONT: e = el("span", "face"); e.hidden = true; setFont(e, n); break;
      case EMBED: e = el("div", "media embed"); setEmbed(e, n); break;
      case MEDIA: e = el("div", "media"); setMedia(e, n); break;
      case LINK: e = setLink(null, n); break;
      case BUTTON: e = el("button", "tab"); e.type = "button"; e.addEventListener("click", () => onEvent(e._node.f[0], e._node.f[1], "")); setButton(e, n); break;
      case STAMP: e = el("time", "stamp"); setStamp(e, n); break;
      case FIELD: e = makeField(n); break;
      case PLACE: e = el("div", "place"); break;
      case EL: e = makeEl(n); break;
      case SCENE: e = el("canvas", "scene"); setScene(e, n); break;
      default: { const [tag, cls, role] = ROLES[n.f[0]] ?? ["div", "box"]; e = el(tag, cls); if (role) e.setAttribute("role", role); setBox(e, n); }
    }
    e._node = n; n.el = e;
    if (n.c === LINK || n.c === BOX || n.c === EL) for (const kid of n.kids) e.append(make(kid));
    return e;
  }
  // ---- kind 14: one element of the HTML5 vocabulary ----
  function makeEl(n) {
    const tag = TAGS[n.f[0]];
    const e = !tag ? el("span", "refused") : tag[1] ? document.createElementNS(SVG_NS, tag[0]) : document.createElement(tag[0]);
    e._text = document.createTextNode(""); e.append(e._text);
    e._set = new Map(); e._tones = ""; e._on = new Set(); e._key = null; e._refused = !tag;
    if (!tag) e._text.data = `Refused: element ${n.f[0]} is not in the vocabulary.`;
    e._node = n;
    setEl(e, n);
    return e;
  }
  function setEl(e, n) {
    if (e._refused) return;
    if (e._text.data !== n.f[1]) e._text.data = n.f[1];
    const want = new Map(), tones = [];
    let key = null;
    for (const a of n.f[2]) {
      if (a.c === ON) { if (SENDS[a.f[0]] && !e._on.has(a.f[0])) listen(e, a.f[0]); continue; }
      if (a.c === TONE) { const t = TONES[a.f[0]], v = t?.[1][a.f[1]]; if (v !== undefined) tones.push(`${t[0]}-${v}`); continue; }
      if (a.c === KEY) { key = a.f[0]; continue; }
      const def = ATTRS[a.f[0]];
      if (!def || def[1] !== a.c) continue;                  // refused; the tree's checks name it
      let v;
      if (a.c === FLAG) v = "";
      else if (a.c === NUM) v = String(a.f[1]);
      else if (a.c === TOK) v = def[2][a.f[1]];
      else if (a.c === TXT) v = a.f[1];
      else if (a.c === REF) v = `${scope}${a.f[1]}`;         // ids and names are numbers, so none can shadow a name of the document
      if (v !== undefined) want.set(def[0], v);
    }
    const live = !e.namespaceURI.endsWith("svg");
    for (const name of [...e._set.keys()]) if (!want.has(name)) {
      e._set.delete(name);
      if (live && LIVE.has(name) && name in e) { if (name === "value") { if (e.value !== "") e.value = ""; } else if (e[name]) e[name] = false; }
      e.removeAttribute(name);
    }
    for (const [name, v] of want) if (!(live && LIVE.has(name) && name in e) && e._set.get(name) !== v) { e._set.set(name, v); e.setAttribute(name, v); }
    // Live properties last (a range's value needs its min and max first), and against the element, so typing is kept.
    for (const [name, v] of want) if (live && LIVE.has(name) && name in e) {
      e._set.set(name, v);
      if (name === "value") { if (String(e.value) !== v) e.value = v; } else if (!e[name]) e[name] = true;
    }
    const cls = tones.join(" ");
    if (cls !== e._tones) { e._tones = cls; if (cls) e.setAttribute("class", cls); else e.removeAttribute("class"); }
    if (key !== e._key) { e._key = key; if (key === null) e.style.removeProperty("view-transition-name"); else e.style.setProperty("view-transition-name", `k${key}`); }
  }
  function listen(e, kindOf) {
    e._on.add(kindOf);
    e.addEventListener(EVENT_KINDS[kindOf], (ev) => {
      const a = e._node.f[2].find((x) => x.c === ON && x.f[0] === kindOf);   // read from the tree now on screen
      if (!a) return;
      const text = SENDS[kindOf](ev, e);
      if (text !== null) onEvent(a.f[1], a.f[2], text);
    });
    if (EVENT_KINDS[kindOf] === "drop") e.addEventListener("dragover", (ev) => { if (dragged !== null) ev.preventDefault(); });
  }
  // ---- kind 15: a display list drawn on a canvas ----
  function setScene(e, n) {
    const [wide, high, label, draws] = n.f;
    const w = Math.min(4096, Math.max(1, wide)), hgt = Math.min(4096, Math.max(1, high));
    // One canvas pixel per screen pixel: the scene's units are scaled by how large the canvas is shown (it may be
    // stretched to cover its box) times the screen's pixel density, so the picture is never an enlarged smaller one.
    const stretch = e.clientWidth > 0 && e.clientHeight > 0 ? Math.max(e.clientWidth / w, e.clientHeight / hgt) : 1;
    const ratio = Math.max(0.25, Math.min(4, stretch * Math.max(1, globalThis.devicePixelRatio || 1), 4096 / w, 4096 / hgt));
    if (e.width !== Math.round(w * ratio) || e.height !== Math.round(hgt * ratio)) { e.width = Math.round(w * ratio); e.height = Math.round(hgt * ratio); }
    e.style.aspectRatio = `${w} / ${hgt}`;
    e.setAttribute("role", "img"); e.setAttribute("aria-label", label);
    const g = e.getContext("2d");
    if (!g) return;
    const now = performance.now();   // the colours are read from the stylesheet at most once in 2 s for one canvas
    if (!e._inks || now - e._inksAt > 2000) { const css = getComputedStyle(e); e._inks = INKS.map((name) => css.getPropertyValue(`--${name}`).trim() || "#888"); e._inksAt = e.isConnected && css.getPropertyValue("--ink").trim() ? now : -1e9; }   // not kept until the stylesheet answers
    const colours = e._inks;
    g.setTransform(ratio, 0, 0, ratio, 0, 0); g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, w, hgt);
    g.fillStyle = g.strokeStyle = colours[0]; g.globalAlpha = 1; g.lineCap = "round"; g.textBaseline = "alphabetic";
    for (const d of draws) {
      const f = d.f;
      switch (d.c) {
        case 0: g.fillStyle = g.strokeStyle = colours[f[0]] ?? colours[0]; g.globalAlpha = Math.min(100, f[1]) / 100; break;
        case 1: g.fillRect(f[0], f[1], f[2], f[3]); break;
        case 2: g.beginPath(); g.arc(f[0], f[1], f[2], 0, 6.283185307179586); g.fill(); break;
        case 3: g.lineWidth = Math.max(1, f[4]); g.beginPath(); g.moveTo(f[0], f[1]); g.lineTo(f[2], f[3]); g.stroke(); break;
        case 4: g.font = `${Math.min(200, Math.max(6, f[2]))}px system-ui, sans-serif`; g.fillText(f[3], f[0], f[1]); break;
        case 5: { const r = Math.max(1, f[2]), shade = g.createRadialGradient(f[0], f[1], 0, f[0], f[1], r), solid = g.fillStyle;
          shade.addColorStop(0, solid); shade.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = shade; g.fillRect(f[0] - r, f[1] - r, 2 * r, 2 * r); g.fillStyle = solid; break; }
        case 6: g.globalCompositeOperation = f[0] === 1 ? "lighter" : "source-over"; break;
      }
    }
  }
  const setButton = (e, n) => { e.textContent = n.f[3]; e.dataset.event = String(n.f[0]); e.dataset.arg = String(n.f[1]); e.setAttribute("aria-pressed", n.f[2] === 1 ? "true" : "false"); };
  const setStamp = (e, n) => { const t = `${two(n.f[0])}:${two(n.f[1])}`; e.dateTime = t; e.textContent = t; };
  const setBox = (e, n) => {
    if (n.f[0] === 2) e.style.setProperty("--columns", String(Math.max(1, n.f[1])));
    if (n.f[2] > 0) e.style.gridColumn = `span ${n.f[2]}`; else e.style.removeProperty("grid-column");
  };
  function setLink(old, n) {
    const href = address(n.f[0], n.f[1]);
    let e = old;
    if (!e || (e.tagName === "A") !== (href !== null)) e = href ? el("a", "link") : el("span", "link refused-link");
    if (href) { e.href = href; e.rel = "noopener"; e.removeAttribute("title"); }
    else e.title = `Refused: host ${n.f[0]} is not on the granted list (${hosts.join(", ")}).`;
    return e;
  }
  function makeField(n) {
    const e = el("label", "field"), name = el("span", "field-name"), input = el("input"), error = el("span", "field-error");
    input.type = "search"; input.autocomplete = "off"; input.spellcheck = false;
    input.addEventListener("input", () => onEvent(e._node.f[0], 0, input.value));
    e.append(name, input, error);
    setField(e, n);
    return e;
  }
  function setField(e, n) {
    const [name, input, error] = e.children;
    name.textContent = n.f[1];
    if (input.placeholder !== n.f[1]) input.placeholder = n.f[1];
    if (input.value !== n.f[2]) input.value = n.f[2];
    error.textContent = n.f[3];
    input.setAttribute("aria-invalid", n.f[3] === "" ? "false" : "true");
  }
  function setImage(e, n) {
    if (!e.querySelector("img")) e.replaceChildren();   // a picture already shown stays until the next one is ready (media.mjs)
    e.style.aspectRatio = `${Math.max(1, n.f[2])} / ${Math.max(1, n.f[3])}`;
    e.setAttribute("role", "img"); e.setAttribute("aria-label", n.f[4]);
    media.lazy(e, { label: n.f[0], format: n.f[1], kind: "image", alt: n.f[4] });
  }
  function setVideo(e, n) {
    e.replaceChildren();
    e.style.aspectRatio = `${Math.max(1, n.f[2])} / ${Math.max(1, n.f[3])}`;
    const poster = el("div", "poster"), play = el("button", "play"), time = el("span", "duration");
    play.type = "button"; play.setAttribute("aria-label", `Play: ${n.f[7]}`);
    time.textContent = `${Math.floor(n.f[4] / 60)}:${two(n.f[4] % 60)}`;
    e.append(poster, play, time);
    media.lazy(poster, { label: n.f[5], format: n.f[6], kind: "image", alt: "" });
    play.addEventListener("click", () => media.play(e, { label: n.f[0], format: n.f[1], kind: "video", title: n.f[7] }));
  }
  function setAudio(e, n) {
    e.replaceChildren();
    const play = el("button", "play small"), title = el("span", "audio-title"), time = el("span", "duration");
    play.type = "button"; play.setAttribute("aria-label", `Play: ${n.f[3]}`);
    title.textContent = n.f[3]; time.textContent = `${Math.floor(n.f[2] / 60)}:${two(n.f[2] % 60)}`;
    e.append(play, title, time);
    play.addEventListener("click", () => media.play(e, { label: n.f[0], format: n.f[1], kind: "audio", title: n.f[3] }));
  }
  function setEmbed(e, n) {
    e.replaceChildren();
    const p = PROVIDERS[n.f[0]];
    if (!p || !p.id.test(n.f[1])) { e.textContent = "Refused: this player is not from a named provider."; return; }
    const frame = el("iframe");
    frame.src = p.address(n.f[1]); frame.title = `${n.f[2]} (${p.name})`; frame.loading = "lazy";
    frame.allow = "encrypted-media; picture-in-picture; fullscreen"; frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation");
    e.append(frame);
  }
  function setMedia(e, n) {
    const v = drawnAs(n), turn = e._turn = (e._turn ?? 0) + 1;
    e.style.removeProperty("aspect-ratio"); e.removeAttribute("role"); e.removeAttribute("aria-label"); delete e.dataset.kappa;
    const refuse = (why) => { e.className = "media refused"; e.replaceChildren(); e.textContent = `Refused: ${why}.`; };
    if (!v) return refuse("this form of media is not drawn here");
    e.dataset.form = String(n.f[0]);
    if (v.c === VIDEO) { e.className = "media video"; setVideo(e, v); return; }
    if (v.c === AUDIO) { e.className = "audio"; setAudio(e, v); return; }
    const address = n.f[2], record = LABEL.test(address) && items ? items(address) : null;
    e.className = "media embed"; e.replaceChildren();
    if (!record) return refuse("no item is held under this address");
    if (recordAddress(record) !== address) return refuse("the item held does not match its address");
    const p = PROVIDERS[v.f[0]];
    if (!p || p.name !== record.provider || typeof record.identifier !== "string" || !p.id.test(record.identifier)) return refuse("this player is not from a named provider");
    e.dataset.kappa = address;
    setEmbed(e, { f: [v.f[0], record.identifier, v.f[2]] });
  }
  const setFont = (e, n) => { media.font({ label: n.f[0], format: n.f[1], role: n.f[2] }); };

  // Same constructor, different content: change the element in place.
  function update(old, n) {
    stats.updated += 1;
    let e = old.el;
    // As the scene of names sends a tile only when its name changed, a part shown here is redrawn only when its κ name
    // changed; then the last frame of it stays over the new one and fades out while the new one comes into focus.
    const top = !changing.on && lastBefore?.has(e) && e.matches(TILE_PART) && !e.querySelector("iframe, video, canvas, audio");
    if (top) { changing.list.push([e.cloneNode(true), lastBefore.get(e), e, e.parentElement]); changing.on = true; }
    try { updateIn(old, n, e); } finally { if (top) changing.on = false; }
  }
  function updateIn(old, n, e) {
    const same = old.f.length === n.f.length && old.f.every((v, i) => v === n.f[i]);
    if (!same) switch (n.c) {
      case TEXT: case HEADING: e.textContent = n.f[1]; break;
      case IMAGE: if (old.f[0] === n.f[0] && old.f[1] === n.f[1]) { e.style.aspectRatio = `${Math.max(1, n.f[2])} / ${Math.max(1, n.f[3])}`; e.setAttribute("aria-label", n.f[4]); const img = e.querySelector("img"); if (img) img.alt = n.f[4]; } else setImage(e, n); break;
      case VIDEO: setVideo(e, n); break;
      case AUDIO: setAudio(e, n); break;
      case FONT: setFont(e, n); break;
      case EMBED: setEmbed(e, n); break;
      case MEDIA: setMedia(e, n); break;
      case LINK: { const next = setLink(e, n); if (next !== e) { next.append(...e.childNodes); e.replaceWith(next); e = next; } break; }
      case BUTTON: setButton(e, n); break;
      case STAMP: setStamp(e, n); break;
      case FIELD: setField(e, n); break;
      case PLACE: break;
      case EL: e._node = n; setEl(e, n); break;
      case SCENE: setScene(e, n); break;
      default: setBox(e, n);
    }
    e._node = n; n.el = e;
    if (n.c === LINK || n.c === BOX || n.c === EL) children(e, old.kids, n.kids);
  }

  // Children: first by label (identical subtree, DOM untouched), then by kind in order (changed in place), else new.
  function children(parent, olds, news) {
    const byLabel = new Map();
    for (const o of olds) { const list = byLabel.get(o.k); if (list) list.push(o); else byLabel.set(o.k, [o]); }
    const used = new Set(), plan = new Array(news.length);
    news.forEach((n, i) => { const o = byLabel.get(n.k)?.shift(); if (o) { used.add(o); plan[i] = o; } });
    const rest = olds.filter((o) => !used.has(o));
    news.forEach((n, i) => {
      if (plan[i]) { const o = plan[i]; stats.kept += size(o); n.el = o.el; n.kids = o.kids; n.el._node = n; return; }
      const at = rest.findIndex((o) => kind(o) === kind(n));
      if (at >= 0) { const [o] = rest.splice(at, 1); update(o, n); } else { make(n); born.push(n.el); }
    });
    for (const o of rest) { stats.removed += size(o); media.forget(o.el); const was = lastBefore?.get(o.el); if (was) leaving.push([o.el, was, parent]); o.el.remove(); }
    let at = parent._text ? parent._text.nextSibling : parent.firstChild;   // an element of kind 14 keeps its own text node first
    for (const n of news) { if (n.el === at) at = at.nextSibling; else parent.insertBefore(n.el, at); }
  }

  // ---- motion: a change streams in instead of jumping. Before the page changes, where each shown part is drawn is
  // read; after, a part that kept its κ name but moved glides from where it was, and a part that is new fades in. Only
  // parts on screen are moved, it costs one read of their places, and it is skipped when the person asks for less motion.
  let born = [], leaving = [], lastBefore = null;
  const changing = { on: false, list: [] }, TILE_PART = ".brief, .entry, .story, .tile, .item, .pop li, .mini, article";
  const HOLD = ".part, .brief, .briefs, .entry, .box, article, .hero, .slide, .over";
  const still = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const onScreen = (r) => r.bottom > 0 && r.top < innerHeight && r.width > 0;
  function placesBefore() {
    if (!current || still()) return (lastBefore = null);
    const at = (lastBefore = new Map());
    for (const e of mount.querySelectorAll(".part, .briefs, .hero, .entry, .story, .tile, .item, .box, .media, li, article")) { const r = e.getBoundingClientRect(); if (onScreen(r)) at.set(e, r); }
    return at;
  }
  function glide(before) {
    if (!before) { born = []; leaving = []; changing.list = []; return; }
    // The last frame of a part is drawn in its own place in the page, so it keeps the page's look (a copy put
    // elsewhere would lose it), clipped to the part's box. Only a part that fits the screen, with nothing playing in it.
    const fits = (was, e) => was.width * was.height < innerWidth * innerHeight * 0.4 && !e.querySelector("iframe, video, canvas, audio");
    const over = (ghost, was, parent) => {
      Object.assign(ghost.style, { position: "fixed", left: `${was.left}px`, top: `${was.top}px`, width: `${was.width}px`, height: `${was.height}px`, margin: "0", pointerEvents: "none", zIndex: "3", minHeight: "0", maxHeight: `${was.height}px`, overflow: "hidden", contain: "paint", transform: "none", animation: "none" });
      ghost.setAttribute("aria-hidden", "true"); ghost.inert = true;
      (parent?.isConnected ? parent : mount).append(ghost);
      const at = ghost.getBoundingClientRect();   // a moved or scaled ancestor places a fixed part from itself: set it right
      if (Math.abs(at.left - was.left) > 0.5 || Math.abs(at.top - was.top) > 0.5) { ghost.style.left = `${2 * was.left - at.left}px`; ghost.style.top = `${2 * was.top - at.top}px`; }
      return ghost;
    };
    for (const [ghost, was, e, parent] of changing.list.slice(0, 32)) {
      if (!fits(was, ghost)) continue;
      over(ghost, was, parent).animate([{ opacity: 1, filter: "none" }, { opacity: 0, filter: "blur(4px) brightness(1.4)", offset: 0.42 }, { opacity: 0 }], { duration: 520, easing: "ease-in-out" }).finished.then(() => ghost.remove(), () => ghost.remove());
      // one after the other, never both at once: two texts over each other read as neither
      if (e.isConnected) e.animate([{ opacity: 0, filter: "blur(6px) brightness(1.6) saturate(1.2)" }, { opacity: 0, filter: "blur(6px) brightness(1.6) saturate(1.2)", offset: 0.36 }, { opacity: 1, filter: "none" }], { duration: 520, easing: "ease-out" });
    }
    changing.list = [];
    // A part that left fades out where it was, a copy of it drawn over the page for a moment; it holds no events.
    let gone = 0;
    for (const [e, was, parent] of leaving.slice(0, 32)) {
      if (!fits(was, e)) continue;
      gone += 1;
      over(e.cloneNode(true), was, parent).animate([{ opacity: 1, filter: "none" }, { opacity: 0, filter: "blur(6px) brightness(1.5)", transform: "scale(.985)" }], { duration: 220, easing: "ease-in" }).finished.then((a) => a.effect.target.remove(), () => {});
    }
    leaving = [];
    for (const [e, was] of before) {
      if (!e.isConnected) continue;
      const now = e.getBoundingClientRect(), dx = was.left - now.left, dy = was.top - now.top;
      // A box whose content changed size neither jumps nor leaves a gap: it eases from its last height to its new one,
      // and what is under it moves with it, so the parts stay together.
      if (Math.abs(now.height - was.height) > 1 && e.matches(HOLD) && !e.parentElement?.closest(HOLD)) e.animate([{ height: `${was.height}px`, overflow: "hidden" }, { height: `${now.height}px`, overflow: "hidden" }], { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" });
      if (Math.abs(dy) < 1 && Math.abs(dx) < 1) continue;
      if (Math.abs(dy) > innerHeight) continue;
      e.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    for (const e of born) if (e instanceof Element && e.isConnected && onScreen(e.getBoundingClientRect())) e.animate([{ opacity: 0, filter: "blur(8px) brightness(1.7) saturate(1.3)", transform: "translateY(6px) scale(.985)" }, { opacity: 1, filter: "none", transform: "none" }], { duration: 520, delay: gone ? 180 : 0, fill: "backwards", easing: "cubic-bezier(.2,.8,.2,1)" });   // comes into focus, as a projection does, after what left has gone
    born = [];
  }

  return {
    /** Shows `value` (what the model's `view` returned). Returns counts, times and the checks on this tree. */
    render(value) {
      const t0 = performance.now();
      const counter = { n: 0 };
      const tree = labelled(value, counter);
      const t1 = performance.now();
      const checks = check(tree, hosts, fragment);
      const t2 = performance.now();
      Object.assign(stats, { nodes: counter.n, kept: 0, updated: 0, made: 0, removed: 0 });
      const before = placesBefore();
      if (current && current.k === tree.k) { stats.kept = counter.n; tree.el = current.el; tree.kids = current.kids; }
      else if (current && kind(current) === kind(tree)) update(current, tree);
      else { mount.replaceChildren(make(tree)); if (current) stats.removed = size(current); }
      current = tree;
      glide(before);
      const t3 = performance.now();
      return { ...stats, label: `blake3:${tree.k}`, checks, ms: { label: t1 - t0, check: t2 - t1, dom: t3 - t2, all: t3 - t0 } };
    },
    label: () => (current ? `blake3:${current.k}` : null),
  };
}

// ---- route 2 comparison only: the same labelled tree written as markup text, escaped, and set with innerHTML ----
// Not used by the page's normal path. It exists so the two routes can be timed on the same tree (see RESULTS.md).
export function toMarkup(value, hosts) {
  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const walk = (n) => {
    const kids = () => n.kids.map(walk).join("");
    switch (n.c) {
      case TEXT: return `<p class="t ${STYLES[n.f[0]] ?? "body"}">${esc(n.f[1])}</p>`;
      case HEADING: return `<h${n.f[0]}>${esc(n.f[1])}</h${n.f[0]}>`;
      case IMAGE: return `<div class="media image" role="img" aria-label="${esc(n.f[4])}" style="aspect-ratio:${n.f[2]} / ${n.f[3]}" data-label="${esc(n.f[0])}"></div>`;
      case VIDEO: return `<div class="media video" style="aspect-ratio:${n.f[2]} / ${n.f[3]}" data-label="${esc(n.f[0])}"><span class="duration">${Math.floor(n.f[4] / 60)}:${two(n.f[4] % 60)}</span></div>`;
      case AUDIO: return `<div class="audio"><span class="audio-title">${esc(n.f[3])}</span></div>`;
      case FONT: return "";
      case EMBED: return `<div class="media embed">${esc(n.f[2])}</div>`;
      case MEDIA: return `<div class="media" data-form="${n.f[0]}" data-kappa="${esc(n.f[2])}">${esc(n.f[9])}</div>`;
      case LINK: return n.f[0] < hosts.length ? `<a class="link" href="https://${hosts[n.f[0]]}/${encodeURI(n.f[1])}">${kids()}</a>` : `<span class="link refused-link">${kids()}</span>`;
      case BUTTON: return `<button class="tab" type="button" aria-pressed="${n.f[2] === 1}">${esc(n.f[3])}</button>`;
      case STAMP: return `<time class="stamp">${two(n.f[0])}:${two(n.f[1])}</time>`;
      case PLACE: case EL: case SCENE: throw new NotInVocabulary("the markup comparison route does not draw kinds 13 to 15");
      case FIELD: return `<label class="field"><span class="field-name">${esc(n.f[1])}</span><input type="search" value="${esc(n.f[2])}"><span class="field-error">${esc(n.f[3])}</span></label>`;
      default: { const [tag, cls] = ROLES[n.f[0]] ?? ["div", "box"]; const style = `${n.f[0] === 2 ? `--columns:${n.f[1]};` : ""}${n.f[2] > 0 ? `grid-column:span ${n.f[2]}` : ""}`; return `<${tag} class="${cls}"${style ? ` style="${style}"` : ""}>${kids()}</${tag}>`; }
    }
  };
  return walk(labelled(value, { n: 0 }));
}
