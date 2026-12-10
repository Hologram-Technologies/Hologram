// music.mjs: music search across open sources, and one player that stays while the page changes.
// Search asks every source at once and returns plain items in the page's own item shape. The player starts a track from
// the source's own stream at once (the best format the source offers and this browser plays), and meanwhile reads the same
// file whole, labels it from its bytes and keeps it under that label, so the next play comes from the held bytes.
// The player bar is page furniture, not drawn by the model: a stream has no label until its last byte has arrived.
import { setMarkup, readDoc, scriptURL } from "./dom.mjs";
import { kappa } from "./vendor/prism-code-0.11.14/src/blake3.mjs";
import { table, useModel, fill, where } from "./table.mjs";
import { widget } from "./dock.mjs";
/** True when nobody can see this page: the tab is hidden, or the frame that shows it says its tab is not in view (event 16). */
const away = () => document.hidden || window.hologramAway === true;

const APP = "hologram-prototype";
const answers = new Map();
const get = (url, ms = 6000) => {
  const kept = answers.get(url);
  if (kept && performance.now() - kept.at < 300000) return kept.job;
  const job = ask(url, ms); answers.set(url, { at: performance.now(), job }); job.catch(() => answers.delete(url));
  if (answers.size > 300) answers.delete(answers.keys().next().value);
  return job;
};
const ask = async (url, ms) => {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try { const a = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: stop.signal }); if (!a.ok) throw new Error(`status ${a.status}`); return await a.json(); }
  finally { clearTimeout(timer); }
};
const clock = (s) => { s = Math.max(0, Math.round(Number(s) || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const seconds = (v) => { const t = String(v ?? ""); if (/^\d+(\.\d+)?$/.test(t)) return Number(t); const p = t.split(":").map(Number); return p.some(Number.isNaN) ? 0 : p.reduce((a, b) => a * 60 + b, 0); };
const can = (() => { const a = document.createElement("audio"); return (type) => a.canPlayType(type) !== ""; })();

const FORMS = ["Held under a label", "Segments, each labelled", "Capture", "The source's own player", "Direct, not labelled"];
const at = (o, path) => (path ? path.split(".").reduce((v, k) => v?.[k], o) : undefined);
const req = async (name, words, ms) => { await table.ready; return get(where(name, words), ms); };
const streamOf = (name, id) => { const r = table.rows.get(name); return fill(r.host, r.play, { ID: id }); };
/** Asks one source of the table. Gives each raw item with the fields the row names already read out of it. */
async function asked(name, query, limit = 8) {
  await table.ready;
  const row = table.rows.get(name);
  if (!row) throw new Error(`the model has no source named ${name}`);
  const path = query ? row.search : row.trending;
  if (!path) return [];
  const j = await get(fill(row.host, path, { QUERY: query, LIMIT: limit }));
  return (at(j, row.list) ?? []).map((x) => {
    const id = at(x, row.id), first = (v) => (Array.isArray(v) ? v[0] : v);
    const base = { title: String(first(at(x, row.title)) ?? "").trim(), artist: String(first(at(x, row.artist)) ?? ""), seconds: Number(at(x, row.seconds) ?? 0) / row.scale, from0: row.name };
    if (row.album) base.album = at(x, row.album) ?? "";
    const art = row.art.startsWith("/") ? fill(row.host, row.art, { ID: id }) : at(x, row.art);
    if (art) base.art = art;
    if (row.kind === 0) base.url = fill(row.host, row.play, { ID: id });
    if (row.kind === 1) base.list = fill(row.host, row.play, { ID: id });
    if (row.kind === 2) base.lookup = `${base.artist} ${base.title}`;
    return { x, id, base };
  });
}
/** What the page may do with a thing, as the code the model's `form` rule takes: 0 read the whole file, 1 read a live
 *  stream, 2 play it but not read it, 3 only show the source's own player. */
const allows = (track, host) => (track.lookup ? 3 : sound.deaf.has(host) ? 2 : track.live ? 1 : 0);
const formOf = (track, host) => { const a = allows(track, host), f = table.form ? table.form(a) : [0, 1, 4, 3][a]; track.form = f; track.formFrom = table.form ? "model" : "built in"; return f; };

// ---- sources ----
/** Audius: an open music network with a public API for players. One stream per track. */
const audiusTrack = (x, i, found, stream) => ({
  group: "stream", type: "MusicRecording", headline: String(x.title ?? "").trim(), url: where("audius page", { NAME: x.permalink }), at: Date.now() - i * 1000,
  summary: `${x.user?.name ?? "Unknown artist"} · ${clock(x.duration)} · Audius stream${found}`,
  image: x.artwork?.["480x480"] ?? null, alt: "", licence: x.license ?? "",
  music: { source: "Audius", tracks: [{ title: x.title, artist: x.user?.name ?? "", seconds: x.duration, url: stream, quality: "MP3 stream" }] },
});
async function audius(query, found) {
  return (await asked("Audius", query, 14)).filter((r) => r.x.is_streamable !== false && !r.x.is_stream_gated && r.x.permalink && r.x.title).map((r, i) => audiusTrack(r.x, i, found, r.base.url));
}
/** Internet Archive: items whose record states a Creative Commons or public-domain licence. An item is an album;
 *  its files are listed when it is opened, and the best format this browser plays is chosen there. */
async function archive(query, found) {
  return (await asked("Internet Archive", query || "music", 10)).filter((r) => r.id && r.base.title).map((r, i) => {
    const d = r.x, lossless = [].concat(d.format ?? []).some((f) => /flac/i.test(f));
    return { group: "stream", type: "MusicAlbum", headline: r.base.title, url: where("archive page", { ID: r.id }), at: Date.now() - 500 - i * 1000,
      summary: `${r.base.artist || "Various"} · album · ${lossless ? "FLAC, lossless" : "MP3"} · Internet Archive${found}`,
      image: r.base.art, alt: "", licence: d.licenseurl ?? "",
      music: { source: "Internet Archive", album: r.id, list: r.base.list, tracks: null } };
  });
}
/** The whole catalogue by name (Apple's public search). It gives names, lengths and covers, not the music: the track
 *  itself is then found at YouTube and played in YouTube's own player. */
async function catalogue(query, found) {
  if (!query) return [];
  return (await asked("Catalogue", query, 14)).map((r) => r.x).filter((x) => x.trackName && x.trackViewUrl).map((x, i) => ({
    group: "stream", type: "MusicRecording", headline: String(x.trackName).trim(), url: x.trackViewUrl.split("&uo=")[0], at: Date.now() - i * 1000,
    summary: `${x.artistName} · ${clock((x.trackTimeMillis ?? 0) / 1000)} · ${x.collectionName ?? "single"} · plays in YouTube's player${found}`,
    image: (x.artworkUrl100 ?? "").replace(/\/\d+x\d+bb\./, "/600x600bb.") || null, alt: "", licence: "",
    music: { source: "Catalogue", lookup: `${x.artistName} ${x.trackName}`, seconds: (x.trackTimeMillis ?? 0) / 1000, tracks: null } }));
}
/** Finds the YouTube id for a named track through public search front ends; the first that answers wins. Remembered. */
const piped = (j) => (j.items ?? []).map((v) => ({ id: /v=([\w-]{11})/.exec(v.url ?? "")?.[1], seconds: v.duration }));
const FINDERS = [["video id a", piped], ["video id b", (j) => (j ?? []).map((v) => ({ id: v.videoId, seconds: v.lengthSeconds }))], ["video id c", piped]];
const IDS_KEY = "hologram.music.ids";
export async function videoFor(music) {
  const known = (() => { try { return JSON.parse(localStorage.getItem(IDS_KEY) ?? "{}"); } catch { return {}; } })();
  if (known[music.lookup]) return { id: known[music.lookup], by: "remembered", ms: 0 };
  await table.ready;
  const t0 = performance.now();
  const ask = async ([name, list]) => { const got = list(await get(where(name, { QUERY: music.lookup }), 4500)).filter((v) => /^[\w-]{11}$/.test(v.id ?? "")); const fit = got.find((v) => music.seconds && Math.abs(v.seconds - music.seconds) <= 10) ?? got[0]; if (!fit) throw new Error("nothing found"); return { id: fit.id, by: table.asks.get(name).host }; };
  const hit = await Promise.any(FINDERS.map(ask));
  known[music.lookup] = hit.id; try { localStorage.setItem(IDS_KEY, JSON.stringify(known)); } catch {}
  return { ...hit, ms: Math.round(performance.now() - t0) };
}
/** Formats in order of quality; the first one this browser plays wins. */
const LADDER = [["24bit Flac", "audio/flac", "FLAC 24-bit"], ["Flac", "audio/flac", "FLAC"], ["Apple Lossless Audio", "audio/mp4", "ALAC"], ["WAVE", "audio/wav", "WAV"], ["VBR MP3", "audio/mpeg", "MP3"], ["MP3", "audio/mpeg", "MP3"], ["320Kbps MP3", "audio/mpeg", "MP3 320"], ["Ogg Vorbis", "audio/ogg", "Ogg Vorbis"], ["128Kbps MP3", "audio/mpeg", "MP3 128"], ["64Kbps MP3", "audio/mpeg", "MP3 64"]];
export async function albumTracks(music) {
  if (music.tracks) return music.tracks;
  const j = await get(music.list ?? streamOf("Internet Archive", music.album), 8000), files = j.files ?? [];
  const step = LADDER.find(([format, type]) => can(type) && files.some((f) => f.format === format));
  if (!step) throw new Error("no format this browser plays");
  const base = (n) => n.replace(/\.[a-z0-9]+$/i, "");
  music.tracks = files.filter((f) => f.format === step[0]).slice(0, 60).map((f) => {
    const secs = seconds(f.length), kbps = secs ? Math.round((Number(f.size) * 8) / secs / 1000) : 0;
    return { title: f.title || base(f.name.split("/").pop()).replace(/[_-]+/g, " "), artist: f.creator || f.artist || [].concat(j.metadata?.creator ?? "")[0] || "", seconds: secs, size: Number(f.size) || 0,
      url: where("archive file", { ID: music.album, NAME: f.name }), quality: `${step[2]}${kbps ? ` · ${kbps} kbps` : ""}` };
  });
  return music.tracks;
}
/** One search over every source at once. A source that fails or is slow is left out and named in the report. */
export async function search(query) {
  const t0 = performance.now(), found = query ? ` · found for “${query}”` : "", report = {};
  const run = async (name, job) => { const t = performance.now(); try { const items = await job; report[name] = { items: items.length, ms: Math.round(performance.now() - t) }; return items; } catch (e) { report[name] = { failed: String(e.message).slice(0, 60), ms: Math.round(performance.now() - t) }; return []; } };
  const [c, a, b] = await Promise.all([run("Catalogue", catalogue(query, found)), run("Audius", audius(query, found)), run("Internet Archive", archive(query, found))]);
  const items = [], seen = new Set();                 // interleaved, so every source shows near the top
  for (let i = 0; i < Math.max(a.length, b.length, c.length); i++) for (const it of [c[i], a[i], b[i]]) if (it && !seen.has(it.url)) { seen.add(it.url); items.push(it); }
  items.forEach((it, i) => { it.at = Date.now() - i * 1000; });
  return { items, report, ms: Math.round(performance.now() - t0) };
}

// ---- the player ----
const HELD_KEY = "hologram.music.held", KEEP_LIMIT = 96 * 1048576;
const held = () => { try { return JSON.parse(localStorage.getItem(HELD_KEY) ?? "{}"); } catch { return {}; } };
const store = () => caches.open("hologram.kappa").catch(() => null);
const state = { queue: [], at: -1, el: new Audio(), next: null, nextFor: -1, bar: null, panel: null, log: [], art: null };
state.el.preload = "auto";
// ---- the Holo Audio Engine (holo-audio.js, the file from Holo Play, unchanged): one output chain for every track this
// page may read. A track from a host that does not let a page read its sound cannot pass through it (the browser would
// silence it), so that track plays on a plain element instead, and says so.
const SOUND_KEY = "hologram.music.sound";
const sound = { ctx: null, bus: null, engine: null, preset: localStorage.getItem(SOUND_KEY) ?? "Hi-Fi", deaf: new Set() };
function engine() {
  if (sound.engine || !window.HoloAudio) return sound.engine;
  try { sound.ctx = new AudioContext({ latencyHint: "playback" }); sound.bus = sound.ctx.createGain(); const e = window.HoloAudio.createForSource(sound.ctx, sound.bus); if (e.ok) { sound.engine = e; if (!e.presets.includes(sound.preset)) sound.preset = "Hi-Fi"; e.setPreset(sound.preset); } } catch {}
  return sound.engine;
}
/** A live stream the page may read: one connection, read here, cut into segments that are each labelled as they pass, and
 *  handed to the element through a media source. So the sound goes through the engine and the stream is a growing list of
 *  labels rather than an unnamed flow. Only the labels are kept, not the bytes. */
const SEGMENT = 65536, MSE = { "audio/mpeg": "audio/mpeg", "audio/mp3": "audio/mpeg", "audio/aac": "audio/aac", "audio/aacp": "audio/aac" };
async function pump(track, a, stop) {
  const answer = await fetch(track.url, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer", signal: stop.signal });
  if (!answer.ok || !answer.body) throw new Error(`status ${answer.status}`);
  const type = MSE[(answer.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase()];
  if (!type || !window.MediaSource?.isTypeSupported(type)) { stop.abort(); throw new Error("type not playable as a stream here"); }
  const source = new MediaSource(); a.src = URL.createObjectURL(source);
  await new Promise((yes) => source.addEventListener("sourceopen", yes, { once: true }));
  const buffer = source.addSourceBuffer(type); buffer.mode = "sequence";
  const settle = () => (buffer.updating ? new Promise((yes) => buffer.addEventListener("updateend", yes, { once: true })) : null);
  track.segments = { count: 0, bytes: 0, last: null, type }; let held = new Uint8Array(0);
  (async () => {
    const reader = answer.body.getReader();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done || stop.signal.aborted) break;
        await settle(); buffer.appendBuffer(value); await settle();
        const joined = new Uint8Array(held.length + value.length); joined.set(held); joined.set(value, held.length); held = joined;
        while (held.length >= SEGMENT) { track.segments.last = kappa(held.subarray(0, SEGMENT)); track.segments.count++; track.segments.bytes += SEGMENT; held = held.slice(SEGMENT); }
        if (a.currentTime > 90 && buffer.buffered.length && !buffer.updating) { buffer.remove(0, a.currentTime - 60); await settle(); }
      }
    } catch {} finally { stop.abort(); }
  })();
}
function element(track, src) {
  const a = new Audio(); a.preload = "auto";
  const local = src.startsWith("blob:"); let host = ""; try { host = new URL(src).host; } catch {}
  const form = formOf(track, host);
  if (form === 1 && engine()) {
    const stop = new AbortController(); a.stop = stop; a.host = host; a.routed = true;
    try { sound.ctx.createMediaElementSource(a).connect(sound.bus); } catch {}
    pump(track, a, stop).catch(() => { stop.abort(); sound.deaf.add(host); if (state.el === a) start(state.at); });
    return a;
  }
  if (engine() && (local || form === 0)) { if (!local) a.crossOrigin = "anonymous"; try { sound.ctx.createMediaElementSource(a).connect(sound.bus); a.routed = true; } catch {} }
  a.host = host; a.local = local; a.src = src;
  return a;
}
/** The address to play: held bytes when this track was kept before and still match their label, else the source's stream. */
async function sourceOf(track) {
  const label = held()[track.url], st = label && await store(), kept = st && await st.match(`/kappa/${label}`);
  if (kept) { const bytes = new Uint8Array(await kept.clone().arrayBuffer()); if (kappa(bytes) === label) return { src: URL.createObjectURL(await kept.blob()), from: "held", label }; await st.delete(`/kappa/${label}`); }
  return { src: track.url, from: "source", label: null };
}
/** Reads the whole file once, labels it from the bytes that came and keeps it under that label. */
async function keep(track) {
  if (track.form !== 0 || held()[track.url] || track.keeping || (track.size && track.size > KEEP_LIMIT)) return;
  track.keeping = true;
  try {
    const t0 = performance.now(), a = await fetch(track.url, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer" });
    if (!a.ok) throw new Error(`status ${a.status}`);
    if (Number(a.headers.get("content-length") ?? 0) > KEEP_LIMIT) { a.body?.cancel(); throw new Error("over the limit"); }
    const bytes = new Uint8Array(await a.arrayBuffer()), label = kappa(bytes), st = await store();
    if (!st) throw new Error("no store");
    await st.put(`/kappa/${label}`, new Response(bytes, { headers: { "content-type": a.headers.get("content-type") ?? "audio/mpeg" } }));
    const names = held(); names[track.url] = label; localStorage.setItem(HELD_KEY, JSON.stringify(names));
    track.label = label; track.kept = { bytes: bytes.length, ms: Math.round(performance.now() - t0) };
    paint();
  } catch (e) { track.kept = { failed: String(e.message).slice(0, 40) }; } finally { track.keeping = false; }
}
// ---- one queue, two ways to sound: this page's own audio element, or YouTube's player in a frame ----
const YT = () => `https://${table.asks.get("player frame")?.host}`;
const yt = { on: false, time: 0, duration: 0, paused: true, frame: null };
const tell = (func, args = []) => yt.frame?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), YT());
const now = () => (yt.on ? { time: yt.time, duration: yt.duration, paused: yt.paused } : { time: state.el.currentTime, duration: state.el.duration || 0, paused: state.el.paused });
addEventListener("message", (e) => {
  if (e.origin !== YT() || e.source !== yt.frame?.contentWindow) return;
  let d; try { d = JSON.parse(e.data); } catch { return; }
  const t = state.queue[state.at];
  if (d.event === "onError") { if (t) t.error = `YouTube refused to play it here (${d.info})`; fail(); return; }
  if (d.event !== "infoDelivery" && d.event !== "initialDelivery" || !d.info) return;
  if (typeof d.info.currentTime === "number") { yt.time = d.info.currentTime; if (t && t.startMs == null && yt.time > 0 && t.pressed) { t.startMs = Math.round(performance.now() - t.pressed); state.log.push({ title: t.title, from: "YouTube", startMs: t.startMs }); } }
  if (typeof d.info.duration === "number" && d.info.duration) yt.duration = d.info.duration;
  if (typeof d.info.playerState === "number") { yt.paused = d.info.playerState !== 1 && d.info.playerState !== 3; if (d.info.playerState === 0) onEnd(); }
  paint();
});
function fail() { paint(); mark(); if (!state.queue[state.at]?.live && state.at < state.queue.length - 1) start(state.at + 1); }
function paint() {
  const b = state.bar, t = state.queue[state.at], n = now();
  if (!b) return;
  b.classList.toggle("idle", !t);
  b.querySelector(".p-title").textContent = t ? t.title || "Untitled" : "Music";
  b.querySelector(".p-by").textContent = t ? [t.artist, t.error ?? (t.lookup ? null : t.quality), t.lookup ? null : t.from === "held" ? "held copy" : null].filter(Boolean).join(" · ") : "Search any song, artist, album or genre";
  b.querySelector(".p-play").setAttribute("aria-label", n.paused ? "Play" : "Pause");
  b.querySelector(".p-play").dataset.on = n.paused ? "0" : "1";
  const d = n.duration || t?.seconds || 0, seek = b.querySelector(".p-seek");
  seek.max = String(Math.max(1, Math.round(d))); if (!seek.matches(":active")) seek.value = String(Math.round(n.time));
  b.querySelector(".p-time").textContent = t ? `${clock(n.time)} / ${clock(d)}` : "";
  const art = t?.art ?? state.art;
  b.querySelector(".p-art").style.backgroundImage = art ? `url("${art}")` : "";
  b.querySelector(".p-play").disabled = !t;
  if (ui.detail && ui.detail !== t) detail(true);
  follow(n.time);
  const busy = !!t && t.startMs == null && !t.error;
  b.classList.toggle("busy", busy);
  const card = state.panel?.querySelector(".m-now");
  if (card) {
    card.hidden = !t;
    if (t) {
      card.querySelector(".n-art").style.backgroundImage = art ? `url("${art}")` : "";
      card.querySelector(".n-title").textContent = t.title || "Untitled";
      card.querySelector(".n-by").textContent = t.error ?? [t.artist, t.album].filter(Boolean).join(" · ");
      card.querySelector(".n-meta").textContent = [t.genre, t.year, t.number, t.lookup ? null : t.quality, t.live ? "live" : null].filter(Boolean).join(" · ");
      card.querySelector(".n-line i").style.width = `${d ? Math.min(100, (n.time / d) * 100) : 0}%`;
      card.classList.toggle("busy", busy);
      const nf = card.querySelector(".n-fav"), k = t.lookup || t.url;
      if (nf) { nf.hidden = !k; if (k && nf.fav.key !== k) { nf.fav = favSong(t); press(nf, isFav("song", k)); } }
    }
  }
  b.querySelector(".p-prev").disabled = state.at <= 0; b.querySelector(".p-next").disabled = state.at >= state.queue.length - 1;
  docked.tell();
}
/** Marks the playing row in whatever list is on show. */
function mark() { const t = state.queue[state.at]; for (const row of state.panel?.querySelectorAll(".m-row") ?? []) { row.classList.toggle("on", !!t && row.track === t); row.classList.toggle("bad", !!row.track?.error); } }
async function start(index) {
  const t = state.queue[index];
  if (!t) return;
  const pressed = performance.now(), turn = (state.turn = (state.turn ?? 0) + 1);
  state.at = index; t.pressed = pressed; t.startMs = null; t.error = null;
  state.el.pause(); state.el.stop?.abort();
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.title || "Untitled", artist: t.artist || "", artwork: t.art ?? state.art ? [{ src: t.art ?? state.art }] : [] });
    navigator.mediaSession.setActionHandler("previoustrack", () => start(state.at - 1)); navigator.mediaSession.setActionHandler("nexttrack", () => start(state.at + 1));
  }
  const holder = state.holder;
  if (t.lookup) { formOf(t, "");                                         // a named song: found at YouTube, played by YouTube's player
    yt.on = true; yt.frame = null; holder.replaceChildren(); yt.time = 0; yt.duration = t.seconds || 0; yt.paused = true;
    paint(); mark();
    try {
      const hit = await videoFor(t);
      if (turn !== state.turn) return;
      t.video = hit;
      const f = document.createElement("iframe");
      f.allow = "autoplay; encrypted-media; picture-in-picture"; f.referrerPolicy = "strict-origin-when-cross-origin"; f.title = `YouTube player: ${t.title}`;
      f.src = where("player frame", { ID: hit.id, ORIGIN: location.origin });
      f.onload = () => { f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), YT()); yt.frame = f; tell("addEventListener", ["onError"]); tell("addEventListener", ["onStateChange"]); };
      yt.frame = f; holder.replaceChildren(f);
    } catch { if (turn === state.turn) { t.error = "not found at YouTube"; fail(); } }
    return;
  }
  yt.on = false; yt.frame = null; if (holder) holder.replaceChildren();
  let ready = state.nextFor === index ? state.next : null;      // the track made ready while the last one played
  if (!ready) { const s = await sourceOf(t); if (turn !== state.turn) return; t.from = s.from; t.label = s.label ?? t.label; ready = element(t, s.src); }
  wire(state.el, false); state.el = ready; wire(ready, true); state.next = null; state.nextFor = -1;
  paint(); mark();
  ready.addEventListener("timeupdate", () => { if (t.startMs == null && ready.currentTime > 0) { t.startMs = Math.round(performance.now() - pressed); state.log.push({ title: t.title, from: t.from, quality: t.quality, startMs: t.startMs }); } });
  t.routed = !!ready.routed; sound.engine?.resume();
  ready.addEventListener("error", () => { if (state.el !== ready) return; if (ready.routed && !ready.local && !sound.deaf.has(ready.host)) { sound.deaf.add(ready.host); start(index); return; } if (t.alt && t.url !== t.alt) { t.url = t.alt; t.quality = "MP3 128 kbps"; start(index); return; } t.error = "the source did not send it"; fail(); });
  try { await ready.play(); } catch (e) { if (e.name !== "AbortError") t.error = String(e.message).slice(0, 60); }
  if (t.from !== "held") setTimeout(() => keep(t), 4000);        // after the stream has had the line to itself
}
/** Makes the following track ready before this one ends, so the change has no wait. */
async function prepare() {
  const i = state.at + 1, t = state.queue[i];
  if (!t || t.lookup || state.nextFor === i) return;
  state.nextFor = i;
  const s = await sourceOf(t); t.from = s.from; t.label = s.label ?? t.label;
  state.next = element(t, s.src);
}
const onTime = () => { paint(); const e = state.el; if (e.duration && e.duration - e.currentTime < 20) prepare(); };
const onEnd = () => { if (state.at < state.queue.length - 1) start(state.at + 1); else paint(); };
function wire(el, on) { for (const [name, fn] of [["timeupdate", onTime], ["ended", onEnd], ["play", paint], ["pause", paint], ["durationchange", paint]]) el[on ? "addEventListener" : "removeEventListener"](name, fn); }
const toggle = () => { if (yt.on) tell(yt.paused ? "playVideo" : "pauseVideo"); else if (state.el.paused) state.el.play(); else state.el.pause(); };

// ---- the widget: one box that finds songs, artists, albums and genres, and plays what is pressed ----
const GENRES = [["Pop", 14], ["Hip-Hop/Rap", 18], ["Rock", 21], ["Dance", 17], ["Electronic", 7], ["R&B/Soul", 15], ["Alternative", 20], ["Country", 6], ["Latin", 12], ["Jazz", 11], ["Classical", 5], ["K-Pop", 51], ["Reggae", 24], ["Metal", 1153], ["Blues", 2], ["Soundtrack", 16]];
const big = (u, n) => (u ?? "").replace(/\/\d+x\d+bb\./, `/${n}x${n}bb.`) || null;
const song = (x) => ({ title: x.trackName, artist: x.artistName, album: x.collectionName, seconds: (x.trackTimeMillis ?? 0) / 1000, lookup: `${x.artistName} ${x.trackName}`, art: big(x.artworkUrl100, 300), quality: "YouTube", genre: x.primaryGenreName ?? "", year: String(x.releaseDate ?? "").slice(0, 4), number: x.trackNumber && x.trackCount ? `${x.trackNumber} of ${x.trackCount}` : "" });
/** Apple's public chart feeds: top songs and albums, for a country and optionally one genre. */
const LAND = (/-([A-Za-z]{2})$/.exec(navigator.language ?? "")?.[1] ?? "us").toLowerCase();
const chart = async (kind, limit, genre) => { const read = (land) => req(genre ? "chart of genre" : "chart", { LAND: land, KIND: kind, LIMIT: limit, GENRE: genre ?? "" }).then((j) => [].concat(j.feed?.entry ?? [])); const list = await read(LAND).catch(() => []); return list.length ? list : LAND === "us" ? [] : read("us"); };
const charted = (e, i) => ({ title: e["im:name"]?.label, artist: e["im:artist"]?.label, album: e["im:collection"]?.["im:name"]?.label, seconds: 0, lookup: `${e["im:artist"]?.label} ${e["im:name"]?.label}`, art: big(e["im:image"]?.at(-1)?.label, 300), quality: "YouTube", genre: e.category?.attributes?.label ?? "", year: String(e["im:releaseDate"]?.label ?? "").slice(0, 4), rank: i + 1 });
/** Facts about an artist from open sources: TheAudioDB (picture, genre, year, place), MusicBrainz (tags), Wikipedia (a short text). */
async function artistFacts(name) {
  const [db, mb, wiki] = await Promise.allSettled([
    req("artist facts", { QUERY: name }, 4000).then((j) => j.artists?.[0]),
    req("artist tags", { QUERY: name }, 4000).then((j) => j.artists?.[0]),
    req("artist text", { QUERY: name.replace(/ /g, "_") }, 4000),
  ]).then((r) => r.map((x) => (x.status === "fulfilled" ? x.value : null)));
  const text = wiki && wiki.type === "standard" && /music|band|singer|rapper|duo|composer|songwriter|DJ|group|artist|pianist|guitarist|producer|orchestra/i.test(wiki.extract ?? "") ? wiki.extract : "";
  return { picture: db?.strArtistThumb || wiki?.thumbnail?.source || null, facts: [db?.strGenre || mb?.tags?.sort((a, b) => b.count - a.count)[0]?.name, db?.intFormedYear ? `since ${db.intFormedYear}` : mb?.["life-span"]?.begin ? `since ${mb["life-span"].begin.slice(0, 4)}` : null, db?.strCountry || mb?.area?.name].filter(Boolean), tags: (mb?.tags ?? []).sort((a, b) => b.count - a.count).slice(0, 5).map((t) => t.name), text, from: text ? "Wikipedia" : "" };
}
const open = (x) => ({ title: x.title, artist: x.user?.name ?? "", seconds: x.duration, url: streamOf("Audius", x.id), quality: "MP3 stream", art: x.artwork?.["480x480"] ?? x.artwork?.["150x150"] ?? null, from0: "Audius", genre: x.genre ?? "", mood: x.mood ?? "", year: String(x.release_date ?? "").slice(0, 4), plays: x.play_count ?? 0, tempo: [x.bpm ? `${Math.round(x.bpm)} bpm` : "", x.musical_key ?? ""].filter(Boolean).join(" · "), licence: x.license ?? "" });
const text = (html) => readDoc(String(html ?? ""), "text/html").body.textContent.replace(/\s+/g, " ").trim();
/** Wikimedia Commons: openly licensed recordings, played from the MP3 copy Commons makes. */
const commonsAudio = async (q) => Object.values((await req("open recordings", { QUERY: q })).query?.pages ?? {}).map((p) => { const v = p.videoinfo?.[0], mp3 = v?.derivatives?.find((d) => String(d.type).startsWith("audio/mpeg")); return mp3 && { title: p.title.replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " "), artist: text(v.extmetadata?.Artist?.value).slice(0, 60), seconds: 0, url: mp3.src, quality: "MP3", art: null, from0: "Wikimedia Commons", licence: text(v.extmetadata?.LicenseShortName?.value) }; }).filter(Boolean);
const playable = (x) => x.is_streamable !== false && !x.is_stream_gated && x.title;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const ui = { seq: 0, back: [], last: null };
// ---- favourites: songs, artists and albums a person marked. Kept on this device only, never sent anywhere. ----
const FAV_KEY = "hologram.music.favourites", KEPT = ["title", "artist", "album", "seconds", "lookup", "url", "alt", "art", "quality", "genre", "mood", "year", "number", "from0", "live", "licence", "size", "tempo"];
const HEART = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>`;
const favs = () => { let f = {}; try { f = JSON.parse(localStorage.getItem(FAV_KEY) ?? "{}") ?? {}; } catch {} return { song: f.song ?? [], artist: f.artist ?? [], album: f.album ?? [] }; };
const isFav = (kind, key) => favs()[kind].some((x) => x.key === key);
const favSong = (t) => ({ kind: "song", key: t.lookup || t.url, data: Object.fromEntries(KEPT.filter((k) => t[k] != null && t[k] !== "").map((k) => [k, t[k]])) });
const press = (h, on) => { h.setAttribute("aria-pressed", String(on)); h.setAttribute("aria-label", on ? "Remove from favourites" : "Add to favourites"); h.title = on ? "Remove from favourites" : "Add to favourites"; };
function setFav(f, on) {
  const all = favs(); all[f.kind] = all[f.kind].filter((x) => x.key !== f.key); if (on) all[f.kind].unshift({ ...f.data, key: f.key });
  try { localStorage.setItem(FAV_KEY, JSON.stringify(all)); } catch {}
  for (const h of state.panel?.querySelectorAll(".m-fav, .n-fav") ?? []) if (h.fav?.kind === f.kind && h.fav.key === f.key) press(h, on);
  ui.favs?.();
}
function heart(f, cls = "m-fav") { const h = el("button", cls); h.type = "button"; h.fav = f; setMarkup(h, HEART); press(h, isFav(f.kind, f.key)); h.onclick = (e) => { e.stopPropagation(); setFav(h.fav, h.getAttribute("aria-pressed") !== "true"); }; return h; }
const catSongs = (id, limit) => async () => (await req("songs of", { ID: id, LIMIT: limit })).results.filter((r) => r.wrapperType === "track").map(song);
const favArtist = (x, again) => row({ title: x.name, sub: x.genre || "Artist", round: true, tag: "Artist" }, () => openList(x.name, catSongs(x.id, 30), again, () => artistFacts(x.name)), null, { kind: "artist", key: x.key, data: x });
const favAlbum = (x, again) => row({ art: x.art, title: x.title, sub: [x.artist, x.year].filter(Boolean).join(" · "), tag: "Album" }, () => openList(x.title, x.archive ? () => albumTracks({ album: x.archive, list: x.list, tracks: null }).then((ts) => ts.map((t) => ({ ...t, art: x.art, album: x.title, from0: "Internet Archive", licence: x.licence }))) : catSongs(x.id, 60), again), null, { kind: "album", key: x.key, data: x });
/** A section whose heading is a button that shows or hides it. It starts hidden; the choice is kept for this visit. */
function folded(name, id, content) {
  const s = el("section", "m-sec"), head = el("h3"), fold = el("button", "m-fold", name), key = `hologram.music.${id}`, openNow = sessionStorage.getItem(key) === "1";
  fold.type = "button"; content.id = `m-${id}`; fold.setAttribute("aria-controls", content.id); fold.setAttribute("aria-expanded", String(openNow)); content.hidden = !openNow;
  fold.onclick = () => { const on = content.hidden; content.hidden = !on; fold.setAttribute("aria-expanded", String(on)); try { sessionStorage.setItem(key, on ? "1" : "0"); } catch {} };
  head.append(fold); s.append(head, content); return { s, fold };
}
function row({ art, title, sub, tag, round }, onPress, track, fav) {
  const r = el("button", "m-row"); r.type = "button"; r.track = track ?? null;
  const a = el("span", `m-art${round ? " round" : ""}`); if (art) a.style.backgroundImage = `url("${art}")`;
  const w = el("span", "m-what"); w.append(el("span", "m-title", title || "Untitled"), el("span", "m-sub", sub ?? ""));
  r.append(a, w); if (tag) r.append(el("span", "m-tag", tag));
  r.onclick = onPress;
  if (track?.lookup) r.onpointerenter = () => { videoFor(track).catch(() => {}); };
  const f = fav ?? (track && (track.lookup || track.url) ? favSong(track) : null);
  if (!f?.key) return r;
  const item = el("div", "m-item"); item.append(r, heart(f)); return item;
}
const songRows = (tracks) => tracks.map((t, i) => row({ art: t.art, title: t.title, sub: [t.artist, t.album].filter(Boolean).join(" · "), tag: t.seconds ? clock(t.seconds) : t.live ? "Live" : t.rank ? `#${t.rank}` : "" }, () => player.play(tracks, i), t));
function section(body, name) { const s = el("section", "m-sec"); s.append(el("h3", null, name)); const list = el("div", "m-list"); list.append(el("div", "m-wait", "Looking…")); s.append(list); body.append(s); return { fill(rows) { if (rows.length) list.replaceChildren(...rows); else s.remove(); mark(); }, drop() { s.remove(); } }; }
function show(build, title = null) {
  const body = state.panel.querySelector(".m-body"); body.replaceChildren(); body.scrollTop = 0;
  if (title) { const h = el("div", "m-head"); const b = el("button", "m-back", "Back"); b.type = "button"; b.onclick = () => { const prev = ui.back.pop(); if (prev) prev(); }; h.append(b, el("span", "m-name", title)); body.append(h); }
  build(body);
}
/** Opens a list (an album, an artist's songs, a genre) and remembers how to come back. */
async function openList(title, job, again, facts = null) {
  ui.back.push(again);
  show((body) => {
    if (facts) { const m = el("div", "m-meta"); body.append(m); facts().then((f) => { if (!f.picture && !f.facts.length && !f.text) return m.remove(); const pic = el("span", "m-pic"); if (f.picture) pic.style.backgroundImage = `url("${f.picture}")`; const w = el("div", "m-facts"); w.append(el("div", "m-line", f.facts.join(" · "))); if (f.tags.length) { const tags = el("div", "m-tags"); for (const t of f.tags) tags.append(el("span", null, t)); w.append(tags); } m.append(pic, w); if (f.text) { const p = el("p", "m-text", f.text); m.append(p, el("span", "m-from", `From ${f.from}`)); } }).catch(() => m.remove()); }
    const s = section(body, "Songs"); job().then((tracks) => { for (const x of tracks.slice(0, 2)) if (x.lookup) videoFor(x).catch(() => {}); if (tracks.length) { const all = el("button", "m-all", "Play all"); all.type = "button"; all.onclick = () => player.play(tracks, 0); body.querySelector(".m-head").append(all); } s.fill(songRows(tracks)); }).catch(() => s.fill([el("div", "m-wait", "This could not be read just now.")]));
  }, title);
}
function browse() {
  ui.back = [];
  const albumOf = (e) => row({ art: big(e["im:image"]?.at(-1)?.label, 300), title: e["im:name"]?.label, sub: `${e["im:artist"]?.label} · ${e.category?.attributes?.label ?? ""}`, tag: "Album" }, () => openList(e["im:name"]?.label, catSongs(e.id?.attributes?.["im:id"], 60), browse), null, { kind: "album", key: `c:${e.id?.attributes?.["im:id"]}`, data: { title: e["im:name"]?.label, artist: e["im:artist"]?.label, art: big(e["im:image"]?.at(-1)?.label, 300), id: e.id?.attributes?.["im:id"], year: String(e["im:releaseDate"]?.label ?? "").slice(0, 4) } });
  show((body) => {
    const chips = el("div", "m-chips"), box = el("div", "m-favs"), fav = folded("Favourites", "favourites", box);
    const draw = () => {
      const f = favs(), n = f.song.length + f.artist.length + f.album.length, parts = [];
      fav.fold.textContent = n ? `Favourites · ${n}` : "Favourites";
      if (!n) parts.push(el("div", "m-wait", "Press the heart beside any song, artist or album to keep it here."));
      if (f.song.length) parts.push(el("div", "m-kind", "Songs"), ...songRows(f.song));
      if (f.artist.length) parts.push(el("div", "m-kind", "Artists"), ...f.artist.map((x) => favArtist(x, browse)));
      if (f.album.length) parts.push(el("div", "m-kind", "Albums"), ...f.album.map((x) => favAlbum(x, browse)));
      box.replaceChildren(...parts); mark();
    };
    ui.favs = () => { if (box.isConnected) draw(); }; draw();
    body.append(fav.s, folded("Genres", "genres", chips).s);
    for (const [name, id] of GENRES) { const c = el("button", "m-chip", name); c.type = "button"; c.onclick = () => openList(`Top ${name}`, async () => (await chart("topsongs", 40, id)).map(charted), browse); chips.append(c); }
    const top = section(body, "Top songs"), albums = section(body, "Top albums"), heard = section(body, "Most listened this week"), free = section(body, "Trending open music"), radio = section(body, "Live radio");
    chart("topsongs", 25).then((list) => { const t = list.map(charted); top.fill(songRows(t)); for (const x of t.slice(0, 3)) videoFor(x).catch(() => {}); }).catch(() => top.drop());
    chart("topalbums", 8).then((list) => albums.fill(list.map(albumOf))).catch(() => albums.drop());
    req("most heard").then((j) => heard.fill(songRows(j.payload.recordings.map((r, i) => ({ title: r.track_name, artist: r.artist_name, album: r.release_name ?? "", seconds: 0, lookup: `${r.artist_name} ${r.track_name}`, art: r.caa_release_mbid ? where("cover", { ID: r.caa_release_mbid }) : null, quality: "YouTube", rank: i + 1 }))))).catch(() => heard.drop());
    asked("Audius", "", 12).then((l) => free.fill(songRows(l.filter((r) => playable(r.x)).map((r) => ({ ...open(r.x), ...r.base }))))).catch(() => free.drop());
    Promise.allSettled([Promise.resolve([]), req("radio")]).then(([a, b]) => radio.fill(songRows([...(b.value ?? []).filter((x) => !x.hls && x.url_resolved?.startsWith("https://")).slice(0, 5).map((x) => ({ title: x.name.trim(), artist: [x.country, `${x.codec} ${x.bitrate || ""}`.trim()].filter(Boolean).join(" · "), seconds: 0, from0: "Radio Browser", genre: String(x.tags ?? "").split(",").slice(0, 3).join(", "), url: x.url_resolved, quality: `${x.codec} ${x.bitrate ? `${x.bitrate} kbps` : ""}`.trim(), art: x.favicon?.startsWith("https://") ? x.favicon : null, live: true })), ...(a.value ?? [])])));
  });
}
function find(query) {
  const q = query.trim(), seq = ++ui.seq, t0 = performance.now(), report = (ui.last = { query: q, parts: {} });
  if (!q) return browse();
  ui.back = [];
  const again = () => find(q), term = encodeURIComponent(q), mine = (fn) => (v) => { if (seq === ui.seq) fn(v); };
  const timed = (name, job) => job.then((v) => { report.parts[name] = { items: v.length, ms: Math.round(performance.now() - t0) }; return v; }, (e) => { report.parts[name] = { failed: String(e.message).slice(0, 40), ms: Math.round(performance.now() - t0) }; return []; });
  show((body) => {
    const songs = section(body, "Songs"), artists = section(body, "Artists"), albums = section(body, "Albums"), opens = section(body, "Open music, full quality");
    timed("songs", asked("Catalogue", q).then((l) => l.filter((r) => r.base.title).map((r) => ({ ...song(r.x), ...r.base, art: big(r.base.art, 300), from0: undefined })))).then(mine((t) => { songs.fill(songRows(t)); for (const x of t.slice(0, 3)) videoFor(x).catch(() => {}); }));
    timed("artists", req("artists", { QUERY: q }).then((j) => j.results.filter((x) => x.artistName))).then(mine((list) => artists.fill(list.map((x) => row({ title: x.artistName, sub: x.primaryGenreName ?? "Artist", round: true, tag: "Artist" }, () => openList(x.artistName, async () => (await req("songs of", { ID: x.artistId, LIMIT: 30 })).results.filter((r) => r.wrapperType === "track").map(song), again, () => artistFacts(x.artistName)), null, { kind: "artist", key: `a:${x.artistId}`, data: { name: x.artistName, id: x.artistId, genre: x.primaryGenreName ?? "" } })))));
    timed("albums", req("albums", { QUERY: q }).then((j) => j.results.filter((x) => x.collectionName))).then(mine((list) => albums.fill(list.map((x) => row({ art: big(x.artworkUrl100, 300), title: x.collectionName, sub: `${x.artistName} · ${String(x.releaseDate ?? "").slice(0, 4)}`, tag: `${x.trackCount ?? ""} tracks` }, () => openList(x.collectionName, async () => (await req("songs of", { ID: x.collectionId, LIMIT: 60 })).results.filter((r) => r.wrapperType === "track").map(song), again), null, { kind: "album", key: `c:${x.collectionId}`, data: { title: x.collectionName, artist: x.artistName, art: big(x.artworkUrl100, 300), id: x.collectionId, year: String(x.releaseDate ?? "").slice(0, 4) } })))));
    const free = Promise.all([
      timed("audius", asked("Audius", q, 6).then((l) => l.filter((r) => playable(r.x)).map((r) => ({ ...open(r.x), ...r.base })))),
      timed("archive", asked("Internet Archive", q, 4).then((l) => l.filter((r) => r.id && r.base.title).map((r) => ({ headline: r.base.title, image: r.base.art, licence: r.x.licenseurl ?? "", summary: `${r.base.artist || "Various"} · album · ${[].concat(r.x.format ?? []).some((f) => /flac/i.test(f)) ? "FLAC, lossless" : "MP3"}`, music: { source: r.base.from0, album: r.id, list: r.base.list, tracks: null } })))),
      timed("commons", commonsAudio(q).then((t) => t.slice(0, 3))),
    ]);
    free.then(mine(([tracks, items, more]) => opens.fill([...songRows([...tracks, ...more]), ...items.map((it) => row({ art: it.image, title: it.headline, sub: it.summary.split(" · ").slice(0, 3).join(" · "), tag: "Album" }, () => openList(it.headline, () => albumTracks(it.music).then((ts) => ts.map((t) => ({ ...t, art: it.image, album: it.headline, from0: "Internet Archive", licence: it.licence }))), again), null, { kind: "album", key: `ia:${it.music.album}`, data: { title: it.headline, artist: it.summary.split(" · ")[0], art: it.image, licence: it.licence, archive: it.music.album, list: it.music.list } }))])));
  });
}
// ---- the player as a card of the frame that shows this page (dock.mjs): what plays, and the frame's controls.
// A search from the card asks the catalogue for songs; a pick plays the found list from that song.
let foundSongs = [];
const docked = widget("music", "Music", () => {
  const t = state.queue[state.at]; if (!t) return null;
  const n = now();
  return { playing: !n.paused, title: t.title || "Untitled", by: t.artist || "", art: t.art ?? state.art, at: n.time, length: n.duration || t.seconds || 0, next: state.at < state.queue.length - 1, prev: state.at > 0, search: true };
}, async (what, m) => {
  const n = now();
  if (what === "play") { if (n.paused) toggle(); }
  else if (what === "pause") { if (!n.paused) toggle(); }
  else if (what === "next") { if (state.at < state.queue.length - 1) await start(state.at + 1); }
  else if (what === "prev") { if (state.at > 0) await start(state.at - 1); }
  else if (what === "seek") seekTo(m.at);
  else if (what === "search") { if (m.text.length < 2) return []; foundSongs = (await asked("Catalogue", m.text)).filter((r) => r.base.title).map((r) => ({ ...song(r.x), ...r.base, art: big(r.base.art, 300), from0: undefined })).slice(0, 6); return foundSongs.map((t, i) => ({ id: String(i), title: t.title, by: t.artist, art: t.art })); }
  else if (what === "pick") { const i = Number(m.id); if (Number.isInteger(i) && foundSongs[i]) await player.play(foundSongs.slice(), i); }
});
const short = (label) => `${label.slice(0, 15)}…${label.slice(-6)}`;
const lead = (artist) => String(artist ?? "").split(/,| & | feat\.? | featuring | x /i)[0].trim();
function factsOf(t) {
  const n = now(), secs = t.seconds || (t.live ? 0 : n.duration);
  return [["Artist", t.artist], ["Album", t.album], ["Released", t.year], ["Genre", t.genre], ["Mood", t.mood], ["Length", t.live ? "Live" : secs ? clock(secs) : ""], ["Track", t.number], ["Tempo", t.tempo], [t.playsWord ? "Listeners" : "Plays", t.plays ? t.plays.toLocaleString() : ""], ["Source", t.from0 ?? (t.lookup ? "YouTube" : "")], ["Quality", t.lookup ? "" : t.quality], ["Sound", t.lookup ? "YouTube's player" : t.routed && sound.engine ? `Holo engine · ${sound.preset} · ${(sound.ctx.sampleRate / 1000).toFixed(1)} kHz` : "Direct, unprocessed"], ["Stream", t.segments?.count ? `${t.segments.count} segments labelled · last ${t.segments.last.slice(0, 15)}…` : ""], ["Form", t.form == null ? "" : `${FORMS[t.form]}${t.formFrom === "model" ? " · the model's rule" : ""}`], ["Licence", t.licence], ["Held as", t.label ? short(t.label) : ""]].filter(([, v]) => v);
}
function detail(on = true) {
  const d = state.panel.querySelector(".m-detail"), t = state.queue[state.at];
  d.hidden = !on || !t; ui.detail = !d.hidden ? t : null; ui.lines = null;
  if (d.hidden) return;
  const art = el("div", "d-art"); if (t.art ?? state.art) art.style.backgroundImage = `url("${t.art ?? state.art}")`;
  const head = el("div", "d-head"); head.append(art, el("h2", null, t.title || "Untitled"), el("div", "d-by", t.artist ?? ""));
  const close = el("button", "m-back", "Back"); close.type = "button"; close.onclick = () => detail(false);
  const facts = el("dl", "d-facts"); for (const [k, v] of factsOf(t)) facts.append(el("dt", null, k), el("dd", null, v));
  const about = el("section", "d-about"), words = el("section", "d-words"), tone = el("section", "d-tone");
  if (t.routed && sound.engine) {
    const chips = el("div", "m-chips"), note = el("div", "d-note", sound.engine.note(sound.preset));
    for (const name of sound.engine.presets) { const c = el("button", `m-chip${name === sound.preset ? " on" : ""}`, name); c.type = "button"; c.onclick = () => { sound.preset = name; sound.engine.setPreset(name); try { localStorage.setItem(SOUND_KEY, name); } catch {} for (const x of chips.children) x.classList.toggle("on", x === c); note.textContent = sound.engine.note(name); const dd = [...facts.querySelectorAll("dt")].find((k) => k.textContent === "Sound")?.nextSibling; if (dd) dd.textContent = `Holo engine · ${name} · ${(sound.ctx.sampleRate / 1000).toFixed(1)} kHz`; }; chips.append(c); }
    tone.append(el("h3", null, "Sound"), chips, note);
  }
  d.replaceChildren(close, head, facts, tone, about, words); d.scrollTop = 0;
  if (!t.live && t.artist) {
    artistFacts(lead(t.artist)).then((f) => { if (ui.detail !== t || (!f.text && !f.facts.length)) return; about.append(el("h3", null, `About ${lead(t.artist)}`)); if (f.facts.length) about.append(el("div", "d-line", f.facts.join(" · "))); if (f.text) about.append(el("p", null, f.text), el("span", "m-from", `From ${f.from}`)); }).catch(() => {});
    req("lyrics", { TITLE: t.title, ARTIST: lead(t.artist) }, 5000).then((j) => {
      if (ui.detail !== t || j.instrumental || !(j.syncedLyrics || j.plainLyrics)) return;
      const timed = j.syncedLyrics ? j.syncedLyrics.split("\n").map((l) => /^\[(\d+):(\d+(?:\.\d+)?)\]\s?(.*)$/.exec(l)).filter(Boolean).map((m) => ({ at: Number(m[1]) * 60 + Number(m[2]), text: m[3] })) : null;
      const list = el("div", "d-lyrics"); words.append(el("h3", null, "Lyrics"), list);
      if (timed?.length) { ui.lines = timed.map((l) => { const p = el("p", null, l.text || "·"); p.onclick = () => seekTo(l.at); list.append(p); return { at: l.at, p }; }); ui.line = -1; }
      else for (const l of j.plainLyrics.split("\n")) list.append(el("p", "plain", l || "·"));
      words.append(el("span", "m-from", "Lyrics from lrclib.net"));
    }).catch(() => {});
  }
}
const seekTo = (s) => { if (yt.on) tell("seekTo", [s, true]); else state.el.currentTime = s; };
/** Lights the line being sung and keeps it in view. */
function follow(time) {
  if (!ui.lines) return;
  let i = -1; for (let k = 0; k < ui.lines.length && ui.lines[k].at <= time + 0.2; k++) i = k;
  if (i === ui.line) return;
  ui.lines[ui.line]?.p.classList.remove("now"); ui.line = i;
  const p = ui.lines[i]?.p; if (p) { p.classList.add("now"); const box = state.panel.querySelector(".m-detail"); box.scrollTo({ top: p.offsetTop - box.clientHeight / 2, behavior: "smooth" }); }
}
function setOpen(on) { state.panel.hidden = !on; state.bar.querySelector(".p-open").setAttribute("aria-expanded", String(on)); if (on) { if (!state.panel.querySelector(".m-body").childElementCount) browse(); state.panel.querySelector(".m-q").focus(); } }

export const player = {
  useModel, table,
  mount(host) {
    const b = document.createElement("div"); b.id = "player"; b.setAttribute("role", "region"); b.setAttribute("aria-label", "Player");
    setMarkup(b, `<button class="p-open" type="button" aria-label="Find music" aria-expanded="false"></button><div class="p-art"></div><div class="p-what"><div class="p-title"></div><div class="p-by"></div></div><button class="p-prev" type="button" aria-label="Previous"></button><button class="p-play" type="button" aria-label="Play"></button><button class="p-next" type="button" aria-label="Next"></button><input class="p-seek" type="range" min="0" max="1" value="0" aria-label="Position"><span class="p-time"></span>`);
    const p = document.createElement("div"); p.id = "music"; p.hidden = true; p.setAttribute("role", "dialog"); p.setAttribute("aria-label", "Music");
    setMarkup(p, `<div class="m-top"><input class="m-q" type="search" placeholder="Songs, artists, albums, genres" aria-label="Search music" autocomplete="off" spellcheck="false"><button class="m-close" type="button" aria-label="Close"></button></div><div class="m-now" hidden><div class="n-art"></div><div class="n-what"><div class="n-title"></div><div class="n-by"></div><div class="n-meta"></div><div class="n-line"><i></i></div></div></div><div class="m-body"></div><div class="m-detail" hidden></div>`);
    const holder = document.createElement("div"); holder.className = "m-frame"; holder.setAttribute("aria-hidden", "true");
    host.append(p, b, holder); state.bar = b; state.panel = p; state.holder = holder;
    const nf = heart({ kind: "song", key: "" }, "n-fav"); nf.hidden = true; p.querySelector(".m-now").append(nf);
    const script = document.createElement("script"); script.src = scriptURL(new URL("./holo-audio.js", import.meta.url)); document.head.append(script);
    table.ready.then(() => { for (const host of new Set([table.asks.get("player frame")?.host, ...[...table.rows.values()].map((r) => r.host), table.asks.get("video id a")?.host].filter(Boolean))) { const l = document.createElement("link"); l.rel = "preconnect"; l.href = `https://${host}`; document.head.append(l); } });
    b.querySelector(".p-play").onclick = toggle;
    b.querySelector(".p-prev").onclick = () => start(state.at - 1); b.querySelector(".p-next").onclick = () => start(state.at + 1);
    b.querySelector(".p-seek").oninput = (e) => seekTo(Number(e.target.value));
    b.querySelector(".p-open").onclick = () => setOpen(p.hidden);
    b.querySelector(".p-what").onclick = () => setOpen(true);
    p.querySelector(".m-close").onclick = () => setOpen(false);
    p.querySelector(".m-now").onclick = () => detail(p.querySelector(".m-detail").hidden);
    let timer = 0; p.querySelector(".m-q").oninput = (e) => { clearTimeout(timer); const v = e.target.value; timer = setTimeout(() => find(v), v.trim().length < 3 ? 220 : 120); };
    addEventListener("keydown", (e) => { if (e.key !== "Escape" || p.hidden) return; if (!p.querySelector(".m-detail").hidden) detail(false); else setOpen(false); });
    // While nothing plays the card shows the three songs at the top of the chart now (the model's "chart" request). The
    // last chart read is kept on this device and drawn at once; a fresh one replaces it when it arrives, then every 30 min.
    const list = document.createElement("div"); list.className = "p-chart"; list.setAttribute("aria-label", "Top songs now"); b.append(list);
    const TOP_KEY = "hologram.music.top3", lab = (window.lab ??= {}), stat = (lab.top3 = { fromDevice: false, ms: null, reads: 0, failed: null, songs: [] });
    const draw = (tracks) => { stat.songs = tracks.map((t) => `${t.rank}. ${t.artist} - ${t.title}`); list.replaceChildren(...tracks.map((t, i) => { const r = document.createElement("button"); r.type = "button"; r.className = "p-top"; r.setAttribute("aria-label", `Play ${t.title} by ${t.artist}, number ${t.rank} in the chart`); const n = document.createElement("span"); n.className = "p-rank"; n.textContent = String(t.rank); const a = document.createElement("span"); a.className = "p-cover"; if (t.art) a.style.backgroundImage = `url("${String(t.art).replaceAll('"', "")}")`; const w = document.createElement("span"); w.className = "p-song"; const x = document.createElement("b"); x.textContent = t.title; const y = document.createElement("i"); y.textContent = t.artist; w.append(x, y); r.append(n, a, w); r.onclick = (e) => { e.stopPropagation(); for (const q of tracks) q.pressed = undefined; player.play(tracks.map((q) => ({ ...q })), i); }; return r; })); };
    try { const kept = JSON.parse(localStorage.getItem(TOP_KEY)); if (kept?.length) { draw(kept); stat.fromDevice = true; } } catch {}
    const readTop = () => { const t0 = performance.now(); chart("topsongs", 3).then((got) => { const tracks = got.slice(0, 3).map(charted).filter((t) => t.title && t.artist); if (!tracks.length) return; stat.ms = Math.round(performance.now() - t0); stat.reads++; stat.failed = null; draw(tracks); try { localStorage.setItem(TOP_KEY, JSON.stringify(tracks)); } catch {} for (const t of tracks) videoFor(t).catch(() => {}); }).catch((e) => { stat.failed = String(e.message).slice(0, 60); }); };
    table.ready.then(readTop); setInterval(() => { if (!away()) readTop(); }, 30 * 60000);
    paint();
  },
  /** The player as a card in the page's side column: under whatever `anchorOf` gives, as wide as it. The search panel
   *  then opens beside the card. Anything placed under the card is told when the card moves ("hologram:placed"). */
  dock(frame, anchorOf) {
    const b = state.bar, p = state.panel; if (!b) return;
    if (getComputedStyle(frame).position === "static") frame.style.position = "relative";
    frame.append(b); b.classList.add("docked"); p.classList.add("docked");
    let placing = false, was = "";
    const seat = () => { if (p.hidden || !b.classList.contains("docked")) return; const r = b.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight, left = r.left - w - 14; p.style.left = `${Math.max(8, left >= 8 ? left : r.right - w)}px`; p.style.top = `${Math.max(8, Math.min(left >= 8 ? r.top : r.bottom + 10, innerHeight - h - 8))}px`; };
    const place = () => { placing = false; const a0 = anchorOf(), a = document.body.dataset.solo === "music" ? a0 ?? frame : a0 && a0.getBoundingClientRect().width < frame.clientWidth * 0.6 ? a0 : null;   // alone in a window it is always the card b.classList.toggle("docked", !!a); p.classList.toggle("docked", !!a); if (!a) { b.style.left = b.style.top = b.style.width = ""; p.style.left = p.style.top = ""; }   // no side column: the bar at the foot of the window, as before
      if (a) { const r = a.getBoundingClientRect(), f = frame.getBoundingClientRect(); b.style.left = `${r.left - f.left}px`; b.style.top = `${r.bottom - f.top + 16}px`; b.style.width = `${r.width}px`; } const now = `${!a}${b.style.left}${b.style.top}${b.style.width}${b.offsetHeight}`; if (now !== was) { was = now; dispatchEvent(new Event("hologram:placed")); } seat(); };
    const placeSoon = () => { if (!placing) { placing = true; requestAnimationFrame(place); } };
    new ResizeObserver(placeSoon).observe(frame); new ResizeObserver(placeSoon).observe(b); new MutationObserver(placeSoon).observe(frame, { childList: true, subtree: true }); addEventListener("resize", placeSoon);
    new MutationObserver(() => requestAnimationFrame(seat)).observe(p, { attributes: true, attributeFilter: ["hidden"] }); new ResizeObserver(seat).observe(p);
    frame.parentElement?.addEventListener("scroll", seat, { passive: true });
    addEventListener("pointerdown", (e) => { if (!p.hidden && !p.contains(e.target) && !b.contains(e.target)) setOpen(false); });   // a press elsewhere puts the panel away
    b.addEventListener("click", (e) => { if ((e.target === b || e.target.classList?.contains("p-chart")) && b.classList.contains("idle")) setOpen(true); });
    place();
  },
  /** Plays a list of tracks from one of them; `art` is a picture address for tracks that carry none. */
  play(tracks, index = 0, art = null) { state.queue = tracks; state.art = art; state.next = null; state.nextFor = -1; return start(index); },
  open: () => setOpen(true), detail: (on = true) => { setOpen(true); detail(on); }, facts: () => state.queue[state.at] && factsOf(state.queue[state.at]), find: (q) => { setOpen(true); state.panel.querySelector(".m-q").value = q; find(q); },
  state: () => { const n = now(); return { at: state.at, queue: state.queue.length, youtube: yt.on, paused: n.paused, time: +n.time.toFixed(2), duration: n.duration, track: state.queue[state.at] && { ...state.queue[state.at], pressed: undefined }, nextReady: state.nextFor, log: state.log, held: Object.keys(held()).length, sound: { engine: !!sound.engine, preset: sound.preset, rate: sound.ctx?.sampleRate ?? null, context: sound.ctx?.state ?? null, routed: !!state.el.routed, level: sound.engine ? +sound.engine.level().toFixed(4) : null, deaf: [...sound.deaf] }, search: ui.last }; },
  pause: () => { if (yt.on) tell("pauseVideo"); else state.el.pause(); },
  keepNow: () => keep(state.queue[state.at]),
};
