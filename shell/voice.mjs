// The voice loop (docs/SPEECH-TO-SPEECH.md; huggingface/speech-to-speech in the tab): the person speaks, the loop hears
// them, transcribes, asks the model, and speaks the answer back, sentence by sentence, stopping the moment they speak
// again. Every state change is the turn word's (HK-72) and the microphone is the voice word's (HK-70), both in the voice
// kernel (voice/), opened only when the person first presses. This module holds no rule: it asks, and does.
//
// The engines are given: `vad` (voice activity: frames in, speech or silence out), `stt` (16 kHz audio to text),
// `llm` (a question to a stream of text, cancellable), `tts` (a sentence to audio), and `audio` (play and stop). In the
// tab they are pinned models on onnxruntime-web and the session's model; tests give stand-ins.
import { ask } from "./agent-kernel.mjs";

export const RATE = 16000;
export const PREROLL_MS = 300; // audio kept from before speech was detected, so the first syllable is not lost
export const MAX_QUESTION_S = 30;

/** Sentences from a stream of text: each returned as soon as it ends (. ! ? or a line break), the rest kept. */
// The first piece may end at a clause (a comma, a semicolon, a colon, a dash) once it is `first` characters long, so
// the answer's first sound waits for a clause, not a whole sentence; any later piece that grows past `long` characters
// with no sentence end yet is cut at its last clause, so no one piece keeps the voice waiting.
export function sentencer({ min = 12, first = 24, long = 120 } = {}) {
  let buf = "", said = 0;
  const CLAUSE = /[,;:—–]["')\]]*\s+/g;
  const clause = (s, from, earliest) => { let end = -1; for (const m of s.matchAll(CLAUSE)) if (m.index >= from) { end = m.index + m[0].length; if (earliest) break; } return end; };
  return {
    push(text) {
      buf += text;
      const out = [];
      for (;;) {
        const m = /([.!?…]+["')\]]*\s+|\n+)/.exec(buf.slice(min));
        let end = m ? min + m.index + m[0].length : -1;
        if (end < 0 && said === 0 && buf.length >= first) end = clause(buf, first - 1, true);
        if (end < 0 && buf.length > long) end = clause(buf, min, false);
        if (end < 0) break;
        const piece = buf.slice(0, end).trim();
        buf = buf.slice(end);
        if (piece) { out.push(piece); said += 1; }
      }
      return out;
    },
    flush() { const s = buf.trim(); buf = ""; return s ? [s] : []; },
  };
}

/**
 * A voice loop. `privacy` is the holospace's class; `remote` says whether stt or tts is a remote engine (then the voice
 * word decides it with the person's yes). Gives { press, release, feed, state, events }: press opens the loop on the
 * person's own action, feed takes 16 kHz Float32 frames from the microphone, release stops everything.
 */
export function openVoice({ kernels, privacy = "open", vad, stt, llm, tts, audio, remote = { stt: false, tts: false }, onEvent = () => {}, now = () => performance.now() }) {
  let state = "idle";
  let consent = false;
  let heard = [], preroll = [], prerollSamples = 0, heardSamples = 0;
  let answer = null; // { cancel, done }
  let generation = 0; // a turn's number: what an older turn produces after it was interrupted is dropped
  const marks = {};
  const emit = (type, data = {}) => onEvent({ type, state, at: now(), ...data });

  async function step(event) {
    const next = await ask(kernels, "turn", { state, event });
    if (next === "invalid" || next === "stay") return state;
    const from = state;
    state = next;
    emit("state", { from, event });
    if (next === "idle") { generation += 1; stopAnswer(); heard = []; preroll = []; heardSamples = prerollSamples = 0; consent = false; }
    if (next === "hearing" && (from === "speaking" || from === "thinking")) { generation += 1; stopAnswer(); emit("barge-in", { from }); }
    if (next === "hearing") { heard = [...preroll]; heardSamples = prerollSamples; marks.speech = now(); }
    if (next === "transcribing") transcribe(generation);
    return state;
  }
  function stopAnswer() { if (answer) { answer.cancel(); answer = null; } audio.stop(); }

  async function engineAllowed(action, isRemote) {
    const a = await ask(kernels, "voice", { principal: "person", action, engine: isRemote ? "remote" : "local", privacy, consent: consent ? "person" : "none" });
    return a === "allow";
  }

  async function transcribe(turn) {
    marks.silence = now();
    const samples = new Float32Array(heardSamples);
    let at = 0; for (const f of heard) { samples.set(f, at); at += f.length; }
    heard = [];
    if (!(await engineAllowed("transcribe", remote.stt))) { emit("refused", { action: "transcribe" }); return step("error"); }
    let text = "";
    try { text = String(await stt(samples)).trim(); } catch (e) { emit("error", { stage: "stt", message: String(e?.message ?? e) }); return step("error"); }
    if (turn !== generation || state !== "transcribing") return;
    marks.text = now();
    emit("transcript", { text, ms: marks.text - marks.silence });
    if (!text) return step("error");
    await step("text");
    if (state === "thinking") think(text, turn);
  }

  async function think(question, turn) {
    const split = sentencer();
    let spoken = 0, pending = Promise.resolve(), cancelled = false, first = true;
    const speakAllowed = await engineAllowed("speak", remote.tts);
    const say = (sentence) => {
      pending = pending.then(async () => {
        if (cancelled || turn !== generation) return;
        if (!speakAllowed) { emit("refused", { action: "speak" }); return; }
        const sound = await tts(sentence);
        if (cancelled || turn !== generation) return;
        if (first) { first = false; marks.firstAudio = now(); emit("first-audio", { ms: marks.firstAudio - marks.silence, sentence }); await step("first"); }
        if (state !== "speaking") return;
        spoken += 1;
        await audio.play(sound);
      });
      return pending;
    };
    const stream = llm(question);
    answer = { cancel: () => { cancelled = true; stream.cancel?.(); } };
    try {
      for await (const piece of stream) {
        if (cancelled || turn !== generation) break;
        for (const s of split.push(piece)) { emit("sentence", { text: s }); say(s); }
      }
      if (!cancelled && turn === generation) for (const s of split.flush()) { emit("sentence", { text: s }); say(s); }
      await pending;
    } catch (e) {
      if (!cancelled) { emit("error", { stage: "llm", message: String(e?.message ?? e) }); return step("error"); }
    }
    if (!cancelled && turn === generation && state === "speaking") { answer = null; await step("done"); }
    else if (!cancelled && turn === generation && state === "thinking" && spoken === 0) { answer = null; await step("error"); }
  }

  /** The person's press: the voice word decides whether the microphone opens; the turn word moves the loop. */
  async function press() {
    consent = true;
    if (!(await engineAllowed("listen", false))) { consent = false; return { answer: "refused", state }; }
    await step("press");
    return { answer: "allow", state };
  }
  const release = () => step("release");

  /** A frame of 16 kHz audio from the microphone. Kept while the person is heard; the detector says when they start and stop. */
  async function feed(frame) {
    if (state === "idle") return state; // the microphone is closed: nothing is kept
    const v = await vad(frame); // "speech" | "silence" | null (no change)
    if (state === "hearing") {
      heard.push(frame); heardSamples += frame.length;
      if (heardSamples > MAX_QUESTION_S * RATE) return step("silence");
    } else {
      preroll.push(frame); prerollSamples += frame.length;
      while (prerollSamples - preroll[0].length > PREROLL_MS * RATE / 1000) prerollSamples -= preroll.shift().length;
    }
    if (v === "speech") return step("speech");
    if (v === "silence") return step("silence");
    return state;
  }

  return Object.freeze({ press, release, feed, get state() { return state; }, marks });
}
