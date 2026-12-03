// The speech-to-speech test page (voice.html): the voice loop (voice.mjs) with its engines in this tab, each on the
// best hardware the machine has (voice-local.mjs), every state change decided by the voice kernel. Models come from
// test/.models (the files the tests use). Served by voice-dev.mjs, which isolates the page (COOP and COEP) for threads.
// Add ?cpu to the address to run everything on the CPU, for comparison.
import { onDemandOf, openKernels } from "./kernel.mjs";
import { openVoice } from "./voice.mjs";
import { FILES, openLocalVoice } from "./voice-local.mjs";
// ?voice=kokoro compares the voice that makes a piece whole; ?voice=<one of these> picks the streaming voice's own.
const STREAM_VOICES = ["alba", "azelma", "cosette", "eponine", "fantine", "javert", "jean", "marius"];
import { openAudio, openMicrophone, openSpeaker } from "./voice-audio.mjs";
import { echoGuard } from "./voice-echo.mjs";
import { labelOf } from "./store.mjs";

const $ = (id) => document.getElementById(id);
const M = "test/.models/";
const fetchBytes = async (p) => { const r = await fetch(p); if (!r.ok) throw new Error(`${p}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
const status = (text) => { $("status").textContent = text; };
const line = (cls, text) => { const p = document.createElement("p"); p.className = cls; p.textContent = text; $("log").prepend(p); return p; };
// Whole files only: a model still downloading is named, not loaded half.
const SIZES = { [FILES.llm]: 428730208 };

async function main() {
  status("Opening the kernels…");
  const pinned = await (await fetch("kernels/kernel.json")).json();
  const kernels = await openKernels({ holoBytes: await fetchBytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, fetchBytes) });
  for (const [f, size] of Object.entries(SIZES)) {
    const have = Number((await fetch(M + f, { method: "HEAD" })).headers.get("content-length") ?? 0);
    if (have !== size && f === FILES.llm) throw new Error(`the language model is still downloading (${(have / 1e6).toFixed(0)} of ${(size / 1e6).toFixed(0)} MB); reload when it is done`);
  }
  const engines = await openLocalVoice({ kernels, bytes: (k) => fetchBytes(M + FILES[k]), status, prefer: new URLSearchParams(location.search).has("cpu") ? "cpu" : "best", stream: new URLSearchParams(location.search).get("voice") === "kokoro" ? false : "auto", ...(STREAM_VOICES.includes(new URLSearchParams(location.search).get("voice")) ? { streamVoice: new URLSearchParams(location.search).get("voice") } : {}) });
  const { plan } = engines;
  $("engines").textContent = `Hearing: ${plan.hears}, ${plan.stt}, ${plan.threads} thread${plan.threads > 1 ? "s" : ""}. Voice: ${plan.voice}, ${plan.tts}, in ${plan.ttsIn}${plan.manners?.length ? `, also ${plan.manners.join(" and ")}` : ""}. Turn ends ${plan.turn}. Answer: ${plan.llm}. Loaded in ${(plan.loadMs / 1000).toFixed(1)} s.`;
  for (const n of plan.notes) line("note", n);

  // The speaker and the microphone (voice-audio.mjs, as the IDE's voice uses them).
  const ctx = await openAudio();
  const audio = openSpeaker(ctx);

  let answerLine = null;
  // The answer's own voice kept out of what is heard (voice-echo.mjs), as the IDE's voice does.
  const guard = echoGuard({ tts: engines.tts, stt: engines.stt, onEcho: (t) => line("note", `my own voice, not answered: ${t}`) });
  // Recordings kept on the person's yes (the voice word's keep), each by the BLAKE3 label of its samples, in this page's
  // memory until saved as one file: what was really heard, to replay through any transcriber (REPLAY in the e2e test).
  const kept = [];
  const keep = {
    consent: () => $("keep").checked,
    save: (samples, text) => {
      const pcm = Int16Array.from(samples, (x) => Math.max(-1, Math.min(1, x)) * 32767);
      const bytes = new Uint8Array(pcm.buffer);
      let bin = ""; for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
      kept.push({ label: labelOf(bytes), heard: text, seconds: samples.length / 16000, rate: 16000, pcm16: btoa(bin) });
      $("save").disabled = false; $("save").textContent = `Save ${kept.length} recording${kept.length > 1 ? "s" : ""}`;
    },
  };
  $("save").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ schema: "holospace/voice-recordings/1", recordings: kept })], { type: "application/json" }));
    a.download = "holospace-voice-recordings.json"; a.click(); URL.revokeObjectURL(a.href);
  };
  const v = openVoice({
    kernels, privacy: "local",
    vad: (frame) => (v?.state === "speaking" ? engines.bargeVad(frame) : engines.vad(frame)),
    stt: guard.stt, tts: guard.tts, audio, keep, ended: engines.ended,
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

  let mic = null;
  async function start() {
    const r = await v.press();
    if (r.answer !== "allow") { line("note", "the voice kernel did not open the microphone"); return; }
    mic = await openMicrophone(ctx, (frame) => v.feed(frame));
    $("talk").textContent = "Stop";
  }
  async function stop() {
    mic?.close(); mic = null;
    await v.release();
    $("talk").textContent = "Talk";
  }
  $("talk").disabled = false;
  $("talk").onclick = () => (mic ? stop() : start());
  status("Press Talk and speak. Press Stop to end.");
}

main().catch((e) => { status(`Failed: ${String(e?.message ?? e)}`); console.error(e); });
