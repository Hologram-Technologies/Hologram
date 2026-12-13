// The page's side: a shelf of games, one press to play. It holds no rule of any game. It asks a worker for frames,
// checks every piece against its address, draws, and sends back what the person holds down.
import { receiver } from "./lib/stream.mjs";
import { scriptURL } from "../dom.mjs";
import { drawer as flat, KINDS as FLAT } from "./lib/draw.mjs";
import { drawer as solid, KINDS as SOLID } from "./lib/solid.mjs";
import { drawer as raster, KINDS as RASTER } from "./lib/raster.mjs";
const DRAWERS = { "flat/1": { make: flat, kinds: FLAT }, "solid/1": { make: solid, kinds: SOLID }, "raster/1": { make: raster, kinds: RASTER } };
import { recordAddress, canonical } from "./lib/kappa.mjs";
import { hold, piece } from "./lib/pieces.mjs";
import { keysOf, read, unpack, facts, plain } from "./lib/titles.mjs";

const $ = (id) => document.getElementById(id), BASE = new URL("./kappa/", location.href).href, KEPT = "hologram.games.kept.";
const stage = $("stage"), say = $("say"), wrong = $("wrong"), query = new URLSearchParams(location.search);
const framed = window.parent !== window;
const tell = (event, argument, text = "") => { if (framed) window.parent.postMessage({ hologram: 1, event, argument, text }, location.origin); };
const stat = { opens: [], frames: 0, pieces: 0, bytes: 0, tiles: 0, tileBytes: 0, last: null, drops: 0 };
const games = new Map();   // address -> { row, card, worker, ready (promise of the worker's ready), poster }
let playing = null, hintTimer = 0, findTimer = 0, nameTimer = 0, shop = null;
const nameBox = $("name");
// Framed by the home page, this page is in one of two states. "direct": a game was opened by its address, and closing it
// hands the view back (event 13, argument 0). "shelf": the shelf itself was asked for (#shelf), a closed game returns to
// the shelf, and Home hands the view back.
let shelfMode = false;
const hint = $("hint");

function workerFor(game) {
  if (game.worker) return game.ready;
  game.worker = new Worker(scriptURL(new URL("./game-worker.mjs", import.meta.url)), { type: "module" });
  game.ready = new Promise((yes, no) => {
    const first = ({ data }) => { if (data.ready) { game.worker.removeEventListener("message", first); game.info = data.ready; yes(data.ready); } else if (data.failed) no(new Error(data.failed)); };
    game.worker.addEventListener("message", first);
  });
  game.worker.postMessage({ open: { address: game.row.address, base: BASE } });
  return game.ready;
}
const drawerOf = (info) => { const d = DRAWERS[info.drawer]; if (!d || JSON.stringify(info.kinds) !== JSON.stringify(d.kinds)) throw new Error("this game was made for another drawer"); return d; };
// A canvas gives one kind of drawing for its whole life, so each game opened gets a new one.
const freshScreen = () => { const c = document.createElement("canvas"); c.id = "screen"; $("screen").replaceWith(c); wire(c); return c; };
const once = (worker, key) => new Promise((yes, no) => { const on = ({ data }) => { if (data[key]) { worker.removeEventListener("message", on); yes(data); } else if (data.failed) { worker.removeEventListener("message", on); no(new Error(data.failed)); } }; worker.addEventListener("message", on); });

// The card's picture is the game's own first frame, drawn small: no picture file exists.
async function poster(game) {
  const info = await workerFor(game);
  const kind = drawerOf(info), staged = info.roots.includes("stage") ? once(game.worker, "stage") : null;
  const got = once(game.worker, "frame"); game.worker.postMessage({ begin: { held: null, state: null } });
  const stageTree = staged ? receiver(info.kinds).take((await staged).stage) : null;
  const first = await got, tree = receiver(info.kinds).take(first.frame), d = kind.make(game.canvas, info.world, { keep: false });
  for (const [a, b] of first.tiles ?? []) d.give(a, b);
  d.fit(); d.draw(tree, stageTree);
}

function card(row) {
  const b = document.createElement("button"), game = { row, canvas: document.createElement("canvas") };
  b.type = "button"; b.className = "game"; b.setAttribute("role", "listitem");
  const t = document.createElement("b"), s = document.createElement("span"), k = document.createElement("code"), tag = document.createElement("em"), frame = document.createElement("div");
  t.textContent = row.title; s.textContent = row.about; k.textContent = row.address; k.title = row.address;
  tag.textContent = row.console?.name ?? "Hologram"; frame.className = "picture"; frame.append(game.canvas, tag);
  b.append(frame, t, s, k); game.card = b; games.set(row.address, game);
  // A shelf game's cover is a piece (made from the game's own picture, see `covers`): read by address, hashed, shown over the canvas.
  if (row.picture) piece(row.picture, BASE).then((bytes) => { const img = new Image(); img.className = "cover"; img.alt = ""; img.decoding = "async"; img.src = URL.createObjectURL(new Blob([bytes], { type: bytes[0] === 0x52 ? "image/webp" : "image/png" })); img.onload = () => { frame.insertBefore(img, tag); game.covered = true; }; }).catch(() => {});
  const go = document.createElement("i"); go.className = "go"; go.textContent = "Play"; frame.append(go);
  b.addEventListener("click", (e) => { if (shop && e.target !== go) shop.detail(row); else open(game).catch(fail); });
  const warm = () => workerFor(game).catch(() => {});
  b.addEventListener("pointerenter", warm); b.addEventListener("focus", warm);
  return b;
}
const fail = (error) => { wrong.textContent = String(error?.message ?? error); close(false); };

const readKept = (address) => { try { return JSON.parse(localStorage.getItem(KEPT + address) ?? "null"); } catch { return null; } };

async function open(game) {
  if (playing) return;
  const t0 = performance.now(), log = { title: game.row.title, keptMs: null, readyMs: null, firstMs: null, warmed: !!game.info, resumed: false };
  wrong.textContent = ""; stage.classList.add("open"); tell(13, 1);
  const screen = freshScreen();
  let kept = query.has("fresh") ? null : readKept(game.row.address), rx = null, d = null;
  // A kept frame is checked piece by piece and drawn before the worker, the record or the code is asked for.
  if (kept && DRAWERS[kept.drawer] && kept.tree) { try { const k = DRAWERS[kept.drawer]; rx = receiver(k.kinds, kept.tree); d = k.make(screen, kept.world, { keep: !query.has("plain") }); if (kept.picture) d.whole(await piece(kept.picture, BASE), kept.wide, kept.high); d.fit(); d.draw(rx.take({ root: kept.tree.root, nodes: [] })); log.keptMs = performance.now() - t0; } catch { rx = null; d = null; } }
  const info = await workerFor(game); log.readyMs = performance.now() - t0; log.pieces = info.pieces;
  const kind = drawerOf(info), kinds = info.kinds;
  if (!d) { d = kind.make(screen, info.world, { keep: !query.has("plain") }); d.fit(); }
  if (!rx) rx = receiver(kinds);
  const p = playing = { game, d, rx, info, held: 0, keys: new Set(), names: new Set(), voice: null, pointer: 0, waiting: false, lastStep: 0, raf: 0, root: null, played: new Set(), firstFrame: true, trees: [], fps: 0, seen: 0, since: performance.now(), audio: null, t0, log, show: query.has("say") };
  game.worker.onmessage = ({ data }) => {
    if (playing !== p) return;
    if (data.failed) return fail(data.failed);
    if (data.saved) return p.onSaved?.(data.saved);
    if (data.stage) { const a = performance.now(); try { p.stage = receiver(kinds).take(data.stage); } catch (error) { return fail(error); } log.stagePieces = data.stage.nodes.length; log.stageCheckMs = performance.now() - a; log.stageModelMs = data.stageMs; return; }
    if (data.fresh) { p.rx = receiver(kinds); p.onSwapped?.(data); }
    if (!data.frame) return;
    let tree;
    try { for (const [a, b] of data.tiles ?? []) p.d.give(a, b); tree = p.rx.take(data.frame); } catch (error) { return fail(error); }
    if (data.tiles) { stat.tiles += data.tiles.length; stat.tileBytes += data.tiles.reduce((n, t) => n + t[1].length, 0); }
    if (data.audio) p.voice?.(data.audio);
    p.root = data.frame.root; p.waiting = false;
    const tones = p.d.draw(tree, p.stage); if (data.frame.trim) p.d.trim?.();
    if (p.firstFrame) { p.firstFrame = false; for (const t of tones) p.played.add(`${t.hertz}:${t.id}`); log.firstMs = performance.now() - t0; log.resumed = !!data.resumed; log.firstPieces = data.frame.nodes.length; stat.opens.push(log); setTimeout(() => { if (playing !== p) return; if (info.rate) p.voice = voice(info.rate); else p.audio = sound(); }, 0); }
    else for (const t of tones) { const key = `${t.hertz}:${t.id}`; if (!p.played.has(key)) { p.played.add(key); p.audio?.(t.hertz, t.ms); } }
    stat.frames++; stat.pieces += data.frame.nodes.length; p.seen++;
    stat.last = { tick: data.tick, pieces: data.frame.nodes.length, modelMs: data.modelMs, stepMs: data.stepMs ?? 0, drawMs: p.d.stat.ms, roundMs: data.at ? performance.now() - data.at : null, drawn: { ...p.d.stat }, held: p.rx.held() };
    p.trees.push(tree); if (p.trees.length > 120) p.trees.shift();
    if (p.burst) { if (--p.burst.left > 0) { p.waiting = true; game.worker.postMessage({ tick: 1, held: p.burst.held ?? (p.burst.left % 90 < 45 ? 1 : 2), at: performance.now() }); } else { const b = p.burst; p.burst = null; b.done({ frames: b.frames, ms: performance.now() - b.t0, perSecond: (b.frames * 1000) / (performance.now() - b.t0), pieces: stat.pieces - b.pieces }); } }
    const now = performance.now(); if (now - p.since >= 500) { p.fps = (p.seen * 1000) / (now - p.since); p.seen = 0; p.since = now; if (p.show) say.textContent = `${p.d.stat.width} x ${p.d.stat.height}  ${p.fps.toFixed(0)} frames/s\nmodel ${(stat.last.modelMs + stat.last.stepMs).toFixed(2)} ms  draw ${stat.last.drawMs.toFixed(2)} ms  ${stat.last.pieces} new pieces\n${game.row.address}`; }
  };
  nameBox.firstChild.textContent = game.row.title; nameBox.lastChild.textContent = info.console || "Hologram"; nameBox.classList.add("on"); clearTimeout(nameTimer); nameTimer = setTimeout(() => nameBox.classList.remove("on"), 4000);
  if (info.binds) { const keys = info.binds.filter((b) => !b[1].startsWith("pad")), arrows = keys.some((b) => b[1].startsWith("Arrow")), rest = keys.filter((b) => !b[1].startsWith("Arrow")).map((b) => (b[0] === 1 ? `${b[1].toUpperCase()} pauses` : b[1].length === 1 ? b[1].toUpperCase() : b[1])); hint.textContent = [...(arrows ? ["Arrows"] : []), ...rest, "Esc back"].join("   "); hint.classList.add("on"); clearTimeout(hintTimer); hintTimer = setTimeout(() => hint.classList.remove("on"), 5000); }
  game.worker.postMessage({ begin: { held: kept?.tree && log.keptMs !== null ? kept.tree.nodes : null, state: kept ? { state: kept.state, address: kept.address, core: kept.core, picture: kept.picture, wide: kept.wide, high: kept.high } : null } });
  p.lastStep = performance.now();
  const hertz = info.hertz, loop = (now) => {
    if (playing !== p) return;
    p.raf = requestAnimationFrame(loop);
    if (p.d.fit()) p.lastStep = now;
    const steps = Math.min(5, Math.floor(((now - p.lastStep) * hertz) / 1000));
    if (p.burst) { p.lastStep = now; return; }
    if (steps < 1 || p.waiting) { if (steps >= 1 && p.waiting) stat.drops++; return; }
    p.lastStep += (steps * 1000) / hertz; if (now - p.lastStep > 100) p.lastStep = now;
    p.waiting = true; game.worker.postMessage({ tick: steps, held: holding(p), at: performance.now() });
  };
  p.raf = requestAnimationFrame(loop);
}

function holding(p) {
  if (p.info.binds) {
    // The console's model says which key or pad button is which console button; this page only adds up what is held.
    const down = new Set(p.names); for (const pad of navigator.getGamepads?.() ?? []) if (pad) pad.buttons.forEach((b, i) => { if (b.pressed) down.add(`pad${i}`); });
    let bits = 0; for (const [kind, name, value] of p.info.binds) if (kind === 0 && down.has(name)) bits |= value;
    return bits;
  }
  let held = p.keys.has("left") && !p.keys.has("right") ? 1 : p.keys.has("right") && !p.keys.has("left") ? 2 : p.pointer;
  for (const pad of navigator.getGamepads?.() ?? []) { if (!pad) continue; const x = pad.axes[0] ?? 0; if (x < -0.4 || pad.buttons[14]?.pressed) held = 1; else if (x > 0.4 || pad.buttons[15]?.pressed) held = 2; }
  return held;
}

// Closing keeps the last frame and the state it shows, each under its address, so the next press starts there.
function close(save = true) {
  const p = playing; if (!p) { stage.classList.remove("open"); return; }
  cancelAnimationFrame(p.raf);
  const done = () => { hint.classList.remove("on"); nameBox.classList.remove("on"); playing = null; stage.classList.remove("open", "editing"); studio?.worker.terminate(); studio = null; say.textContent = ""; if (!shelfMode) tell(13, 0); p.game.card.focus(); };
  if (!save || !p.root) { p.voice?.(null); return done(); }
  p.voice?.(null); p.onSaved = (saved) => { try { localStorage.setItem(KEPT + p.game.row.address, JSON.stringify({ drawer: p.info.drawer, world: p.info.world, tree: p.stage ? null : p.rx.keep(p.root), state: saved.state, address: saved.address, tick: saved.tick, play: saved.playAddress, core: saved.core, picture: saved.picture, wide: saved.wide, high: saved.high })); stat.lastPlay = saved.play; stat.lastPlayAddress = saved.playAddress; } catch {} done(); };
  p.game.worker.postMessage({ save: true });
}

// A console's sound: the core's own samples, each step's lot played straight after the one before.
function voice(rate) {
  let context = null, next = 0;
  try { context = new AudioContext({ latencyHint: "interactive" }); } catch { return null; }
  return (samples) => {
    if (samples === null) { context.close().catch(() => {}); return; }
    const n = samples.length >> 1; if (!n || context.state !== "running") return;
    const now = context.currentTime; if (next < now + 0.02 || next > now + 0.3) next = now + 0.04;
    const buffer = context.createBuffer(2, n, rate), l = buffer.getChannelData(0), r = buffer.getChannelData(1);
    for (let i = 0; i < n; i++) { l[i] = samples[2 * i]; r[i] = samples[2 * i + 1]; }
    const source = context.createBufferSource(); source.buffer = buffer; source.connect(context.destination); source.start(next); next += n / rate; stat.sounded = (stat.sounded ?? 0) + n;
  };
}

function sound() {
  let context = null;
  try { context = new AudioContext({ latencyHint: "interactive" }); } catch { return null; }
  return (hertz, ms) => {
    const at = context.currentTime, o = context.createOscillator(), g = context.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(hertz, at); if (hertz > 400) o.frequency.exponentialRampToValueAtTime(hertz * 1.5, at + ms / 1000);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.18, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + ms / 1000);
    o.connect(g).connect(context.destination); o.start(at); o.stop(at + ms / 1000 + 0.02); stat.tones = (stat.tones ?? 0) + 1;
  };
}

// Making: the model of the open game, as text, beside the game. Each edit is projected in this tab; when it projects,
// the running game takes the new code and goes on from where it was.
const text = $("text"), note = $("note"), keepButton = $("keep"), MINE = "hologram.games.mine";
let studio = null;
function edit() {
  const p = playing; if (!p) return;
  if (stage.classList.toggle("editing") === false) return;
  if (studio?.game === p.game) return;
  studio?.worker.terminate();
  const s = studio = { game: p.game, worker: new Worker(scriptURL(new URL("./studio-worker.mjs", import.meta.url)), { type: "module" }), seq: 0, made: null, timer: 0, log: [] };
  note.className = ""; note.textContent = "Loading LexLean..."; text.value = ""; text.disabled = true; keepButton.disabled = true;
  s.worker.onmessage = ({ data }) => {
    if (studio !== s) return;
    if (data.failed) { note.className = "bad"; note.textContent = data.failed; }
    else if (data.ready) { text.value = data.ready.text; text.disabled = false; s.readyMs = data.ready.ms; note.textContent = `LexLean ready in ${Math.round(data.ready.ms)} ms. Change a number or a colour and watch.`; }
    else if (data.refused && data.refused.seq === s.seq) { const first = data.refused.problems[0]; note.className = "bad"; note.textContent = `${first.line ? `line ${first.line}: ` : ""}${first.message}`; s.log.push({ ok: false, ms: data.refused.ms }); }
    else if (data.made && data.made.seq === s.seq) {
      s.made = data.made; s.log.push({ ok: true, ms: data.made.ms, serveMs: data.made.serveMs, at: performance.now() - s.sentAt });
      if (playing?.game === s.game) { playing.onSwapped = (d) => { s.log[s.log.length - 1].shownMs = performance.now() - s.sentAt; note.className = ""; note.textContent = `projected in ${data.made.ms.toFixed(1)} ms, on screen ${(performance.now() - s.sentAt).toFixed(0)} ms after the edit${d.keptState ? "" : " (the state no longer fits: began again)"}\nnow the game ${data.made.recordAddress}`; keepButton.disabled = data.made.recordAddress === s.game.row.address; }; playing.game.worker.postMessage({ swap: { code: data.made.code, address: data.made.codeAddress } }); }
    }
  };
  s.worker.postMessage({ open: { record: p.info.record, base: BASE, pack: shelf.sources?.address, wasm: [document.querySelector('meta[name="hologram-lexlean"]')?.content, "./lexlean.wasm", "../lexlean-8cc842abbc.wasm"].filter(Boolean).map((u) => new URL(u, location.href).href) } });
}
const send = () => { const s = studio; if (!s || text.disabled) return; s.sentAt = performance.now(); s.worker.postMessage({ save: { text: text.value, seq: ++s.seq } }); };
text.addEventListener("input", () => { clearTimeout(studio?.timer); if (studio) studio.timer = setTimeout(send, 180); });
$("edit").addEventListener("click", edit);
// Keeping: the new record, its code and its model text go into this device's store under their addresses, and the shelf gains a row.
async function keepMade() {
  const m = studio?.made; if (!m) return;
  await hold(m.modelBytes); await hold(m.code); const address = await hold(m.recordBytes);
  const row = { title: `${m.record.title} (yours)`, about: "Made on this device from the game beside it.", address, bytes: m.recordBytes.length, code: m.codeAddress, codeBytes: m.code.length };
  let mine = []; try { mine = JSON.parse(localStorage.getItem(MINE) ?? "[]"); } catch {}
  if (!mine.some((r) => r.address === address)) { mine.push(row); localStorage.setItem(MINE, JSON.stringify(mine)); const c = card(row); $("shelf").append(c); if (!query.has("cold")) poster(games.get(address)).catch(() => {}); }
  keepButton.disabled = true; note.textContent += "\nkept: it is on the shelf.";
}
keepButton.addEventListener("click", () => keepMade().catch((e) => { note.className = "bad"; note.textContent = String(e.message); }));

const KEYS = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right" };
addEventListener("keydown", (e) => {
  const p = playing; if (!p) return;
  if (e.target === text) { if (e.key === "Escape") text.blur(); return; }
  if (p.info.binds && e.key !== "Escape") {
    const name = e.key.length === 1 ? e.key.toLowerCase() : e.key, bind = p.info.binds.find((b) => b[1] === name);
    if (bind) { e.preventDefault(); if (bind[0] === 0) p.names.add(name); else if (!e.repeat) p.game.worker.postMessage({ event: bind[2] }); return; }
    if (e.key === "i") { p.show = !p.show; if (!p.show) say.textContent = ""; }
    return;
  }
  if (KEYS[e.key]) { p.keys.add(KEYS[e.key]); e.preventDefault(); }
  else if (e.key === "Enter" || e.key === " ") { p.game.worker.postMessage({ event: 2 }); e.preventDefault(); }
  else if (e.key === "Escape") close();
  else if (e.key === "i") { p.show = !p.show; if (!p.show) say.textContent = ""; }
});
addEventListener("keyup", (e) => { if (!playing) return; if (KEYS[e.key]) playing.keys.delete(KEYS[e.key]); playing.names.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key); });
addEventListener("blur", () => { if (playing) { playing.keys.clear(); playing.names.clear(); playing.pointer = 0; } });
const side = (e) => { const r = e.currentTarget.getBoundingClientRect(); return e.clientX < r.left + r.width / 2 ? 1 : 2; };
function wire(screen) {
  screen.addEventListener("pointerdown", (e) => { if (!playing || playing.info.binds) return; playing.pointer = side(e); playing.game.worker.postMessage({ event: 2 }); screen.setPointerCapture(e.pointerId); });
  screen.addEventListener("pointermove", (e) => { if (playing?.pointer) playing.pointer = side(e); });
  for (const name of ["pointerup", "pointercancel"]) screen.addEventListener(name, () => { if (playing) playing.pointer = 0; });
}
$("close").addEventListener("click", () => close());
document.addEventListener("visibilitychange", () => { if (playing && document.hidden) playing.lastStep = Infinity; else if (playing) playing.lastStep = performance.now(); });
// From a frame around this page (CONTRACT.md section 10 of the home page): 4 is Back.
addEventListener("message", (e) => { if (!framed || e.source !== window.parent || e.origin !== location.origin || e.data?.hologram !== 1) return; if (e.data.event === 4) { if (playing) close(); else if (shop?.back()) {} else if (shelfMode) $("home").click(); } });
addEventListener("keydown", (e) => { if (e.key === "Escape" && !playing && shelfMode && framed) $("home").click(); });

const shelf = await (await fetch("./shelf.json", { cache: "no-store" })).json();
let mine = []; try { mine = JSON.parse(localStorage.getItem("hologram.games.mine") ?? "[]"); } catch {}
$("shelf").append(...[...shelf.games, ...mine].map(card));
$("find").addEventListener("input", (e) => { const words = e.target.value.trim().toLowerCase(); for (const g of games.values()) g.card.hidden = !!words && !`${g.row.title} ${g.row.about}`.toLowerCase().includes(words); for (const b of wants.values()) b.hidden = !!words && !b.dataset.words.includes(words); for (const section of $("wanted").children) section.hidden = ![...section.querySelectorAll(".want")].some((b) => !b.hidden); clearTimeout(findTimer); findTimer = setTimeout(() => findTitles(words).catch((error) => { wrong.textContent = String(error.message); }), 160); });
if (!query.has("cold")) for (const g of games.values()) if (!g.row.picture) poster(g).catch((error) => { wrong.textContent = String(error.message); });

// Opening by address, for a page that frames this one: ?open=<address> when the page loads, or #open=<address> set
// later (a change of the part after # does not load the page again). An address not on the shelf opens nothing.
const FORM = /^blake3:[0-9a-f]{64}$/;
function openAt(address) { const game = FORM.test(address ?? "") ? games.get(address) : null; if (!game) return false; if (playing?.game === game) return true; if (playing) close(); const go = () => (playing ? setTimeout(go, 20) : open(game).catch(fail)); go(); return true; }
const showShelf = () => { shelfMode = true; if (playing) close(); $("home").hidden = !framed; tell(13, 1); scrollTo(0, 0); };
$("home").addEventListener("click", () => { shelfMode = false; $("home").hidden = true; tell(13, 0); });
const findFor = (words) => { showShelf(); const f = $("find"); f.value = words; f.dispatchEvent(new Event("input")); };
addEventListener("hashchange", () => { const f = /^#find=(.*)$/.exec(decodeURIComponent(location.hash)); if (f) { findFor(f[1]); history.replaceState(null, "", location.pathname + location.search); return; } if (location.hash === "#shelf") { showShelf(); history.replaceState(null, "", location.pathname + location.search); return; } const m = /^#open=(.+)$/.exec(decodeURIComponent(location.hash)); if (m) { shelfMode = false; $("home").hidden = true; openAt(m[1]); history.replaceState(null, "", location.pathname + location.search); } });
if (query.has("open")) openAt(query.get("open"));
if (location.hash === "#shelf") showShelf();
{ const f = /^#find=(.*)$/.exec(decodeURIComponent(location.hash)); if (f) findFor(f[1]); }
{ const m = /^#open=(.+)$/.exec(decodeURIComponent(location.hash)); if (m) openAt(m[1]); }

// A console game from a file on this device. The file is hashed and kept here under its address; a record like the
// shelf's console game, naming this file instead, goes on the shelf. Nothing is sent anywhere.
// Every console here: the shelf's console games, and the consoles that have no cartridge of their own (shelf.consoles).
const consoles = () => [...shelf.games, ...(shelf.consoles ?? [])];
async function addFile(bytes, name, want = null) {
  const dot = name.lastIndexOf("."), ext = dot < 0 ? "" : name.slice(dot).toLowerCase();
  // Which console takes a file is read from the shelf rows, which carry what each console's model says it takes.
  const base = (dot < 0 ? name : name.slice(0, dot)).trim().toLowerCase();
  // With no entry chosen, a file whose name is an entry's usual file name is taken to be that title.
  want ??= (shelf.wanted ?? []).find((w) => w.file.toLowerCase() === base) ?? null;
  const like = consoles().find((r) => r.engine && r.console?.takes.includes(ext) && (!want || r.console.name === want.console));
  if (!like) throw new Error(want ? `${name}: ${want.console} does not take this kind of file` : `${name}: no console on the shelf takes this kind of file`);
  const model = JSON.parse(new TextDecoder().decode(await piece(like.address, BASE)));
  // What the file is, by its hash, when the title index of that console lists it. That outranks the file's name and the title pressed.
  const known = await recognise(bytes, like.console.name);
  if (known) want = { ...plain(known.name), console: like.console.name, file: known.name, known: true };
  const title = want?.title ?? (name.replace(/\.[^.]+$/, "").slice(0, 60) || "A game"), game = await hold(bytes);
  const record = { ...model, title, about: want ? `${want.region}. ${want.known ? "Recognised by its hash. " : ""}From your own file; it stays on this device.` : "From a file on this device. It stays on this device.", engine: { ...model.engine, game, gameBytes: bytes.length, name: `game${ext}` } };
  const recordBytes = new TextEncoder().encode(canonical(record)), address = await hold(recordBytes);
  const row = { title, about: record.about, address, bytes: recordBytes.length, code: record.code, codeBytes: record.bytes, engine: record.engine, console: record.console, ...(want ? { wanted: want.file, known: !!want.known } : {}) };
  let list = []; try { list = JSON.parse(localStorage.getItem(MINE) ?? "[]"); } catch {}
  if (!games.has(address)) {
    // The card stays only if the core takes the file and gives a first picture.
    const c = card(row); $("shelf").append(c);
    try { await poster(games.get(address)); } catch (error) { games.get(address).worker?.terminate(); games.delete(address); c.remove(); throw new Error(`${name}: the console did not take this file`); }
    list.push(row); localStorage.setItem(MINE, JSON.stringify(list));
    if (want) wants.get(want.file)?.remove();
  }
  return address;
}
// The title index: one piece per system (shelf.systems), read by address and hashed like any piece, then kept as a map.
const indexes = new Map();
// The systems a console plays come packed in one piece (shelf.index.packed); a shelf without it has one piece per system.
let packedIndex = null;
const indexOf = (row) => { if (!indexes.has(row.system)) indexes.set(row.system, shelf.index?.packed && row.console ? (packedIndex ??= piece(shelf.index.packed.address, BASE).then(unpack)).then((all) => all.get(row.system) ?? new Map()) : piece(row.index, BASE).then(read)); return indexes.get(row.system); };
const played = (name) => (shelf.systems ?? []).filter((r) => r.console && (!name || r.console === name));
async function recognise(bytes, consoleName) {
  const rows = played(consoleName); if (!rows.length || !globalThis.crypto?.subtle) return null;
  const keys = await keysOf(bytes);
  for (const row of rows) { const map = await indexOf(row); for (const key of keys) if (map.has(key)) return { name: map.get(key), system: row.system }; }
  return null;
}
// Finding a title: the words typed are looked for in the names of every system a console here plays.
let finding = 0;
async function findTitles(words) {
  const box = $("found"), mark = ++finding; if (words.length < 3) { box.replaceChildren(); return; }
  const t0 = performance.now(), parts = words.split(/\s+/).filter(Boolean), hits = []; let total = 0;
  for (const row of played()) { const map = await indexOf(row); if (mark !== finding) return; const seen = new Set(); for (const name of map.values()) { if (seen.has(name)) continue; seen.add(name); const low = name.toLowerCase(); if (parts.every((p) => low.includes(p))) { total++; if (hits.length < 60) hits.push({ ...plain(name), console: row.console, file: name }); } } }
  const head = document.createElement("h3"), grid = document.createElement("div"); grid.className = "wants";
  head.textContent = total ? `${total.toLocaleString("en-US")} in the title index${total > hits.length ? `, first ${hits.length} shown` : ""}` : "Nothing in the title index";
  for (const w of hits) grid.append(wantButton(w, true));
  box.replaceChildren(head, grid); stat.lastFind = { words, total, ms: performance.now() - t0 };
}
// What is known about a title (year, developer, genre): one piece for all the systems a console here plays.
let factsPiece = null;
async function factsFor(w) {
  if (!shelf.index?.facts) return null;
  const all = await (factsPiece ??= piece(shelf.index.facts.address, BASE).then(facts));
  for (const row of played(w.console)) { const f = all.get(row.system)?.get(w.file); if (f) return f; }
  return null;
}
function wantButton(w, tagged = false) {
  const b = document.createElement("button"), t = document.createElement("b"), r = document.createElement("span"), a = document.createElement("i");
  b.type = "button"; b.className = "want"; b.setAttribute("role", "listitem"); t.textContent = w.title; r.textContent = tagged ? `${w.console} · ${w.region}` : w.region; a.textContent = "Add your file";
  b.append(t, r, a); b.dataset.words = `${w.title} ${w.console}`.toLowerCase();
  factsFor(w).then((f) => { const more = f ? [f.year, f.developer, f.genre].filter(Boolean).join(" · ") : ""; if (more) r.textContent = [r.textContent, more].filter(Boolean).join(" · "); }).catch(() => {});
  b.addEventListener("click", () => { picking = w; pick.accept = (consoles().find((g) => g.console?.name === w.console)?.console.takes ?? []).join(","); pick.click(); });
  return b;
}
// Every system the index covers, with what plays here.
function systems() {
  const rows = shelf.systems ?? [], box = $("systems"); if (!rows.length) return;
  const n = (x) => x.toLocaleString("en-US"), here = rows.filter((r) => r.console);
  $("cover").textContent = `${n(rows.reduce((a, r) => a + r.names, 0))} titles on ${rows.length} systems are in the index. ${n(here.reduce((a, r) => a + r.names, 0))} of them, on ${new Set(here.map((r) => r.console)).size} consoles, play here, and a file of one of those is named by its hash; the rest have no engine here yet.`;
  for (const r of rows.slice().sort((a, b) => !!b.console - !!a.console || b.names - a.names)) {
    const line = document.createElement("div"), a = document.createElement("b"), c = document.createElement("span"), e = document.createElement("i");
    line.className = r.console ? "system on" : "system"; a.textContent = r.system; c.textContent = `${n(r.names)} titles`; e.textContent = r.console ? `plays as ${r.console}` : "no engine yet";
    line.append(a, c, e); box.append(line);
  }
}

// The catalogue: titles a person may own, from the catalogue model (shelf.wanted). A press asks for that title's file
// from this device; nothing is fetched for it. A title already added here is on the shelf above instead.
const wants = new Map(), pick = $("pick");
let picking = null;
function catalogue() {
  const have = new Set(mine.map((r) => r.wanted).filter(Boolean)), box = $("wanted");
  for (const name of [...new Set((shelf.wanted ?? []).map((w) => w.console))]) {
    const rows = shelf.wanted.filter((w) => w.console === name && !have.has(w.file)); if (!rows.length) continue;
    const section = document.createElement("section"), head = document.createElement("h3"), grid = document.createElement("div");
    head.textContent = name; grid.className = "wants"; grid.setAttribute("role", "list");
    for (const w of rows) {
      const b = wantButton(w); wants.set(w.file, b); grid.append(b);
    }
    section.append(head, grid); box.append(section);
  }
}
pick.addEventListener("change", async (e) => {
  const want = picking, file = e.target.files[0]; picking = null; e.target.value = ""; if (!want || !file) return;
  try { const address = await addFile(new Uint8Array(await file.arrayBuffer()), file.name, want); await open(games.get(address)); } catch (error) { wrong.textContent = String(error.message); }
});
catalogue(); systems();
$("own").accept = [...new Set(consoles().flatMap((r) => r.console?.takes ?? []))].join(",");
$("own").addEventListener("change", async (e) => { for (const file of e.target.files) await addFile(new Uint8Array(await file.arrayBuffer()), file.name).catch((error) => { wrong.textContent = String(error.message); }); e.target.value = ""; });

// For measuring, from the console or a test.
// Making the shelf's small pictures: each shelf game's own first frame, drawn 160 by 160, sent to the local server,
// which keeps it for make.mjs to turn into a piece. Used when the shelf is made, not when someone plays.
// A game's cover: its own picture after some seconds of play, sharp and whole in the middle (scaled by a whole number),
// over the same picture enlarged, blurred and dimmed to fill the card. Nothing in it comes from anywhere but the game.
function coverOf(from, rect, wide = 640, high = 360) {
  const [x, y, w, h] = rect ?? [0, 0, from.width, from.height], c = document.createElement("canvas"); c.width = wide; c.height = high;
  const ctx = c.getContext("2d"), fill = Math.max(wide / w, high / h) * 1.15;
  ctx.filter = "blur(22px) brightness(0.5) saturate(1.35)"; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(from, x, y, w, h, (wide - w * fill) / 2, (high - h * fill) / 2, w * fill, h * fill); ctx.filter = "none";
  const fit = Math.min((wide - 48) / w, (high - 36) / h), ww = Math.round(w * fit), hh = Math.round(h * fit), left = Math.round((wide - ww) / 2), top = Math.round((high - hh) / 2);
  ctx.shadowColor = "rgb(0 0 0 / 0.55)"; ctx.shadowBlur = 28; ctx.shadowOffsetY = 8; ctx.fillStyle = "#000"; ctx.beginPath(); ctx.roundRect(left, top, ww, hh, 8); ctx.fill(); ctx.shadowColor = "transparent";
  ctx.save(); ctx.beginPath(); ctx.roundRect(left, top, ww, hh, 8); ctx.clip(); ctx.imageSmoothingEnabled = fit < 1 || w > 400; ctx.drawImage(from, x, y, w, h, left, top, ww, hh); ctx.restore();
  return c;
}
// Making the shelf's covers: each shelf game is opened from its start, played `frames` frames with no button held, and
// its cover sent to the local server, which keeps it for make.mjs to turn into a piece. Used when the shelf is made.
async function covers(frames = 600, only = null) {
  const sent = [];
  for (const row of shelf.games) {
    if (only && !row.title.includes(only)) continue;
    localStorage.removeItem(KEPT + row.address); if (playing) close();
    await new Promise((r) => setTimeout(r, 150)); openAt(row.address);
    for (let i = 0; i < 200 && !(playing && !playing.firstFrame); i++) await new Promise((r) => setTimeout(r, 50));
    await window.holoGames.burst(frames, 0); await new Promise((r) => setTimeout(r, 120));
    const c = coverOf($("screen"), playing.d.stat?.rect ?? null), blob = await new Promise((done) => c.toBlob(done, "image/webp", 0.92));
    const answer = await fetch(`./poster/${row.address.slice(7)}`, { method: "PUT", body: blob }); sent.push([row.title, blob.size, answer.status]);
    close(); localStorage.removeItem(KEPT + row.address);
  }
  return sent;
}
async function posters(size = 160) {
  const sent = [];
  for (const row of shelf.games) {
    const game = games.get(row.address); await poster(game);
    const c = document.createElement("canvas"), from = game.canvas, k = Math.max(size / from.width, size / from.height); c.width = c.height = size;
    const ctx = c.getContext("2d"); ctx.imageSmoothingQuality = "high"; ctx.drawImage(from, (size - from.width * k) / 2, (size - from.height * k) / 2, from.width * k, from.height * k);
    const blob = await new Promise((done) => c.toBlob(done, "image/png"));
    const answer = await fetch(`./poster/${row.address.slice(7)}`, { method: "PUT", body: blob }); sent.push([row.title, blob.size, answer.status]);
  }
  return sent;
}
window.holoGames = { stat, games, addFile, factsFor, posters, covers, coverOf, showShelf, wants, shelf, recognise, findTitles, indexOf, openAt, press: (names) => { if (playing) { playing.names = new Set(names); } }, edit, studio: () => studio, keepMade, type: (value) => { text.value = value; send(); }, open: (i = 0) => open([...games.values()][i]), close, playing: () => playing, recordAddress,
  hold: (held) => { if (playing) { playing.keys.clear(); if (held === 1) playing.keys.add("left"); if (held === 2) playing.keys.add("right"); } },
  /** Runs that many steps back to back, each one stepped, sent, checked and drawn, not waiting for the screen. */
  burst: (frames, held = null) => new Promise((done) => { const p = playing; p.burst = { held, left: frames, frames, t0: performance.now(), done, pieces: stat.pieces }; if (!p.waiting) { p.waiting = true; p.game.worker.postMessage({ tick: 1, held: 0, at: performance.now() }); } }),
  /** Draws the last frames again on a canvas of the given size, off screen. Returns milliseconds per frame. */
  bench(width, height, rounds = 3, keep = true) { const p = playing, c = document.createElement("canvas"), d = DRAWERS[p.info.drawer].make(c, p.info.world, { keep }); d.fit(width, height); d.share?.(p.d); const trees = d.share ? p.trees.slice(-1) : p.trees; const settle = () => (d.settle ? d.settle() : c.getContext("2d").getImageData(0, 0, 1, 1)); for (const t of trees.slice(0, 3)) d.draw(t, p.stage); settle(); const t0 = performance.now(); let n = 0; for (let r = 0; r < rounds * (d.share ? 60 : 1); r++) for (const t of trees) { d.draw(t, p.stage); n++; } settle(); return { width, height, frames: n, msPerFrame: (performance.now() - t0) / n, drawn: { ...d.stat } }; } };
// The shop front of the games page: a featured game that changes, a row of games to play now, the consoles as a
// filter over the whole shelf, and a page of details for any game with one button that plays it.
// It draws only what the shelf (shelf.json) and each game's record say; it fetches nothing but pieces, by address.
//   store({ shelf, games, openAt, read })   games: Map(address -> { row, card }); read(address) -> bytes of a piece.
const shopEl = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const shopShort = (address) => `${address.slice(0, 15)}…${address.slice(-6)}`;
const shopSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);

function store({ shelf, games, openAt, read }) {
  const urls = new Map();
  const coverUrl = (row) => { if (!row.picture) return Promise.resolve(null); if (!urls.has(row.picture)) urls.set(row.picture, read(row.picture).then((b) => URL.createObjectURL(new Blob([b], { type: b[0] === 0x52 ? "image/webp" : "image/png" }))).catch(() => null)); return urls.get(row.picture); };
  const picture = (row, cls) => { const box = shopEl("div", cls); coverUrl(row).then((u) => { if (!u) return; const img = new Image(); img.alt = ""; img.decoding = "async"; img.src = u; box.append(img); }); return box; };
  const consoleOf = (row) => row.console?.name ?? "Hologram";
  const plain = (row) => /^Hologram (cartridge|program)/.test(row.title); // a one-colour demonstration
  const real = shelf.games.filter((r) => !plain(r));
  const root = shopEl("section"); root.id = "store";
  const anchor = document.getElementById("found"); anchor.after(root);

  // The details of one game: its cover, what its record says, and Play.
  const sheet = shopEl("div"); sheet.id = "sheet"; sheet.hidden = true; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true");
  document.body.append(sheet);
  let shown = null, before = null;
  const hide = () => { if (!shown) return false; shown = null; sheet.hidden = true; sheet.replaceChildren(); before?.focus?.(); return true; };
  const play = (row) => { hide(); openAt(row.address); };
  async function detail(row) {
    before = document.activeElement; shown = row;
    const panel = shopEl("div", "panel"), side = shopEl("div", "side"), close = shopEl("button", "shut", "Close"), go = shopEl("button", "play", "Play");
    close.type = go.type = "button"; close.addEventListener("click", hide); go.addEventListener("click", () => play(row));
    const facts = shopEl("dl");
    const fact = (name, value, title) => { if (!value) return; const d = shopEl("dd", null, value); if (title) d.title = title; facts.append(shopEl("dt", null, name), d); };
    side.append(shopEl("em", "tag", consoleOf(row)), shopEl("h2", null, row.title), go, facts);
    const left = shopEl("div", "left"); left.append(picture(row, "art"), shopEl("p", "about", row.about));
    panel.append(left, side, close); sheet.replaceChildren(panel); sheet.hidden = false; go.focus();
    fact("Console", consoleOf(row));
    try {
      const record = JSON.parse(new TextDecoder().decode(await read(row.address))); if (shown !== row) return;
      if (record.world?.length === 2 && record.console) fact("Picture", `${record.world[0]} × ${record.world[1]}`);
      fact("Frames a second", String(Math.round(record.hertz * 100) / 100));
      if (row.engine) { fact("Engine", shopSize(row.engine.coreBytes)); if (row.engine.gameBytes) fact("Game", shopSize(row.engine.gameBytes)); }
      fact("Model code", shopSize(record.bytes));
      fact("Model", shopShort(record.model), record.model);
    } catch {}
    fact("Address", shopShort(row.address), row.address);
  }
  sheet.addEventListener("click", (e) => { if (e.target === sheet) hide(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && shown) { e.stopImmediatePropagation(); e.preventDefault(); hide(); } }, true);

  // Featured: one game large, changing every seven seconds until the pointer or the focus is on it.
  if (real.length) {
    // The picture fills the left; its name, one line and Play lie over its lower left; the list on the right picks.
    const picks = real.slice(0, 6);
    const hero = shopEl("div", "hero"), stage = shopEl("div", "stage"), art = shopEl("button", "art"), over = shopEl("div", "over"), list = shopEl("div", "picks");
    art.type = "button"; art.setAttribute("aria-label", "Details of the featured game"); hero.setAttribute("role", "region"); hero.setAttribute("aria-label", "Featured");
    let at = 0, timer = 0, held = false;
    const show = (i) => {
      at = (i + picks.length) % picks.length; const row = picks[at];
      const go = shopEl("button", "play", "Play"), more = shopEl("button", "more", "Details"), acts = shopEl("div", "acts");
      go.type = more.type = "button"; go.addEventListener("click", () => play(row)); more.addEventListener("click", () => detail(row)); acts.append(go, more);
      art.replaceChildren(picture(row, "fill")); art.onclick = () => detail(row);
      over.replaceChildren(shopEl("span", "kicker", consoleOf(row)), shopEl("h2", null, row.title), shopEl("p", "about", row.about), acts);
      [...list.children].forEach((d, n) => { d.classList.toggle("on", n === at); d.setAttribute("aria-current", n === at ? "true" : "false"); });
    };
    picks.forEach((row, n) => { const d = shopEl("button"); d.type = "button"; d.append(picture(row, "thumb"), shopEl("span", null, row.title)); d.addEventListener("click", () => { show(n); restart(); }); list.append(d); });
    const restart = () => { clearInterval(timer); timer = setInterval(() => { if (!held && !shown && !document.hidden) show(at + 1); }, 7000); };
    for (const [on, off] of [["pointerenter", "pointerleave"], ["focusin", "focusout"]]) { hero.addEventListener(on, () => { held = true; }); hero.addEventListener(off, () => { held = false; }); }
    stage.append(art, over); hero.append(stage, list); root.append(hero); show(0); restart();
  }

  // A row of games under a heading, with arrows that move it a screen at a time.
  const row = (title, rows) => {
    if (!rows.length) return;
    const head = shopEl("div", "head"), rail = shopEl("div", "rail"), prev = shopEl("button", "arrow", "‹"), next = shopEl("button", "arrow", "›");
    prev.type = next.type = "button"; prev.setAttribute("aria-label", `${title}: back`); next.setAttribute("aria-label", `${title}: more`);
    const ends = () => { prev.disabled = rail.scrollLeft < 4; next.disabled = rail.scrollLeft + rail.clientWidth > rail.scrollWidth - 4; prev.hidden = next.hidden = prev.disabled && next.disabled; };
    prev.addEventListener("click", () => rail.scrollBy({ left: -rail.clientWidth * 0.9, behavior: "smooth" })); next.addEventListener("click", () => rail.scrollBy({ left: rail.clientWidth * 0.9, behavior: "smooth" }));
    rail.addEventListener("scroll", ends, { passive: true }); addEventListener("resize", ends); rail.setAttribute("role", "list");
    for (const r of rows) {
      const t = shopEl("button", "tile"); t.type = "button"; t.setAttribute("role", "listitem");
      t.append(picture(r, "art"), shopEl("span", null, consoleOf(r)), shopEl("b", null, r.title));
      t.addEventListener("click", () => detail(r)); rail.append(t);
    }
    head.append(shopEl("h2", null, title), prev, next); root.append(head, rail); requestAnimationFrame(ends);
  };
  row("Play now", real);
  // One more row for each console that has three games or more.
  for (const name of [...new Set(real.map(consoleOf))]) { const mine = real.filter((r) => consoleOf(r) === name); if (mine.length > 2 && mine.length < real.length) row(name, mine); }

  // The consoles, as a filter over the whole shelf below.
  const names = [...new Set([...shelf.games, ...(shelf.consoles ?? [])].map(consoleOf))];
  const titles = (name) => (shelf.systems ?? []).filter((s) => s.console === name).reduce((a, s) => a + s.names, 0);
  const chips = shopEl("div", "chips"); let chosen = null;
  const apply = () => { for (const g of games.values()) g.card.hidden = !!chosen && consoleOf(g.row) !== chosen; for (const c of chips.children) c.classList.toggle("on", c.dataset.name === (chosen ?? "")); note.textContent = chosen ? (titles(chosen) ? `${titles(chosen).toLocaleString("en-US")} titles of ${chosen} are in the index. Find one by name above, or add your own file below.` : "") : ""; };
  const note = shopEl("p", "lede");
  for (const name of ["", ...names]) { const c = shopEl("button", null, name || "All"); c.type = "button"; c.dataset.name = name; c.addEventListener("click", () => { chosen = name || null; apply(); }); chips.append(c); }
  const all = shopEl("div", "head"); all.append(shopEl("h2", null, "All games")); root.append(all, chips, note); apply();

  // The bar's tabs: Discover is the top, Browse the whole shelf, Catalogue the titles to bring a file for. They move the page.
  const tabs = shopEl("nav", "tabs"); tabs.setAttribute("aria-label", "Parts of this page");
  const parts = [["Discover", root], ["Browse", all], ["Catalogue", [...document.querySelectorAll("main > h2")].find((h) => h.textContent === "Catalogue")]].filter((p) => p[1]);
  const bar = document.querySelector(".bar"), under = () => bar.getBoundingClientRect().height + 10;
  const mark = () => { let on = 0; parts.forEach(([, to], n) => { if (to.getBoundingClientRect().top - under() - 40 <= 0) on = n; }); [...tabs.children].forEach((b, n) => b.classList.toggle("on", n === on)); };
  for (const [name, to] of parts) { const b = shopEl("button", null, name); b.type = "button"; b.addEventListener("click", () => scrollTo({ top: name === "Discover" ? 0 : scrollY + to.getBoundingClientRect().top - under(), behavior: "smooth" })); tabs.append(b); }
  document.getElementById("find").after(tabs); addEventListener("scroll", mark, { passive: true }); mark();

  return { detail, back: hide, showing: () => !!shown };
}
try { shop = store({ shelf, games, openAt, read: (address) => piece(address, BASE) }); window.holoGames.shop = shop; } catch (error) { wrong.textContent = String(error.message); }
