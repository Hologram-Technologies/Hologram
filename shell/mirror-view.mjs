// mirror-view.mjs: draws a page a real browser engine has loaded (mirror-host.mjs), as that engine draws it, from a
// stream of pieces named by BLAKE3. Every piece is named again here before it is kept; a frame with one wrong name is
// refused whole. Pieces already held are never sent again, and a part of the page whose name did not change is not
// touched. Nothing the page wrote runs here: scripts were left out by the host's rule table (mirror-draw.mjs), and
// this document's own policy allows only its own script. A press, typing or scrolling is sent to the engine, which
// does it as the person's browser, and the change comes back as the next frame.
import { labelOf } from "./store.mjs";

const enc = new TextEncoder();
const SVG = "http://www.w3.org/2000/svg";
const MATH = "http://www.w3.org/1998/Math/MathML";
const XLINK = "http://www.w3.org/1999/xlink";
const want = new URLSearchParams(location.search).get("url") ?? "";
const held = new Map(); // label -> record
const labelOfNode = new WeakMap(); // drawn node -> label
let root = null;
let url = "";
let drawnSheets = "";
const stat = { frames: 0, pieces: 0, bytes: 0, checkMs: 0, drawMs: 0, refused: 0 };

// ---- building and patching by name
const nsFor = (tag, parentNs) => (tag === "svg" ? SVG : tag === "math" ? MATH : parentNs === SVG && tag === "foreignobject" ? null : parentNs);
function setAttr(el, k, v) {
  try {
    if (k.startsWith("xlink:")) el.setAttributeNS(XLINK, k, v);
    else el.setAttribute(k, v);
  } catch {}
}
function build(label, ns) {
  const rec = held.get(label);
  let node;
  if (rec[0] === "t") node = document.createTextNode(rec[1]);
  else {
    const [, tag, attrs, kids, shadow] = rec;
    const childNs = nsFor(tag, ns);
    node = childNs ? document.createElementNS(childNs, tag) : document.createElement(tag);
    for (const [k, v] of attrs) setAttr(node, k, v);
    const inner = tag === "foreignObject" ? null : childNs;
    for (const k of kids) node.appendChild(build(k, inner));
    if (shadow) attachShadowOf(node, shadow, inner);
  }
  labelOfNode.set(node, label);
  return node;
}
function attachShadowOf(el, shadow, ns) {
  let sr;
  try { sr = el.shadowRoot ?? el.attachShadow({ mode: "open" }); } catch { return; }
  sr.replaceChildren(...shadow[1].map((k) => build(k, ns)), ...shadow[2].map((css) => Object.assign(document.createElement("style"), { textContent: css })));
}
function patch(node, label, ns) {
  if (labelOfNode.get(node) === label) return node;
  const rec = held.get(label);
  const old = held.get(labelOfNode.get(node));
  if (!old || rec[0] !== old[0] || rec[0] === "t" || rec[1] !== old[1]) {
    if (rec[0] === "t" && node.nodeType === 3) { node.data = rec[1]; labelOfNode.set(node, label); return node; }
    const fresh = build(label, ns);
    node.replaceWith(fresh);
    return fresh;
  }
  const [, tag, attrs, kids, shadow] = rec;
  const next = new Map(attrs);
  for (const a of [...node.attributes]) if (!next.has(a.name)) node.removeAttribute(a.name);
  for (const [k, v] of attrs) if (node.getAttribute(k) !== v) setAttr(node, k, v);
  const childNs = nsFor(tag, ns);
  patchChildren(node, kids, tag === "foreignObject" ? null : childNs);
  if (shadow) attachShadowOf(node, shadow, childNs);
  labelOfNode.set(node, label);
  return node;
}
function patchChildren(parent, kids, ns) {
  const have = [...parent.childNodes];
  kids.forEach((label, i) => {
    const at = have[i];
    if (!at) parent.appendChild(build(label, ns));
    else patch(at, label, ns);
  });
  for (let i = kids.length; i < have.length; i += 1) have[i].remove();
}

function draw() {
  const [, top, adopted] = held.get(root);
  const doc = document.documentElement;
  const rec = held.get(top);
  if (!rec || rec[0] !== "e") return;
  const [, , attrs, kids] = rec;
  if (labelOfNode.get(doc) === top) return;
  const next = new Map(attrs);
  for (const a of [...doc.attributes]) if (!next.has(a.name)) doc.removeAttribute(a.name);
  for (const [k, v] of attrs) if (doc.getAttribute(k) !== v) setAttr(doc, k, v);
  // The page's head and body (and any text between), in the same order the host counts them, so a press's path
  // names the same node in the engine. The first frame replaces this document's own head and body.
  patchChildren(doc, kids, null);
  const sheets = JSON.stringify(adopted);
  if (sheets !== drawnSheets) { drawnSheets = sheets; document.adoptedStyleSheets = adopted.map((css) => { const s = new CSSStyleSheet(); try { s.replaceSync(css); } catch {} return s; }); }
  labelOfNode.set(doc, top);
}

// ---- the stream
const sizeNow = () => `w=${innerWidth}&h=${innerHeight}`;
const stream = new EventSource(`${location.origin}/mirror/stream?url=${encodeURIComponent(want)}&${sizeNow()}`);
stream.addEventListener("refused", (event) => tell({ refused: JSON.parse(event.data) }));
stream.onmessage = (event) => {
  const t0 = performance.now();
  const frame = JSON.parse(event.data);
  const fresh = [];
  for (const [label, json] of Object.entries(frame.nodes)) {
    if (labelOf(enc.encode(json)) !== label) { stat.refused += 1; return; }
    fresh.push([label, JSON.parse(json)]);
  }
  for (const [label, rec] of fresh) held.set(label, rec);
  const t1 = performance.now();
  const moved = frame.url !== url;
  root = frame.root;
  url = frame.url;
  draw();
  if (moved) scrollTo(0, 0);
  const t2 = performance.now();
  stat.frames += 1; stat.pieces += fresh.length; stat.bytes += event.data.length; stat.checkMs = t1 - t0; stat.drawMs = t2 - t1;
  tell({ url, title: frame.title, frame: { pieces: fresh.length, bytes: event.data.length, checkMs: +stat.checkMs.toFixed(1), drawMs: +stat.drawMs.toFixed(1), captureMs: frame.captureMs, nameMs: frame.nameMs, behindMs: Date.now() - frame.at }, total: { ...stat, held: held.size } });
};
const tell = (m) => { try { parent.postMessage({ type: "hologram.mirror", ...m }, location.origin); } catch {} };
globalThis.mirror = { stat, held, get root() { return root; } };

// ---- the person's acts, sent to the engine
const act = (a) => fetch(`${location.origin}/mirror/act`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(a) }).catch(() => {});
function pathOf(node) {
  const path = [];
  let n = node;
  while (n && n !== document.documentElement) {
    const p = n.parentNode;
    if (!p) return null;
    const i = [...p.childNodes].indexOf(n);
    if (p instanceof ShadowRoot) { path.unshift("s", i); n = p.host; } else { path.unshift(i); n = p; }
  }
  return n === document.documentElement ? path.join(".") : null;
}
const target = (event) => event.composedPath().find((n) => n.nodeType === 1) ?? event.target;
document.addEventListener("click", (event) => {
  const el = target(event);
  const field = el.closest?.("input, textarea, select, [contenteditable]");
  if (!field || el.type === "checkbox" || el.type === "radio" || el.type === "submit" || el.type === "button") event.preventDefault();
  const path = pathOf(el);
  if (path !== null) act({ kind: "click", path });
}, true);
document.addEventListener("submit", (event) => event.preventDefault(), true);
let filling = null;
document.addEventListener("input", (event) => {
  const el = target(event);
  clearTimeout(filling);
  filling = setTimeout(() => { const path = pathOf(el); if (path !== null) act({ kind: "fill", path, value: el.value ?? el.textContent }); }, 120);
}, true);
document.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === "Escape" || event.key === "Tab") { clearTimeout(filling); const el = target(event); const path = pathOf(el); Promise.resolve(path !== null && el.value !== undefined ? act({ kind: "fill", path, value: el.value }) : null).then(() => act({ kind: "key", key: event.key })); if (event.key !== "Tab") event.preventDefault(); }
}, true);
let scrolling = null;
addEventListener("scroll", () => { clearTimeout(scrolling); scrolling = setTimeout(() => act({ kind: "scroll", x: scrollX, y: scrollY }), 80); }, { passive: true });
let sizing = null;
addEventListener("resize", () => { clearTimeout(sizing); sizing = setTimeout(() => act({ kind: "size", w: innerWidth, h: innerHeight }), 150); });
addEventListener("message", (event) => {
  if (event.origin !== location.origin || event.data?.type !== "hologram.mirror.act") return;
  act(event.data.act);
});
