// The test page of the scene of names: a moving desktop is drawn here as a stand-in for a machine's screen, cut into
// tiles, named, written as records, read back by a receiver that keeps tiles by name, and drawn. Every decision
// (the grid, the drawer, the sharpness, how many tiles are kept) is the scene word's answer.
import { TILE_BYTES, changedTiles, differ, drawerFor, keepScene, openScene as openKept, sceneReceiver, sceneSender, tileStore } from "../../kappa-scene.mjs";
import { memoryBacking } from "../../backing.mjs";
import { openScene } from "../../desk-kernel.mjs";
import { engine, ready } from "../../hash.mjs";

const $ = (id) => document.getElementById(id);
const BASE = [1920, 1080], BUDGET = Number(new URLSearchParams(location.search).get("budget") ?? 64);
const said = (text) => { $("said").textContent = text; };
const rows = (node, pairs) => { node.replaceChildren(...pairs.flatMap(([k, v]) => { const dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = k; dd.textContent = String(v); return [dt, dd]; })); };

await ready;
const ask = openScene();
const gpu = await (async () => { try { return (await navigator.gpu?.requestAdapter()) ? 1 : 0; } catch { return 0; } })();
const gl = document.createElement("canvas").getContext("webgl2") ? 1 : 0;
// The display's refresh, as this page is given frames: the middle of sixty of them.
// A page that is not in view is given no frames: then 60 is taken, after two seconds.
const refresh = await new Promise((done) => { setTimeout(() => done(60), 2000); const t = []; const f = (x) => { t.push(x); if (t.length < 61) requestAnimationFrame(f); else { const d = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b); done(Math.max(1, Math.min(480, Math.round(1000 / d[30])))); } }; requestAnimationFrame(f); });

const source = document.createElement("canvas");
const pen = source.getContext("2d", { willReadFrequently: true, alpha: false });
const wall = await new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = "../../frame/published/backdrops/Q1p7bh3SHj8.jpg"; });
const TEXT = "A frame is a short list of names. What was seen before costs a name and no upload. ";
const noise = new Uint8ClampedArray(320 * 180 * 4);

function paint(n, w, h) {
  const k = w / BASE[0];
  pen.setTransform(k, 0, 0, k, 0, 0);
  if (wall) pen.drawImage(wall, 0, 0, BASE[0], BASE[1]); else { pen.fillStyle = "#10243a"; pen.fillRect(0, 0, BASE[0], BASE[1]); }
  const win = (x, y, ww, hh, title) => { pen.fillStyle = "rgba(20,20,24,0.96)"; pen.fillRect(x, y, ww, hh); pen.fillStyle = "#2a2a30"; pen.fillRect(x, y, ww, 34); pen.fillStyle = "#e6e6e6"; pen.font = "600 15px system-ui"; pen.fillText(title, x + 13, y + 22); };
  // Typing: one more letter every third frame, and a caret that blinks.
  win(120, 120, 760, 420, "Notes");
  pen.font = "17px ui-monospace, Consolas, monospace"; pen.fillStyle = "#e6e6e6";
  const typed = $("typing").checked ? Math.floor(n / 3) % (TEXT.length * 6) : 0;
  const all = TEXT.repeat(6).slice(0, typed);
  for (let line = 0; line * 62 < all.length && line < 14; line += 1) pen.fillText(all.slice(line * 62, line * 62 + 62), 140, 190 + line * 24);
  if ($("typing").checked && Math.floor(n / 30) % 2 === 0) { const line = Math.min(13, Math.floor(typed / 62)); pen.fillRect(140 + (typed % 62) * 10.2, 174 + line * 24, 2, 20); }
  // Scrolling text: a line up every fourth frame.
  win(980, 160, 780, 520, "Terminal");
  pen.save(); pen.beginPath(); pen.rect(980, 194, 780, 486); pen.clip();
  const top = $("scroll").checked ? Math.floor(n / 4) : 0;
  pen.fillStyle = "#9fe6a0";
  for (let i = 0; i < 22; i += 1) pen.fillText(`${String(top + i).padStart(5, "0")}  blake3:${((top + i) * 2654435761 >>> 0).toString(16).padStart(8, "0")}  ok`, 1000, 220 + i * 22);
  pen.restore();
  // A window dragged round a loop of 240 frames: the same places come again.
  const a = ($("drag").checked ? (n % 240) : 0) / 240 * Math.PI * 2;
  const dx = Math.round(520 + Math.cos(a) * 300), dy = Math.round(640 + Math.sin(a * 2) * 120);
  win(dx, dy, 360, 220, "Files");
  pen.fillStyle = "#8ab4ff"; for (let i = 0; i < 5; i += 1) pen.fillRect(dx + 20, dy + 54 + i * 30, 200 + i * 20, 14);
  // A menu that opens and closes: the first time it is new, after that both pictures have been seen.
  if ($("menu").checked && Math.floor(n / 45) % 2 === 1) { pen.fillStyle = "rgba(34,34,40,0.98)"; pen.fillRect(300, 170, 300, 380); pen.fillStyle = "#e6e6e6"; pen.font = "15px system-ui"; ["New window", "Open", "Save", "Share", "Print", "Find", "Settings", "Quit"].forEach((t, i) => pen.fillText(t, 322, 206 + i * 44)); }
  if ($("video").checked) {
    const u = new Uint32Array(noise.buffer); let s = (n * 2654435761) >>> 0;
    for (let i = 0; i < u.length; i += 1) { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; u[i] = s | 0xff000000; }
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.putImageData(new ImageData(noise, 320, 180), Math.round(1500 * k), Math.round(760 * k));
  }
  pen.setTransform(1, 0, 0, 1, 0, 0);
  return pen.getImageData(0, 0, w, h).data;
}

let scale = 100, run = null;

async function start() {
  const width = Math.round(BASE[0] * scale / 100), height = Math.round(BASE[1] * scale / 100);
  const [cols, rowsN, path, , keep] = (await ask(`${width} ${height} ${gpu} ${gl} ${refresh} 0 ${scale} ${BUDGET}`)).split(" ").map(Number);
  const grid = { cols, rows: rowsN };
  source.width = width; source.height = height;
  const fresh = document.createElement("canvas"); fresh.id = "screen";
  $("screen").replaceWith(fresh);
  // Which names are on screen now, counted by place, so the store never drops one of them.
  const placed = new Array(cols * rowsN).fill(null), shownNow = new Map();
  const place = (index, name) => { const was = placed[index]; if (was === name) return; if (was) { const n = shownNow.get(was) - 1; if (n) shownNow.set(was, n); else shownNow.delete(was); } placed[index] = name; shownNow.set(name, (shownNow.get(name) ?? 0) + 1); };
  let drawer = null;
  const store = tileStore(keep, { shown: (name) => shownNow.has(name), onDrop: (tile) => drawer?.drop(tile) });
  drawer = await drawerFor(path, fresh, width, height, grid, keep);
  const sender = sceneSender(cols, rowsN), receiver = sceneReceiver(cols, rowsN, store);
  const history = [];
  const me = { stop: false, n: 0, before: null, sums: new Float64Array(7), frames: 0, changed: 0, sent: 0, held: 0, bytes: 0, since: performance.now(), late: 0, fps: 0, frameMs: 0, root: "", live: true, shown: null, kept: null };
  run = me;
  const backing = memoryBacking();

  const draw = (scene, places) => { let missing = 0; for (const i of places) { const name = Array.from(scene.tiles.subarray(i * 32, i * 32 + 32), (b) => b.toString(16).padStart(2, "0")).join(""); const tile = store.peek(name); if (tile) drawer.draw(i, tile); else missing += 1; } drawer.present(); return missing; };

  function tick() {
    if (me.stop) return;
    requestAnimationFrame(tick);
    const t0 = performance.now();
    const pixels = paint(me.n, width, height); const t1 = performance.now();
    const changes = changedTiles(pixels, me.before, width, height, grid); const t2 = performance.now();
    const frame = sender.frame(changes); const t3 = performance.now();
    const record = sender.record(frame, (name) => store.has(name)); const t4 = performance.now();
    const took = receiver.take(record); for (const d of took.drawn) place(d.index, d.name); const t5 = performance.now();
    if (me.live) { for (const d of took.drawn) drawer.draw(d.index, d.tile); drawer.present(); me.shown = receiver.names.copy(); }
    const t6 = performance.now();
    me.before = pixels; me.n += 1;
    const s = me.sums; s[0] += t1 - t0; s[1] += t2 - t1; s[2] += t3 - t2; s[3] += t4 - t3; s[4] += t5 - t4; s[5] += t6 - t5; s[6] += t6 - t0;
    me.frames += 1; me.changed += changes.length; me.sent += took.sent; me.held += took.held; me.bytes += record.length; me.root = took.root;
    history.push(receiver.names.copy()); if (history.length > 300) history.shift();
    $("back").max = String(history.length - 1); if (me.live) $("back").value = $("back").max;
  }

  $("back").oninput = () => { me.live = false; const target = history[Number($("back").value)]; const missing = draw(target, differ(me.shown, target)); me.shown = target; said(`Showing an earlier screen, ${history.length - 1 - Number($("back").value)} frames back${missing ? `; ${missing} of its tiles are no longer kept` : ""}.`); };
  $("live").onclick = () => { if (me.live) return; draw(receiver.names.copy(), differ(me.shown, receiver.names.copy())); me.shown = receiver.names.copy(); me.live = true; said("Live."); };
  $("keep").onclick = async () => { const t = performance.now(); const scene = me.shown; try { me.kept = await keepScene(backing, scene, (name) => store.peek(name)?.pixels, { width, height }); $("reopen").disabled = false; said(`Kept as ${me.kept.slice(0, 19)}… in ${(performance.now() - t).toFixed(1)} ms.`); } catch (error) { said(`Not kept: ${error.message}.`); } };
  $("reopen").onclick = async () => { const t = performance.now(); let back; try { back = await openKept(backing, me.kept); } catch (error) { said(`Not reopened: ${error.message}.`); return; } for (const [name, pixels] of back.tiles) store.put(name, pixels); me.live = false; const missing = draw(back.scene, differ(me.shown, back.scene)); me.shown = back.scene; said(`Reopened ${me.kept.slice(0, 19)}… in ${(performance.now() - t).toFixed(1)} ms, every tile hashed again${missing ? `; ${missing} missing` : ""}.`); };

  const report = setInterval(async () => {
    if (me.stop) { clearInterval(report); return; }
    const now = performance.now(), f = Math.max(1, me.frames), s = me.sums;
    me.fps = me.frames * 1000 / (now - me.since); me.frameMs = s[6] / f;
    const raw = width * height * 4;
    globalThis.sceneStats = { width, height, cols, rows: rowsN, drawer: drawer.kind, hash: engine(), refresh, scale, keep, fps: +me.fps.toFixed(1), frameMs: +me.frameMs.toFixed(2), paintMs: +(s[0] / f).toFixed(2), findMs: +(s[1] / f).toFixed(2), nameMs: +(s[2] / f).toFixed(3), recordMs: +(s[3] / f).toFixed(3), takeMs: +(s[4] / f).toFixed(3), drawMs: +(s[5] / f).toFixed(3), changed: +(me.changed / f).toFixed(1), sent: +(me.sent / f).toFixed(1), held: +(me.held / f).toFixed(1), bytes: Math.round(me.bytes / f), raw, kept: store.size, root: me.root, uploads: drawer.uploads, copies: drawer.copies };
    const st = globalThis.sceneStats;
    rows($("now"), [["Screen", `${width} x ${height}, ${cols} x ${rowsN} tiles`], ["Drawn by", st.drawer], ["Hashing by", st.hash], ["Frames a second", `${st.fps} of ${refresh}`], ["Sharpness", `${scale}%`], ["Tiles changed a frame", st.changed], ["Sent with pixels", st.sent], ["Sent as a name only", st.held], ["Bytes a frame", `${st.bytes.toLocaleString()} of ${raw.toLocaleString()}`], ["Tiles kept", `${st.kept} of ${keep}`], ["Screen's name", st.root.slice(7, 23)]]);
    rows($("cost"), [["Drawing the stand-in", st.paintMs], ["Finding what changed", st.findMs], ["Naming", st.nameMs], ["Writing the record", st.recordMs], ["Reading and checking it", st.takeMs], ["Putting it on screen", st.drawMs]]);
    // The model is asked how sharp to draw, from the time the scene's own work took (in tenths of a millisecond).
    const work = Math.round((s[1] + s[2] + s[3] + s[4] + s[5]) / f * 10);
    const next = Number((await ask(`${width} ${height} ${gpu} ${gl} ${refresh} ${Math.min(100000, work)} ${scale} ${BUDGET}`)).split(" ")[3]);
    me.sums = new Float64Array(7); me.frames = me.changed = me.sent = me.held = me.bytes = 0; me.since = now;
    if (next !== scale && !new URLSearchParams(location.search).has("fixed")) { scale = next; me.stop = true; clearInterval(report); said(`The model set sharpness to ${scale}%.`); start(); }
  }, 1000);
  said(`Live. The model chose ${drawer.kind === "webgpu" ? "the GPU" : drawer.kind === "webgl2" ? "WebGL" : "the plain canvas"}, ${cols} by ${rowsN} tiles, and to keep ${keep} tiles.`);
  requestAnimationFrame(tick);
}
start();
