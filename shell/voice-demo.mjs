// The speech-to-speech test page (voice.html): the voice loop (voice.mjs) with its engines in this tab, each on the
// best hardware the machine has (voice-local.mjs), every state change decided by the voice kernel. Models come from
// test/.models (the files the tests use). Served by voice-dev.mjs, which isolates the page (COOP and COEP) for threads.
// Add ?cpu to the address to run everything on the CPU, for comparison.
import { onDemandOf, openKernels } from "./kernel.mjs";
import { openVoice } from "./voice.mjs";
import { FILES, openLocalVoice } from "./voice-local.mjs";

const $ = (id) => document.getElementById(id);
const M = "test/.models/";
const fetchBytes = async (p) => { const r = await fetch(p); if (!r.ok) throw new Error(`${p}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
const status = (text) => { $("status").textContent = text; };
const line = (cls, text) => { const p = document.createElement("p"); p.className = cls; p.textContent = text; $("log").prepend(p); return p; };
// Whole files only: a model still downloading is named, not loaded half.
const SIZES = { [FILES.llm]: 428730208, [FILES.ttsGpu]: 325532232 };

async function main() {
  status("Opening the kernels…");
  const pinned = await (await fetch("kernels/kernel.json")).json();
  const kernels = await openKernels({ holoBytes: await fetchBytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, fetchBytes) });
  for (const [f, size] of Object.entries(SIZES)) {
    const have = Number((await fetch(M + f, { method: "HEAD" })).headers.get("content-length") ?? 0);
    if (have !== size && f === FILES.llm) throw new Error(`the language model is still downloading (${(have / 1e6).toFixed(0)} of ${(size / 1e6).toFixed(0)} MB); reload when it is done`);
  }
  const engines = await openLocalVoice({ bytes: (f) => fetchBytes(M + f), status, prefer: new URLSearchParams(location.search).has("cpu") ? "cpu" : "best" });
  const { plan } = engines;
  $("engines").textContent = `Voice activity and speech to text: ${plan.stt}, ${plan.threads} thread${plan.threads > 1 ? "s" : ""}. Voice: ${plan.tts}. Answer: ${plan.llm}. Loaded in ${(plan.loadMs / 1000).toFixed(1)} s.`;
  for (const n of plan.notes) line("note", n);

  // Playback: each sentence an AudioBuffer, played in turn; stop() silences at once (barge-in, release).
  const ctx = new AudioContext();
  let current = null;
  const audio = {
    play: (sound) => new Promise((resolve) => {
      if (!sound.samples.length) return resolve();
      const buffer = ctx.createBuffer(1, sound.samples.length, sound.rate);
      buffer.copyToChannel(sound.samples, 0);
      const src = ctx.createBufferSource();
      src.buffer = buffer; src.connect(ctx.destination);
      src.onended = () => { if (current?.src === src) current = null; resolve(); };
      current = { src, resolve };
      src.start();
    }),
    stop: () => { if (current) { try { current.src.stop(); } catch { /* ended */ } current.resolve(); current = null; } },
  };

  let answerLine = null;
  const v = openVoice({
    kernels, privacy: "local",
    vad: (frame) => (v?.state === "speaking" ? engines.bargeVad(frame) : engines.vad(frame)),
    stt: engines.stt, tts: engines.tts, audio,
    llm: (q) => engines.llm(q, { first: (ms) => { $("t-token").textContent = `${ms.toFixed(0)} ms`; } }),
    onEvent: (e) => {
      if (e.type === "state") { $("state").textContent = e.state; document.body.dataset.state = e.state; if (e.state === "thinking") { answerLine = line("answer", ""); $("t-token").textContent = "…"; } }
      if (e.type === "transcript") { line("you", e.text || "(nothing heard)"); $("t-stt").textContent = `${e.ms.toFixed(0)} ms`; }
      if (e.type === "sentence" && answerLine) answerLine.textContent += (answerLine.textContent ? " " : "") + e.text;
      if (e.type === "first-audio") $("t-audio").textContent = `${e.ms.toFixed(0)} ms`;
      if (e.type === "barge-in") line("note", "interrupted");
      if (e.type === "refused" || e.type === "error") line("note", `${e.type}: ${e.action ?? e.stage ?? ""} ${e.message ?? ""}`);
    },
  });

  // The microphone: 16 kHz frames of 512 samples from an AudioWorklet, the browser's echo cancellation on.
  let mic = null;
  const worklet = `class Cap extends AudioWorkletProcessor { constructor() { super(); this.r = sampleRate / 16000; this.p = 0; this.s = 0; this.c = 0; this.b = new Float32Array(512); this.n = 0; }
    process(inputs) { const x = inputs[0][0]; if (!x) return true; for (let i = 0; i < x.length; i++) { this.s += x[i]; this.c++; this.p += 1; if (this.p >= this.r) { this.p -= this.r; this.b[this.n++] = this.s / this.c; this.s = 0; this.c = 0; if (this.n === 512) { this.port.postMessage(this.b.slice()); this.n = 0; } } } return true; } }
    registerProcessor("cap", Cap);`;
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([worklet], { type: "text/javascript" })));
  async function start() {
    await ctx.resume();
    const r = await v.press();
    if (r.answer !== "allow") { line("note", "the voice kernel did not open the microphone"); return; }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    const src = ctx.createMediaStreamSource(stream);
    const node = new AudioWorkletNode(ctx, "cap");
    let busy = Promise.resolve();
    node.port.onmessage = (m) => { busy = busy.then(() => v.feed(m.data)); };
    src.connect(node);
    mic = { stream, src, node };
    $("talk").textContent = "Stop";
  }
  async function stop() {
    if (mic) { mic.src.disconnect(); mic.node.disconnect(); for (const t of mic.stream.getTracks()) t.stop(); mic = null; }
    await v.release();
    $("talk").textContent = "Talk";
  }
  $("talk").disabled = false;
  $("talk").onclick = () => (mic ? stop() : start());
  status("Press Talk and speak. Press Stop to end.");
}

main().catch((e) => { status(`Failed: ${String(e?.message ?? e)}`); console.error(e); });
