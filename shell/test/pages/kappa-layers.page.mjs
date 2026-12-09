// The test page of layers with places: a stand-in desktop of five layers (a backdrop, a window that is typed in, a
// counter behind it, a window dragged round a loop, a menu that opens and closes). Each layer's picture is named
// tile by tile in its own coordinates; a frame's record carries places and only the tiles that are new; the model
// (the scene word) clips every layer and says which are hidden, and a hidden layer's picture is not sent.
import { changedTiles, gridOf, sceneSender, tileStore } from "../../kappa-scene.mjs";
import { layersAsk, layersRead, layersReceiver, layersSender } from "../../kappa-layers.mjs";
import { openScene } from "../../desk-kernel.mjs";
import { engine, ready } from "../../hash.mjs";

const $ = (id) => document.getElementById(id);
const W = 1920, H = 1080;
const said = (text) => { $("said").textContent = text; };
const rows = (node, pairs) => { node.replaceChildren(...pairs.flatMap(([k, v]) => { const dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = k; dd.textContent = String(v); return [dt, dd]; })); };
const on = (id) => $(id).checked;

await ready;
const ask = openScene();
const wall = await new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = "../../frame/published/backdrops/Q1p7bh3SHj8.jpg"; });
const TEXT = "A window that moves changes its place and none of its tiles. ";

// The source's side: each layer is painted on its own canvas, and read only when its picture changed.
const made = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return { c, pen: c.getContext("2d", { willReadFrequently: true, alpha: false }), w, h }; };
const frameOfWindow = (s, title) => { s.pen.fillStyle = "#17171b"; s.pen.fillRect(0, 0, s.w, s.h); s.pen.fillStyle = "#2a2a30"; s.pen.fillRect(0, 0, s.w, 34); s.pen.fillStyle = "#e6e6e6"; s.pen.font = "13px system-ui, sans-serif"; s.pen.textBaseline = "middle"; s.pen.fillText(title, 13, 17); };
const src = { 1: made(W, H), 2: made(900, 560), 3: made(520, 340), 4: made(220, 260), 5: made(200, 80) };
{ const s = src[1]; if (wall) s.pen.drawImage(wall, 0, 0, W, H); else { const g = s.pen.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#0b1d33"); g.addColorStop(1, "#1d0b2b"); s.pen.fillStyle = g; s.pen.fillRect(0, 0, W, H); } }
frameOfWindow(src[2], "Notes"); frameOfWindow(src[3], "A window being dragged");
{ const s = src[3]; s.pen.fillStyle = "#3b82f6"; s.pen.fillRect(21, 55, 180, 110); s.pen.fillStyle = "#e6e6e6"; s.pen.fillText("Its picture is sent once.", 21, 200); }
{ const s = src[4]; s.pen.fillStyle = "#222228"; s.pen.fillRect(0, 0, s.w, s.h); s.pen.fillStyle = "#e6e6e6"; s.pen.font = "13px system-ui, sans-serif"; s.pen.textBaseline = "middle"; ["New window", "Open", "Save", "Share", "Settings", "Quit"].forEach((t, i) => s.pen.fillText(t, 16, 26 + i * 38)); }
const pixelsOf = (id) => src[id].pen.getImageData(0, 0, src[id].w, src[id].h).data;
const paintTyping = (n) => { const s = src[2], count = Math.floor(n / 4) % 1400, perLine = 96; s.pen.fillStyle = "#17171b"; s.pen.fillRect(0, 34, s.w, s.h - 34); s.pen.fillStyle = "#d4d4d4"; s.pen.font = "14px ui-monospace, Consolas, monospace"; s.pen.textBaseline = "top"; for (let line = 0; line * perLine < count && line < 24; line += 1) { let text = ""; for (let i = line * perLine; i < Math.min(count, (line + 1) * perLine); i += 1) text += TEXT[i % TEXT.length]; s.pen.fillText(text, 16, 50 + line * 21); } };
const paintClock = (n) => { const s = src[5]; s.pen.fillStyle = "#101014"; s.pen.fillRect(0, 0, s.w, s.h); s.pen.fillStyle = "#9ae6b4"; s.pen.font = "28px ui-monospace, Consolas, monospace"; s.pen.textBaseline = "middle"; s.pen.fillText(String(n).padStart(8, "0"), 16, 40); };

// The receiving side: one canvas a layer, drawn from the tiles the record brings; then the device composites.
const store = tileStore(8192);
const sender = layersSender(), receiver = layersReceiver(store);
const held = new Map();
const canvasOf = (id, l) => { let c = held.get(id); if (!c || c.w !== l.w || c.h !== l.h) { const e = document.createElement("canvas"); e.width = l.w; e.height = l.h; c = { e, pen: e.getContext("2d", { alpha: false }), w: l.w, h: l.h }; held.set(id, c); } return c; };
const screen = $("screen"); screen.width = W; screen.height = H;
const out = screen.getContext("2d", { alpha: false, willReadFrequently: true });
const flat = { sender: null, before: null, store: tileStore(4096) };

const me = { n: 0, sums: new Float64Array(6), frames: 0, bytes: 0, placed: 0, surfaces: 0, owed: 0, sent: 0, held: 0, asks: 0, flatBytes: 0, flatFrames: 0, since: performance.now(), root: "", hidden: new Set(), plan: [], sig: "", was: {} };

async function tick() {
  const t0 = performance.now();
  const n = me.n, loop = n % 240, a = (loop / 240) * Math.PI * 2;
  const order = [], layers = {};
  const put = (id, x, y, solid, changed) => { order.push(id); layers[id] = { x, y, w: src[id].w, h: src[id].h, solid, pixels: changed ? pixelsOf(id) : null }; };
  const first = n === 0;
  if (on("menu") && loop >= 60 && loop < 150) put(4, 168, 96, true, !me.was[4]);
  if (on("front")) { if (on("clock")) paintClock(n); put(5, 320, 300, true, first || on("clock") || !me.was[5]); }
  put(3, on("drag") ? Math.round(700 + Math.cos(a) * 560) : 700, on("drag") ? Math.round(360 + Math.sin(a) * 300) : 360, true, first);
  const typed = on("typing") && n % 4 === 0; if (typed || first) paintTyping(n);
  put(2, 140, 120, true, typed || first);
  if (!on("front")) { if (on("clock")) paintClock(n); put(5, 320, 300, true, first || on("clock") || !me.was[5]); }
  put(1, 0, 0, true, first);
  me.was = layers;
  const t1 = performance.now();
  // The model is asked whenever a place or the order changed: it clips every layer and marks the hidden ones.
  const list = order.map((id) => layers[id]);
  const sig = order.map((id) => `${id}:${layers[id].x},${layers[id].y}`).join(" ");
  if (sig !== me.sig) { me.plan = layersRead(await ask(layersAsk(W, H, list))); me.sig = sig; me.hidden = new Set(order.filter((_, i) => me.plan[i].hidden)); me.asks += 1; }
  const t2 = performance.now();
  const made = sender.frame({ order, layers }, me.hidden, (name) => store.has(name));
  const t3 = performance.now();
  const took = receiver.take(made.record);
  for (const d of took.drawn) { const l = took.layers.get(d.id), c = canvasOf(d.id, l); for (const t of d.tiles) c.pen.putImageData(new ImageData(new Uint8ClampedArray(t.tile.pixels.buffer, t.tile.pixels.byteOffset, 16384), 64, 64), (t.index % l.grid.cols) * 64, Math.floor(t.index / l.grid.cols) * 64); }
  const t4 = performance.now();
  for (let i = took.order.length - 1; i >= 0; i -= 1) { const id = took.order[i]; if (me.hidden.has(id)) continue; const l = took.layers.get(id), c = held.get(id); if (c) out.drawImage(c.e, l.x, l.y); }
  const t5 = performance.now();
  if (on("flat")) {
    flat.sender ??= sceneSender(30, 17);
    const pixels = out.getImageData(0, 0, W, H).data, changes = changedTiles(pixels, flat.before, W, H, gridOf(W, H)), f = flat.sender.frame(changes);
    me.flatBytes += flat.sender.record(f, (name) => flat.store.has(name)).length; for (const e of f.entries) flat.store.put(e.name, e.pixels);
    flat.before = pixels; me.flatFrames += 1;
  } else { flat.sender = null; flat.before = null; }
  const s = me.sums; s[0] += t1 - t0; s[1] += t2 - t1; s[2] += t3 - t2; s[3] += t4 - t3; s[4] += t5 - t4; s[5] += t5 - t0;
  me.frames += 1; me.bytes += made.record.length; me.placed += made.placed; me.surfaces += made.surfaces; me.owed += made.owed; me.sent += took.sent; me.held += took.held; me.root = took.root; me.n += 1;
  requestAnimationFrame(tick);
}

setInterval(() => {
  const now = performance.now(), f = Math.max(1, me.frames), s = me.sums, raw = W * H * 4;
  const st = globalThis.layerStats = { frame: me.n, layers: receiver.order.length, hidden: me.hidden.size, hash: engine(), fps: +(me.frames * 1000 / (now - me.since)).toFixed(1), bytes: Math.round(me.bytes / f), raw, flatBytes: me.flatFrames ? Math.round(me.flatBytes / me.flatFrames) : null, placed: +(me.placed / f).toFixed(2), surfaces: +(me.surfaces / f).toFixed(2), owed: +(me.owed / f).toFixed(2), sent: +(me.sent / f).toFixed(2), held: +(me.held / f).toFixed(2), asks: +(me.asks / f).toFixed(2), paintMs: +(s[0] / f).toFixed(2), askMs: +(s[1] / Math.max(1, me.asks)).toFixed(2), sendMs: +(s[2] / f).toFixed(2), takeMs: +(s[3] / f).toFixed(2), composeMs: +(s[4] / f).toFixed(2), frameMs: +(s[5] / f).toFixed(2), kept: store.size, root: me.root };
  rows($("now"), [["Screen", `${W} x ${H}`], ["Layers", `${st.layers}, ${st.hidden} hidden`], ["Hashing by", st.hash], ["Frames a second", st.fps], ["Bytes a frame", `${st.bytes.toLocaleString()} of ${raw.toLocaleString()}`], ["As one flat screen", st.flatBytes === null ? "not measured" : `${st.flatBytes.toLocaleString()} bytes a frame`], ["Places sent a frame", st.placed], ["Pictures sent a frame", st.surfaces], ["Pictures held back, hidden", st.owed], ["Tiles sent with pixels", st.sent], ["Tiles sent as a name only", st.held], ["Tiles kept", st.kept], ["Screen's name", st.root.slice(7, 23)]]);
  rows($("cost"), [["Drawing and reading the stand-in", st.paintMs], ["Asking the model, each ask", st.askMs], ["Asks a frame", st.asks], ["Naming and writing the record", st.sendMs], ["Reading, checking and drawing tiles", st.takeMs], ["Compositing", st.composeMs], ["Whole frame", st.frameMs]]);
  me.sums = new Float64Array(6); me.frames = me.bytes = me.placed = me.surfaces = me.owed = me.sent = me.held = me.asks = me.flatBytes = me.flatFrames = 0; me.since = now;
}, 1000);
said("Live. The model clips each layer and says which are hidden; a hidden layer's picture is not sent.");
requestAnimationFrame(tick);
