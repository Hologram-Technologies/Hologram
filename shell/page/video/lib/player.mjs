// player.mjs: the player. Fixed code: it fetches, hashes, feeds the decoder and draws. It holds no rule of the
// catalogue; which piece is read next is the model's `wanted`, and where a film resumes is the model's `resume`.
// Three ways a stream plays, chosen by what the stream is, not by preference:
//   pieces   a WebM file read by byte range in pieces of 1 MiB. Each piece is hashed with BLAKE3 as it arrives, kept on
//            the device under that address, and handed to the decoder through a media source. A piece seen before must
//            have the address it had, or it is refused. Picture through Hologram's GPU layer, sound through its audio engine.
//   plain    a file only the browser's own reader can open (MP4 by address, a segment list where the browser reads
//            them itself). No piece has an address. The engines are used when the host allows the page to read the media.
//   frame    YouTube's own player in a frame (youtube-nocookie.com). The page never sees a byte of it.
import { kappa } from "../../vendor/prism-code-0.11.14/src/blake3.mjs";
import { getPiece, putPiece, recordNamed, keepNamed } from "./store.mjs";

const PIECE = 1048576, AHEAD = 40, BEHIND = 30, YT = "https://www.youtube-nocookie.com";
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const clock = (s) => { s = Math.max(0, Math.floor(Number(s) || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s % 60).padStart(2, "0")}`; };
const wait = (ms) => new Promise((yes) => setTimeout(yes, ms));
const once = (target, name) => new Promise((yes) => target.addEventListener(name, yes, { once: true }));
const get = (url, init = {}) => fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", ...init });
const settle = (sb) => (sb.updating ? once(sb, "updateend") : null);
const cluster = (b) => { for (let i = 0; i + 3 < b.length; i++) if (b[i] === 0x1f && b[i + 1] === 0x43 && b[i + 2] === 0xb6 && b[i + 3] === 0x75) return i; return -1; };

// ---- a WebM file's own index. Element ids and sizes as the Matroska form writes them.
const idAt = (b, p) => { const f = b[p]; const n = f >= 0x80 ? 1 : f >= 0x40 ? 2 : f >= 0x20 ? 3 : f >= 0x10 ? 4 : 0; if (!n || p + n > b.length) return null; let id = 0; for (let i = 0; i < n; i++) id = id * 256 + b[p + i]; return { id, n }; };
const sizeAt = (b, p) => { const f = b[p]; let n = 1, mask = 0x80; while (n <= 8 && !(f & mask)) { n++; mask >>= 1; } if (n > 8 || p + n > b.length) return null; let v = f & (mask - 1), unknown = v === mask - 1; for (let i = 1; i < n; i++) { v = v * 256 + b[p + i]; if (b[p + i] !== 0xff) unknown = false; } return { size: unknown ? -1 : v, n }; };
const uintAt = (b, p, n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[p + i]; return v; };
function* children(b, from, to) { let p = from; while (p < to) { const id = idAt(b, p); if (!id) return; const size = sizeAt(b, p + id.n); if (!size) return; const data = p + id.n + size.n; yield { id: id.id, data, size: size.size, end: size.size < 0 ? to : data + size.size }; if (size.size < 0) return; p = data + size.size; } }
/** From a file's first bytes: where its segment's data starts, its time scale, and where its index is (or the index itself). */
export function webmHead(b) {
  const out = { base: 0, scale: 1000000, cuesAt: null, cues: null };
  for (const top of children(b, 0, b.length)) {
    if (top.id !== 0x18538067) continue;
    out.base = top.data;
    for (const e of children(b, top.data, Math.min(b.length, top.end))) {
      if (e.id === 0x114d9b74 && e.end <= b.length) for (const seek of children(b, e.data, e.end)) { if (seek.id !== 0x4dbb) continue; let what = 0, where = null; for (const f of children(b, seek.data, seek.end)) { if (f.id === 0x53ab) what = uintAt(b, f.data, f.size); if (f.id === 0x53ac) where = uintAt(b, f.data, f.size); } if (what === 0x1c53bb6b && where !== null) out.cuesAt = out.base + where; }
      else if (e.id === 0x1549a966 && e.end <= b.length) { for (const f of children(b, e.data, e.end)) if (f.id === 0x2ad7b1) out.scale = uintAt(b, f.data, f.size); }
      else if (e.id === 0x1c53bb6b && e.end <= b.length) out.cues = b.subarray(e.data, e.end);
      else if (e.id === 0x1f43b675) break;
    }
    break;
  }
  return out;
}
/** The index's bytes (the content of the Cues element, or bytes that start at that element) as [seconds, byte offset in the file] pairs. */
export function webmCues(b, base, scale) {
  let from = 0, to = b.length; const head = idAt(b, 0);
  if (head && head.id === 0x1c53bb6b) { const size = sizeAt(b, head.n); if (!size) return []; from = head.n + size.n; to = size.size < 0 ? b.length : Math.min(b.length, from + size.size); }
  const out = [];
  for (const point of children(b, from, to)) {
    if (point.id !== 0xbb || point.end > to) continue;
    let time = null, at = null;
    for (const f of children(b, point.data, point.end)) { if (f.id === 0xb3) time = uintAt(b, f.data, f.size); if (f.id === 0xb7) for (const g of children(b, f.data, f.end)) if (g.id === 0xf1 && at === null) at = uintAt(b, g.data, g.size); }
    if (time !== null && at !== null) out.push([(time * scale) / 1e9, base + at]);
  }
  return out.sort((x, y) => x[0] - y[0]);
}

/** Caption text (WebVTT or SubRip) as cues. Tags are dropped; the text is only ever shown as text. */
export function cuesOf(text) {
  const time = (t) => { const m = /(?:(\d+):)?(\d+):(\d+)[.,](\d+)/.exec(t); return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(`0.${m[4]}`) : NaN; };
  const cues = [];
  for (const block of text.replace(/\r/g, "").split(/\n{2,}/)) {
    const lines = block.split("\n"), at = lines.findIndex((l) => l.includes("-->")); if (at < 0) continue;
    const [a, b] = lines[at].split("-->"), start = time(a), end = time(b); if (!(end > start)) continue;
    const words = lines.slice(at + 1).join("\n").replace(/<[^>]*>/g, "").replace(/\{[^}]*\}/g, "").trim(); if (words) cues.push({ start, end, words });
  }
  return cues;
}

export function createPlayer(root, { wanted, onTime = () => {}, onClose = () => {}, onRate = () => {}, onStarve = () => {} }) {
  const stat = { path: null, pressAt: 0, firstPieceMs: null, firstFrameMs: null, pieces: 0, fromDevice: 0, fromNetwork: 0, refused: 0, bytes: 0, hashMs: 0, fetchMs: 0, jumps: 0, gpu: false, audio: false, inside: null, why: null, level: null, captions: 0 };
  const screen = el("div", "screen"), cueLine = el("p", "cues"), say = el("p", "say"), top = el("div", "top"), back = el("button", "back", "Back"), name = el("h2", "", ""), sub = el("p", "sub", "");
  const controls = el("div", "controls"), play = el("button", "play", "Play"), now = el("span", "time", "0:00"), seek = el("input", "seek"), total = el("span", "time", "0:00");
  const captions = el("select", "pick"), sound = el("select", "pick"), sharp = el("button", "toggle", "Sharpen"), full = el("button", "toggle", "Full screen"), cast = el("button", "toggle", "Cast"), pip = el("button", "toggle", "Small window");
  back.type = play.type = sharp.type = full.type = cast.type = pip.type = "button"; seek.type = "range"; seek.min = "0"; seek.max = "1000"; seek.value = "0"; seek.step = "1"; seek.setAttribute("aria-label", "Place in the film");
  captions.setAttribute("aria-label", "Captions"); sound.setAttribute("aria-label", "Sound"); say.setAttribute("role", "status"); cueLine.setAttribute("aria-live", "off");
  top.append(back, name, sub); controls.append(play, now, seek, total, captions, sound, sharp, cast, pip, full); root.append(screen, cueLine, say, top, controls);
  let cur = null, turn = 0, video = null, canvas = null, gpu = null, audio = null, cues = [], tracks = [], sharpOn = true, lastSent = 0, idle = 0, dragging = false;

  const tell = (words) => { say.textContent = words ?? ""; say.hidden = !words; };
  const length = () => (video && Number.isFinite(video.duration) && video.duration > 0 ? video.duration : cur?.item.seconds || 0);
  // Seconds held from `t` on. Ranges a browser plays straight across (a gap under half a second) count as one.
  const held = (t) => { const b = video.buffered; let end = null; for (let i = 0; i < b.length; i++) { if (end === null) { if (b.start(i) <= t + 0.3 && b.end(i) > t) end = b.end(i); } else if (b.start(i) - end < 0.5) end = b.end(i); else break; } return end === null ? 0 : end - t; };
  const report = () => { if (cur && video && cur.path !== "frame" && video.currentTime > 0) onTime(cur.item, video.currentTime, length()); };

  function paint() {
    if (!video) return;
    const d = length(), t = video.currentTime;
    play.textContent = video.paused ? "Play" : "Pause"; now.textContent = clock(t); total.textContent = clock(d);
    if (!dragging) seek.value = d ? String(Math.round((t / d) * 1000)) : "0";
    seek.style.setProperty("--at", `${d ? (t / d) * 100 : 0}%`); seek.style.setProperty("--held", `${d ? Math.min(100, ((t + held(t)) / d) * 100) : 0}%`);
    const cue = cues.find((c) => t >= c.start && t < c.end); cueLine.textContent = cue ? cue.words : ""; cueLine.hidden = !cue;
    if (performance.now() - lastSent > 5000 && !video.paused) { lastSent = performance.now(); report(); if (audio?.ok) stat.level = Number(audio.level().toFixed(4)); }
  }
  const wake = () => { root.classList.remove("idle"); clearTimeout(idle); idle = setTimeout(() => { if (video && !video.paused) root.classList.add("idle"); }, 2600); };

  function makeVideo(clean) {
    video = el("video"); video.playsInline = true; video.preload = "auto"; if (clean) video.crossOrigin = "anonymous";
    canvas = el("canvas", "gpu"); canvas.hidden = true; screen.replaceChildren(video, canvas);
    const mine = turn, c = cur;
    for (const n of ["timeupdate", "play", "pause", "durationchange", "progress", "seeked"]) video.addEventListener(n, paint);
    video.addEventListener("pause", report);
    video.addEventListener("ended", () => { report(); paint(); });
    video.addEventListener("waiting", () => { if (c !== cur || c.path !== "pieces") return; mend(c); if (!c.starved && stat.fromNetwork >= 3 && c.want == null && !held(video.currentTime)) { c.starved = true; stat.starved = true; report(); onStarve(c.item, stat.rate); } });
    video.addEventListener("seeking", () => { if (c === cur && c.path === "pieces" && c.sb && !held(video.currentTime)) jump(c, video.currentTime); });
    const first = () => { if (mine === turn && stat.firstFrameMs === null) { stat.firstFrameMs = Math.round(performance.now() - stat.pressAt); stat.size = [video.videoWidth, video.videoHeight]; } };
    const shape = () => { const w = video?.videoWidth, h = video?.videoHeight; if (w && h && canvas) { canvas.style.aspectRatio = `${w} / ${h}`; canvas.style.width = `min(100vw, calc(100vh * ${(w / h).toFixed(5)}))`; } };   // the GPU layer fills its canvas, so the canvas takes the picture's shape
    video.addEventListener("loadedmetadata", shape); video.addEventListener("resize", shape);
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(first); else video.addEventListener("loadeddata", first, { once: true });
    video.addEventListener("playing", () => { tell(""); if (clean && mine === turn) engines(); wake(); });
    video.addEventListener("click", toggle);
    return video;
  }
  /** Hologram's own engines, for media the page may read: the GPU layer draws the picture, the audio engine carries the sound. */
  async function engines() {
    const mine = turn, v = video;
    if (!audio && window.HoloAudio) { const a = window.HoloAudio.create(v); if (a.ok) { audio = a; a.setPreset(sound.value || "Pure"); a.resume(); stat.audio = true; stat.sampleRate = a.sampleRate; } }
    if (!gpu && window.HoloGPU && navigator.gpu) {
      const g = await window.HoloGPU.attach(v, canvas, { fx: 0, grade: 0, sr: sharpOn ? 1 : 0, onLost: () => { if (mine !== turn) return; gpu = null; canvas.hidden = true; stat.gpu = false; } }).catch(() => null);
      if (!g) return; if (mine !== turn) { g.dispose(); return; }
      g.setFx(0); g.setGrade(0); g.setSR(sharpOn);      // the picture as made: no colour change, no effects; sharpening only
      gpu = g; canvas.hidden = false; stat.gpu = true;
    }
  }
  const toggle = () => { if (!video) return; audio?.resume(); if (video.paused) video.play().catch(() => {}); else video.pause(); wake(); };

  // ---- pieces
  async function piece(c, i) {
    const want = Math.min(c.size, (i + 1) * PIECE) - i * PIECE, known = c.known[i] ?? null;
    if (known) { const kept = await getPiece(known); if (kept && kept.length === want) { stat.fromDevice++; return kept; } }
    const from = i * PIECE, to = from + want - 1, t0 = performance.now(), answer = await get(c.item.url, { headers: { Range: `bytes=${from}-${to}` }, cache: "no-store" });
    if (answer.status !== 206 && answer.status !== 200) throw new Error(`status ${answer.status}`);
    let bytes = new Uint8Array(await answer.arrayBuffer());
    if (answer.status === 200) { if (bytes.length !== c.size) throw new Error("the source ignored the range"); bytes = bytes.subarray(from, to + 1); }   // the whole file came: the piece is cut from it
    if (bytes.length !== want) throw new Error("the source sent a short piece");
    const t1 = performance.now(), address = kappa(bytes);
    stat.fetchMs += t1 - t0; stat.hashMs += performance.now() - t1; stat.bytes += bytes.length;
    if (known && known !== address) { stat.refused++; return null; }      // the same place in the same file, other bytes: not fed
    stat.fromNetwork++; c.known[i] = address; remember(c);
    if (stat.fromNetwork >= 2 && stat.fetchMs > 0) { stat.rate = Math.round(stat.bytes / (stat.fetchMs / 1000)); onRate(stat.rate); }   // measured: bytes a second from this source
    putPiece(bytes, { film: true, address });
    return bytes;
  }
  let saving = 0;
  const remember = (c) => { clearTimeout(saving); saving = setTimeout(() => keepNamed(`film:${c.item.url}`, { profile: "hologram/video-pieces/1", url: c.item.url, size: c.size, piece: PIECE, pieces: Array.from(c.known, (a) => a ?? null), ...(c.indexAddress ? { index: c.indexAddress } : {}) }), 800); };
  async function append(c, data, still) {
    for (let tries = 0; tries < 3; tries++) {
      await settle(c.sb); if (!still()) return true;
      try { c.sb.appendBuffer(data); await settle(c.sb); return true; }
      catch (e) { if (e.name !== "QuotaExceededError") throw e; const upTo = video.currentTime - 5; if (upTo > 0 && c.sb.buffered.length) { c.sb.remove(0, upTo); await settle(c.sb); } else await wait(1000); }
    }
    return false;
  }
  async function trim(c) { const behind = video.currentTime - BEHIND; if (behind > 0 && c.sb.buffered.length && c.sb.buffered.start(0) < behind - 10) { await settle(c.sb); try { c.sb.remove(0, behind); await settle(c.sb); } catch {} } }
  /** Playing where nothing is held, with something held later: go there. A place the person asked for is waited for first. */
  function mend(c) {
    if (c.want != null && !c.fed) return;
    const b = video.buffered, t = video.currentTime;
    for (let i = 0; i < b.length; i++) if (b.start(i) <= t && b.end(i) > t) { c.want = null; return; }
    for (let i = 0; i < b.length; i++) if (b.start(i) > t && (b.start(i) - t < 1 || (c.want != null && !c.index?.length))) { c.want = null; video.currentTime = b.start(i) + 0.02; return; }   // also when what is held starts a fraction after the playhead: the browser waits there for ever
  }
  // Some files have short holes in their time line (seen: 40 ms every 10 s in the 1440p and 2160p files on Wikimedia
  // Commons). The browser's reader for pieces stops at a hole and says nothing, so the playhead is watched: standing
  // still while it should run, it is put just past the hole, or a tenth of a second on when it stands inside what is held.
  let stoodAt = -1, stood = 0;
  setInterval(() => {
    const c = cur; if (!c || c.path !== "pieces" || !video || video.paused || video.ended || !c.fed) { stood = 0; return; }
    const t = video.currentTime; if (t !== stoodAt) { stoodAt = t; stood = 0; return; }
    if (++stood < 2) return; stood = 0;
    // Put on four times without the film running a second further: the piece reader is given up for this stream, and the
    // browser's own reader opens the same address at the same place (no piece of it has an address then).
    const b = video.buffered;
    for (let i = 0; i < b.length; i++) if (b.end(i) > t + 0.06) {
      if (b.start(i) <= t) {       // standing inside what is held: only this counts towards giving the piece reader up
        if (c.nudgedFrom == null || t - c.nudgedFrom > 1.5) { c.nudgedFrom = t; c.nudgedTimes = 0; }
        if (++c.nudgedTimes > 6) { stat.gaveUp = true; return plain({ ...c.item, at: t }, "the piece reader stood still"); }
      }
      video.currentTime = b.start(i) > t ? b.start(i) + 0.03 : t + 0.1; stat.nudges = (stat.nudges ?? 0) + 1; c.want = null; return;
    }
  }, 300);
  const stop = (c, why) => { if (c !== cur) return; stat.why = why; tell(/address/.test(why) ? "This did not arrive intact, so it was stopped." : "This cannot be played right now."); };
  async function pump(c, mine) {
    const still = () => mine === c.run && c === cur;
    try {
      while (still()) {
        // How many pieces lie ahead of the playhead is measured here; whether another is read is the model's answer.
        const d = length(), perSecond = d ? c.size / d : PIECE / 8, ahead = Math.max(2, Math.ceil((AHEAD * perSecond) / PIECE)), lying = Math.floor((held(video.currentTime) * perSecond) / PIECE);
        const i = wanted(Math.max(0, c.next - lying), c.next, c.count, ahead);
        if (i >= c.count) { if (c.next >= c.count) { await settle(c.sb); if (c.ms.readyState === "open" && !c.jumped) { try { c.ms.endOfStream(); } catch {} } return; } await wait(400); continue; }
        c.next = i + 1;
        const bytes = await piece(c, i); if (!still()) return;
        if (!bytes) return stop(c, "a piece is not the bytes its address names");
        let data = bytes;
        if (c.skip) { const at = c.skipAt != null && c.skipAt < bytes.length ? c.skipAt : cluster(bytes); c.skipAt = null; if (at < 0) continue; data = bytes.subarray(at); c.skip = false; }
        if (!(await append(c, data, still))) return stop(c, "the decoder took no more");
        if (!still()) return;
        stat.pieces++; c.fed = true;
        mend(c); await trim(c); paint();
      }
    } catch (e) { if (still()) { if (!stat.pieces) return plain(c.item, "the pieces could not be read"); stop(c, String(e.message ?? e).slice(0, 80)); } }
  }
  /** A place the person asked for that is not held yet: reading starts again a little before it. */
  function jump(c, t) {
    const d = length(); if (!d || !c.size) return;
    c.run++; c.jumped = true; c.want = t; c.fed = false; c.skipAt = null; stat.jumps++;
    if (c.index?.length) {     // the file's own index: the last place a picture can start from at or before `t`
      let lo = 0, hi = c.index.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (c.index[mid][0] <= t) lo = mid; else hi = mid - 1; }
      const at = c.index[lo][1]; c.next = Math.floor(at / PIECE); c.skipAt = at % PIECE; c.skip = true; stat.byIndex = (stat.byIndex ?? 0) + 1;
    } else { c.next = Math.max(0, Math.floor(((t / d) * c.size) / PIECE) - 1); c.skip = c.next > 0; }   // no index: a guess by the film's length
    const mine = c.run;
    (async () => { await settle(c.sb); try { if (c.ms.readyState === "open") c.sb.abort(); } catch {} if (mine === c.run) pump(c, mine); })();
  }
  /** The film's index: from the device by its address when kept, else from the file's first bytes or from where they say it is. */
  async function index(c, first, before, mine) {
    try {
      const head = webmHead(first); let bytes = before?.index && before.size === c.size ? await getPiece(before.index) : null, from = bytes ? "device" : null;
      if (!bytes && head.cues) { bytes = head.cues; from = "first piece"; }
      if (!bytes && head.cuesAt && head.cuesAt < c.size) {
        const answer = await get(c.item.url, { headers: { Range: `bytes=${head.cuesAt}-${Math.min(c.size, head.cuesAt + 524288) - 1}` }, cache: "no-store" });
        if (answer.status === 206) { bytes = new Uint8Array(await answer.arrayBuffer()); from = "network"; }
      }
      if (!bytes || mine !== turn || c !== cur) return;
      const list = webmCues(bytes, head.base, head.scale); if (list.length < 2) return;
      c.index = list; c.indexAddress = before?.index && from === "device" ? before.index : await putPiece(bytes, { film: true }); stat.index = { points: list.length, from, address: c.indexAddress }; remember(c);
    } catch {}
  }
  async function pieces(item) {
    const mine = turn, c = cur; c.path = stat.path = "pieces"; c.known = []; c.run = 0; c.next = 0; c.want = null; c.fed = false; c.jumped = false; c.skip = false;
    makeVideo(true);
    if (!window.MediaSource) return plain(item, "no media source here");
    c.ms = new MediaSource(); video.src = URL.createObjectURL(c.ms);
    const opened = once(c.ms, "sourceopen");
    try {
      // The length comes from the add-on when it states one (a wrong one shows as a short piece, and the film then plays plainly); otherwise the source is asked.
      const [head, before] = await Promise.all([item.bytes > 0 ? null : get(item.url, { method: "HEAD", cache: "no-store" }), recordNamed(`film:${item.url}`), opened]);
      if (mine !== turn) return;
      c.size = item.bytes > 0 ? item.bytes : Number(head.headers.get("content-length")) || 0;
      if ((head && !head.ok) || !c.size) return plain(item, "the source did not say how long the file is");
      c.count = Math.ceil(c.size / PIECE);
      if (before && before.size === c.size && before.piece === PIECE && Array.isArray(before.pieces)) c.known = before.pieces.slice();
      const first = await piece(c, 0); if (mine !== turn) return;
      if (!first) return stop(c, "a piece is not the bytes its address names");
      stat.firstPieceMs = Math.round(performance.now() - stat.pressAt);
      // The file says what is inside it: its first bytes name the picture and sound forms.
      const t = new TextDecoder("latin1").decode(first.subarray(0, 8192)), v = /V_(VP9|VP8|AV1)/.exec(t)?.[1], a = /A_(OPUS|VORBIS)/.exec(t)?.[1];
      if (!v) return plain(item, "not a WebM file");
      const type = `video/webm; codecs="${{ VP9: "vp9", VP8: "vp8", AV1: "av01.0.08M.08" }[v]}${a ? `, ${a.toLowerCase()}` : ""}"`; stat.inside = `${v}${a ? ` + ${a}` : ""}`;
      if (!MediaSource.isTypeSupported(type)) return plain(item, "this device does not decode it from pieces");
      c.sb = c.ms.addSourceBuffer(type);
      if (!(await append(c, first, () => c === cur && mine === turn))) return stop(c, "the decoder took no more");
      if (mine !== turn) return;
      c.next = 1; stat.pieces = 1; c.fed = true;
      const ready = index(c, first, before, mine);
      if (item.at > 0) await Promise.race([ready, wait(1500)]);      // a film that resumes waits a moment for its index, so it lands where it was left
      if (mine !== turn) return;
      pump(c, c.run);      // started before the place is set: setting it may start reading anew, and only one reader may run
      if (item.at > 0) { const place = () => { if (c === cur) video.currentTime = item.at; }; if (video.readyState >= 1) place(); else video.addEventListener("loadedmetadata", place, { once: true }); }
      video.play().catch(() => {}); paint();
    } catch (e) { if (mine === turn) plain(item, String(e.message ?? e).slice(0, 80)); }
  }
  // ---- plain
  function plain(item, because = null, clean = true) {
    const c = cur, mine = turn; c.path = stat.path = "plain"; stat.fellBack = because; c.sb = null; c.run = (c.run ?? 0) + 1;
    const v = makeVideo(clean);
    v.addEventListener("error", () => { if (mine !== turn || c !== cur) return; if (clean) return plain(item, because, false); stat.why = "the browser could not play it"; tell("This cannot be played right now."); c.item.failed?.(); }, { once: true });
    if (item.at > 0) v.addEventListener("loadedmetadata", () => { v.currentTime = item.at; }, { once: true });
    v.src = item.url; v.play().catch(() => {}); paint();
  }
  // ---- frame
  function frame(item) {
    cur.path = stat.path = "frame"; video = null; cues = [];
    if (!/^[A-Za-z0-9_-]{11}$/.test(item.ytId)) return tell("This cannot be played right now.");
    const f = el("iframe", "yt"), mine = turn;
    f.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture"; f.referrerPolicy = "strict-origin-when-cross-origin"; f.title = item.title; f.setAttribute("allowfullscreen", "");
    f.src = `${YT}/embed/${item.ytId}?autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
    f.addEventListener("load", () => { if (mine !== turn) return; stat.frameLoadMs = Math.round(performance.now() - stat.pressAt); try { f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), YT); } catch {} });
    cur.heard = (e) => {
      if (e.origin !== YT || e.source !== f.contentWindow || mine !== turn) return;
      let m = null; try { m = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
      const state = m?.info?.playerState;
      if (state === 1 && stat.firstFrameMs === null) { stat.firstFrameMs = Math.round(performance.now() - stat.pressAt); tell(""); }
      if (m?.event === "onError" || m?.info?.errorCode) { stat.why = `the frame said error ${m.info?.errorCode ?? m.info}`; }
    };
    addEventListener("message", cur.heard);
    screen.replaceChildren(f);
  }

  // ---- captions: fetched as bytes, kept under their address, parsed here, drawn as text over the picture
  async function loadCaptions(list, mine) {
    tracks = []; captions.replaceChildren(new Option("Captions off", "")); captions.hidden = !list?.length;
    for (const [i, t] of (list ?? []).entries()) captions.append(new Option(t.label || t.lang || `Captions ${i + 1}`, String(i)));
    tracks = list ?? []; cues = [];
    if (mine !== turn) return;
  }
  captions.addEventListener("change", async () => {
    const t = tracks[Number(captions.value)], mine = turn; cues = []; cueLine.hidden = true;
    if (captions.value === "" || !t) return;
    try {
      let bytes = t.address ? await getPiece(t.address) : null;
      if (!bytes) { const answer = await get(t.url); if (!answer.ok) throw new Error(`status ${answer.status}`); bytes = new Uint8Array(await answer.arrayBuffer()); if (bytes.length > 4 * 1048576) throw new Error("too long"); t.address = await putPiece(bytes, { type: "text/plain" }); t.keep?.(t.address); }
      if (mine !== turn) return;
      cues = cuesOf(new TextDecoder().decode(bytes)); stat.captions = cues.length; stat.captionAddress = t.address; paint();
    } catch (e) { tell("These captions could not be read."); }
  });
  if (window.HoloAudio) for (const p of Object.keys(window.HoloAudio.PRESETS)) sound.append(new Option(p === "Pure" ? "Sound: as made" : `Sound: ${p}`, p)); else sound.hidden = true;
  sound.addEventListener("change", () => audio?.setPreset(sound.value));
  sharp.setAttribute("aria-pressed", "true");
  sharp.addEventListener("click", () => { sharpOn = !sharpOn; sharp.setAttribute("aria-pressed", String(sharpOn)); gpu?.setSR(sharpOn); });
  full.addEventListener("click", () => { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen?.().catch(() => {}); });
  // Another screen (the browser's Remote Playback) takes only a file the browser's own reader opens, so a film read in
  // pieces is handed to that reader first, at the same place. The small window is the browser's picture-in-picture.
  cast.addEventListener("click", async () => { if (!video?.remote) return tell("This browser offers no other screen."); try { if (cur.path === "pieces") { plain({ ...cur.item, at: video.currentTime }, "handed to the browser's reader for another screen"); await new Promise((yes) => setTimeout(yes, 400)); } await video.remote.prompt(); stat.cast = video.remote.state; } catch (e) { stat.cast = String(e.name ?? e); tell(e.name === "NotFoundError" ? "No other screen was found." : e.name === "NotSupportedError" ? "This film cannot be sent to another screen." : null); } });
  pip.addEventListener("click", async () => { try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else if (video) await video.requestPictureInPicture(); } catch { tell("The small window is not available here."); } });
  play.addEventListener("click", toggle);
  seek.addEventListener("input", () => { dragging = true; const d = length(); now.textContent = clock((Number(seek.value) / 1000) * d); });
  seek.addEventListener("change", () => { dragging = false; const d = length(); if (video && d) video.currentTime = (Number(seek.value) / 1000) * d; });
  root.addEventListener("pointermove", wake);
  root.addEventListener("keydown", (e) => {
    if (!video || e.target instanceof HTMLSelectElement) return;
    if (e.key === " " && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); toggle(); }
    else if (e.key === "ArrowRight") { video.currentTime = Math.min(length(), video.currentTime + 10); wake(); }
    else if (e.key === "ArrowLeft") { video.currentTime = Math.max(0, video.currentTime - 10); wake(); }
    else if (e.key === "f") full.click();
  });

  function shut() {
    report();
    if (cur?.heard) removeEventListener("message", cur.heard);
    turn++; if (cur) cur.run = (cur.run ?? 0) + 1; cur = null;
    try { gpu?.dispose(); } catch {} gpu = null; try { audio?.dispose(); } catch {} audio = null;
    if (video) { try { video.pause(); video.removeAttribute("src"); video.load(); } catch {} } video = null; cues = [];
    screen.replaceChildren(); cueLine.hidden = true; tell(""); root.classList.remove("idle"); clearTimeout(idle);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  back.addEventListener("click", () => { shut(); onClose(); });

  return {
    stat,
    /** item: { title, note, kind: "pieces" | "plain" | "frame", url | ytId, at, seconds, captions: [{ label, lang, url, address }], video, owner } */
    open(item) {
      shut(); turn++;
      Object.assign(stat, { path: null, pressAt: item.pressAt ?? performance.now(), firstPieceMs: null, firstFrameMs: null, frameLoadMs: null, pieces: 0, fromDevice: 0, fromNetwork: 0, refused: 0, bytes: 0, hashMs: 0, fetchMs: 0, jumps: 0, gpu: false, audio: false, inside: null, why: null, level: null, captions: 0, captionAddress: null, fellBack: null, size: null, rate: null, starved: false, nudges: 0, index: null, byIndex: 0 });
      cur = { item, path: null }; name.textContent = item.title; sub.textContent = item.note ?? ""; lastSent = performance.now();
      const framed = item.kind === "frame"; controls.hidden = framed; tell("Opening"); loadCaptions(framed ? [] : item.captions, turn);
      if (framed) frame(item); else if (item.kind === "pieces") pieces(item); else plain(item);
      wake();
    },
    close: shut,
    get open_() { return cur !== null; },
    get video() { return video; },
    state: () => ({ ...stat, hashMs: Math.round(stat.hashMs), fetchMs: Math.round(stat.fetchMs), time: video?.currentTime ?? null, length: video ? length() : null, paused: video?.paused ?? null, heldAhead: video ? Number(held(video.currentTime).toFixed(1)) : null, gpuFrames: gpu?.frames ?? null, gpuTarget: gpu?.target ?? null }),
  };
}
