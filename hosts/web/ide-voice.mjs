// Voice for the IDE's agent (docs/SPEECH-TO-SPEECH.md): talk to the agent, hear its answer. The IDE draws one button;
// this holospace page holds the microphone, the engines and the speaker, because the IDE is walled off in its own
// origin and its panel may not open a microphone or run the models. Over holospace-ide/1 (ide-bridge.mjs):
//   ai.voice { action: "start", approval }  the person's press: fetches the voice once (with their yes), opens the
//                                           microphone, and listens. Answers "listening", or "ask" with the size.
//   ai.voice { action: "stop" }             the person's press again: everything stops, the microphone closes.
//   ai.voice { action: "hush" }             the person's Stop on the agent: the spoken answer ends at once, the
//                                           microphone stays open and the loop listens again.
//   events { stream: 0, kind: "voice", ... } the loop's state, what was heard ("heard": the IDE sends it to the agent
//                                           as the person's message, marked voice), the words so far while the person
//                                           speaks ("partial", replaced by "heard"), how loud the microphone is while it
//                                           listens ("level", 0 to 1, at most 10 a second), and loading progress.
// A request marked voice (ai.chat or ai.run with voice: true) has its streamed text spoken, sentence by sentence; the
// person speaking over it stops the speech (the agent's work goes on, on its branch). Nothing here decides: the voice
// kernel does. The voice word opens the microphone only on the person's press, the turn word moves the loop
// (voice.mjs), the relay word (HK-73) says what is sent to the agent and what is spoken, and the place word (HK-74)
// where each engine runs (voice-local.mjs).
import { ask } from "./agent-kernel.mjs";
import { openVoice } from "./voice.mjs";
import { openLocalVoice, textStream } from "./voice-local.mjs";
import { openPinnedVoice } from "./voice-models.mjs";
import { openAudio, openMicrophone, openSpeaker } from "./voice-audio.mjs";
import { voiceDock } from "./voice-dock.mjs";
import { echoGuard } from "./voice-echo.mjs";

export const VOICE_STREAM = 0;
export const LEVELS_PER_S = 10;

/**
 * `kernels`, `store`, `fetch`: as for any pinned model. `privacy`: the holospace's class. `parts` replaces how files,
 * engines and audio are opened (a test's scripted ones). Gives { call(args, notify), speak(args), close() }.
 */
const PARTS = { pinned: openPinnedVoice, local: openLocalVoice, audio: openAudio, microphone: openMicrophone, speaker: openSpeaker, dock: voiceDock };
export function ideVoice({ kernels, store, fetch = globalThis.fetch, privacy = "private", tables = "models/", parts = {} }) {
  const use = { ...PARTS, ...parts };
  let tell = () => {};
  let engines = null, opening = null, loop = null, ctx = null, mic = null, speaker = null;
  let heardAt = null; // the utterance the last transcript was of
  let waiting = null; // the answer the loop is waiting for: a textStream, until a request marked voice takes it
  const say = (value) => tell({ stream: VOICE_STREAM, kind: "voice", ...value });
  const relay = (facts) => ask(kernels, "relay", facts);
  // One thing sounds at a time (voice-dock.mjs): the framing page is told while the voice sounds, and when it says
  // another source has begun the spoken answer ends at once, as at the person's Stop; the microphone stays as it was.
  const hush = async () => { waiting?.cancel(); waiting = null; await loop?.hush(); };
  const dock = use.dock({ onPause: () => { hush().catch(() => {}); } });

  async function open(approval) {
    const files = await use.pinned({ kernels, store, fetch, approval, tables, quick: true });
    if (files.answer !== "run") return files;
    // Staged (the first use): the smaller transcriber and the CPU's voice now, so the person can talk within seconds.
    engines = await use.local({ kernels, bytes: files.bytes, answer: false, status: (text) => say({ event: "loading", text }), ...(files.staged ? { large: false, stream: false } : {}) });
    ctx = await use.audio();
    speaker = use.speaker(ctx);
    loop = loopOn(engines);
    say({ event: "ready", plan: engines.plan });
    if (files.staged) upgradeLater(files);
    return { answer: "run" };
  }

  // The rest arrives while the person talks: its engines are opened beside the first, and swapped in at the first
  // moment the loop is only listening (never in the middle of a turn). Where they do not open, the first stay.
  function upgradeLater(files) {
    (async () => {
      const bytes = await files.upgrade();
      say({ event: "loading", text: "Getting the better voice and hearing ready…", behind: true });
      const better = await use.local({ kernels, bytes, answer: false, status: () => {} });
      while (loop && !["listening", "idle"].includes(loop.state)) await new Promise((r) => setTimeout(r, 200));
      if (!loop) { await better.exit?.(); return; }
      const was = engines, listening = loop.state === "listening";
      const old = loop;
      engines = better;
      loop = loopOn(better);
      await old.release();
      if (listening) await loop.press();
      await was.exit?.();
      say({ event: "ready", plan: better.plan, upgraded: true });
    })().catch((error) => say({ event: "loading", text: `The better voice did not open (${String(error?.message ?? error).slice(0, 80)}); the first stays.`, behind: true }));
  }

  function loopOn(engines) {
    // The answer's own voice is kept out of what the person is heard to say (voice-echo.mjs): what is heard over the
    // answer and is the answer's own words is dropped.
    const guard = echoGuard({ tts: engines.tts, stt: engines.stt, onEcho: () => say({ event: "state", state: "listening", note: "its own voice, not sent" }) });
    const made = openVoice({
      kernels, privacy,
      vad: (frame) => (made.state === "speaking" ? engines.bargeVad(frame) : engines.vad(frame)),
      stt: guard.stt, tts: guard.tts, audio: speaker, ended: engines.ended ?? null,
      // What was heard goes to the IDE, which sends it to the agent as the person's own message; the agent's answer
      // comes back through speak(), into this stream.
      llm: (question) => {
        waiting?.cancel();
        const answer = textStream({ onCancel: () => { if (waiting === answer) waiting = null; } });
        waiting = answer;
        relay({ step: "heard", mark: "voice", waiting: "yes", text: question.trim() ? "some" : "empty" }).then((r) => {
          if (r === "send" && waiting === answer) say({ event: "heard", text: question, at: heardAt }); else answer.cancel();
        });
        return answer;
      },
      onEvent: (e) => {
        // Only the loop in use reports: one let go at a swap says nothing (its "idle" would turn the button off).
        if (made !== loop) return;
        // The words so far, while the person speaks: the panel may show them as they go; "heard" replaces them.
        // `at` names the utterance: the panel drops a partial older than what it shows, and "heard" carries the same.
        if (e.type === "partial") return say({ event: "partial", text: e.text, at: e.utterance });
        if (e.type === "transcript") heardAt = e.utterance;
        if (e.type === "state") dock.sounding(e.state === "speaking");
        if (e.type === "state") say({ event: "state", state: e.state });
        else if (e.type === "transcript" && !e.text) say({ event: "state", state: "listening", note: "nothing heard" });
        else if (e.type === "refused" || e.type === "error") say({ event: "error", message: `${e.stage ?? e.action ?? ""} ${e.message ?? ""}`.trim() });
      },
    });
    return made;
  }

  async function start(approval) {
    if (!loop) {
      opening ??= open(approval).finally(() => { opening = null; });
      const opened = await opening;
      if (opened.answer !== "run") return { answer: opened.answer, size: opened.size ?? 0 };
    }
    if (mic) return { answer: "listening" };
    const pressed = await loop.press();
    if (pressed.answer !== "allow") return { answer: pressed.answer };
    try { mic = await use.microphone(ctx, (frame) => { level(frame); return loop?.feed(frame); }); }
    catch (error) { await loop.release(); return { answer: "refuse", message: `the microphone did not open: ${error?.message ?? error}` }; }
    return { answer: "listening", plan: engines.plan };
  }

  // How loud the microphone is, for the panel's ring: 0 to 1, at most LEVELS_PER_S a second, only while it listens.
  let levelAt = 0, peak = 0;
  function level(frame) {
    let sum = 0; for (let i = 0; i < frame.length; i += 1) sum += frame[i] * frame[i];
    peak = Math.max(peak, Math.sqrt(sum / Math.max(1, frame.length)));
    const t = Date.now();
    if (t - levelAt < 1000 / LEVELS_PER_S || !["listening", "hearing"].includes(loop?.state)) return;
    // Speech sits between about 0.01 and 0.3 in RMS: shown on a scale of decibels from -50 to -10.
    const value = Math.max(0, Math.min(1, (20 * Math.log10(Math.max(peak, 1e-6)) + 50) / 40));
    levelAt = t; peak = 0;
    say({ event: "level", value: Math.round(value * 100) / 100 });
  }

  async function stop() {
    mic?.close(); mic = null;
    waiting?.cancel(); waiting = null;
    await loop?.release();
    dock.sounding(false);
    return { answer: "stopped" };
  }

  return {
    /** ai.voice from the IDE; `notify` is the channel's event sender, kept for the loop's later events. */
    async call(args = {}, notify = null) {
      if (notify) tell = notify;
      if (args.action === "start") return start(args.approval === true);
      if (args.action === "stop") return stop();
      if (args.action === "hush") { await hush(); return { answer: mic ? "listening" : "stopped" }; }
      throw Object.assign(new Error(`ai.voice: no action ${JSON.stringify(args.action)}`), { code: "ide.refused" });
    },
    /**
     * For an agent request: where its streamed text goes, each piece spoken only when the relay word says speak (a
     * spoken request, the loop still waiting for it). `mark` is "voice" or "typed". Null while the loop waits for none.
     */
    speak({ mark = "typed" } = {}) {
      const into = waiting;
      if (!into) return null;
      if (mark === "voice") waiting = null; // this request answers the question the loop is waiting on
      let chain = Promise.resolve(), over = false;
      const waitingNow = () => (!over && (mark !== "voice" || !into.over) ? "yes" : "no");
      return {
        text: (t) => { chain = chain.then(async () => { if ((await relay({ step: "answer", mark, waiting: waitingNow(), text: String(t).trim() ? "some" : "empty" })) === "speak") into.push(t); }); },
        done: () => { chain = chain.then(() => { over = true; if (mark === "voice") into.end(); }); },
      };
    },
    async close() { await stop(); dock.close(); await ctx?.close?.(); },
  };
}
