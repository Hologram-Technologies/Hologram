// Speech to speech, end to end in a real page (docs/SPEECH-TO-SPEECH-TEST.md): a recorded question is fed at real
// time, frame by frame as the microphone would give it, through the real engines (Silero VAD, Moonshine, the answer,
// Kokoro), every state change asked of the voice kernel. It records the transcript, the reply, the synthesized audio
// (written as WAV files when OUT is a folder) and, per turn, the time from the end of speech to each stage. Then the
// same through the IDE's voice (ide-voice.mjs) with a scripted agent in place of the IDE's, and a barge-in.
//
// A measurement, not a gate: it needs the pinned files in test/.models (node voice-fetch.mjs, about 955 MB), so it
// is not in `npm run test:browser`, and says so and stops where they are missing.
//   BROWSERS=chromium,firefox,webkit  which to run (default all three)
//   GPU=1      a browser with WebGPU (Chrome by channel; Firefox headed), as agent-local.browser.test.mjs does
//   PREFER=cpu everything on the CPU, for comparison
//   RUNS=5     turns per recording (medians are over these)
//   OUT=dir    where the JSON results and the WAV files go
//   AS=space   the page under space.html's own policy and not isolated, as the IDE's page is served
//   ONLY=echo  only the echo scenarios
//   REPLAY=f   only this: the recordings a person saved from the test page, through the transcriber as it is now
//   PINNED=1   also first use as a holospace has it: the CPU's files (about 142 MB) from where they are published
//              (huggingface.co, cdn.jsdelivr.net, raw.githubusercontent.com), verified piece by piece, then offline
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "./browser-test.mjs";
import { VOICE_FILES } from "../voice-fetch.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const models = join(root, "test", ".models");
const missing = [];
for (const [f, , size] of VOICE_FILES) { const s = await stat(join(models, f)).catch(() => null); if (s?.size !== size) missing.push(f); }
const RUNS = Number(process.env.RUNS ?? 5);
const OUT = process.env.OUT ? resolve(process.env.OUT) : null;
const PREFER = process.env.PREFER === "cpu" ? "cpu" : "best";
const NAMES = (process.env.BROWSERS ?? "chromium,firefox,webkit").split(",");

const PAGE = `<!doctype html><meta charset="utf-8"><title>voice e2e</title><script type="module" src="./e2e.mjs"></script>`;
const MODULE = `
import { onDemandOf, openKernels } from "./kernel.mjs";
import { openVoice } from "./voice.mjs";
import { FILES, hardware, openLocalVoice } from "./voice-local.mjs";
import { FRAME, to16k, wav16k } from "./voice-engines.mjs";
import { ideVoice } from "./ide-voice.mjs";
import { echoGuard } from "./voice-echo.mjs";

const M = "test/.models/";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const got = {};
const fetchBytes = async (p) => { const r = await fetch(p); if (!r.ok) throw new Error(p + ": " + r.status); const b = new Uint8Array(await r.arrayBuffer()); got[p] = b.length; return b; };
const pcm = (sounds) => { // 24 kHz mono, 16-bit, base64
  const n = sounds.reduce((a, s) => a + s.samples.length, 0), out = new Int16Array(n);
  let at = 0; for (const s of sounds) for (let i = 0; i < s.samples.length; i += 1) out[at++] = Math.max(-1, Math.min(1, s.samples[i])) * 32767;
  const u = new Uint8Array(out.buffer); let bin = ""; for (let i = 0; i < u.length; i += 8192) bin += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(bin);
};
/** A speaker that keeps what it is given and takes as long as the sound lasts, so the loop's timing is the real one. */
function speaker() {
  const played = [], live = new Set(); let endsAt = 0, stops = 0;
  return {
    played, get stops() { return stops; },
    /** What a microphone beside this speaker would hear of it now: the next n samples at 16 kHz. */
    heard: (n) => {
      const out = new Float32Array(n);
      const t = performance.now();
      const e = [...live].map((l) => l.entry).find((x) => x.start <= t && t < x.start + (x.sound.samples.length / x.sound.rate) * 1000);
      if (!e) return out;
      e.at16 ??= to16k([e.sound.samples], e.sound.rate);
      const from = Math.round((t - e.start) * 16);
      for (let i = 0; i < n && from + i < e.at16.length; i += 1) out[i] = e.at16[from + i];
      return out;
    },
    // As the real speaker (voice-audio.mjs): a sound asked for while another plays begins where that one ends.
    play: (sound) => new Promise((done) => {
      const t = performance.now(), start = Math.max(t, endsAt), ms = (sound.samples.length / sound.rate) * 1000;
      endsAt = start + ms;
      const entry = { sound, start, end: null, cut: false }; played.push(entry);
      const one = { entry, done, timer: setTimeout(() => { entry.end = start + ms; live.delete(one); done(); }, start + ms - t) };
      live.add(one);
    }),
    stop: () => { stops += 1; const t = performance.now(); for (const one of live) { clearTimeout(one.timer); one.entry.never = one.entry.start > t; one.entry.end = Math.max(one.entry.start, t); one.entry.cut = true; one.done(); } live.clear(); endsAt = 0; },
  };
}
/** Frames of a recording at real time, one each 32 ms as the capture worklet gives them, then silence until told. */
function microphone(samples, onFrame, { echo = null } = {}) {
  let at = 0, closed = false, chain = Promise.resolve();
  const started = performance.now();
  let last = 0; for (let i = samples.length - 1; i >= 0; i -= 1) if (Math.abs(samples[i]) > 0.02) { last = i; break; }
  const mic = { speechEnd: null, close() { closed = true; }, say(x) { samples = x; at = 0; } };
  (async () => {
    for (let n = 0; !closed; n += 1) {
      const due = started + n * (FRAME / 16) ; // 512 samples at 16 kHz: 32 ms
      const now = performance.now(); if (due > now) await wait(due - now);
      const frame = new Float32Array(FRAME);
      if (at < samples.length) { frame.set(samples.subarray(at, at + FRAME)); at += FRAME; if (at > last && mic.speechEnd === null) mic.speechEnd = performance.now(); }
      if (echo) { const e = echo(FRAME); for (let i = 0; i < FRAME; i += 1) frame[i] += e[i]; }
      chain = chain.then(() => onFrame(frame)).catch(() => {});
    }
  })();
  return mic;
}

let kernels = null, engines = null, recordings = {};
window.load = async ({ prefer, answer }) => {
  const t0 = performance.now();
  const pinned = await (await fetch("kernels/kernel.json")).json();
  kernels = await openKernels({ holoBytes: await fetchBytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, fetchBytes) });
  const kernelMs = performance.now() - t0;
  const hw = await hardware();
  const stages = [];
  engines = await openLocalVoice({ kernels, bytes: (k) => fetchBytes(M + FILES[k]), prefer, answer, status: (text) => stages.push([text, performance.now() - t0]) });
  return { kernelMs, totalMs: performance.now() - t0, hw, plan: engines.plan, stages, files: got, isolated: globalThis.crossOriginIsolated === true, agent: navigator.userAgent };
};
window.record = async (name, file, from = 0, to = Infinity) => { const x = wav16k(await fetchBytes(M + file)); recordings[name] = x.slice(Math.round(from * 16000), Math.min(x.length, Math.round(to * 16000))); return recordings[name].length / 16000; };
/** How long after a recording's first sample each detector says "speech" (after a second of silence), or null. */
window.onset = async (name) => {
  const x = recordings[name], out = {};
  for (const [k, vad] of [["vad", engines.vad], ["bargeVad", engines.bargeVad]]) {
    for (let i = 0; i < 31; i += 1) await vad(new Float32Array(FRAME));
    out[k] = null;
    for (let i = 0; i + FRAME <= x.length; i += FRAME) { const v = await vad(x.subarray(i, i + FRAME)); if (v === "speech" && out[k] === null) out[k] = ((i + FRAME) / 16000) * 1000; }
    for (let i = 0; i < 40; i += 1) await vad(new Float32Array(FRAME)); // and back to silence
  }
  return out;
};
/** A recording with pauses in it, fed whole: what the loop made of it (each question it heard, each interruption). */
window.pauses = async (name) => {
  const spk = speaker(), events = [];
  let v = null;
  v = openVoice({ kernels, privacy: "local", vad: (frame) => (v?.state === "speaking" ? engines.bargeVad(frame) : engines.vad(frame)), stt: engines.stt, tts: engines.tts, audio: spk, ended: engines.ended, llm: (q) => engines.llm(q), onEvent: (e) => events.push(e) });
  await v.press();
  const mic = microphone(recordings[name], (f) => v.feed(f));
  await wait(recordings[name].length / 16 + 4000);
  mic.close(); await v.release();
  return { heard: events.filter((e) => e.type === "transcript").map((e) => e.text), bargeIns: events.filter((e) => e.type === "barge-in").length, states: events.filter((e) => e.type === "state").map((e) => e.state) };
};
/** A question in the loop's own voice, for a recording whose answer is known. */
window.synthesize = async (name, text) => { const s = await engines.tts(text); recordings[name] = to16k([s.samples], s.rate); return recordings[name].length / 16000; };
window.stages = async (name) => { // each engine alone, for where the time goes
  const x = recordings[name], out = {};
  let t = performance.now(); for (let i = 0; i + FRAME <= x.length; i += FRAME) await engines.vad(x.subarray(i, i + FRAME)); out.vadMsPerFrame = (performance.now() - t) / Math.floor(x.length / FRAME);
  t = performance.now(); out.text = await engines.stt(x); out.sttMs = performance.now() - t; out.audioS = x.length / 16000;
  const say = "The capital of France is Paris, a city on the river Seine.";
  t = performance.now(); const s = await engines.tts(say); out.ttsMs = performance.now() - t; out.ttsAudioS = s.samples.length / s.rate; out.ttsRtf = out.ttsMs / 1000 / out.ttsAudioS;
  return out;
};

/** One turn through the whole loop. bargeAfterMs: speak again that long into the answer, and say what happened. */
window.turn = async (name, { bargeAfterMs = null, bargeWith = null, timeoutMs = 600000 } = {}) => {
  const spk = speaker(), events = [], m = { firstToken: null, asked: null };
  let v = null;
  v = openVoice({
    kernels, privacy: "local",
    vad: (frame) => (v?.state === "speaking" ? engines.bargeVad(frame) : engines.vad(frame)),
    // What came back empty is kept, to be looked at: the sound itself, as it was given.
    stt: async (samples, o) => { const text = await engines.stt(samples, o); if (!String(text).trim()) (window.emptyHeard ??= []).push(Array.from(samples)); return text; },
    tts: engines.tts, audio: spk, ended: engines.ended,
    llm: (q) => { m.asked = performance.now(); return engines.llm(q, { first: () => { m.firstToken = performance.now(); } }); },
    onEvent: (e) => events.push(e),
  });
  const pressed = await v.press();
  const mic = microphone(recordings[name], (f) => v.feed(f));
  const at = (type, pick = () => true) => events.find((e) => e.type === type && pick(e))?.at ?? null;
  const until = async (f) => { const t = performance.now(); while (!f()) { if (performance.now() - t > timeoutMs) throw new Error("timed out in state " + v.state + " after " + JSON.stringify(events.map((e) => e.type + ":" + e.state))); await wait(10); } };
  let barge = null;
  if (bargeAfterMs === null) await until(() => events.some((e) => e.type === "state" && e.state === "listening" && e.from === "speaking") || events.some((e) => e.type === "error" || (e.type === "transcript" && !e.text)));
  else {
    await until(() => at("state", (e) => e.state === "speaking") !== null);
    await wait(bargeAfterMs);
    mic.close();
    const began = performance.now();
    const spokeOver = recordings[bargeWith ?? name];
    const over = microphone(spokeOver, (f) => v.feed(f));
    await until(() => events.some((e) => e.type === "barge-in") || performance.now() - began > spokeOver.length / 16 + 1500);
    const cut = events.find((e) => e.type === "barge-in")?.at ?? null;
    const speakingEnded = events.find((e) => e.type === "state" && e.from === "speaking")?.at ?? null;
    barge = { fired: cut !== null, msFromSecondSpeechStart: cut === null ? null : cut - began, answerHadLeftMs: speakingEnded === null ? null : speakingEnded - began, stops: spk.stops, cutSound: spk.played.some((p) => p.cut) };
    await wait(600); barge.playedAfterCut = cut === null ? null : spk.played.filter((p) => p.start > cut && !p.never).length; barge.stateAfter = v.state;
    over.close();
  }
  mic.close();
  const end = mic.speechEnd;
  const silence = at("state", (e) => e.state === "transcribing"), transcript = events.find((e) => e.type === "transcript");
  const firstSentence = at("sentence"), firstAudio = at("first-audio");
  await v.release();
  const heardBack = [];
  // The whole of what was played, as one sound: a voice that streams gives it in parts of a quarter of a second.
  if (bargeAfterMs === null && spk.played.length) heardBack.push(await engines.stt(to16k([Float32Array.from(spk.played.flatMap((p) => Array.from(p.sound.samples)))], spk.played[0].sound.rate)));
  const gaps = spk.played.slice(1).map((p, i) => p.start - spk.played[i].end);
  return {
    pressed: pressed.answer, transcript: transcript?.text ?? null, reply: events.filter((e) => e.type === "sentence").map((e) => e.text).join(" "),
    firstClause: events.find((e) => e.type === "sentence")?.text ?? null,
    ms: { // each from the end of speech in the recording (its last sample louder than 0.02), as fed
      endpoint: silence - end, transcript: transcript ? transcript.at - end : null, sttAlone: transcript?.ms ?? null,
      firstToken: m.firstToken ? m.firstToken - end : null, firstClause: firstSentence ? firstSentence - end : null, firstAudio: firstAudio ? firstAudio - end : null,
    },
    audioS: spk.played.reduce((a, p) => a + p.sound.samples.length / p.sound.rate, 0), sounds: spk.played.length, gapsMs: gaps, heardBack: heardBack.join(" "),
    transcripts: events.filter((e) => e.type === "transcript").map((e) => ({ text: e.text, ahead: e.ahead, seconds: e.seconds, ms: Math.round(e.ms) })),
    turnEnds: events.filter((e) => e.type === "turn-end").map((e) => [e.quiet, e.sounds, e.likely === undefined ? null : +e.likely.toFixed(2)]),
    states: events.filter((e) => e.type === "state").map((e) => e.state), errors: events.filter((e) => e.type === "error" || e.type === "refused"), barge,
    pcm: bargeAfterMs === null ? pcm(spk.played.map((p) => p.sound)) : null,
  };
};

/**
 * The answer's own voice coming back through the microphone, at "gain" of what is played (0.3 is 10 dB down: a
 * speaker with little echo cancellation). The answer is scripted. With "person", that recording is spoken over the
 * answer "afterMs" into it. "guard": what is heard over the answer and is the answer's own words is dropped.
 */
window.echo = async ({ person = null, afterMs = 900, gain = 0.3, guard = true }) => {
  const ANSWER = "The capital of France is Paris. It lies on the river Seine, in the north of the country. About two million people live in the city itself.";
  const spk = speaker(), events = [], echoes = [], asked = [];
  let v = null;
  const g = guard ? echoGuard({ tts: engines.tts, stt: engines.stt, onEcho: (t) => echoes.push(t) }) : { tts: engines.tts, stt: engines.stt };
  v = openVoice({
    kernels, privacy: "local",
    vad: (frame) => (v?.state === "speaking" ? engines.bargeVad(frame) : engines.vad(frame)),
    stt: g.stt, tts: g.tts, audio: spk, ended: engines.ended,
    llm: (q) => { asked.push(q); let off = false; return { cancel: () => { off = true; }, async *[Symbol.asyncIterator]() { if (asked.length > 1) return; for (const w of ANSWER.split(/(?<= )/)) { if (off) return; yield w; await wait(25); } } }; },
    onEvent: (e) => events.push(e),
  });
  // The detector is one for all these scenarios: a second of silence first, so speech left unfinished by the one
  // before is ended and this one's question is heard as beginning.
  for (let i = 0; i < 40; i += 1) await engines.vad(new Float32Array(FRAME));
  await v.press();
  const mic = microphone(recordings.question, (f) => v.feed(f), { echo: (n) => { const e = spk.heard(n); for (let i = 0; i < n; i += 1) e[i] *= gain; return e; } });
  const t0 = performance.now();
  const until = async (f, ms) => { while (!f() && performance.now() - t0 < ms) await wait(10); return f(); };
  await until(() => events.some((e) => e.type === "state" && e.state === "speaking"), 60000);
  if (person) { await wait(afterMs); mic.say(recordings[person]); }
  // Until the answer has been spoken to its end, or what was said over it has been transcribed.
  await until(() => events.some((e) => e.type === "state" && e.state === "listening" && e.from === "speaking") || events.filter((e) => e.type === "transcript" && (e.text || !person)).length >= 2, 90000);
  await wait(1500);
  mic.close();
  const out = { states: events.filter((e) => e.type === "state").map((e) => e.from + ">" + e.state + ":" + e.event + "@" + Math.round(e.at - t0)), plays: spk.played.map((p) => [Math.round(p.start - t0), Math.round((p.end ?? 0) - t0), p.cut]), bargeIns: events.filter((e) => e.type === "barge-in").length, heard: events.filter((e) => e.type === "transcript").map((e) => e.text), asked, echoes, cut: spk.played.some((p) => p.cut), sounds: spk.played.length, spokenToTheEnd: events.some((e) => e.type === "state" && e.state === "listening" && e.from === "speaking") && !spk.played.some((p) => p.cut) };
  await v.release();
  return out;
};

/** The same loop as the IDE holds it (ide-voice.mjs): the engines with no language model of their own, what was heard
 *  sent out as the "heard" event, and a scripted agent's streamed answer spoken. */
window.ide = async (name, { answer, tokensPerSecond = 40, firstTokenMs = 400 }) => {
  const spk = speaker(), told = [];
  let mic = null;
  const noLlm = await openLocalVoice({ kernels, bytes: (k) => fetchBytes(M + FILES[k]), prefer: engines.plan.tts === "WebGPU" ? "best" : "cpu", answer: false });
  const voice = ideVoice({ kernels, store: null, privacy: "private", parts: {
    pinned: async ({ approval }) => (approval ? { answer: "run", bytes: null } : { answer: "ask", size: 135e6 }),
    local: async () => noLlm, audio: async () => ({ close() {} }), speaker: () => spk,
    microphone: async (ctx, onFrame) => { mic = microphone(recordings[name], onFrame); return mic; },
  } });
  const first = {};
  const notify = (e) => {
    told.push({ ...e, at: performance.now() });
    if (e.event !== "heard") return;
    // The IDE's part: what was heard is sent as the person's message, marked voice; its streamed text comes back.
    const spoken = voice.speak({ mark: "voice" });
    (async () => { await wait(firstTokenMs); first.token = performance.now(); for (const w of answer.split(/(?<= )/)) { spoken.text(w); await wait(1000 / tokensPerSecond); } spoken.done(); })();
  };
  const asked = await voice.call({ action: "start", approval: false }, notify);
  const started = await voice.call({ action: "start", approval: true }, notify);
  const t = performance.now();
  while (!(told.some((e) => e.event === "state" && e.state === "listening") && told.filter((e) => e.event === "state" && e.state === "listening").length >= 2)) { if (performance.now() - t > 600000) throw new Error("timed out: " + JSON.stringify(told.map((e) => e.event + ":" + (e.state ?? "")))); await wait(10); }
  const end = mic.speechEnd, heard = told.find((e) => e.event === "heard");
  // A typed request while the loop waits for nothing is never spoken.
  const typed = voice.speak({ mark: "typed" });
  const stopped = await voice.call({ action: "stop" });
  const heardBack = [await noLlm.stt(to16k([Float32Array.from(spk.played.flatMap((p) => Array.from(p.sound.samples)))], spk.played[0].sound.rate))];
  return { asked, started: started.answer, stopped: stopped.answer, heard: heard?.text ?? null, typedSpoken: typed !== null, plan: noLlm.plan,
    ms: { heard: heard.at - end, firstToken: first.token - end, firstAudio: spk.played[0].start - end }, sounds: spk.played.length, gapsMs: spk.played.slice(1).map((p, i) => p.start - spk.played[i].end), heardBack: heardBack.join(" "),
    states: told.filter((e) => e.event === "state").map((e) => e.state) };
};
/** First use as a holospace has it (voice-models.mjs): the pinned files from where they are published, by HTTP Range,
 *  each piece admitted by its label and kept in the store; then again with the network off. The CPU's set of files. */
window.firstUse = async () => {
  const { memoryBacking, openStore } = await import("./store.mjs");
  const { openPinnedVoice } = await import("./voice-models.mjs");
  const store = openStore(memoryBacking(new Map()), kernels);
  const hosts = {}; let online = true;
  const via = async (url, init) => {
    const u = new URL(url, location.href);
    if (u.origin !== location.origin) { if (!online) throw new TypeError("the network is off"); }
    const r = await fetch(url, init);
    if (u.origin !== location.origin) { const n = Number(r.headers.get("content-length") ?? 0); hosts[u.host] ??= { requests: 0, bytes: 0 }; hosts[u.host].requests += 1; hosts[u.host].bytes += n; }
    return r;
  };
  const out = {};
  const asked = await openPinnedVoice({ kernels, store, fetch: via, gpu: false });
  out.asked = [asked.answer, asked.size];
  let t = performance.now();
  const got = await openPinnedVoice({ kernels, store, fetch: via, approval: true, gpu: false });
  out.fetchMs = performance.now() - t; out.answer = got.answer; out.size = got.size; out.hosts = { ...hosts };
  online = false; t = performance.now();
  const again = await openPinnedVoice({ kernels, store, fetch: via, gpu: false });
  out.offline = again.answer; out.offlineMs = performance.now() - t;
  t = performance.now();
  const e = await openLocalVoice({ kernels, bytes: again.bytes, prefer: "cpu", answer: false });
  out.loadMs = performance.now() - t; out.plan = e.plan;
  out.heard = await e.stt(recordings.jfk);
  const said = await e.tts("The voice is ready."); out.saidBack = await e.stt(to16k([said.samples], said.rate));
  return out;
};
/** A recording kept by the test page (16-bit PCM at 16 kHz, base64), through the transcriber as it is now. */
window.replay = async (pcm16) => {
  const bin = atob(pcm16), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i += 1) u[i] = bin.charCodeAt(i);
  const pcm = new Int16Array(u.buffer), x = Float32Array.from(pcm, (v) => v / 32768);
  const t = performance.now(); const text = await engines.stt(x);
  return { text, ms: performance.now() - t, seconds: x.length / 16000 };
};
window.ready = true;
`;
// AS=space: the page as space.html is served to a person: under space.html's own Content Security Policy and Trusted
// Types, and not cross-origin isolated (the published site sends no COOP or COEP), so WebAssembly has one thread.
const AS_SPACE = process.env.AS === "space";
const POLICY = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(await readFile(join(root, "space.html"), "utf8"))[1];

const TYPES = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const server = createServer(async (request, response) => {
  // Isolated (COOP and COEP) so WebAssembly takes threads, as voice-dev.mjs serves the test page.
  if (!AS_SPACE) {
    response.setHeader("cross-origin-opener-policy", "same-origin");
    response.setHeader("cross-origin-embedder-policy", "require-corp");
    response.setHeader("cross-origin-resource-policy", "same-origin");
  }
  try {
    const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    if (path === "/e2e.html") return response.writeHead(200, { "content-type": TYPES[".html"], ...(AS_SPACE ? { "content-security-policy": POLICY } : {}) }).end(PAGE);
    if (path === "/e2e.mjs") return response.writeHead(200, { "content-type": TYPES[".mjs"] }).end(MODULE);
    const file = resolve(root, "." + path);
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) return response.writeHead(403).end();
    response.setHeader("content-type", TYPES[extname(file)] ?? "application/octet-stream");
    response.end(await readFile(file));
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
test.after(() => server.close());

const median = (xs) => { const s = xs.filter((x) => x !== null && Number.isFinite(x)).sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const wav = (b64, rate = 24000) => { const data = Buffer.from(b64, "base64"), h = Buffer.alloc(44); h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(data.length, 40); return Buffer.concat([h, data]); };
const words = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
const JFK = "And so my fellow Americans ask not what your country can do for you ask what you can do for your country";
// One phrase of the recording, with no pause in it: one question to the loop. Whole, the recording has pauses of
// 1.1 s, 0.84 s and 0.34 s, and the loop ends a question after 500 ms of silence.
const HUMAN = [5.0, 8.05], HUMAN_SAYS = "what your country can do for you";
const QUESTION = "What is the capital of France?";
const SAID_OVER = "Stop, that is not what I asked for.";
const AGENT_ANSWER = "The build passed, and all three theorems are proved. The move word refuses an occupied square. Nothing else changed.";

for (const name of NAMES) {
  test(`${name}: a recorded question is heard, answered and spoken, in the tab`, { skip: missing.length ? `the voice's files are not in test/.models (node voice-fetch.mjs): ${missing.join(", ")}` : false, timeout: 3_600_000 }, async () => {
    const moduleAt = process.env.PLAYWRIGHT_MODULE ?? join(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
    const playwright = await import(pathToFileURL(moduleAt).href);
    const gpu = { chromium: { channel: "chrome", args: ["--enable-unsafe-webgpu"] }, firefox: { headless: false, firefoxUserPrefs: { "dom.webgpu.enabled": true, "gfx.webgpu.ignore-blocklist": true } } };
    const browser = await playwright[name].launch(process.env.GPU === "1" ? gpu[name] ?? {} : {});
    const result = { browser: name, version: browser.version(), as: AS_SPACE ? "space.html's policy, not isolated" : "isolated, no policy", prefer: PREFER, gpuAsked: process.env.GPU === "1", runs: RUNS };
    const keep = async () => { if (OUT) { await mkdir(OUT, { recursive: true }); await writeFile(join(OUT, `${name}${process.env.GPU === "1" ? "-gpu" : ""}${PREFER === "cpu" ? "-cpu" : ""}${AS_SPACE ? "-space" : ""}.json`), JSON.stringify(result, null, 1)); } };
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e.message ?? e)));
      page.on("console", (m) => { if (/Content Security Policy|TrustedScript|Trusted Type/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
      await page.goto(`http://127.0.0.1:${server.address().port}/e2e.html`);
      await page.waitForFunction(() => window.ready === true);
      const call = (f, ...args) => page.evaluate(([f, args]) => window[f](...args), [f, args]);

      // As the IDE's page has it, the loop loads no language model of its own (the IDE's agent answers); and under
      // space.html's policy wllama could not load anyway: it fetches its WebAssembly from a blob: URL, which
      // connect-src does not name.
      result.load = await call("load", { prefer: PREFER, answer: !AS_SPACE });
      const { plan, hw } = result.load;
      console.log(`# ${name} ${result.version}: isolated ${result.load.isolated}, ${hw.threads} thread(s), GPU ${hw.gpu}; VAD ${plan.vad}, STT ${plan.stt}, voice ${plan.tts} in ${plan.ttsIn}, answer ${plan.llm}; loaded in ${(result.load.totalMs / 1000).toFixed(1)} s (${(Object.values(result.load.files).reduce((a, b) => a + b, 0) / 1e6).toFixed(0)} MB read); notes ${JSON.stringify(plan.notes)}`);
      // REPLAY=file: the recordings a person kept on the test page ("Keep what the microphone hears", then Save),
      // each through the transcriber as it is now, beside what was heard at the time. Nothing else is run.
      if (process.env.REPLAY) {
        const file = JSON.parse(await readFile(resolve(process.env.REPLAY), "utf8"));
        assert.equal(file.schema, "holospace/voice-recordings/1");
        result.replay = [];
        for (const r of file.recordings) {
          const now = await call("replay", r.pcm16);
          result.replay.push({ label: r.label, seconds: r.seconds, then: r.heard, now: now.text, ms: now.ms });
          console.log(`# ${name} replay ${r.label.slice(7, 19)} (${r.seconds.toFixed(1)} s): then ${JSON.stringify(r.heard)}; now ${JSON.stringify(now.text)} in ${now.ms.toFixed(0)} ms`);
        }
        await keep();
        return;
      }
      await call("record", "whole", "jfk.wav");
      await call("record", "jfk", "jfk.wav", ...HUMAN);
      await call("synthesize", "question", QUESTION);
      result.stages = { jfk: await call("stages", "whole"), question: await call("stages", "question") };
      result.onset = { question: await call("onset", "question"), jfk: await call("onset", "jfk") };
      console.log(`# ${name}: speech is detected ${JSON.stringify(result.onset)} ms after it begins (vad: while listening; bargeVad: while the answer is spoken)`);
      console.log(`# ${name}: alone, VAD ${result.stages.jfk.vadMsPerFrame.toFixed(2)} ms per 32 ms frame; STT ${result.stages.jfk.sttMs.toFixed(0)} ms for ${result.stages.jfk.audioS.toFixed(1)} s; voice real-time factor ${result.stages.jfk.ttsRtf.toFixed(2)}`);
      assert.deepEqual(words(result.stages.jfk.text), words(JFK), "the recording is transcribed word for word");
      await keep();

      result.turns = {};
      const ECHO_ONLY = process.env.ONLY === "echo";
      for (const rec of AS_SPACE || ECHO_ONLY ? [] : ["question", "jfk"]) {
        const turns = [];
        for (let i = 0; i < RUNS; i += 1) {
          const t = await call("turn", rec);
          if (OUT && i === 0) { await mkdir(OUT, { recursive: true }); await writeFile(join(OUT, `${name}-${rec}-answer.wav`), wav(t.pcm)); }
          delete t.pcm; turns.push(t);
          console.log(`# ${name} ${rec} ${i + 1}: heard ${JSON.stringify(t.transcript)}; said ${JSON.stringify(t.reply.slice(0, 90))}; from end of speech: endpoint ${t.ms.endpoint?.toFixed(0)}, transcript ${t.ms.transcript?.toFixed(0)}, first token ${t.ms.firstToken?.toFixed(0)}, first audio ${t.ms.firstAudio?.toFixed(0)} ms; gaps ${JSON.stringify(t.gapsMs.map(Math.round))}`);
          assert.equal(t.pressed, "allow");
          assert.deepEqual(t.errors, []);
          if (!(t.reply.length > 0) && OUT) {
            const empty = await page.evaluate(() => (window.emptyHeard ?? []).map((x) => { const b = new Int16Array(x.length); for (let k = 0; k < x.length; k += 1) b[k] = Math.max(-1, Math.min(1, x[k])) * 32767; let s = ""; const u = new Uint8Array(b.buffer); for (let k = 0; k < u.length; k += 1) s += String.fromCharCode(u[k]); return btoa(s); }));
            await mkdir(OUT, { recursive: true });
            for (const [k, b64] of empty.entries()) await writeFile(join(OUT, `${name}-${rec}-${i + 1}-heard-empty-${k + 1}.wav`), wav(b64, 16000));
          }
          // (0.2 s: the recording goes on, and may be speaking over the answer after its first quarter-second part.)
          assert.ok(t.reply.length > 0 && t.sounds > 0 && t.audioS > 0.2, `an answer was made and spoken: ${t.sounds} sound(s), ${t.audioS.toFixed(2)} s; heard ${JSON.stringify(t.transcript)}; said ${JSON.stringify(t.reply.slice(0, 80))}; states ${t.states.join(">")}; transcript events ${JSON.stringify(t.transcripts)}; turn-end ${JSON.stringify(t.turnEnds)}`);
          assert.deepEqual(t.states.slice(0, 5), ["listening", "hearing", "transcribing", "thinking", "speaking"]);
        }
        const m = (k) => median(turns.map((t) => t.ms[k]));
        result.turns[rec] = { turns, median: { endpoint: m("endpoint"), transcript: m("transcript"), sttAlone: m("sttAlone"), firstToken: m("firstToken"), firstClause: m("firstClause"), firstAudio: m("firstAudio"), gap: median(turns.flatMap((t) => t.gapsMs)), audioS: median(turns.map((t) => t.audioS)) } };
        console.log(`# ${name} ${rec}: medians of ${RUNS} from end of speech: endpoint ${m("endpoint")?.toFixed(0)}, transcript ${m("transcript")?.toFixed(0)}, first token ${m("firstToken")?.toFixed(0)}, first clause ${m("firstClause")?.toFixed(0)}, first audio ${m("firstAudio")?.toFixed(0)} ms; gap between sounds ${result.turns[rec].median.gap?.toFixed(0) ?? "none (one sound)"} ms`);
        await keep();
      }
      if (!AS_SPACE && !ECHO_ONLY) {
      assert.deepEqual(words(result.turns.question.turns[0].transcript), words(QUESTION));
      assert.match(result.turns.question.turns[0].reply, /paris/i, "the answer to the question is the right one");
      assert.match(result.turns.question.turns[0].heardBack, /paris/i, "and the synthesized answer, transcribed again, says it");

      result.humanRight = result.turns.jfk.turns.filter((t) => words(t.transcript).join(" ") === words(HUMAN_SAYS).join(" ")).length;
      console.log(`# ${name}: the person's phrase heard word for word in ${result.humanRight} of ${RUNS} turns: ${JSON.stringify(result.turns.jfk.turns.map((t) => t.transcript))}`);
      assert.ok(result.humanRight * 2 > RUNS, "a person's recorded speech is heard word for word in most turns");
      result.pauses = await call("pauses", "whole");
      console.log(`# ${name}: the whole recording (one sentence, with pauses of 1.1 s, 0.84 s and 0.34 s): heard as ${JSON.stringify(result.pauses.heard)}, ${result.pauses.bargeIns} interruption(s)`);
      result.barge = (await call("turn", "jfk", { bargeAfterMs: 300, bargeWith: "jfk" })).barge;
      console.log(`# ${name}: the person speaks over the answer 300 ms into it: ${result.barge.fired ? `stopped ${result.barge.msFromSecondSpeechStart.toFixed(0)} ms after they began; sounds played after it ${result.barge.playedAfterCut}` : `not stopped (the answer ended by itself after ${result.barge.answerHadLeftMs?.toFixed(0)} ms)`}; then ${result.barge.stateAfter}`);
      assert.ok(result.barge.fired, "the person speaking over the answer stops it");
      assert.equal(result.barge.playedAfterCut, 0, "nothing is played after the person speaks over the answer");
      }
      await keep();

      // The answer's own echo in the microphone, 10 dB under what is played: alone, and with the person speaking over it.
      await call("synthesize", "stop", SAID_OVER);
      result.echo = {};
      for (const [label, o] of [["echo alone, unguarded", { guard: false }], ["echo alone, guarded", {}], ["loud echo alone (as loud as played), unguarded", { gain: 1, guard: false }], ["loud echo alone, guarded", { gain: 1 }], ["the person over the echo, unguarded", { person: "stop", guard: false, afterMs: 300 }], ["the person over the echo, guarded", { person: "stop", afterMs: 300 }], ["the person, no echo, guarded", { person: "stop", gain: 0 }]]) {
        const e = result.echo[label] = await call("echo", o);
        console.log(`# ${name}: ${label}: ${e.bargeIns} interruption(s), answer ${e.spokenToTheEnd ? "spoken to its end" : "cut"}; heard ${JSON.stringify(e.heard.slice(1))}; dropped as echo ${JSON.stringify(e.echoes)}; sent to the model ${JSON.stringify(e.asked.slice(1))}`);
      }
      // Not held where the page has one thread and is not isolated (AS=space): there the engines keep the page's one
      // thread busy while a sentence is made, the microphone's frames wait, and speech over the answer is noticed
      // late or not at all (docs/SPEECH-TO-SPEECH-TEST.md, section 10). Reported there, asserted here.
      if (!AS_SPACE) for (const k of ["echo alone, guarded", "loud echo alone, guarded"]) assert.equal(result.echo[k].asked.length, 1, "the answer's own voice is never sent to the model as the person's question");
      if (!AS_SPACE) assert.deepEqual(words(result.echo["the person, no echo, guarded"].asked[1] ?? ""), words(SAID_OVER), "what the person says over the answer is heard, and only that");
      // Over an echo as loud as this one (no echo cancellation at all) the answer's first words are heard under the
      // person's and transcribed with them ("What is the capital? Stop. That is not what I asked for.", measured):
      // what is held is that the person's own words reach the model. Reported above, each run.
      if (!AS_SPACE) assert.ok(result.echo["the person over the echo, guarded"].asked.slice(1).join(" ").toLowerCase().replace(/[^a-z ]+/g, "").includes("that is not what i asked for"), `the person over the echo: their words reach the model: ${JSON.stringify(result.echo["the person over the echo, guarded"].asked)}`);
      await keep();

      result.ide = await call("ide", "question", { answer: AGENT_ANSWER });
      const ide = result.ide;
      console.log(`# ${name}: the IDE's voice (voice ${ide.plan.tts}, scripted agent, first token after 400 ms, 40 words/s): heard ${JSON.stringify(ide.heard)} ${ide.ms.heard.toFixed(0)} ms after the end of speech, first audio ${ide.ms.firstAudio.toFixed(0)} ms; gaps ${JSON.stringify(ide.gapsMs.map(Math.round))}; heard back ${JSON.stringify(ide.heardBack)}`);
      assert.equal(ide.asked.answer, "ask", "the first press asks before anything is fetched");
      assert.equal(ide.started, "listening");
      assert.deepEqual(words(ide.heard), words(QUESTION));
      assert.match(ide.heardBack, /theorems/i);
      assert.equal(ide.typedSpoken, false, "a typed request is not spoken");
      assert.equal(ide.stopped, "stopped");
      if (process.env.PINNED === "1") {
        result.firstUse = await call("firstUse");
        const f = result.firstUse;
        console.log(`# ${name}: first use from the published sources: asked first ${JSON.stringify(f.asked)}; on yes ${(f.size / 1e6).toFixed(1)} MB fetched and verified in ${(f.fetchMs / 1000).toFixed(1)} s from ${JSON.stringify(f.hosts)}; with the network off it answers ${f.offline} in ${f.offlineMs.toFixed(0)} ms, the engines load in ${(f.loadMs / 1000).toFixed(1)} s and hear ${JSON.stringify(f.heard)}; the voice heard back ${JSON.stringify(f.saidBack)}`);
        assert.equal(f.asked[0], "ask"); assert.equal(f.answer, "run"); assert.equal(f.offline, "run");
        assert.deepEqual(words(f.heard), words(HUMAN_SAYS));
        await keep();
      }
      result.errors = errors;
      await keep();
      assert.deepEqual(errors, []);
    } finally { await keep(); await browser.close(); }
  });
}
