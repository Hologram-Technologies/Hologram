// The voice loop (docs/SPEECH-TO-SPEECH.md; huggingface/speech-to-speech in the tab): the person speaks, the loop hears
// them, transcribes, asks the model, and speaks the answer back, sentence by sentence, stopping the moment they speak
// again. Every state change is the turn word's (HK-72) and the microphone is the voice word's (HK-70), both in the voice
// kernel (model/foundation/voice/), opened only when the person first presses. This module holds no rule: it asks, and does.
//
// The engines are given: `vad` (voice activity: frames in, speech or silence out), `stt` (16 kHz audio to text),
// `llm` (a question to a stream of text, cancellable), `tts` (a sentence to audio), and `audio` (play and stop). In the
// tab they are pinned models on onnxruntime-web and the session's model; tests give stand-ins.
import { ask } from "./agent-kernel.mjs";

export const RATE = 16000;
export const PREROLL_MS = 500; // audio kept from before speech was detected, so the first words are not lost
// Over the answer, speech is detected later (it must be clearer and longer, 640 to 770 ms measured), so more is kept.
// 1,500 ms: the answer now begins with a piece of a few words, and its echo is told from speech only when the
// whole of that piece is heard (with 1,000 ms its first sound was lost and it was transcribed as "The cowr", measured).
export const PREROLL_OVER_ANSWER_MS = 1500;
export const MAX_QUESTION_S = 30;
export const KEPT_AT_ANSWER_MS = 200;
export const PARTIAL_MS = 1200; // how often the words so far are told while the person speaks, at most
export const LONG_SILENCE_MS = 1500; // the silence after which a turn ends even if what was said sounds unfinished
export const SOUNDS_FINISHED = 0.5; // the turn-end model's likelihood from which what was said sounds finished
export const ENDED_WITH_ANSWER_MS = 300; // sound over the answer that stops this soon after the answer was stopped stopped with it // what is kept of the sound before the answer's first, when the answer begins

/**
 * Pieces to speak, from a stream of text, each returned as soon as it may be said. The voice makes a piece whole, so
 * the first sound waits for the first piece: that one is the answer's first few words, not its first sentence.
 *
 * The first piece ends at the earliest of a sentence end, a clause end (a comma, a semicolon, a colon, a dash), or
 * `lead` whole words, moved on by up to two words so that it does not end on a word that leans on the next ("of",
 * "the", "is"). Every later piece ends at a sentence end; one that grows past its size with none is cut at its last
 * clause, or failing that at a word. The sizes grow (`grow`, then `long`): a short piece plays for a short time, and
 * the next must be made within it or there is silence in the middle of a sentence.
 */
const LEANS = new Set("a an the of to in on at for with and or but nor is are was were be been am as by from that this these those my your his her its our their it i you he she we they if so than then not no can will would could should may might must do does did has have had i'm it's you're we're they're that's there's very".split(" "));
const leans = (word) => LEANS.has(word.toLowerCase().replace(/[^a-z']/g, ""));
export function sentencer({ min = 12, lead = 3, long = 120, grow = [48, 80], slack = 24 } = {}) {
  let buf = "", said = 0;
  const SENTENCE = /([.!?…]+["')\]]*\s+|\n+)/;
  const CLAUSE = /[,;:—–]["')\]]*\s+/g;
  const sentence = (from) => { const m = SENTENCE.exec(buf.slice(from)); return m ? from + m.index + m[0].length : -1; };
  const lastClause = (from, most) => { let end = -1; for (const m of buf.matchAll(CLAUSE)) { const e = m.index + m[0].length; if (m.index >= from && e <= most) end = e; } return end; };
  // The first piece: whole words only (each followed by a space, so what punctuation it carries is known).
  const leading = () => {
    const words = [...buf.matchAll(/(\S+)(\s+)/g)];
    for (let k = 0; k < words.length && k < lead + 2; k += 1) {
      const end = words[k].index + words[k][0].length;
      if (/[,;:—–]["')\]]*$/.test(words[k][1])) return end;
      if (k + 1 >= lead && (!leans(words[k][1]) || k + 1 === lead + 2)) return end;
    }
    return -1;
  };
  // A later piece past its size, with no clause to end at: its last word within the size that does not lean on the next.
  const lastWord = (most) => {
    let end = -1;
    for (const m of buf.matchAll(/(\S+)(\s+)/g)) { const e = m.index + m[0].length; if (e > most) break; if (e >= min && !leans(m[1])) end = e; }
    return end;
  };
  return {
    push(text) {
      buf += text;
      const out = [];
      for (;;) {
        let end = sentence(1);
        if (said === 0) { const early = leading(); if (early > 0 && (end < 0 || early < end)) end = early; }
        else {
          // A sentence that ends a little past the size is left whole: a cut there would leave two or three words.
          const most = grow[said - 1] ?? long;
          if ((end < 0 || end > most + slack) && buf.length > most + slack) { const cut = lastClause(min, most); end = cut > 0 ? cut : lastWord(most) > 0 ? lastWord(most) : end; }
        }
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
 * How a sentence opens, for the manner word (HK-91): "glad" (good news), "sorry" (an apology or bad news), or "plain".
 * Told from its first words, because those are spoken before the rest of the sentence is written.
 */
const GLAD = /^(great|wonderful|excellent|congratulations|well done|awesome|fantastic|perfect|brilliant|good news)\b/i;
const SORRY = /^(sorry|i['’]?m sorry|i am sorry|unfortunately|i['’]?m afraid|i am afraid|oh no|my apologies|i apologi[sz]e)\b/i;
export const cueOf = (sentence) => { const s = String(sentence).trim(); return GLAD.test(s) ? "glad" : SORRY.test(s) ? "sorry" : "plain"; };

/**
 * A piece's sound with the quiet at its edges cut to `head` and `tail` milliseconds. The voice leaves a pause at each
 * end of whatever it makes; between two pieces of one sentence that pause would be heard as a break.
 */
export function trimmed(sound, { head = null, tail = null, floor = 0.01 } = {}) {
  const x = sound.samples, per = sound.rate / 1000;
  let a = 0, b = x.length;
  if (!x.some((v) => Math.abs(v) >= floor)) return sound;
  if (head !== null) { while (a < b && Math.abs(x[a]) < floor) a += 1; a = Math.max(0, a - Math.round(head * per)); }
  if (tail !== null) { while (b > a && Math.abs(x[b - 1]) < floor) b -= 1; b = Math.min(x.length, b + Math.round(tail * per)); }
  return a === 0 && b === x.length ? sound : { ...sound, samples: x.subarray(a, b) };
}

/**
 * A voice loop. `privacy` is the holospace's class; `remote` says whether stt or tts is a remote engine (then the voice
 * word decides it with the person's yes). Gives { press, release, feed, state, events }: press opens the loop on the
 * person's own action, feed takes 16 kHz Float32 frames from the microphone, release stops everything.
 */
// `keep`, if given, is { consent() → whether the person said yes to keeping recordings, save(samples, text) }: what
// was heard is kept only when the voice word allows it.
export function openVoice({ kernels, privacy = "open", vad, stt, llm, tts, audio, remote = { stt: false, tts: false }, keep = null, ended = null, partials = false, onEvent = () => {}, now = () => performance.now(), endMs = 500 }) {
  // `endMs`: the silence the detector waits for before it says a turn has ended (voice-engines.mjs openVad).
  // `ended`, if given: (samples) → how likely it is that what was said is finished (voice-turn.mjs). With it the end
  // word (HK-90) says when the turn is over: at the first pause after what sounds finished, and only at a long
  // silence after what does not. Without it a turn ends at the detector's silence, as before.
  let sounds = "unknown", asking = 0, holding = false, heldMs = 0;
  const forget = () => { sounds = "unknown"; asking += 1; holding = false; heldMs = 0; };
  let state = "idle";
  let consent = false;
  let heard = [], preroll = [], prerollSamples = 0, heardSamples = 0;
  let answer = null; // { cancel, done }
  let overAnswer = false; // whether what is being heard began while the answer was spoken
  let generation = 0; // a turn's number: what an older turn produces after it was interrupted is dropped
  // Transcribing ahead: at a short pause the words so far are transcribed while the detector waits out the rest of the
  // silence that ends a turn. If the silence holds, the transcript is ready when the turn ends; if the person goes on,
  // it is dropped. One transcription at a time: an engine does not run twice at once.
  let ahead = null, hearing = Promise.resolve();
  const transcribeOnce = (samples, opts) => { const run = hearing.catch(() => {}).then(() => stt(samples, opts)); hearing = run; return run; };
  // Live words: while the person speaks, what they have said so far is transcribed and told ("partial"), so the page
  // can show it as they go. Only where the transcriber is quick enough that a partial never holds back the final one:
  // one at a time, never in flight when a pause is heard, and only if the last took under a quarter of PARTIAL_MS.
  // Off unless asked for (`partials: true`): with it on, the end-to-end test lost a turn's transcript or its echo
  // check in two runs of two, and in none of two with it off (docs/SPEECH-TO-SPEECH-TEST.md, section 22). Not yet
  // explained.
  let partialAt = 0, partialBusy = false, lastSttMs = 0;
  const timedStt = async (samples, opts) => { const t = now(); try { return await transcribeOnce(samples, opts); } finally { lastSttMs = now() - t; } };
  function partial(turn) {
    if (!partials || partialBusy || overAnswer || lastSttMs > PARTIAL_MS / 4 || now() - partialAt < PARTIAL_MS) return;
    partialAt = now(); partialBusy = true;
    const samples = gathered();
    engineAllowed("transcribe", remote.stt).then((yes) => (yes ? timedStt(samples, { overAnswer: false }) : null))
      .then((text) => { if (text && turn === generation && state === "hearing") emit("partial", { text: String(text).trim(), utterance: turn }); })
      .catch(() => {}).finally(() => { partialBusy = false; });
  }
  const gathered = () => { const samples = new Float32Array(heardSamples); let at = 0; for (const f of heard) { samples.set(f, at); at += f.length; } return samples; };
  const marks = {};
  const emit = (type, data = {}) => onEvent({ type, state, at: now(), ...data });

  async function step(event) {
    const next = await ask(kernels, "turn", { state, event });
    if (next === "invalid" || next === "stay") return state;
    const from = state;
    state = next;
    emit("state", { from, event });
    if (next === "idle") { generation += 1; stopAnswer(); heard = []; preroll = []; heardSamples = prerollSamples = 0; consent = false; }
    if (next === "hearing" && (from === "speaking" || from === "thinking")) { generation += 1; stopAnswer(); marks.cut = now(); emit("barge-in", { from }); }
    if (next === "hearing") { heard = [...preroll]; heardSamples = prerollSamples; marks.speech = now(); overAnswer = from === "speaking"; ahead = null; }
    if (next === "idle") ahead = null;
    if (next !== from) forget();
    // What was heard before the answer's first sound is the turn that is over: with the answer now beginning within
    // a second, the end of the person's own question was still held, and was transcribed again as if said over the
    // answer ("What is the capital of", measured).
    // The last 200 ms is kept: a person who began to speak just as the answer did is still heard from their first
    // word ("Country can do for you" for "What your country can do for you", measured, with none kept).
    if (next === "speaking") { const most = (KEPT_AT_ANSWER_MS * RATE) / 1000; while (preroll.length && prerollSamples - preroll[0].length >= most) prerollSamples -= preroll.shift().length; }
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
    const samples = gathered();
    const early = ahead;
    heard = []; ahead = null;
    if (!(await engineAllowed("transcribe", remote.stt))) { emit("refused", { action: "transcribe" }); return step("error"); }
    let text = null;
    // What was transcribed ahead is the whole of it: nothing but silence was heard since.
    if (early) text = await early.text.catch(() => null);
    // An early transcript that came back empty is not taken as nothing said: the whole turn is transcribed again
    // (measured: 2.9 s of "What your country can do for you" once came back empty, and the turn was lost).
    if (typeof text === "string" && !text.trim()) text = null;
    // The transcriber is told when this began over the answer: what it hears then may be the answer's own echo.
    // And when what it hears stopped as the answer's sound was stopped (silence from within ENDED_WITH_ANSWER_MS of
    // the cut): a person goes on speaking past it, the answer's own echo cannot.
    const endedWithAnswer = overAnswer && marks.silence - endMs - (marks.cut ?? -Infinity) <= ENDED_WITH_ANSWER_MS;
    try { text = String(text ?? (await timedStt(samples, { overAnswer, endedWithAnswer }))).trim(); } catch (e) { emit("error", { stage: "stt", message: String(e?.message ?? e) }); return step("error"); }
    if (turn !== generation || state !== "transcribing") return;
    marks.text = now();
    emit("transcript", { text, ms: marks.text - marks.silence, ahead: early !== null, utterance: turn, seconds: samples.length / RATE });
    if (keep && (await ask(kernels, "voice", { principal: "person", action: "keep", engine: "local", privacy, consent: keep.consent() ? "person" : "none" })) === "allow") keep.save(samples, text);
    if (!text) return step("error");
    await step("text");
    if (state === "thinking") think(text, turn);
  }

  async function think(question, turn) {
    const split = sentencer();
    let spoken = 0, pending = Promise.resolve(), making = Promise.resolve(), cancelled = false, first = true, open = false;
    const ENDS = /[.!?…]["')\]]*$/, PAUSES = /[,;:—–]["')\]]*$/;
    const speakAllowed = await engineAllowed("speak", remote.tts);
    // Each sentence is made as soon as it is written, one after another, while the one before it plays: no sentence
    // waits for the last one's sound to end before its own is made.
    // A voice that gives its sound as it is made (tts.stream): each part is played as it comes, the next asked of the
    // speaker while the one before it plays, so the first sound waits for the first 240 ms of it and not for the piece.
    let tail = null; // the last sound given to the speaker
    // The manner a sentence is spoken in is the manner word's to say, asked at the sentence's first piece (by how it
    // opens) and kept to its end, so a sentence is not spoken in two manners.
    let mannerNow = Promise.resolve(null);
    const sayAsMade = (sentence) => {
      const box = { parts: [], over: false, wake: null };
      const off = () => cancelled || turn !== generation;
      if (!open) mannerNow = ask(kernels, "manner", { cue: cueOf(sentence), loaded: tts.manners?.length ? "yes" : "no" }).then((m) => (m === "own" || m === "invalid" ? null : m), () => null);
      open = !ENDS.test(sentence);
      const inManner = mannerNow;
      const made = (making = making.then(async () => {
        try { if (!off() && speakAllowed) for await (const part of tts.stream(sentence, { stopped: off, manner: await inManner })) { if (off()) break; box.parts.push(part); box.wake?.(); } }
        finally { box.over = true; box.wake?.(); }
      }));
      made.catch((e) => { if (!off()) emit("error", { stage: "tts", message: String(e?.message ?? e) }); });
      pending = pending.then(async () => {
        if (off()) return;
        if (!speakAllowed) { emit("refused", { action: "speak" }); return; }
        let counted = false;
        for (;;) {
          if (off()) return;
          if (!box.parts.length) { if (box.over) break; await new Promise((r) => { box.wake = r; }); box.wake = null; continue; }
          const sound = box.parts.shift();
          if (!sound?.samples?.length) continue;
          if (first) { first = false; marks.firstAudio = now(); emit("first-audio", { ms: marks.firstAudio - marks.silence, sentence }); await step("first"); }
          if (state !== "speaking") return;
          if (!counted) { counted = true; spoken += 1; }
          // Not waited for: the next part, and the next piece's first, are given to the speaker while this one
          // plays, so each begins on the sample where the one before it ends.
          tail = audio.play(sound);
          tail?.catch?.(() => {});
        }
      });
      return pending;
    };
    const say = (sentence) => {
      if (typeof tts.stream === "function") return sayAsMade(sentence);
      // A piece that does not end its sentence runs into the next: the quiet the voice leaves at that join is cut
      // (a short breath is left after a comma), so the two are heard as one.
      const after = open; open = !ENDS.test(sentence);
      const edges = { head: after ? 10 : null, tail: open ? (PAUSES.test(sentence) ? 120 : 30) : null };
      const made = (making = making.then(async () => { if (cancelled || turn !== generation || !speakAllowed) return null; const sound = await tts(sentence); return sound?.samples?.length ? trimmed(sound, edges) : sound; }));
      made.catch(() => {});
      pending = pending.then(async () => {
        if (cancelled || turn !== generation) return;
        if (!speakAllowed) { emit("refused", { action: "speak" }); return; }
        const sound = await made;
        if (cancelled || turn !== generation || !sound) return;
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
      await tail;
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
    const v = await vad(frame); // "speech" | "silence" | "pause" | "resume" | null (no change)
    if (state === "hearing") {
      heard.push(frame); heardSamples += frame.length;
      if (heardSamples > MAX_QUESTION_S * RATE) return step("silence");
      if (v === null && ahead === null) partial(generation);
    } else {
      preroll.push(frame); prerollSamples += frame.length;
      const most = (state === "speaking" ? PREROLL_OVER_ANSWER_MS : PREROLL_MS) * RATE / 1000;
      while (prerollSamples - preroll[0].length > most) prerollSamples -= preroll.shift().length;
    }
    if (state === "hearing" && !overAnswer) {
      if (v === "pause") {
        const samples = gathered();
        ahead = { text: engineAllowed("transcribe", remote.stt).then((yes) => (yes ? timedStt(samples, { overAnswer: false }) : null)) }; ahead.text.catch(() => {});
        if (ended) {
          // How what was said sounds, asked while the detector waits: if finished, the turn ends now, at the pause.
          const mine = (asking += 1);
          sounds = "unknown";
          Promise.resolve().then(() => ended(samples)).then(async (likely) => {
            if (mine !== asking || state !== "hearing") return;
            sounds = likely >= SOUNDS_FINISHED ? "finished" : "unfinished";
            emit("turn-end", { likely, sounds, quiet: "pause" });
            if ((await ask(kernels, "end", { quiet: "pause", sounds })) === "end" && mine === asking && state === "hearing") await step("silence");
          }).catch((e) => emit("error", { stage: "turn-end", message: String(e?.message ?? e) }));
        }
      } else if (v === "resume" || v === "speech") { ahead = null; forget(); }
      else if (v === "silence" && ended) {
        // The detector's silence ends the turn unless what was said sounds unfinished: then it is waited out.
        if ((await ask(kernels, "end", { quiet: "silence", sounds })) === "end") return step("silence");
        holding = true; heldMs = 0;
        emit("turn-end", { sounds, quiet: "silence", waiting: true });
        return state;
      } else if (holding) {
        heldMs += (frame.length / RATE) * 1000;
        if (endMs + heldMs >= LONG_SILENCE_MS) { holding = false; if ((await ask(kernels, "end", { quiet: "long", sounds })) === "end") return step("silence"); }
        return state;
      }
    }
    if (v === "speech") return step("speech");
    if (v === "silence") return step("silence");
    return state;
  }

  /**
   * The person's Stop: the answer being made or spoken ends at once and the loop listens again; the microphone stays
   * as it was. The turn word moves it (speaking is done; thinking ends as an error would).
   */
  async function hush() {
    if (state !== "speaking" && state !== "thinking") return state;
    generation += 1; stopAnswer();
    return step(state === "speaking" ? "done" : "error");
  }

  return Object.freeze({ press, release, feed, hush, get state() { return state; }, marks });
}
