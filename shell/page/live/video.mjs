// video.mjs: the centre frame as a player for every kind of film source a page can reach.
// There are four kinds, and the model's `labelled` rule says which of them carry BLAKE3 labels:
//   0  a file read by byte range, in pieces of 1 MiB                      (labelled)
//   1  a list of segments, live or recorded (the .m3u8 lists TV uses)     (labelled)
//   2  another site's own player in a frame (Twitch, YouTube, Vimeo)      (not labelled: the page never sees the bytes)
//   3  a file only the browser's own reader may open                      (not labelled)
// For kinds 0 and 1 every piece is labelled with BLAKE3 as it arrives and handed to the browser's decoder through a media
// source. A recorded piece is kept on this device under its label; seen again, it must have the label it had, or it is
// refused. Which rendition plays is the model's `taller` rule, asked with the frame's real height in pixels. A frame's
// address is only ever built from a row of the model's `asks` table. The picture is drawn by Hologram's own GPU layer
// (vendor/hologram/holo-gpu.js, unchanged) when the device has WebGPU, and by the plain video element otherwise.
import { setMarkup, readDoc, scriptURL } from "../dom.mjs";
import { kappa } from "../vendor/prism-code-0.11.14/src/blake3.mjs";
import { table, where, hostOf } from "../table.mjs";
import { commons } from "../sources.mjs";
import { widget } from "../dock.mjs";

const PIECE = 1048576, AHEAD = 40, LIVE_AHEAD = 24, BEHIND = 30, KEY = "hologram.video.pieces", KEPT_KEY = "hologram.video.kept", KEPT_LIMIT = 96 * 1048576;
const clock = (s) => { s = Math.max(0, Math.floor(Number(s) || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s % 60).padStart(2, "0")}`; };
const wait = (ms) => new Promise((yes) => setTimeout(yes, ms));
const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) ?? {}; } catch { return {}; } };
const get = (url, more = {}) => fetch(url, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer", ...more });
const svg = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  play: svg('<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>'), pause: svg('<path d="M8 5v14M16 5v14" stroke-width="2.6"/>'),
  sound: svg('<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z" fill="currentColor" stroke="none"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'), quiet: svg('<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z" fill="currentColor" stroke="none"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  wide: svg('<rect x="3" y="6" width="18" height="12" rx="2"/>'), full: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'), x: svg('<path d="M6 6l12 12M18 6L6 18"/>'), link: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
};

// ---- a list of segments, read as text
const attr = (line, name) => { const m = new RegExp(`(?:^|[:,])${name}=(?:"([^"]*)"|([^,]*))`).exec(line); return m ? (m[1] ?? m[2] ?? "") : ""; };
function parse(text, base) {
  const out = { rungs: [], audio: {}, segs: [], map: null, seq: 0, target: 6, ended: false, locked: false, ranged: false };
  let inf = null, dur = 0, cut = null, end = 0;
  const span = (text) => { const [n, o] = String(text).split("@").map(Number), from = Number.isFinite(o) ? o : end; end = from + n; return [from, end - 1]; };   // "length@start"; with no start it follows the last one
  for (const l of text.split(/\r?\n/).map((x) => x.trim())) {
    if (!l) continue;
    if (l.startsWith("#EXT-X-STREAM-INF:")) inf = l;
    else if (l.startsWith("#EXT-X-MEDIA:")) { if (attr(l, "TYPE") === "AUDIO" && attr(l, "URI")) { const g = attr(l, "GROUP-ID"); if (!out.audio[g] || attr(l, "DEFAULT") === "YES") out.audio[g] = new URL(attr(l, "URI"), base).href; } }
    else if (l.startsWith("#EXT-X-MEDIA-SEQUENCE:")) out.seq = Number(l.split(":")[1]) || 0;
    else if (l.startsWith("#EXT-X-TARGETDURATION:")) out.target = Number(l.split(":")[1]) || 6;
    else if (l.startsWith("#EXT-X-ENDLIST")) out.ended = true;
    else if (l.startsWith("#EXT-X-MAP:")) { const r = attr(l, "BYTERANGE"); out.head = { url: new URL(attr(l, "URI"), base).href, range: r ? span(r) : null }; out.map = `${out.head.url} ${out.head.range ?? ""}`; }
    else if (l.startsWith("#EXT-X-BYTERANGE:")) cut = span(l.slice(17));
    else if (l.startsWith("#EXT-X-KEY:")) { if (attr(l, "METHOD") !== "NONE") out.locked = true; }
    else if (l.startsWith("#EXTINF:")) dur = parseFloat(l.slice(8)) || 0;
    else if (!l.startsWith("#")) {
      if (inf) { const [w, h] = attr(inf, "RESOLUTION").split("x").map(Number); out.rungs.push({ url: new URL(l, base).href, w: w || 0, h: h || 0, codecs: attr(inf, "CODECS"), audio: attr(inf, "AUDIO"), rate: Number(attr(inf, "BANDWIDTH")) || 0, list: true }); inf = null; }
      else { out.segs.push({ url: new URL(l, base).href, dur, range: cut }); cut = null; }
    }
  }
  return out;
}
const kinds = (codecs) => { const all = String(codecs || "").split(",").map((x) => x.trim()).filter(Boolean); return { v: all.find((x) => /^(avc|hvc|hev|av01|vp0|dvh)/.test(x)) ?? "", a: all.find((x) => /^(mp4a|ac-3|ec-3|opus|flac)/.test(x)) ?? "" }; };
const indexAt = (pl, t) => { let at = 0; for (let i = 0; i < pl.segs.length; i++) { if (at + pl.segs[i].dur > t) return i; at += pl.segs[i].dur; } return Math.max(0, pl.segs.length - 1); };

const LINES = { tiny: 144, small: 240, medium: 360, large: 480, hd720: 720, hd1080: 1080, hd1440: 1440, hd2160: 2160, hd2880: 2880, highres: 4320 };
export async function mount(frame, anchorOf) {
  await table.ready;
  if (!table.taller || !table.labelled) throw new Error("the model has no taller or labelled rule");
  const lab = (window.lab ??= {});
  const box = document.createElement("section"); box.id = "film"; box.hidden = true; box.tabIndex = -1; box.setAttribute("role", "region"); box.setAttribute("aria-label", "Film player");
  setMarkup(box, `<video playsinline></video><canvas hidden></canvas><div class="f-own"></div><div class="f-shade" aria-hidden="true"></div>
<div class="f-top"><div class="f-id"><span class="f-kick"></span><span class="f-name"></span></div><input class="f-addr" type="text" hidden placeholder="Search films and live channels, or paste an address" aria-label="Search or address" autocomplete="off" spellcheck="false"><button type="button" class="f-add" aria-label="Search" title="Search ( / )">${svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>')}</button><button type="button" class="f-wide" aria-label="Fill the window" title="Fill the window" aria-pressed="false">${ICON.wide}</button><button type="button" class="f-full" aria-label="Full screen" title="Full screen">${ICON.full}</button><button type="button" class="f-close" aria-label="Close the player" title="Close">${ICON.x}</button></div>
<button type="button" class="f-big" aria-label="Play">${ICON.play}</button>
<div class="f-note" hidden></div>
<div class="f-bar"><button type="button" class="f-play" aria-label="Play">${ICON.play}</button><button type="button" class="f-sound" aria-label="Sound">${ICON.sound}</button><span class="f-time"></span><input class="f-seek" type="range" min="0" max="1" step="0.1" value="0" aria-label="Position"><button type="button" class="f-edge">Live</button><button type="button" class="f-next" hidden>Next channel</button><button type="button" class="f-rung" aria-label="Picture height"></button><button type="button" class="f-sharp" aria-pressed="false">Sharp</button><button type="button" class="f-k" aria-expanded="false" title="About this film"></button></div>`);
  const glow = document.createElement("canvas"); glow.id = "film-glow"; glow.width = 32; glow.height = 18; glow.hidden = true; glow.setAttribute("aria-hidden", "true");
  const back = document.createElement("button"); back.id = "film-back"; back.type = "button"; back.hidden = true;
  if (getComputedStyle(frame).position === "static") frame.style.position = "relative";
  frame.append(glow, box, back);
  const $ = (c) => box.querySelector(c), video = $("video"), canvas = $("canvas"), own = $(".f-own"), seek = $(".f-seek"), note = $(".f-note"), addr = $(".f-addr");
  let cur = null, turn = 0, gpu = null, sharp = true, idle = 0, last = null, away = false, wide = false;
  const stat = (lab.video = { state: null });
  const blank = () => ({ pieces: 0, fromSource: 0, fromDevice: 0, refused: 0, skipped: 0, bytes: 0, labelMs: 0, fetchMs: 0, jumps: 0, firstPieceMs: null, firstFrameMs: null, last: null, why: null });

  // ---- where it sits: over the centre frame the model draws
  let placing = false;
  const place = () => {
    placing = false; if (box.hidden && back.hidden) return;
    const a = anchorOf();
    if (!a) { if (!away) { away = !video.paused; video.pause(); } box.classList.add("away"); glow.hidden = true; back.classList.add("away"); room(null, 0); return; }
    box.classList.remove("away"); back.classList.remove("away"); if (away) { away = false; video.play().catch(() => {}); }
    const r = a.getBoundingClientRect(), f = frame.getBoundingClientRect(), h = a.matches("article") ? r.height : Math.round((r.width * 9) / 16), x = r.left - f.left, y = r.top - f.top;
    back.style.left = `${x + 14}px`; back.style.top = `${y + 14}px`;
    room(box.hidden || a.matches("article") ? null : a, h + 18);            // a view with no centre frame makes room for one
    if (box.hidden || document.fullscreenElement === box) return;
    box.style.left = `${x}px`; box.style.top = `${y}px`; box.style.width = `${r.width}px`; box.style.height = `${h}px`;
    glow.style.left = `${x - 40}px`; glow.style.top = `${y - 30}px`; glow.style.width = `${r.width + 80}px`; glow.style.height = `${h + 60}px`;
  };
  let roomy = null;
  const room = (el, px) => { if (roomy && roomy !== el) roomy.style.paddingTop = ""; roomy = el; if (el && el.style.paddingTop !== `${px}px`) el.style.paddingTop = `${px}px`; };
  const placeSoon = () => { if (!placing) { placing = true; requestAnimationFrame(place); } };
  new ResizeObserver(placeSoon).observe(frame); new MutationObserver(placeSoon).observe(frame, { childList: true, subtree: true }); addEventListener("resize", placeSoon);
  // The light around the frame: the picture itself, 32 by 18, blurred by the style sheet.
  const light = glow.getContext("2d");
  setInterval(() => { const c = cur, on = !!c && !box.hidden && !wide && c.kind !== 2 && !box.classList.contains("away") && video.readyState >= 2 && document.fullscreenElement !== box; glow.hidden = !on; if (on && !video.paused && !document.hidden) { try { light.drawImage(video, 0, 0, 32, 18); } catch {} } }, 250);
  // Out of sight, it stops; back in sight, it goes on.
  let unseen = false;
  // Inside a frame that says this page's tab is not in view (event 16) the film goes on: the frame holds a card for it.
  let unseenAt = 0;
  const sight = (seen) => { if (!cur || cur.kind === 2) return; if (!seen && window.hologramAway === true) return; if (!seen && !video.paused) { unseen = true; unseenAt = performance.now(); video.pause(); } else if (seen && unseen) { unseen = false; video.play().catch(() => {}); } };
  new IntersectionObserver((list) => sight(list[list.length - 1].intersectionRatio >= 0.25), { threshold: [0, 0.25] }).observe(box);
  document.addEventListener("visibilitychange", () => { if (window.hologramAway === true && unseen && performance.now() - unseenAt < 1500) { unseen = false; video.play().catch(() => {}); return; } sight(!document.hidden); });

  // Sound is on from the start. A browser lets a page start sound only after the person's first press or key; before
  // that the film starts silent, and the sound comes on at that first press. Sound a person turned off stays off.
  let hush = false, held = false, ducked = false, wantLoud = false;
  // A framed film asked to start with sound. A browser may refuse sound before the person has touched the page; the
  // player then stays stopped. After 2 s without a playing report it is started without sound, and the sound is
  // turned on at the person's first press or key anywhere on the page.
  const unquiet = () => { const c = cur; if (!c?.quietHeld || !c.say) return; c.quietHeld = false; c.say({ event: "command", func: "unMute", args: [] }); c.say({ event: "command", func: "setVolume", args: [100] }); stat.loud = { ...(stat.loud ?? {}), freedMs: Math.round(performance.now() - c.t0) }; };
  for (const name of ["pointerdown", "keydown"]) addEventListener(name, unquiet, true);
  const start = () => video.play().catch((e) => { if (e.name === "NotAllowedError" && !video.muted) { video.muted = true; held = true; video.play().catch(() => {}); } });
  const free = (e) => { if (!held || e.target?.closest?.(".f-sound")) return; held = false; if (cur && !hush) video.muted = false; };
  addEventListener("pointerdown", free, true); addEventListener("keydown", free, true);
  // ---- which rendition: the model's rule, asked once for each one on offer
  const wanted = () => Math.round((document.fullscreenElement === box ? screen.height : box.clientHeight || 360) * (devicePixelRatio || 1));
  function choose(rungs, want) { let best = rungs[0]; for (const next of rungs.slice(1)) if (table.taller(best.h, next.h, want) === 1) best = next; return best; }

  // ---- one piece: from this device when held and still what its label says, else from the source, labelled as it arrives
  async function unit(c, key, bytesOf, hold) {
    const known = hold ? c.known[key] : null, t0 = performance.now(), store = hold ? await caches.open("hologram.kappa").catch(() => null) : null;
    if (known && store) {
      const kept = await store.match(`/kappa/${known}`).catch(() => null);
      if (kept) { const bytes = new Uint8Array(await kept.arrayBuffer()); if (kappa(bytes) === known) { c.s.fromDevice++; c.s.last = known; return bytes; } await store.delete(`/kappa/${known}`); }
    }
    const bytes = await bytesOf(), t1 = performance.now(), label = kappa(bytes);
    c.s.labelMs += performance.now() - t1; c.s.fetchMs += t1 - t0; c.s.bytes += bytes.length;
    if (known && known !== label) { c.s.refused++; return null; }
    c.s.fromSource++; c.s.last = label;
    if (hold) { c.known[key] = label; remember(c); if (store) keep(store, label, bytes); }
    return bytes;
  }
  // A piece is asked of the source itself, never of the browser's own store of earlier answers: that store can hand back
  // a shorter part it kept from another request (seen: 8 KiB for a 1 MiB piece), and a short piece breaks the film.
  // A piece of the wrong length is never taken, from the source or from this device.
  const piece = async (c, i) => {
    const want = Math.min(c.size, (i + 1) * PIECE) - i * PIECE;
    let bytes = await pieceOnce(c, i);
    if (bytes && bytes.length !== want) { c.s.short = (c.s.short ?? 0) + 1; delete c.known[i]; bytes = await pieceOnce(c, i); if (bytes && bytes.length !== want) throw new Error("the source sent a short piece"); }
    return bytes;
  };
  const pieceOnce = (c, i) => unit(c, i, async () => {
    const from = i * PIECE, to = Math.min(c.size, from + PIECE) - 1, answer = await get(c.rung.url, { headers: { Range: `bytes=${from}-${to}` }, cache: "no-store" });
    if (answer.status !== 206 && answer.status !== 200) throw new Error(`status ${answer.status}`);
    const bytes = new Uint8Array(await answer.arrayBuffer());
    if (answer.status !== 200) return bytes;
    if (bytes.length !== c.size) throw new Error("the source ignored the range");
    return bytes.subarray(from, to + 1);                                    // the whole file came: the piece is cut from it
  }, true);
  const whole = async ({ url, range }) => {
    const answer = await get(url, range ? { headers: { Range: `bytes=${range[0]}-${range[1]}` }, cache: "no-store" } : {});
    if (!answer.ok) throw new Error(`status ${answer.status}`);
    const bytes = new Uint8Array(await answer.arrayBuffer());
    return range && answer.status === 200 ? bytes.subarray(range[0], range[1] + 1) : bytes;   // the whole file came: the part is cut from it
  };
  let saving = 0;
  const remember = (c) => { clearTimeout(saving); saving = setTimeout(() => { const all = read(KEY); all[c.rung.url] = { size: c.size, pieces: c.known }; const keys = Object.keys(all); for (const k of keys.slice(0, Math.max(0, keys.length - 12))) delete all[k]; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {} }, 600); };
  async function keep(store, label, bytes) {
    const kept = read(KEPT_KEY); kept.list ??= []; kept.bytes ??= 0;
    if (kept.list.some((x) => x[0] === label)) return;
    while (kept.bytes + bytes.length > KEPT_LIMIT && kept.list.length) { const [old, n] = kept.list.shift(); kept.bytes -= n; await store.delete(`/kappa/${old}`).catch(() => {}); }
    try { await store.put(`/kappa/${label}`, new Response(bytes, { headers: { "content-type": "application/octet-stream" } })); kept.list.push([label, bytes.length]); kept.bytes += bytes.length; localStorage.setItem(KEPT_KEY, JSON.stringify(kept)); } catch {}
  }
  const settle = (sb) => (sb.updating ? new Promise((yes) => sb.addEventListener("updateend", yes, { once: true })) : null);
  // `still` says whether the reader that asked is still the one in charge. A reader set aside while it waited (the
  // person moved to another place in the film, and the buffer was emptied for it) must not put its old piece in:
  // bytes from the middle of a film, arriving after that emptying, are what broke films that were read from this device.
  async function append(sb, data, still) {
    for (let tries = 0; tries < 3; tries++) {
      await settle(sb);
      if (still && !still()) return true;
      try { sb.appendBuffer(data); await settle(sb); return true; }
      catch (e) { if (e.name !== "QuotaExceededError") throw e; const upTo = video.currentTime - 5; if (upTo > 0 && sb.buffered.length) { sb.remove(0, upTo); await settle(sb); } else await wait(1000); }
    }
    return false;
  }
  async function trim(sb) { const behind = video.currentTime - BEHIND; if (behind > 0 && sb.buffered.length && sb.buffered.start(0) < behind - 10) { await settle(sb); try { sb.remove(0, behind); await settle(sb); } catch {} } }
  const ahead = () => { const t = video.currentTime, b = video.buffered; for (let i = 0; i < b.length; i++) if (b.start(i) <= t + 0.3 && b.end(i) > t) return b.end(i) - t; return 0; };
  const cluster = (b) => { for (let i = 0; i + 3 < b.length; i++) if (b[i] === 0x1f && b[i + 1] === 0x43 && b[i + 2] === 0xb6 && b[i + 3] === 0x75) return i; return -1; };
  /** Playing where nothing is held, with something held later: go there. A place the reader asked for is waited for first. */
  function mend(c) {
    if (c.want != null && !c.fed) return;
    const b = video.buffered, t = video.currentTime;
    for (let i = 0; i < b.length; i++) if (b.start(i) <= t + 0.3 && b.end(i) > t) { c.want = null; return; }
    for (let i = 0; i < b.length; i++) if (b.start(i) > t) { c.want = null; video.currentTime = b.start(i) + 0.05; return; }
  }
  // What a person is told is plain; the exact reason stays in `lab.video.state().raw` for whoever is looking for it.
  const plain = (why) => (/label/.test(why) ? "This didn't arrive intact, so it was stopped." : /lock/.test(why) ? "This one is protected and can't be played here." : /YouTube refuses/.test(why) ? "This one can only be watched on YouTube." : /no player/.test(why) ? "This page can't be played here yet." : /decode|decoder/.test(why) ? "This can't be played on this device." : "This can't be played right now.");
  const stop = (c, why) => { c.s.raw = why; c.s.why = plain(why); paint(); if (!c.s.pieces && c === cur) handle.onFail?.(c.it, why); };
  // Something broke that a fresh start often mends (a reader closed under us): start the same film again, once, quietly.
  const trouble = (c, e, said) => { if (c !== cur) return; const raw = String(e?.message ?? e); if (!/fetch/i.test(raw) && last && last[0] === c.it && !c.it.again) { c.it.again = true; stat.mended = (stat.mended ?? 0) + 1; handle.open(last[0], last[1]); return; }
    if (c.kind === 0 && c.rung?.url && !/fetch/i.test(raw)) return direct(c);
    stop(c, /fetch/i.test(raw) ? said : raw.slice(0, 80)); };

  // ---- kind 0: a file, by byte range
  async function pump(c, mine) {
    try {
      while (mine === c.run && c === cur) {
        if (c.next >= c.count) { await settle(c.sb); if (c.ms.readyState === "open" && !c.jumped) { try { c.ms.endOfStream(); } catch {} } return; }
        if (ahead() > AHEAD) { await wait(400); continue; }
        const i = c.next++, bytes = await piece(c, i);
        if (mine !== c.run || c !== cur) return;
        if (!bytes) return stop(c, "a piece is not what its label said");
        let data = bytes;
        if (c.skip) { const at = cluster(bytes); if (at < 0) continue; data = bytes.subarray(at); c.skip = false; }
        if (!(await append(c.sb, data, () => mine === c.run && c === cur))) return stop(c, "the decoder took no more");
        if (mine !== c.run || c !== cur) return;
        c.s.pieces++; c.fed = true; if (c.s.firstPieceMs === null) c.s.firstPieceMs = Math.round(performance.now() - c.t0);
        mend(c); await trim(c.sb); paint();
      }
    } catch (e) { trouble(c, e, "the source stopped answering"); }
  }
  /** A place the reader asked for that is not held yet: reading starts again a little before it. */
  function jump(c, t) {
    if (c.kind === 0 && !((video.duration || c.it.media.seconds) && c.size)) return;
    c.run++; c.jumped = true; c.want = t; c.fed = false; c.s.jumps++;
    if (c.kind === 1) { for (const tr of c.tracks) if (tr.pl) tr.next = tr.pl.seq + indexAt(tr.pl, Math.max(0, t - (c.base || 0))); }
    else { const d = video.duration || c.it.media.seconds || 0; c.next = Math.max(0, Math.floor(((t / d) * c.size) / PIECE) - 1); c.skip = c.next > 0; }
    (async () => { for (const sb of c.sbs) { await settle(sb); try { if (c.ms.readyState === "open") sb.abort(); } catch {} } (c.kind === 1 ? feed : pump)(c, c.run); })();
  }
  /** What every kind starts with: the last film is let go, the frame is made ready. */
  function begin(it, rung, kind, more = {}) {
    const mine = ++turn;
    own.replaceChildren(); video.removeAttribute("crossorigin");
    const c = cur = { it, rung, kind, mine, t0: performance.now(), ms: null, sb: null, sbs: [], size: 0, count: 0, known: kind === 1 ? {} : [], next: 0, run: 0, skip: false, want: null, fed: false, jumped: false, live: false, total: 0, base: 0, tracks: [], s: blank(), ...more };
    box.classList.toggle("framed", kind === 2); box.classList.remove("live");
    video.addEventListener("loadeddata", () => { if (c === cur && c.s.firstFrameMs === null) c.s.firstFrameMs = Math.round(performance.now() - c.t0); }, { once: true });
    return c;
  }
  /** The same film through the browser's own player: nothing is labelled, but it plays. */
  const direct = (c) => { stat.direct = (stat.direct ?? 0) + 1; handle.open({ ...c.it, again: true, media: { kind: "video", direct: c.rung.url } }, last?.[0] === c.it ? last[1] : {}); };
  async function opened(c) {
    c.ms = new MediaSource(); video.src = URL.createObjectURL(c.ms);
    await new Promise((yes) => c.ms.addEventListener("sourceopen", yes, { once: true }));
    return c.mine === turn;
  }
  async function load(it, rung, at = 0, plain = false) {
    if (rung.list) return loadList(it, rung, at);
    const c = begin(it, rung, 0, { plain, type: plain ? rung.type.replace(/codecs="([^",]+).*"/, 'codecs="$1"') : rung.type });
    if (!(await opened(c))) return;
    // The file says what is inside it (its first bytes name the picture and sound forms): the reader is set up for that,
    // not for a guess. A form this browser's reader does not take here is handed to the browser's own player.
    const head = await get(rung.url, { method: "HEAD", cache: "no-store" });
    if (c.mine !== turn) return;
    c.size = Number(head.headers.get("content-length")) || 0;
    if (!head.ok || !c.size) return stop(c, "the source did not say how long the file is");
    c.count = Math.ceil(c.size / PIECE);
    const before = read(KEY)[rung.url]; if (before && before.size === c.size && Array.isArray(before.pieces)) c.known = before.pieces;
    let first = null; try { first = await piece(c, 0); } catch (e) { return trouble(c, e, "the source stopped answering"); }
    if (c.mine !== turn) return;
    if (!first) return stop(c, "a piece is not what its label said");
    if (!plain) { const t = new TextDecoder("latin1").decode(first.subarray(0, 8192)), v = /V_(VP9|VP8|AV1)/.exec(t)?.[1], a = /A_(OPUS|VORBIS)/.exec(t)?.[1]; if (v) { c.type = `video/webm; codecs="${{ VP9: "vp9", VP8: "vp8", AV1: "av01.0.08M.08" }[v]}${a ? `, ${a.toLowerCase()}` : ""}"`; c.s.inside = `${v}${a ? ` + ${a}` : ""}`; } }
    if (!window.MediaSource.isTypeSupported(c.type)) return direct(c);
    try { c.sb = c.ms.addSourceBuffer(c.type); } catch { return direct(c); } c.sbs = [c.sb];
    if (!(await append(c.sb, first, () => c === cur))) return stop(c, "the decoder took no more");
    if (c.mine !== turn) return;
    c.next = 1; c.s.pieces = 1; c.fed = true; c.s.firstPieceMs = Math.round(performance.now() - c.t0);
    if (at > 0) video.addEventListener("loadedmetadata", () => { if (c === cur) video.currentTime = at; }, { once: true });
    pump(c, c.run);
    start();
    paint();
  }

  // ---- kind 1: a list of segments, live or recorded
  async function listOf(url) { const answer = await get(url, { cache: "no-store" }); if (!answer.ok) throw new Error(`status ${answer.status}`); return parse(await answer.text(), answer.url || url); }
  /** The renditions a list offers. A list that is itself the segments is its own single rendition. */
  async function rungsOf(url) {
    const p = await listOf(url);
    if (!p.rungs.length) return [{ url, w: 0, h: 0, codecs: "", list: true }];
    const byHeight = new Map();
    for (const r of p.rungs) {
      const k = kinds(r.codecs); if ((k.v && !MediaSource.isTypeSupported(`video/mp4; codecs="${k.v}"`)) || (k.a && !MediaSource.isTypeSupported(`audio/mp4; codecs="${k.a}"`))) continue;   // a rendition this browser cannot decode is not on offer
      r.audioUrl = p.audio[r.audio] ?? null;
      const had = byHeight.get(r.h); if (!had || had.rate < r.rate) byHeight.set(r.h, r);
    }
    const all = [...byHeight.values()].sort((a, b) => a.h - b.h), seen = all.filter((r) => r.h > 0);
    return seen.length ? seen : all;
  }
  async function loadList(it, rung, at = 0) {
    const c = begin(it, rung, 1, { want: at > 0 ? at : null, from: at });
    try {
      if (!(await opened(c))) return;
      const pl = await listOf(rung.url);
      if (c.mine !== turn) return;
      if (pl.locked) return stop(c, "the source locks its segments");
      if (!pl.segs.length) return stop(c, "the list names no segments");
      const mp4 = !!pl.map || /\.(m4s|mp4|m4v|cmfv|m4f)(\?|$)/i.test(pl.segs[0].url), k = kinds(rung.codecs), split = !!rung.audioUrl && mp4;
      const v = k.v || "avc1.64001f", a = k.a || (rung.codecs ? "" : "mp4a.40.2");
      c.type = `${mp4 ? "video/mp4" : "video/mp2t"}; codecs="${(split ? [v] : [v, a].filter(Boolean)).join(",")}"`;
      c.live = !pl.ended; box.classList.toggle("live", c.live);
      c.tracks = [{ id: "v", url: rung.url, sb: c.ms.addSourceBuffer(c.type), pl, read: performance.now(), next: null, mapped: null }];
      if (split) c.tracks.push({ id: "a", url: rung.audioUrl, sb: c.ms.addSourceBuffer(`audio/mp4; codecs="${k.a || "mp4a.40.2"}"`), pl: null, read: 0, next: null, mapped: null });
      else if (rung.audioUrl) c.silent = true;
      c.sb = c.tracks[0].sb; c.sbs = c.tracks.map((t) => t.sb);
      if (!c.live) { c.total = pl.segs.reduce((n, x) => n + x.dur, 0); c.count = pl.segs.length; try { c.ms.duration = c.total; } catch {} const before = read(KEY)[rung.url]; if (before && before.pieces && !Array.isArray(before.pieces)) c.known = before.pieces; }
      feed(c, c.run);
      start();
      paint();
    } catch (e) { trouble(c, e, "the source does not let a page read it"); }
  }
  async function feed(c, mine) {
    const gone = () => mine !== c.run || c !== cur;
    try {
      while (!gone()) {
        for (const tr of c.tracks) if (!tr.pl || (c.live && performance.now() - tr.read > Math.max(1000, tr.pl.target * 500))) { const pl = await listOf(tr.url); if (gone()) return; tr.pl = pl; tr.read = performance.now(); if (pl.ended) c.live = false; }
        for (const tr of c.tracks) if (tr.next === null) tr.next = tr.pl.seq + (c.live ? Math.max(0, tr.pl.segs.length - 3) : indexAt(tr.pl, c.from || 0));
        mend(c);
        if (ahead() > (c.live ? LIVE_AHEAD : AHEAD)) { await wait(400); continue; }
        let moved = false;
        for (const tr of c.tracks) {
          let i = tr.next - tr.pl.seq; if (i < 0) { tr.next = tr.pl.seq; i = 0; c.s.skipped++; }   // fell behind what the list still names
          if (i >= tr.pl.segs.length) continue;
          if (tr.pl.map && tr.mapped !== tr.pl.map) { const head = await unit(c, `${tr.id}:head`, () => whole(tr.pl.head), !c.live); if (gone()) return; if (!head) return stop(c, "a piece is not what its label said"); await append(tr.sb, head, () => !gone()); tr.mapped = tr.pl.map; }
          const n = tr.next, bytes = await unit(c, `${tr.id}:${n}`, () => whole(tr.pl.segs[i]), !c.live);
          if (gone()) return;
          if (!bytes) return stop(c, "a piece is not what its label said");
          if (!(await append(tr.sb, bytes, () => !gone()))) return stop(c, "the decoder took no more");
          tr.next = n + 1; moved = true; c.fed = true;
          if (tr.id === "v") { c.s.pieces++; c.at = n - tr.pl.seq + 1; if (c.s.firstPieceMs === null) { c.s.firstPieceMs = Math.round(performance.now() - c.t0); if (!c.from && video.buffered.length) c.base = video.buffered.start(0); } }
          await trim(tr.sb);
        }
        mend(c); paint();
        if (!moved) {
          if (!c.live) { for (const sb of c.sbs) await settle(sb); if (c.ms.readyState === "open" && !c.jumped) { try { c.ms.endOfStream(); } catch {} } return; }
          await wait(Math.min(2000, c.tracks[0].pl.target * 500));
        }
      }
    } catch (e) { trouble(c, e, "the source stopped answering"); }
  }

  // ---- kind 2: another site's own player. Its address is a row of the model's table; nothing else is ever framed.
  function loadFrame(it) {
    const c = begin(it, { w: 0, h: 0 }, 2);
    video.pause(); video.removeAttribute("src"); video.load();
    const f = document.createElement("iframe");
    f.src = where(it.media.frame.ask, it.media.frame.words); f.title = it.headline ?? "Film"; f.allow = "autoplay; fullscreen; encrypted-media; picture-in-picture"; f.allowFullscreen = true; f.referrerPolicy = "strict-origin-when-cross-origin";
    f.addEventListener("load", () => { if (c === cur && c.s.firstFrameMs === null) { c.s.firstFrameMs = Math.round(performance.now() - c.t0); paint(); }
      // YouTube's player says, when asked, whether the film is playing or refuses to play outside YouTube
      if (c === cur && /^(player frame|youtube live)$/.test(it.media.frame.ask)) { const to = `https://${hostOf("player frame")}`, say = (m) => f.contentWindow?.postMessage(JSON.stringify({ ...m, id: 1, channel: "widget" }), to); c.frame = f; c.say = say; say({ event: "listening" });
        // Captions are off unless the person turns them on in the player: YouTube may switch them on by itself (its
        // own setting, or auto-made captions), so its captions part is unloaded now and again once the film plays.
        c.plain = () => { for (const part of ["captions", "cc"]) say({ event: "command", func: "unloadModule", args: [part] }); }; c.plain();
        if (wantLoud) { c.loud = true; stat.loud = { asked: true, withSound: null }; setTimeout(() => { if (c !== cur) return; if (c.s.playingMs != null) { stat.loud.withSound = true; return; } stat.loud.withSound = false; c.quietHeld = true; say({ event: "command", func: "mute", args: [] }); say({ event: "command", func: "playVideo", args: [] }); }, 2000); } for (const name of ["onError", "onStateChange"]) say({ event: "command", func: "addEventListener", args: [name] }); } });
    c.host = hostOf(it.media.frame.ask); own.append(f); paint();
    // A player that never answers (its site blocked in this webview, or a frame that never loads) would leave a black
    // box: after 8 s with no word from it and nothing playing, the film is said plainly with one way to it.
    if (/^(player frame|youtube live)$/.test(it.media.frame.ask)) setTimeout(() => { if (c === cur && !c.heard && c.s.playingMs == null && !c.s.why) outside(c, "Watch it on YouTube", "the player did not start here"); }, 8000);
  }
  // A film its own site will not play inside another page: say so plainly and give one way to it.
  // Inside Hologram's frame (this page framed by a page of its own origin) two messages of the contract go to the frame:
  // event 14 asks it to place the site's own view over the player's rectangle (CONTRACT.md section 10; the frame drops it
  // until its receiver is built), and the button sends event 10, the address in a new tab. Alone in a browser the button
  // is a plain link and nothing is sent.
  const inFrame = () => { try { return parent !== window && parent.location.origin === location.origin; } catch { return false; } };
  const tell = (m) => { (stat.out ??= []).push(m); if (stat.out.length > 20) stat.out.shift(); parent.postMessage({ hologram: 1, ...m }, location.origin); };
  let viewOf = null, asking = 0, sentView = "";   // sent again only when the rectangle or the address changed
  const STRIP = 52;   // the player's own title row stays above the site's view
  const viewNow = () => { asking = 0; if (!viewOf) return; if (cur?.it !== viewOf || box.hidden) { viewOf = null; sentView = ""; tell({ event: 14, argument: 0, text: "", bounds: null }); return; } const r = box.getBoundingClientRect(); const m = { event: 14, argument: 0, text: viewOf.url, bounds: { x: Math.round(r.left), y: Math.round(r.top + STRIP), width: Math.round(r.width), height: Math.max(1, Math.round(r.height - STRIP)) } }; const k = JSON.stringify(m); if (k !== sentView) { sentView = k; tell(m); } };
  const viewSoon = () => { if (viewOf && !asking) asking = requestAnimationFrame(viewNow); };
  addEventListener("scroll", viewSoon, true); addEventListener("resize", viewSoon); setInterval(viewSoon, 500);
  const outside = (c, label, why) => { const a = document.createElement("a"); a.className = "f-out"; a.href = c.it.url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = label;
    a.addEventListener("click", (e) => { if (inFrame()) { e.preventDefault(); tell({ event: 10, argument: 1, text: c.it.url }); } });
    if (inFrame()) { viewOf = c.it; viewSoon(); }
    own.replaceChildren(a); c.frame = null; stop(c, why); };
  addEventListener("message", (e) => {
    const c = cur; if (!c?.frame || e.source !== c.frame.contentWindow) return; c.heard = true; let m; try { m = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
    if (m?.event === "onError") outside(c, "Watch it on YouTube", `no player: YouTube refuses to play this one outside YouTube (code ${m.info})`);
    else if ((m?.event === "onStateChange" && m.info === 1) || (m?.event === "infoDelivery" && m.info?.playerState === 1)) { if (c.s.playingMs == null) { c.s.playingMs = Math.round(performance.now() - c.t0); paint(); c.plain?.(); setTimeout(() => { if (c === cur) c.plain?.(); }, 1200); } }
    else if (m?.event === "onStateChange" && m.info === 0) handle.onEnd?.(c.it);
    // Sharpness of a framed film. YouTube's player says which levels the film offers; the model's `finest` rule names
    // the one to ask for: every line the screen physically has, or all the film offers when that is fewer (two claims).
    // The ask is sent once per film; the level the player then reports is recorded beside it, since the player may
    // decide otherwise.
    if (m?.event === "infoDelivery" && m.info) {
      const levels = m.info.availableQualityLevels, now = m.info.playbackQuality;
      if (now) { // the level the player reports, checked against the model's rule for the lines the frame actually shows
        const boxLines = Math.round((c.frame?.getBoundingClientRect().height ?? 0) * (devicePixelRatio || 1)), top = c.quality?.top;
        c.quality = { ...(c.quality ?? {}), playing: now, boxLines, enough: top && boxLines && table.finest ? (LINES[now] ?? 0) >= table.finest(top, boxLines) : null }; stat.quality = c.quality; }
      if (Array.isArray(levels) && levels.length && !c.quality?.asked && table.finest) {
        const offered = levels.map((n) => LINES[n]).filter(Boolean), top = Math.max(0, ...offered), screenLines = Math.round(Math.min(screen.width, screen.height) * (devicePixelRatio || 1)) || 4321;   // a page not on screen reports no size: all the film offers is asked for
        if (top) { const want = table.finest(top, screenLines), name = Object.keys(LINES).find((n) => LINES[n] === want) ?? levels[0];
          c.quality = { ...(c.quality ?? {}), offered: levels.filter((n) => LINES[n]), top, screenLines, asked: name }; stat.quality = c.quality;
          // YouTube's player picks its level by the size of its frame and ignores a request (measured). So the frame
          // is laid out with as many lines as the level asked for (the model's `roomy` rule, two claims) and shown
          // scaled down to its place: the player then fetches that level and the picture is drawn from more lines
          // than the place has.
          if (table.roomy && c.frame) { const f = c.frame, room = () => { if (c !== cur || !f.isConnected) return; const dpr = devicePixelRatio || 1, box = f.parentElement.getBoundingClientRect(), shown = Math.round(box.height * dpr); if (!shown) return;
              const laid = table.roomy(want, shown), k = laid / shown; c.quality = { ...(c.quality ?? {}), laidLines: laid }; stat.quality = c.quality;
              if (k > 1) Object.assign(f.style, { inset: "0 auto auto 0", width: `${box.width * k}px`, height: `${box.height * k}px`, transformOrigin: "0 0", transform: `scale(${1 / k})` }); else Object.assign(f.style, { inset: "", width: "", height: "", transformOrigin: "", transform: "" }); };
            room(); new ResizeObserver(room).observe(f.parentElement); }
          c.say?.({ event: "command", func: "setVolume", args: [100] });
          c.say?.({ event: "command", func: "setPlaybackQualityRange", args: [name, name] }); c.say?.({ event: "command", func: "setPlaybackQuality", args: [name] }); }
      }
    }
  });
  // ---- kind 3: a file only the browser's own reader may open
  function loadDirect(it) {
    const c = begin(it, { w: 0, h: 0 }, 3);
    c.host = new URL(it.media.direct).host; video.crossOrigin = "anonymous"; video.src = it.media.direct; start(); paint();
  }
  video.addEventListener("error", () => {
    const c = cur; if (!c || !video.getAttribute("src")) return;
    (stat.errors ??= []).push({ kind: c.kind, plain: !!c.plain, pieces: c.s.pieces, code: video.error?.code, text: String(video.error?.message ?? "").slice(0, 160), at: Math.round(performance.now() - c.t0) }); if (stat.errors.length > 8) stat.errors.shift();
    if (c.kind === 0 && !c.plain && !c.s.pieces) load(c.it, c.rung, 0, true);
    else if (c.kind === 3 && !c.bare) { c.bare = true; video.removeAttribute("crossorigin"); video.src = c.it.media.direct; start(); paint(); }   // read without leave to look at the pixels: no GPU layer
    else if (c.kind === 3 && c.it.page) outside(c, `Open it on ${c.host}`, `Hologram has no player for ${c.host} yet, and the page is not a film file`);
    else if (c.kind === 0 && c.rung?.url) direct(c);
    else stop(c, c.kind === 3 ? "the browser could not open it" : "the browser could not decode it");
  });
  video.addEventListener("ended", () => { if (cur && !box.hidden) handle.onEnd?.(cur.it); });
  video.addEventListener("seeking", () => { const c = cur; if (!c || !c.sbs.length || c.kind > 1 || c.live) return; if (c.kind === 0 && video.currentTime < 0.5 && !c.jumped) return; /* the start of the film is already being read */ const t = video.currentTime, b = video.buffered; for (let i = 0; i < b.length; i++) if (b.start(i) <= t + 0.25 && b.end(i) > t) return; jump(c, t); });

  // ---- the GPU layer (Hologram's own, unchanged). Without WebGPU the video element shows the picture.
  // One attach at a time: two at once would give one canvas two devices, and the first would then fail on every frame.
  let presenting = null;
  const present = () => (presenting ??= attachGpu().finally(() => { presenting = null; }));
  async function attachGpu() {
    if (gpu || !navigator.gpu) return;
    if (!window.HoloGPU) await new Promise((yes) => { const s = document.createElement("script"); s.src = scriptURL(new URL("../vendor/hologram/holo-gpu.js", import.meta.url)); s.onload = yes; s.onerror = yes; document.head.append(s); });
    if (!window.HoloGPU || gpu) return;
    const g = await window.HoloGPU.attach(video, canvas, { fx: 0, grade: 0, sr: sharp ? 1 : 0, onLost: () => { const old = gpu; gpu = null; try { old?.dispose(); } catch {} paint(); } }).catch(() => null);
    if (!g) return;
    if (gpu) { g.dispose(); return; }
    g.setFx(0); g.setGrade(0); g.setSR(sharp);   // the picture as made: no colour change, no effects; sharpening only
    gpu = g; paint();
  }

  // ---- what is shown
  const set = (b, icon, name) => { if (b.dataset.icon !== name) { b.dataset.icon = name; setMarkup(b, icon); b.setAttribute("aria-label", name); } };
  function paint() {
    const c = cur; if (!c) { canvas.hidden = true; return; }
    const marked = table.labelled(c.kind) === 1, base = c.base || 0, d = c.total || (Number.isFinite(video.duration) ? video.duration - base : 0) || c.it.media?.seconds || 0, t = Math.max(0, video.currentTime - base);
    canvas.hidden = !gpu || c.kind === 2 || !!c.bare || video.readyState < 2;
    box.classList.toggle("paused", video.paused && c.kind !== 2); box.classList.toggle("live", !!c.live); box.classList.toggle("stopped", !!c.s.why);
    $(".f-kick").textContent = [c.kick, c.live ? "Live" : ""].filter(Boolean).join(" · ");
    seek.max = String(Math.max(1, d)); if (!seek.matches(":active")) seek.value = String(t);
    const b = video.buffered; let held = 0; for (let i = 0; i < b.length; i++) if (b.start(i) <= video.currentTime + 0.3 && b.end(i) > video.currentTime) held = b.end(i) - base;
    seek.style.setProperty("--at", `${d ? Math.min(100, (t / d) * 100) : 0}%`); seek.style.setProperty("--held", `${d ? Math.min(100, (held / d) * 100) : 0}%`);
    $(".f-time").textContent = c.live ? "" : `${clock(t)} / ${clock(d)}`;
    set($(".f-play"), video.paused ? ICON.play : ICON.pause, video.paused ? "Play" : "Pause");
    set($(".f-sound"), video.muted ? ICON.quiet : ICON.sound, video.muted ? "Turn the sound on" : "Turn the sound off");
    $(".f-rung").textContent = c.rung.h ? `${c.auto ? "Auto " : ""}${c.rung.h}p` : ""; $(".f-rung").hidden = !c.rung.h || (c.rungs?.length ?? 0) < 2;
    $(".f-sharp").setAttribute("aria-pressed", String(!!gpu && sharp)); $(".f-sharp").hidden = canvas.hidden;
    $(".f-edge").hidden = !c.live;
    const k = $(".f-k"); k.hidden = !marked && !c.s.why; k.classList.toggle("bare", !marked); k.title = marked && c.s.last ? "Checked as it plays" : "About this film";
    if (k.dataset.on !== String(marked)) { k.dataset.on = String(marked); setMarkup(k, marked ? `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span>Verified</span>` : "<span>Info</span>"); }
    const bare = String(c.host ?? "").replace(/^(www|player|embed|geo|clips|play|fast|iframe|platform)\./, ""), site = { "youtube-nocookie.com": "YouTube", "youtube.com": "YouTube", "twitter.com": "X", "videodelivery.net": "Cloudflare Stream", "vkvideo.ru": "VK", "qq.com": "Tencent Video", "v.qq.com": "Tencent Video" }[bare] ?? bare;
    note.textContent = c.s.why ? c.s.why
      : c.kind < 2 ? `${c.live ? "Live" : "Playing"}${c.rung.h ? ` in ${c.rung.h}p` : ""}. Every part is checked as it arrives, so what you see is exactly what was sent.${c.silent ? " This channel's sound can't be played here." : ""}`
      : c.kind === 2 ? `Playing in ${site}'s own player.`
      : `Playing straight from ${site}.`;
    if (c.s.why && !note.querySelector("button") && !own.querySelector(".f-out")) { const b = document.createElement("button"); b.type = "button"; b.className = "f-retry"; b.textContent = "Try again"; b.onclick = () => { if (last) { last[0].again = false; handle.open(last[0], last[1]); } }; note.append(" ", b); }
    if (c.s.why) { note.hidden = false; $(".f-k").setAttribute("aria-expanded", "true"); }
  }
  for (const name of ["timeupdate", "play", "pause", "durationchange", "waiting", "playing", "volumechange", "progress", "loadeddata", "emptied"]) video.addEventListener(name, paint);
  const toggle = () => (video.paused ? video.play().catch(() => {}) : video.pause());
  $(".f-play").onclick = toggle; $(".f-big").onclick = toggle;
  video.addEventListener("click", toggle); canvas.addEventListener("click", toggle);
  $(".f-sound").onclick = () => { held = false; ducked = false; video.muted = !video.muted; hush = video.muted; };
  seek.oninput = () => { video.currentTime = Number(seek.value) + (cur?.base || 0); };
  $(".f-edge").onclick = () => { const b = video.buffered; if (b.length) video.currentTime = Math.max(b.start(b.length - 1), b.end(b.length - 1) - 6); video.play().catch(() => {}); };
  $(".f-close").onclick = () => handle.close(true);
  const widen = (on) => { wide = on; box.classList.toggle("wide", on); $(".f-wide").setAttribute("aria-pressed", String(on)); if (on) again(); else place(); };
  $(".f-wide").onclick = () => widen(!wide);
  $(".f-full").onclick = () => (document.fullscreenElement === box ? document.exitFullscreen() : box.requestFullscreen().catch(() => {}));
  $(".f-sharp").onclick = () => { sharp = !sharp; gpu?.setSR(sharp); paint(); };
  $(".f-k").onclick = () => { note.hidden = !note.hidden; $(".f-k").setAttribute("aria-expanded", String(!note.hidden)); };
  const swap = (c, rung, auto) => { const at = c.live ? 0 : Math.max(0, video.currentTime - (c.base || 0)), { rungs, kick } = c; load(c.it, rung, at).then(() => { if (cur && cur.it === c.it) { cur.rungs = rungs; cur.auto = auto; cur.kick = kick; paint(); } }); if (cur) { cur.rungs = rungs; cur.kick = kick; cur.auto = auto; } };
  $(".f-rung").onclick = () => { const c = cur; if (!c?.rungs) return; const next = c.rungs[(c.rungs.indexOf(c.rung) + 1) % c.rungs.length]; if (next !== c.rung) swap(c, next, false); };
  // A bigger frame asks the model's rule again; a taller rendition is taken when the rule says so.
  const again = () => { const c = cur; if (!c || box.hidden || !c.auto || !c.rungs) return; const want = wanted(), best = choose(c.rungs, want); if (best !== c.rung && best.h > c.rung.h) { stat.chosen = { want, from: c.rungs.map((r) => r.h), took: best.h, rule: "model" }; swap(c, best, true); } };
  document.addEventListener("fullscreenchange", again);
  const wake = () => { box.classList.remove("idle"); clearTimeout(idle); idle = setTimeout(() => box.classList.add("idle"), 2400); };
  box.addEventListener("pointermove", wake); box.addEventListener("focusin", wake);
  box.addEventListener("keydown", (e) => {
    if (e.target === addr) return;
    if ((e.key === " " || e.key === "k") && (e.target === box || e.target === video)) { e.preventDefault(); toggle(); }
    else if (e.key === "Escape") { if (wide) widen(false); else if (document.fullscreenElement !== box) handle.close(true); }
    else if (e.key === "ArrowRight") video.currentTime += 5; else if (e.key === "ArrowLeft") video.currentTime -= 5;
    else if (e.key === "m") $(".f-sound").click(); else if (e.key === "f") $(".f-full").click(); else if (e.key === "t") widen(!wide);
  });

  // ---- an address a person gives: which kind it is, read from the address alone
  function fromAddress(text) {
    let u; try { u = new URL(/^https?:\/\//i.test(text.trim()) ? text.trim() : `https://${text.trim()}`); } catch { return null; }
    const dev = u.hostname === "localhost";   // this machine's own test files only
    if ((!u.hostname.includes(".") || u.protocol !== "https:") && !dev) return null;
    const h = u.hostname.replace(/^(www|m)\./, ""), p = u.pathname.split("/").filter(Boolean), id = (x) => (/^[\w-]{1,64}$/.test(x ?? "") ? x : null);
    const framed = (ask, words, headline, card) => ({ headline, url: u.href, card, media: { kind: "video", frame: { ask, words } } });
    // a page whose player number is not in its address: the site's own published answer about the page names it
    const asked = (card, ask, find, headline) => ({ headline, url: u.href, card, resolve: { ask, find }, media: { kind: "video" } });
    if (h === "clips.twitch.tv" && id(p[0]) && p[0] !== "embed") return framed("twitch clip", { ID: p[0], HOST: location.hostname }, "A clip on Twitch");
    if (h === "twitch.tv" && p[1] === "clip" && id(p[2])) return framed("twitch clip", { ID: p[2], HOST: location.hostname }, "A clip on Twitch");
    if (h === "twitch.tv" && p[0] === "videos" && id(p[1])) return framed("twitch recording", { ID: p[1], HOST: location.hostname }, `A recording on Twitch`);
    if (h === "twitch.tv" && id(p[0])) return framed("twitch player", { ID: p[0], HOST: location.hostname }, `${p[0]} on Twitch`);
    const tube = h === "youtu.be" ? id(p[0]) : /^(youtube\.com|youtube-nocookie\.com)$/.test(h) ? id(u.searchParams.get("v") ?? (["live", "embed", "shorts"].includes(p[0]) ? p[1] : "")) : null;
    if (tube) return framed("player frame", { ID: tube, ORIGIN: location.origin }, "A film on YouTube", "video card");
    if (/^(youtube\.com|youtube-nocookie\.com)$/.test(h) && p[0] === "channel" && /^UC[\w-]{22}$/.test(p[1] ?? "")) return framed("youtube live", { ID: p[1], ORIGIN: location.origin }, "Live on YouTube");
    if (/^(youtube\.com|youtube-nocookie\.com)$/.test(h) && id(u.searchParams.get("list"))) return framed("youtube list", { ID: u.searchParams.get("list") }, "A list on YouTube");
    if (/^(vimeo\.com|player\.vimeo\.com)$/.test(h) && /^\d+$/.test(p[p.length - 1] ?? "")) return framed("vimeo player", { ID: p[p.length - 1] }, "A film on Vimeo", "vimeo card");
    if (h === "vimeo.com" && p.length) return asked("vimeo card", "vimeo player", /player\.vimeo\.com\/video\/(\d+)/, "A film on Vimeo");
    const tail = p[p.length - 1] ?? "";
    // Dailymotion's player now answers "Forbidden" unless it is a player made in a Dailymotion account, so its films open on its own site.
    if (h === "dailymotion.com" || h === "dai.ly") return { headline: "A film on Dailymotion", url: u.href, page: true, media: { kind: "video", direct: u.href } };
    if (h === "kick.com" && p.length === 1 && id(p[0])) return framed("kick player", { ID: p[0] }, `${p[0]} on Kick`);
    if (h === "odysee.com" && p[0]?.startsWith("@") && p[1] && /^[\w@:.\-]+$/.test(p[0] + p[1])) return framed("odysee player", { NAME: `${p[0]}/${p[1]}` }, "A film on Odysee");
    if (h === "archive.org" && p[0] === "details" && /^[\w.\-]{1,100}$/.test(p[1] ?? "")) return framed("archive player", { ID: p[1] }, `${p[1].replace(/[_-]+/g, " ")}, Internet Archive`);
    if (h === "ted.com" && p[0] === "talks" && id(p[1])) return framed("ted player", { ID: p[1] }, "A talk on TED");
    if (h === "streamable.com" && id(tail)) return framed("streamable player", { ID: tail }, "A film on Streamable", "streamable card");
    if (h === "tiktok.com" && p.includes("video") && /^\d+$/.test(tail)) return framed("tiktok player", { ID: tail }, "A film on TikTok", "tiktok card");
    if (/^(vm\.|vt\.)?tiktok\.com$/.test(h) && p.length) return asked("tiktok card", "tiktok player", /\/player\/v1\/(\d+)/, "A film on TikTok");
    if (h === "loom.com" && (p[0] === "share" || p[0] === "embed") && id(p[1])) return framed("loom player", { ID: p[1] }, "A recording on Loom", "loom card");
    if (/(^|\.)wistia\.(com|net)$/.test(h) && id(tail) && (p.includes("medias") || p.includes("iframe"))) return framed("wistia player", { ID: tail }, "A film on Wistia", "wistia card");
    if (h === "rutube.ru" && (p[0] === "video" || p[1] === "embed") && id(tail)) return framed("rutube player", { ID: tail }, "A film on Rutube");
    if (h === "coub.com" && (p[0] === "view" || p[0] === "embed") && id(p[1])) return framed("coub player", { ID: p[1] }, "A loop on Coub");
    if (/^(share|play)\.vidyard\.com$/.test(h) && id(tail)) return framed("vidyard player", { ID: tail }, "A film on Vidyard");
    const vk = /^(vk\.com|vkvideo\.ru)$/.test(h) ? /video(-?\d+)_(\d+)/.exec(u.pathname + u.search) : null;
    if (vk) return framed("vk player", { OWNER: vk[1], ID: vk[2] }, "A film on VK");
    const youku = h === "v.youku.com" ? /id_([\w=]+)/.exec(u.pathname) : null;
    if (youku) return framed("youku player", { ID: youku[1] }, "A film on Youku");
    if (h === "v.qq.com" && /^\w+\.html$/.test(tail)) return framed("tencent player", { ID: tail.replace(/\.html$/, "") }, "A film on Tencent Video");
    if (/^(watch|iframe)\.videodelivery\.net$/.test(h) && /^[0-9a-f]{32}$/.test(p[0] ?? "")) return framed("cloudflare player", { ID: p[0] }, "A film on Cloudflare Stream");
    if (h === "tv.naver.com" && (p[0] === "v" || p[0] === "embed") && id(p[1])) return framed("naver player", { ID: p[1] }, "A film on Naver TV");
    if ((/^(facebook\.com|fb\.com)$/.test(h) && (p.includes("videos") || p[0] === "watch" || p[0] === "reel")) || h === "fb.watch") return framed("facebook player", { QUERY: u.href }, "A film on Facebook");
    if (/^(x\.com|twitter\.com)$/.test(h) && p[1] === "status" && /^\d+$/.test(p[2] ?? "")) return framed("x player", { ID: p[2] }, "A post on X");
    if (h === "drive.google.com" && p[0] === "file" && p[1] === "d" && id(p[2])) return framed("drive player", { ID: p[2] }, "A file on Google Drive");
    if (/(^|\.)dropbox\.com$/.test(h) && /\.(mp4|m4v|mov|webm)$/i.test(u.pathname)) { u.searchParams.delete("dl"); u.searchParams.set("raw", "1"); }
    if (h === "bilibili.com" && p[0] === "video" && /^BV\w+$/.test(p[1] ?? "")) return framed("bilibili player", { ID: p[1] }, "A film on Bilibili");
    if (h === "nicovideo.jp" && p[0] === "watch" && id(p[1])) return framed("niconico player", { ID: p[1] }, "A film on Niconico");
    const name = decodeURIComponent(p[p.length - 1] ?? u.hostname).replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").slice(0, 80) || u.hostname;
    if (/\.m3u8$/i.test(u.pathname)) return { headline: name, url: u.href, media: { kind: "video", list: u.href } };
    if (/\.webm$/i.test(u.pathname)) return { headline: name, url: u.href, media: { kind: "video", rungs: [{ url: u.href, w: 0, h: 0, type: 'video/webm; codecs="vp9,opus"' }] } };
    const page = !/\.(mp4|m4v|mov|ogv|ogg|mkv|mp3|m4a|aac|flac|wav|opus)$/i.test(u.pathname);
    return { headline: page ? h : name, url: u.href, page, media: { kind: "video", direct: u.href } };
  }
  // What a site publishes about one of its pages (title, and the player's number), read from a named request.
  const cardOf = (it) => fetch(where(it.card, { QUERY: it.url }), { credentials: "omit", referrerPolicy: "no-referrer" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  // An address that does not say what it is: its first bytes do (the Internet OS pages know media the same way). A
  // segment list, a WebM or another film file is then played as that; a web page is read only for what its head says
  // of itself (title, and a film file it names), never its body or script. A source that gives a page no leave to read
  // it answers nothing here, and the address is tried as a file as before.
  async function sniff(it) {
    const t0 = performance.now(), r = await fetch(it.url, { headers: { Range: "bytes=0-65535" }, credentials: "omit", referrerPolicy: "no-referrer" }); if (!r.ok) return null;
    const b = new Uint8Array(await r.arrayBuffer()).subarray(0, 65536), text = new TextDecoder().decode(b), four = (i) => String.fromCharCode(...b.subarray(i, i + 4)), done = (what, item) => { stat.sniffed = { what, ms: Math.round(performance.now() - t0) }; return item; };
    if (text.startsWith("#EXTM3U")) return done("segment list", { headline: it.headline, url: it.url, media: { kind: "video", list: it.url } });
    if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return done("webm", { headline: it.headline, url: it.url, media: { kind: "video", rungs: [{ url: it.url, w: 0, h: 0, type: 'video/webm; codecs="vp9,opus"' }] } });
    if (four(4) === "ftyp" || four(0) === "OggS" || four(0) === "RIFF" || four(0) === "fLaC" || four(0).startsWith("ID3")) return done("film file", { headline: it.headline, url: it.url, media: { kind: "video", direct: it.url } });
    if (!/^\s*<(!doctype|html|head|meta)/i.test(text)) return null;
    const doc = readDoc(text, "text/html"), meta = (...names) => { for (const n of names) { const v = doc.querySelector(`meta[property="${n}"], meta[name="${n}"]`)?.getAttribute("content"); if (v) return v.trim(); } return ""; };
    const title = (meta("og:title", "twitter:title") || doc.querySelector("title")?.textContent || it.headline).trim().slice(0, 120), named = meta("og:video:secure_url", "og:video:url", "og:video", "twitter:player:stream", "twitter:player");
    let next = null; try { if (named) next = fromAddress(new URL(named, it.url).href); } catch {}
    if (next && !next.page && !next.resolve && next.url !== it.url) return done("page naming a film", { ...next, headline: title, url: next.media.frame ? it.url : next.url });
    return done("page", { ...it, headline: title });
  }
  function own_(it) {
    const t0 = performance.now(), way = { kick: "Your address", own: true };
    if (it.page && !it.sniffed && !/dailymotion\.com|dai\.ly/.test(it.url)) { it.sniffed = true; stat.sniffed = null; sniff(it).then((found) => own_(found ? { ...found, sniffed: true } : it)).catch(() => own_(it)); return true; }
    if (it.resolve) {
      cardOf(it).then((j) => { const found = it.resolve.find.exec(String(j?.html ?? "")); stat.resolved = { ask: it.card, ms: Math.round(performance.now() - t0), found: !!found };
        if (found) handle.open({ headline: j.title || it.headline, url: it.url, media: { kind: "video", frame: { ask: it.resolve.ask, words: { ID: found[1] } } } }, way);
        else handle.open({ headline: it.headline, url: it.url, page: true, media: { kind: "video", direct: it.url } }, way); });
      return true;
    }
    const ok = handle.open(it, way);
    if (ok && it.card) cardOf(it).then((j) => { stat.resolved = { ask: it.card, ms: Math.round(performance.now() - t0), found: !!j?.title }; if (j?.title && cur?.it === it) { it.headline = String(j.title).slice(0, 120); $(".f-name").textContent = it.headline; } });
    return ok;
  }
  // ---- search and browsing, inside the player. One field takes words or an address. Results come on shelves over the
  // film, which keeps playing behind them. Every request is one the model names: the live channels are read straight
  // from the model's table (no network), films from Wikimedia Commons play in this player with every piece checked,
  // YouTube and the Internet Archive play in their own players. The shelf under the cursor is warmed: the first piece
  // of a film that this player streams itself is fetched, labelled and kept, so pressing it starts from this device.
  const find = document.createElement("div"); find.className = "f-find"; find.hidden = true; find.setAttribute("role", "listbox"); find.setAttribute("aria-label", "Search results"); box.append(find);
  const WATCHED = "hologram.video.watched", looked = new Map(), found = (stat.find = { asked: 0, firstMs: null, shelves: {}, warmed: 0, fromCache: 0 });
  const warmed = new Set();
  async function warm(it) {
    try {
      const rungs = (it?.media?.rungs ?? []).filter((r) => window.MediaSource?.isTypeSupported(r.type)); if (!rungs.length) return;
      const rung = choose(rungs, wanted()); if (warmed.has(rung.url)) return; warmed.add(rung.url);
      if (read(KEY)[rung.url]?.pieces?.[0]) return;
      const head = await get(rung.url, { method: "HEAD", cache: "no-store" }), size = Number(head.headers.get("content-length")) || 0; if (!size) return;
      const to = Math.min(size, PIECE) - 1, answer = await get(rung.url, { headers: { Range: `bytes=0-${to}` }, cache: "no-store" }); if (answer.status !== 206) return;
      const bytes = new Uint8Array(await answer.arrayBuffer()); if (bytes.length !== to + 1) return;
      const label = kappa(bytes), store = await caches.open("hologram.kappa"); keep(store, label, bytes);
      const all = read(KEY); if (!all[rung.url]) { all[rung.url] = { size, pieces: [label] }; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {} }
      found.warmed++;
    } catch {}
  }
  const clock = (s) => { s = Math.round(Number(s) || 0); return s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : ""; };
  const playIt = (it, kick) => { closeFind(); if (it.media) handle.open(it, { kick }); else own_(it); };
  const channels = () => [...table.asks.keys()].filter((k) => k.startsWith("live ")).map((k) => { const [cat, name] = k.slice(5).split(" · "); return { title: name ?? cat, sub: `Live · ${cat}`, live: true, go: () => { const url = where(k); playIt({ headline: name ?? cat, url, media: { list: url } }, `Live · ${cat}`); } }; });
  const fromCommons = async (words, n = 8) => (await commons("Wikimedia Commons", words, n).read()).items.filter((it) => it.media?.kind === "video").map((it) => ({ title: it.headline, sub: ["Wikimedia Commons", clock(it.media.seconds)].filter(Boolean).join(" · "), still: it.image, checked: true, item: it, go: () => playIt(it, "Wikimedia Commons") }));
  const fromTube = async (words) => { const j = await (await get(where("video id b", { QUERY: words }))).json(), host = hostOf("video id b"); return (Array.isArray(j) ? j : []).filter((v) => v.type === "video" && /^[\w-]{11}$/.test(v.videoId ?? "")).slice(0, 10).map((v) => { const t = (v.videoThumbnails ?? []).find((x) => x.quality === "medium") ?? v.videoThumbnails?.[0], still = t?.url ? new URL(t.url, `https://${host}`) : null; return { title: String(v.title).slice(0, 120), sub: [v.author, clock(v.lengthSeconds)].filter(Boolean).join(" · "), still: still && still.host === host ? still.href : null, go: () => { const it = fromAddress(`https://www.youtube.com/watch?v=${v.videoId}`); if (it) { it.headline = String(v.title).slice(0, 120); playIt(it); } } }; }); };
  const fromArchive = async (words) => { const j = await (await get(where("film search", { QUERY: words, LIMIT: 8 }))).json(); return (j.response?.docs ?? []).filter((d) => /^[\w.\-]{1,100}$/.test(d.identifier ?? "")).map((d) => ({ title: String(d.title ?? d.identifier).slice(0, 120), sub: ["Internet Archive", [].concat(d.creator ?? [])[0]].filter(Boolean).join(" · "), still: where("archive picture", { ID: d.identifier }), go: () => { const it = fromAddress(`https://archive.org/details/${d.identifier}`); if (it) { it.headline = String(d.title ?? d.identifier).slice(0, 120); playIt(it); } } })); };
  const watchedList = () => { const l = read(WATCHED); return Array.isArray(l.items) ? l.items : []; };
  const noteWatched = (it) => { try { if (!it?.url || !it.media || it.media.frame && !it.address) return; const keepIt = { headline: it.headline, url: it.url, image: it.image ?? null, media: it.media }, items = [keepIt, ...watchedList().filter((x) => x.url !== it.url)].slice(0, 8); localStorage.setItem(WATCHED, JSON.stringify({ items })); } catch {} };
  let seq = 0, at = [0, 0];
  const cards = () => [...find.querySelectorAll(".f-shelf")].map((s) => [...s.querySelectorAll(".f-card")]).filter((r) => r.length);
  const mark = (move = false) => { const rows = cards(); if (!rows.length) return; at[0] = Math.max(0, Math.min(at[0], rows.length - 1)); at[1] = Math.max(0, Math.min(at[1], rows[at[0]].length - 1)); for (const c of find.querySelectorAll(".f-card.on")) c.classList.remove("on"); const c = rows[at[0]][at[1]]; c.classList.add("on"); if (move) c.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" }); if (c._r?.item) warm(c._r.item); };
  const shelf = (name) => { const s = document.createElement("section"); s.className = "f-shelf"; const h = document.createElement("h4"); h.textContent = name; const row = document.createElement("div"); row.className = "f-row"; s.append(h, row); s.hidden = true; find.append(s); return { fill(list) { row.replaceChildren(...list.map((r) => { const b = document.createElement("button"); b.type = "button"; b.className = `f-card${r.live ? " live" : ""}`; b.setAttribute("role", "option"); b._r = r; const pic = document.createElement("span"); pic.className = "f-still"; if (r.still) { const img = new Image(); img.loading = "lazy"; img.decoding = "async"; img.referrerPolicy = "no-referrer"; img.alt = ""; img.src = r.still; img.onerror = () => img.remove(); pic.append(img); } else pic.textContent = r.live ? "LIVE" : (r.title[0] ?? "").toUpperCase(); const t = document.createElement("b"); t.textContent = r.title; const u = document.createElement("i"); u.textContent = r.sub + (r.checked ? " · Verified" : ""); b.append(pic, t, u); b.onclick = (e) => { e.stopPropagation(); r.go(); }; b.onpointerenter = () => { if (r.item) warm(r.item); }; return b; })); s.hidden = !list.length; mark(); } }; };
  function search(text) {
    const words = text.trim(), mine = ++seq, t0 = performance.now(); find.replaceChildren(); at = [0, 0]; found.asked++; found.firstMs = null; found.shelves = {};
    const put = (name, job, key) => { const sh = shelf(name), k = `${key}|${words.toLowerCase()}`, had = looked.get(k); const got = had ?? job().catch(() => []); if (had) found.fromCache++; looked.set(k, got); got.then((list) => { if (mine !== seq) return; found.shelves[name] = { n: list.length, ms: Math.round(performance.now() - t0) }; if (list.length && found.firstMs === null) found.firstMs = Math.round(performance.now() - t0); sh.fill(list); }); };
    if (!words) {
      put("Watched", async () => watchedList().map((it) => ({ title: it.headline ?? "Untitled", sub: it.media?.list ? "Live" : "Watch again", still: it.image, item: it.media?.rungs ? it : null, go: () => playIt(it, "Watched") })), "w" + Date.now());
      put("Live now", async () => channels(), "live");
      put("Films of the day", () => fromCommons('filetype:video incategory:"Media of the day"', 10), "day");
      return;
    }
    const low = words.toLowerCase();
    put("Live channels", async () => channels().filter((c) => `${c.title} ${c.sub}`.toLowerCase().includes(low)), "live");
    put("Films, played here and verified", () => fromCommons(`filetype:video ${words}`), "commons");
    put("YouTube", () => fromTube(words), "tube");
    put("Internet Archive", () => fromArchive(words), "archive");
  }
  const openFind = () => { addr.hidden = false; box.classList.add("asking"); find.hidden = false; addr.value = ""; addr.focus({ preventScroll: true }); search(""); };
  function closeFind() { addr.hidden = true; box.classList.remove("asking"); find.hidden = true; seq++; }
  $(".f-add").onclick = () => { if (addr.hidden) openFind(); else closeFind(); };
  let typing = 0;
  addr.addEventListener("input", () => { clearTimeout(typing); const v = addr.value; if (fromAddress(v) && /^https?:/i.test(v.trim())) return; typing = setTimeout(() => search(v), v.trim().length < 3 ? 260 : 140); });
  addr.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") { closeFind(); box.focus({ preventScroll: true }); return; }
    const step = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[e.key];
    if (step && (step[0] || !addr.value || addr.selectionStart === addr.value.length && step[1] > 0 || at[1] > 0)) { e.preventDefault(); at = [at[0] + step[0], step[0] ? at[1] : at[1] + step[1]]; mark(true); return; }
    if (e.key !== "Enter") return;
    const typed = addr.value.trim(), it = /^https?:/i.test(typed) ? fromAddress(typed) : null;
    if (it) { closeFind(); own_(it); return; }
    if (/^https?:/i.test(typed)) { addr.value = ""; addr.placeholder = "That address cannot be played. Try words, or another address."; return; }
    const rows = cards(); rows[at[0]]?.[at[1]]?._r.go();
  });
  for (const name of ["click", "input", "change", "keyup"]) addr.addEventListener(name, (e) => e.stopPropagation());
  for (const name of ["click", "pointerdown", "wheel", "keydown"]) find.addEventListener(name, (e) => e.stopPropagation());
  box.addEventListener("keydown", (e) => { if (e.key === "/" && addr.hidden && !e.ctrlKey && !e.metaKey) { e.preventDefault(); openFind(); } });
  stat.search = (text) => { if (addr.hidden) openFind(); addr.value = text; search(text); }; stat.results = () => [...find.querySelectorAll(".f-shelf:not([hidden])")].map((s) => [s.querySelector("h4").textContent, [...s.querySelectorAll(".f-card")].map((c) => c._r.title)]); stat.pick = (row, col) => cards()[row]?.[col]?._r.go(); stat.warm = warm;
  back.onclick = () => { if (last) handle.open(last[0], last[1]); };

  const handle = {
    /** Plays one item in the centre frame. `quiet` starts without sound (a film nobody pressed); `kick` is the line over the title. */
    open(it, way = {}) {
      const m = it?.media ?? {}, rungs = (m.rungs ?? []).filter((r) => window.MediaSource?.isTypeSupported(r.type));
      if (!m.frame && !m.list && !m.direct && !rungs.length) return false;
      wantLoud = !!way.loud; last = [it, way]; noteWatched(it); back.hidden = true; box.hidden = false; note.hidden = true; $(".f-k").setAttribute("aria-expanded", "false"); place(); wake();
      $(".f-name").textContent = it.headline ?? ""; video.muted = hush || ducked; $(".f-next").hidden = !way.next; $(".f-next").onclick = way.next ?? null; nextWay = way.next ?? null; their.playing = false; their.at = 0; their.length = 0;
      const ready = (list) => { if (!cur) return; cur.rungs = list; cur.auto = true; cur.kick = way.kick ?? ""; paint(); };
      if (m.frame) { loadFrame(it); ready(null); }
      else if (m.list) {
        const c = begin(it, { w: 0, h: 0 }, 1); c.kick = way.kick ?? ""; video.removeAttribute("src"); video.load(); paint();
        rungsOf(m.list).then((list) => { if (c !== cur) return; const want = wanted(), rung = choose(list, want); stat.chosen = { want, from: list.map((r) => r.h), took: rung.h, rule: "model" }; loadList(it, rung); ready(list); })
          .catch((e) => trouble(c, e, "the source does not let a page read it"));
      } else if (rungs.length) { const want = wanted(), rung = choose(rungs, want); stat.chosen = { want, from: rungs.map((r) => r.h), took: rung.h, rule: "model" }; load(it, rung); ready(rungs); }
      else { loadDirect(it); ready(null); }
      present(); if (!way.quiet) box.focus({ preventScroll: true });
      return true;
    },
    /** `asked` is true when a person closed it: a small button then offers the same film again. */
    close(asked = false) {
      turn++; cur = null; unseen = false; away = false; video.pause(); video.removeAttribute("src"); video.load(); own.replaceChildren(); widen(false);
      if (document.fullscreenElement === box) document.exitFullscreen();
      box.hidden = true; glow.hidden = true; room(null, 0); back.hidden = !(asked && last); if (!back.hidden) { back.textContent = `Watch: ${String(last[0].headline ?? "").slice(0, 40)}`; place(); }
      if (asked) handle.onClose?.();
    },
    /** Music playing elsewhere on the page: the film goes silent while it plays, and gets its sound back after. */
    duck(on) { if (on && !video.muted) { ducked = true; video.muted = true; } else if (!on && ducked) { ducked = false; if (!hush) video.muted = false; } },
    address: (text) => { const it = fromAddress(text); return it ? own_(it) : false; },
    showing: () => (cur ? cur.it : null), onClose: null, onEnd: null, onFail: null,
  };
  // ---- the film as a card of the frame that shows this page (dock.mjs). A film in another site's own player says
  // only whether it plays and where it is, as that player reports it.
  let nextWay = null;
  const their = { playing: false, at: 0, length: 0 };
  addEventListener("message", (e) => { const c = cur; if (!c?.frame || e.source !== c.frame.contentWindow) return; let m; try { m = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; } const i = m?.info; if (!i || typeof i !== "object") return;
    if (typeof i.playerState === "number") their.playing = i.playerState === 1 || i.playerState === 3; if (typeof i.currentTime === "number") their.at = i.currentTime; if (typeof i.duration === "number" && i.duration) their.length = i.duration; });
  const docked = widget("video", "Video", () => {
    const c = cur; if (!c || box.hidden) return null;
    if (c.kind !== 2 && video.muted && !video.paused) return null;   // a film playing without sound (started by the page, or silent under music) asks for no card
    const r = box.getBoundingClientRect();
    const about = { title: c.it.headline ?? "Film", by: c.kick || c.it.source || "", art: c.it.image, next: !!nextWay, prev: false, search: false, rect: [r.left, r.top, r.width, r.height] };
    if (c.kind === 2) return c.say ? { ...about, playing: their.playing, at: their.at, length: their.length } : null;
    const base = c.base || 0, d = c.total || (Number.isFinite(video.duration) ? video.duration - base : 0) || c.it.media?.seconds || 0;
    return { ...about, video, playing: !video.paused, at: Math.max(0, video.currentTime - base), length: c.live ? 0 : d };
  }, (what, m) => {
    const c = cur; if (!c) return;
    if (c.kind === 2) { if (what === "play") c.say?.({ event: "command", func: "playVideo", args: [] }); else if (what === "pause") c.say?.({ event: "command", func: "pauseVideo", args: [] }); else if (what === "seek") c.say?.({ event: "command", func: "seekTo", args: [m.at, true] }); else if (what === "next") nextWay?.(); return; }
    if (what === "play") { unseen = false; return video.play().catch(() => {}); }
    if (what === "pause") { unseen = false; video.pause(); }
    else if (what === "seek") video.currentTime = (c.base || 0) + m.at;
    else if (what === "next") nextWay?.();
  });
  for (const name of ["play", "pause", "seeked", "emptied", "loadeddata", "volumechange"]) video.addEventListener(name, () => docked.tell());
  stat.state = () => cur && { title: cur.it.headline, kick: cur.kick, kind: cur.kind, labelled: table.labelled(cur.kind) === 1, live: cur.live, rung: `${cur.rung.w}x${cur.rung.h}`, rungs: cur.rungs?.map((r) => r.h), type: cur.type, size: cur.size, pieces: cur.count, host: cur.host, tracks: cur.tracks.map((t) => [t.id, t.next, t.pl?.segs.length, t.pl?.target]), base: +(cur.base || 0).toFixed(2), ...cur.s, labelMs: +cur.s.labelMs.toFixed(1), fetchMs: Math.round(cur.s.fetchMs), time: +video.currentTime.toFixed(2), duration: video.duration, total: cur.total, paused: video.paused, muted: video.muted, shown: [video.videoWidth, video.videoHeight], buffered: [...Array(video.buffered.length)].map((_, i) => [+video.buffered.start(i).toFixed(1), +video.buffered.end(i).toFixed(1)]), dropped: video.getVideoPlaybackQuality?.().droppedVideoFrames, frames: video.getVideoPlaybackQuality?.().totalVideoFrames, gpu: gpu && { target: gpu.target, fps: Math.round(gpu.fps), winFps: gpu.winFps, sr: gpu.sr, adapter: gpu.adapter?.vendor ?? "" }, chosen: stat.chosen, note: note.textContent };
  stat.open = (it, way) => handle.open(it, way); stat.close = () => handle.close(); stat.seek = (t) => { video.currentTime = t; }; stat.address = handle.address; stat.kindOf = (text) => { const it = fromAddress(text); return it && (it.resolve ? "asked" : it.media.frame ? 2 : it.media.list ? 1 : it.media.rungs ? 0 : 3); };
  return handle;
}
