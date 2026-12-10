// mirror-view.mjs: draws a page a real browser engine has loaded (mirror-host.mjs), as that engine draws it, from a
// stream of pieces named by BLAKE3. Every piece is named again here before it is kept; a frame with one wrong name is
// refused whole. Pieces already held are never sent again, and a part of the page whose name did not change is not
// touched. Nothing the page wrote runs here: scripts were left out by the host's rule table (mirror-draw.mjs), and
// this document's own policy allows only its own script. A press, typing or scrolling is sent to the engine, which
// does it as the person's browser, and the change comes back as the next frame.
import { labelOf } from "./store.mjs";
import { deviceOf, drawerFor, gridOf, sceneReceiver, tileStore } from "./kappa-scene.mjs";
import { openKeep } from "./mirror-keep.mjs";
import { sharpDrawer } from "./mirror-draw-gl.mjs";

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
// A new page is first shown once its stylesheets have loaded, as a browser waits for them before its first paint, so it
// never flashes unstyled; a sheet slower than WAIT_MS is not waited for.
const WAIT_MS = 1500;
const waitSheet = new CSSStyleSheet();
waitSheet.replaceSync("html { visibility: hidden !important; }");
let pageSheets = [];
let waitingUntil = 0;
const setSheets = () => { document.adoptedStyleSheets = performance.now() < waitingUntil ? [...pageSheets, waitSheet] : pageSheets; };
function holdForSheets() {
  const pending = [...document.querySelectorAll('link[rel~="stylesheet"]')].filter((l) => !l.sheet && !l.disabled && !l.dataset.holoDone && (!l.media || matchMedia(l.media).matches));
  if (!pending.length) { waitingUntil = 0; setSheets(); return; }
  for (const l of pending) if (!l.dataset.holoWatch) { l.dataset.holoWatch = "1"; const done = () => { l.dataset.holoDone = "1"; holdForSheets(); }; l.addEventListener("load", done, { once: true }); l.addEventListener("error", done, { once: true }); }
  setSheets();
}
const startWaiting = () => { waitingUntil = performance.now() + WAIT_MS; setTimeout(() => { waitingUntil = 0; setSheets(); }, WAIT_MS); };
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
  const have = [...parent.childNodes].filter((n) => n !== layer);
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
  if (doc.lastChild !== layer) doc.appendChild(layer); // last, so no drawn node's place moves
  const sheets = JSON.stringify(adopted);
  if (sheets !== drawnSheets) { drawnSheets = sheets; pageSheets = adopted.map((css) => { const s = new CSSStyleSheet(); try { s.replaceSync(css); } catch {} return s; }); setSheets(); }
  if (waitingUntil) holdForSheets();
  labelOfNode.set(doc, top);
}

// ---- what this device already holds, by name (mirror-keep.mjs): the host is told, and sends only what is missing
const dec = new TextDecoder();
const keep = await openKeep().catch(() => null);
const b64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const vid = toHexId();
function toHexId() { const b = crypto.getRandomValues(new Uint8Array(16)); return [...b].map((x) => x.toString(16).padStart(2, "0")).join(""); }
const tellHave = (which, filter) => fetch(`${location.origin}/mirror/have`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ vid, [which]: { bits: filter.bits, bytes: b64(filter.bytes) } }) }).catch(() => {});
if (keep && keep.pieceNames.size) await tellHave("pieces", keep.filters().pieces);
stat.kept = keep?.pieceNames.size ?? 0;

// The page last seen at this address, drawn at once from the pieces kept on this device (each was checked against its
// name when read back), while the engine opens it afresh; the engine's first frame replaces it, sending only what
// differs. A root whose pieces are not all kept is not drawn.
const LAST = "hologram.mirror.last";
const lastRoots = (() => { try { return JSON.parse(localStorage.getItem(LAST) ?? "{}"); } catch { return {}; } })();
const rememberRoot = (u, label) => { if (!u || !label) return; lastRoots[u] = label; const keys = Object.keys(lastRoots); if (keys.length > 200) delete lastRoots[keys[0]]; try { localStorage.setItem(LAST, JSON.stringify(lastRoots)); } catch {} };
// The labels under the root that this view does not hold (the host's summary of what is held can be wrong, never the
// other way): asked for by name, checked, and only then drawn.
function missingUnder(top) {
  const out = new Set(), stack = [top], seen = new Set();
  while (stack.length) {
    const l = stack.pop();
    if (seen.has(l)) continue;
    seen.add(l);
    const rec = held.get(l);
    if (!rec) { out.add(l); continue; }
    if (rec[0] === "d") { if (rec[1]) stack.push(rec[1]); }
    else if (rec[0] === "e") { stack.push(...rec[3]); if (rec[4]) stack.push(...rec[4][1]); }
  }
  return [...out];
}
// Every piece under a root, made present: from this device's keep first (one read a level), then from the host.
async function fill(top) {
  for (let round = 0; round < 64; round += 1) {
    const lack = missingUnder(top);
    if (!lack.length) return true;
    const got = keep ? await keep.piecesOf(lack) : new Map();
    for (const [l, json] of got) held.set(l, JSON.parse(json));
    const rest = lack.filter((l) => !got.has(l));
    if (rest.length) { if (!navigator.onLine && !got.size) return false; await fetchPieces(rest); }
  }
  return !missingUnder(top).length;
}
async function fetchPieces(labels) {
  const got = await (await fetch(`${location.origin}/mirror/pieces`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ labels }) })).json();
  const ok = [];
  for (const [label, json] of Object.entries(got)) if (labelOf(enc.encode(json)) === label) { held.set(label, JSON.parse(json)); ok.push([label, json]); } else stat.refused += 1;
  keep?.keepPieces(ok);
  stat.asked = (stat.asked ?? 0) + labels.length;
}

{
  const before = lastRoots[want];
  // Only from this device: a root whose pieces are not all kept here is not drawn early.
  if (before && keep) (async () => {
    const t0 = performance.now();
    for (let round = 0; round < 64; round += 1) {
      const lack = missingUnder(before);
      if (!lack.length) break;
      const got = await keep.piecesOf(lack);
      if (got.size < lack.length) return;
      for (const [l, json] of got) held.set(l, JSON.parse(json));
    }
    if (root || missingUnder(before).length) return; // the engine answered first, or something was not kept
    root = before; url = want; draw(); stat.fromBefore = Math.round(performance.now() - t0); tell({ url: want, title: document.title });
  })().catch(() => {});
}
// ---- the stream
const sizeNow = () => `w=${innerWidth}&h=${innerHeight}&dpr=${devicePixelRatio}`;
const stream = new EventSource(`${location.origin}/mirror/stream?url=${encodeURIComponent(want)}&${sizeNow()}&vid=${vid}`);
stream.addEventListener("refused", (event) => tell({ refused: JSON.parse(event.data) }));
let frames = Promise.resolve();
stream.onmessage = (event) => { frames = frames.then(() => onFrame(event)).catch(() => {}); };
// The size the stream was opened with may be stale (a frame shown after it was made): the first frame sends the size now.
let sizeSent = false;
async function onFrame(event) {
  if (!sizeSent) { sizeSent = true; if (innerWidth && innerHeight) act({ kind: "size", w: innerWidth, h: innerHeight }); }
  const t0 = performance.now();
  const frame = JSON.parse(event.data);
  const fresh = [];
  for (const [label, json] of Object.entries(frame.nodes)) {
    if (labelOf(enc.encode(json)) !== label) { stat.refused += 1; return; }
    fresh.push([label, JSON.parse(json), json]);
  }
  for (const [label, rec] of fresh) held.set(label, rec);
  keep?.keepPieces(fresh.map(([l, , j]) => [l, j]));
  if (stat.kept) await fill(frame.root);
  const t1 = performance.now();
  const moved = frame.url !== url;
  root = frame.root;
  url = frame.url;
  rememberRoot(url, root);
  if (moved) startWaiting();
  draw();
  if (moved) scrollTo(0, 0);
  const t2 = performance.now();
  stat.frames += 1; stat.pieces += fresh.length; stat.bytes += event.data.length; stat.checkMs = t1 - t0; stat.drawMs = t2 - t1;
  tell({ url, title: frame.title, root: frame.root, ads: frame.ads, walled: frame.walled, consent: frame.consent, download: frame.download, saved: frame.saved, frame: { pieces: fresh.length, bytes: event.data.length, checkMs: +stat.checkMs.toFixed(1), drawMs: +stat.drawMs.toFixed(1), captureMs: frame.captureMs, nameMs: frame.nameMs, behindMs: Date.now() - frame.at }, total: { ...stat, held: held.size } });
}
const tell = (m) => { try { parent.postMessage({ type: "hologram.mirror", ...m }, location.origin); } catch {} };

// ---- picture regions (canvas, video, frames from other sites) as tiles named by BLAKE3 (mirror-tiles.mjs). Each
// region has its own receiver: a record is drawn only if every tile it sends hashes to its name and the region's root
// after it is the one the record names. The tiles are kept by name, so a tile seen before comes as a name only. They
// are drawn by the device's GPU where it has one (WebGPU, else WebGL), at the engine's full pixel density.
const layer = document.createElement("holo-tiles");
layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647;display:block";
const tileKeep = tileStore(4096);
const keptTiles = new Set();
// Tiles kept from before are read back (each checked against its name) and the host is told their names.
keep?.tiles().then(async (list) => { for (const [name, pixels] of list) { tileKeep.put(name, pixels); keptTiles.add(name); } tstat.keptTiles = list.length; if (list.length) await tellHave("tiles", keep.filters().tiles); }).catch(() => {});
const regions = new Map(); // id -> { canvas, pw, ph, receiver, drawer, chain }
const tstat = { records: 0, sent: 0, held: 0, refused: 0, drawMs: 0, drawer: "" };
let drawPath = 1;
const forcedDraw = Number(new URLSearchParams(location.search).get("draw")) || 0;
// WebGL until the WebGPU drawer is checked here (it drew black in a test); ?draw=3 tries it.
// The person's screen, measured once: how often it refreshes, so the engine draws at that rate (above 75 a second it
// is started for it), and its pixel density, sent with the stream so still pictures are read at that sharpness.
deviceOf().then((d) => { tstat.screenHz = d.refresh; act({ kind: "screen", hz: d.refresh, dpr: devicePixelRatio }); }).catch(() => {});
const pathReady = forcedDraw ? Promise.resolve(drawPath = forcedDraw) : deviceOf({ frames: null }).then((d) => (drawPath = d.gl ? 2 : 1)).catch(() => drawPath);
const bytesOf = (b64) => { const s = atob(b64); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i); return out; };
stream.addEventListener("tiles", (event) => onTiles(JSON.parse(event.data)));
// The binary tile stream: u32 length, JSON, u32 length, record (deflated when the JSON says z).
(async () => {
  const res = await fetch(`${location.origin}/mirror/tiles?vid=${vid}`);
  const reader = res.body.getReader();
  let buf = new Uint8Array(0);
  const u32 = (b, at) => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24) >>> 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    const next = new Uint8Array(buf.length + value.length);
    next.set(buf); next.set(value, buf.length); buf = next;
    let at = 0;
    for (;;) {
      if (buf.length - at < 4) break;
      const jl = u32(buf, at);
      if (buf.length - at < 8 + jl) break;
      const rl = u32(buf, at + 4 + jl);
      if (buf.length - at < 8 + jl + rl) break;
      const m = JSON.parse(dec.decode(buf.subarray(at + 4, at + 4 + jl)));
      if (rl) m.bin = buf.slice(at + 8 + jl, at + 8 + jl + rl);
      tstat.wireBytes = (tstat.wireBytes ?? 0) + 8 + jl + rl;
      onTiles(m);
      at += 8 + jl + rl;
    }
    buf = buf.slice(at);
  }
})().catch(() => {});
const unsqueeze = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
function onTiles(m) {
  if (m.regions) { for (const [id, r] of regions) if (!m.regions.includes(id)) { r.canvas.remove(); r.drawer?.stop?.(); r.old?.canvas.remove(); regions.delete(id); } return; }
  const { id, x, y, w, h, pw, ph } = m.at;
  let r = regions.get(id);
  if (!r || r.pw !== pw || r.ph !== ph) {
    // A new detail of the same region: the picture shown stays until the new one has drawn its first frame.
    const old = r;
    const canvas = document.createElement("canvas");
    canvas.style.cssText = `position:fixed;pointer-events:auto;image-rendering:auto;visibility:${old ? "hidden" : "visible"}`;
    layer.appendChild(canvas);
    const grid = gridOf(pw, ph);
    r = { canvas, pw, ph, grid, old, receiver: null, drawer: null, chain: pathReady.then(() => (drawPath === 2 && sharpDrawer(canvas, pw, ph, Math.round(w * devicePixelRatio), Math.round(h * devicePixelRatio), grid)) || drawerFor(drawPath, canvas, pw, ph, grid, 4096)).then((d) => { r.drawer = d; tstat.drawer = d.kind; }) };
    regions.set(id, r);
  }
  if (r.old) Object.assign(r.old.canvas.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
  Object.assign(r.canvas.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
  if (!m.record && !m.bin) return;
  const raw = m.bin ?? bytesOf(m.record);
  r.chain = r.chain.then(async () => {
    const bytes = m.z ? await unsqueeze(raw) : raw;
    // After a refusal the host starts the picture again from frame 0; records still on their way are passed over.
    if (r.waiting && m.seq !== 0) return;
    if (m.seq === 0 || !r.receiver) { r.receiver = sceneReceiver(r.grid.cols, r.grid.rows, tileKeep); r.waiting = false; }
    const t0 = performance.now();
    try {
      const out = r.receiver.take(bytes);
      for (const d of out.drawn) r.drawer.draw(d.index, d.tile);
      const newTiles = out.drawn.filter((d) => !keptTiles.has(d.name));
      for (const d of newTiles) keptTiles.add(d.name);
      if (newTiles.length) keep?.keepTiles(newTiles.map((d) => [d.name, d.tile.pixels]));
      r.drawer.present?.();
      if (r.old) { r.canvas.style.visibility = "visible"; r.old.canvas.remove(); r.old.drawer?.stop?.(); r.old = null; }
      tstat.records += 1; tstat.sent += out.sent; tstat.held += out.held; tstat.drawMs = performance.now() - t0;
    } catch (error) {
      tstat.refused += 1;
      tstat.why = { ...(tstat.why ?? {}), [error?.code ?? String(error?.message ?? error).slice(0, 40)]: ((tstat.why ?? {})[error?.code ?? String(error?.message ?? error).slice(0, 40)] ?? 0) + 1 };
      r.receiver = null;
      if (!r.waiting) act({ kind: "tiles-reset" });
      r.waiting = true;
    }
  });
}
globalThis.mirror = { stat, held, tiles: tstat, tileKeep, regions, get root() { return root; } };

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
  if (layer.contains(el) || dragged) { event.preventDefault(); event.stopPropagation(); dragged = false; return; }
  const field = el.closest?.("input, textarea, select, [contenteditable]");
  if (!field || el.type === "checkbox" || el.type === "radio" || el.type === "submit" || el.type === "button") event.preventDefault();
  const path = pathOf(el);
  if (path !== null) act({ kind: "click", path });
}, true);
document.addEventListener("submit", (event) => event.preventDefault(), true);

// ---- the pointer, wheel and keys, as the engine's own: a picture (a WebGL scene, a video, a frame) takes them all; on
// the page's own text a press and release stays a click on its node, and a press that moves becomes a drag. Inputs go
// in order, one request at a time; moves waiting behind a request are folded into the newest one.
const inputs = [];
let pumping = false;
function input(e) {
  const last = inputs[inputs.length - 1];
  if (e.type === "move" && last?.type === "move") inputs[inputs.length - 1] = e;
  else if (e.type === "wheel" && last?.type === "wheel" && last.x === e.x && last.y === e.y) { last.dx += e.dx; last.dy += e.dy; }
  else inputs.push(e);
  if (pumping) return;
  pumping = true;
  (async () => { while (inputs.length) await act({ kind: "input", list: inputs.splice(0) }); pumping = false; })();
}
let pressed = null; // { x, y, button, picture, sent }
let dragged = false;
let pictureFocus = false;
const onPicture = (event) => layer.contains(target(event));
const fieldFocused = () => !!document.activeElement?.closest?.("input, textarea, select, [contenteditable]");
const canScroll = () => document.documentElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1;
document.addEventListener("pointerdown", (event) => {
  const picture = onPicture(event);
  pictureFocus = picture;
  pressed = { x: event.clientX, y: event.clientY, button: event.button, picture, sent: picture };
  if (picture) { event.preventDefault(); try { target(event).setPointerCapture(event.pointerId); } catch {} input({ type: "move", x: event.clientX, y: event.clientY }); input({ type: "down", x: event.clientX, y: event.clientY, button: event.button }); }
}, true);
document.addEventListener("pointermove", (event) => {
  if (pressed && !pressed.sent && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 4 && !fieldFocused()) {
    // A press on the page's own nodes that moves: a drag (a 3D page turned by dragging over its HTML, a slider).
    pressed.sent = true; dragged = true;
    getSelection()?.removeAllRanges();
    input({ type: "move", x: pressed.x, y: pressed.y }); input({ type: "down", x: pressed.x, y: pressed.y, button: pressed.button });
  }
  if (pressed?.sent || onPicture(event)) { if (pressed?.sent) event.preventDefault(); input({ type: "move", x: event.clientX, y: event.clientY }); }
}, true);
const release = (event) => {
  if (pressed?.sent) input({ type: "up", x: event.clientX, y: event.clientY, button: pressed.button });
  pressed = null;
};
document.addEventListener("pointerup", release, true);
document.addEventListener("pointercancel", release, true);
document.addEventListener("contextmenu", (event) => { if (onPicture(event)) event.preventDefault(); }, true);
document.addEventListener("dragstart", (event) => { if (pressed?.sent) event.preventDefault(); }, true);
addEventListener("wheel", (event) => {
  // Over a picture, or on a page that does not scroll, the wheel is the page's own (zooming a scene, turning a view).
  if (!onPicture(event) && canScroll()) return;
  event.preventDefault();
  const k = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
  input({ type: "wheel", x: event.clientX, y: event.clientY, dx: event.deltaX * k, dy: event.deltaY * k });
}, { passive: false, capture: true });
const KEYS_KEPT = new Set(["Enter", "Escape", "Tab"]);
for (const type of ["keydown", "keyup"]) addEventListener(type, (event) => {
  if (fieldFocused() || KEYS_KEPT.has(event.key) || event.ctrlKey || event.metaKey) return;
  // Keys go to the engine when the person last pressed on a picture, or when the page itself does not scroll.
  if (!pictureFocus && canScroll()) return;
  event.preventDefault();
  if (event.repeat) return; // the engine repeats a held key itself
  input({ type, key: event.key === " " ? "Space" : event.key });
}, true);
// Keys still down when the view loses focus are let go in the engine too.
const keysDown = new Set();
addEventListener("keydown", (event) => { if (!fieldFocused()) keysDown.add(event.key === " " ? "Space" : event.key); }, true);
addEventListener("keyup", (event) => keysDown.delete(event.key === " " ? "Space" : event.key), true);
addEventListener("blur", () => { for (const k of keysDown) input({ type: "keyup", key: k }); keysDown.clear(); });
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
