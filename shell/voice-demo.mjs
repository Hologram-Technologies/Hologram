// The speech-to-speech test page (voice.html): the voice loop (voice.mjs) with its engines in this tab, each on the
// best hardware the machine has (voice-local.mjs), every state change of the voice decided by the voice kernel. Models
// come from test/.models (the files the tests use). Served by voice-dev.mjs, which isolates the page (COOP and COEP)
// for threads. Add ?cpu to the address to run everything on the CPU, for comparison.
//
// The page itself is a host for its model, ui/app/src/VoicePage.lex.tex, asked through the ui kernel's talk word: the
// model decides the page's phase and status line, the Talk button, the save button, and which effect comes next
// (press the voice, open the microphone, stop, start an answer). The host reads facts for it (the language model is
// whole, the voice kernel allowed the microphone, a transcript is empty), carries out the effect its view names and
// draws the view, and draws the voice's own events as they come.
import { openTalk } from "./desk-kernel.mjs";
import { sayFrom, sender } from "./page-word.mjs";
import { TALK_CODES, TALK_SAYS } from "./ui-surfaces.mjs";

const { on: ON, do: DO } = TALK_CODES;
export const talkSay = sayFrom(TALK_SAYS);
/** The talk word's view, by name. */
export const talkView = ([phase, status, why, talk, talkEnabled, save, saveEnabled, kept, effect, line]) => ({ phase, status, why, talk, talkEnabled, save, saveEnabled, kept, effect, line });

/**
 * The page: `$` finds its elements, `line(cls, text)` adds a line to the log, `body` takes the voice's state,
 * `ask` is the talk word, and the loop's parts: `openKernels()`, `sized()` ({ whole, have, size } of the language
 * model, in MB), `openEngines(kernels, status)`, `openAudio()`, `openVoice({ engines, kernels, ctx, audio, keep,
 * onFirstToken, onEcho, onEvent })` and `openMicrophone(ctx, feed)`. Returns { state, settled, kept }.
 */
export function voicePage({ $, line, body = globalThis.document?.body, ask = openTalk(), openKernels, sized, openEngines, openAudio, openVoice, openMicrophone }) {
  const fill = { status: "", error: "", have: "", size: "" };
  const words = sender({ word: "talk", codes: TALK_CODES, ask, view: talkView, draw: (view) => {
    const error = view.why ? talkSay(view.why, fill) : fill.error;
    $("status").textContent = talkSay(view.status, { status: fill.status, error });
    $("talk").textContent = talkSay(view.talk);
    $("talk").disabled = !view.talkEnabled;
    if (view.save) $("save").textContent = talkSay(view.save, { n: view.kept });
    $("save").disabled = !view.saveEnabled;
  } });
  const kept = [];
  let answerLine = null;
  let mic = null;

  const started = (async () => {
    try {
      await words.send(ON.look);
      const kernels = await openKernels();
      const size = await sized();
      Object.assign(fill, { have: size.have, size: size.size });
      if ((await words.send(ON.sized, size.whole ? 1 : 0)).phase !== TALK_CODES.phase.opening) return;
      const status = (text) => { fill.status = text; words.send(ON.status).catch(() => {}); };
      const engines = await openEngines(kernels, status);
      const { plan } = engines;
      $("engines").textContent = `Hearing: ${plan.hears}, ${plan.stt}, ${plan.threads} thread${plan.threads > 1 ? "s" : ""}. Voice: ${plan.voice}, ${plan.tts}, in ${plan.ttsIn}${plan.manners?.length ? `, also ${plan.manners.join(" and ")}` : ""}. Turn ends ${plan.turn}. Answer: ${plan.llm}. Loaded in ${(plan.loadMs / 1000).toFixed(1)} s.`;
      for (const n of plan.notes) line("note", n);
      const { ctx, audio } = await openAudio();
      // Recordings kept on the person's yes (the voice word's keep), each by the BLAKE3 label of its samples, in this
      // page's memory until saved as one file: what was really heard, to replay through any transcriber.
      const keep = { consent: () => $("keep").checked, save: (recording) => { kept.push(recording); words.send(ON.kept).catch(() => {}); } };
      const v = await openVoice({ engines, kernels, ctx, audio, keep,
        onFirstToken: (ms) => { $("t-token").textContent = `${ms.toFixed(0)} ms`; },
        onEcho: (t) => line("note", `my own voice, not answered: ${t}`),
        onEvent: (e) => {
          if (e.type === "state") {
            $("state").textContent = e.state; body.dataset.state = e.state;
            if (e.state === "thinking") words.send(ON.thinking).then((view) => { if (view.effect === DO.answer) { answerLine = line("answer", ""); $("t-token").textContent = "…"; } }, () => {});
          }
          if (e.type === "partial") { $("state").textContent = `hearing: ${e.text}…`; }
          if (e.type === "transcript") { words.send(ON.heard, e.text ? 0 : 1).then((view) => line("you", view.line ? talkSay(view.line) : e.text), () => {}); $("t-stt").textContent = `${e.ms.toFixed(0)} ms`; }
          // A sentence goes to the answer the model started, after every event before it is answered.
          if (e.type === "sentence") words.settled().then(() => { if (answerLine) answerLine.textContent += (answerLine.textContent ? " " : "") + e.text; });
          if (e.type === "first-audio") $("t-audio").textContent = `${e.ms.toFixed(0)} ms`;
          if (e.type === "barge-in") words.send(ON.bargeIn).then((view) => { if (view.line) line("note", talkSay(view.line)); }, () => {});
          if (e.type === "refused" || e.type === "error") line("note", `${e.type}: ${e.action ?? e.stage ?? ""} ${e.message ?? ""}`);
        } });
      $("save").onclick = () => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([JSON.stringify({ schema: "holospace/voice-recordings/1", recordings: kept })], { type: "application/json" }));
        a.download = "holospace-voice-recordings.json"; a.click(); URL.revokeObjectURL(a.href);
      };
      $("talk").onclick = async () => {
        const view = await words.send(ON.press);
        if (view.effect === DO.press) {
          const r = await v.press();
          const pressed = await words.send(ON.pressed, r.answer === "allow" ? 1 : 0);
          if (pressed.line) line("note", talkSay(pressed.line));
          if (pressed.effect === DO.openMic) mic = await openMicrophone(ctx, (frame) => v.feed(frame));
        }
        if (view.effect === DO.stop) {
          mic?.close(); mic = null;
          await v.release();
          await words.send(ON.stopped);
        }
      };
      await words.send(ON.ready);
    } catch (e) {
      fill.error = String(e?.message ?? e);
      await words.send(ON.failed).catch(() => {});
      console.error(e);
    }
  })();
  return { state: words.last, settled: async () => { await started; await words.settled(); }, kept };
}

if (typeof document === "object" && typeof document.getElementById === "function" && document.getElementById("talk")) {
  const [{ onDemandOf, openKernels }, { openVoice }, { FILES, STREAM_VOICES, openLocalVoice }, { openAudio, openMicrophone, openSpeaker }, { echoGuard }, { labelOf }] = await Promise.all([
    import("./kernel.mjs"), import("./voice.mjs"), import("./voice-local.mjs"), import("./voice-audio.mjs"), import("./voice-echo.mjs"), import("./store.mjs")]);
  const M = "test/.models/";
  const fetchBytes = async (p) => { const r = await fetch(p); if (!r.ok) throw new Error(`${p}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
  // Whole files only: a model still downloading is named, not loaded half.
  const LLM_BYTES = 428730208;
  const asked = new URLSearchParams(location.search);
  voicePage({
    $: (id) => document.getElementById(id),
    line: (cls, text) => { const p = document.createElement("p"); p.className = cls; p.textContent = text; document.getElementById("log").prepend(p); return p; },
    openKernels: async () => {
      const pinned = await (await fetch("kernels/kernel.json")).json();
      return openKernels({ holoBytes: await fetchBytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, fetchBytes) });
    },
    sized: async () => {
      const have = Number((await fetch(M + FILES.llm, { method: "HEAD" })).headers.get("content-length") ?? 0);
      return { whole: have === LLM_BYTES, have: (have / 1e6).toFixed(0), size: (LLM_BYTES / 1e6).toFixed(0) };
    },
    // ?voice=kokoro compares the voice that makes a piece whole; ?voice=<one of STREAM_VOICES> picks the streaming voice's own.
    openEngines: (kernels, status) => openLocalVoice({ kernels, bytes: (k) => fetchBytes(M + FILES[k]), status, prefer: asked.has("cpu") ? "cpu" : "best", stream: asked.get("voice") === "kokoro" ? false : "auto", ...(STREAM_VOICES.includes(asked.get("voice")) ? { streamVoice: asked.get("voice") } : {}) }),
    // The speaker and the microphone (voice-audio.mjs, as the IDE's voice uses them).
    openAudio: async () => { const ctx = await openAudio(); return { ctx, audio: openSpeaker(ctx) }; },
    openVoice: async ({ engines, kernels, audio, keep, onFirstToken, onEcho, onEvent }) => {
      // The answer's own voice kept out of what is heard (voice-echo.mjs), as the IDE's voice does.
      const guard = echoGuard({ tts: engines.tts, stt: engines.stt, onEcho });
      const save = (samples, text) => {
        const pcm = Int16Array.from(samples, (x) => Math.max(-1, Math.min(1, x)) * 32767);
        const bytes = new Uint8Array(pcm.buffer);
        let bin = ""; for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
        keep.save({ label: labelOf(bytes), heard: text, seconds: samples.length / 16000, rate: 16000, pcm16: btoa(bin) });
      };
      const v = openVoice({
        kernels, privacy: "local",
        vad: (frame) => (v?.state === "speaking" ? engines.bargeVad(frame) : engines.vad(frame)),
        stt: guard.stt, tts: guard.tts, audio, keep: { consent: keep.consent, save }, ended: engines.ended,
        llm: (q) => engines.llm(q, { first: onFirstToken }),
        onEvent,
      });
      return v;
    },
    openMicrophone,
  });
}
