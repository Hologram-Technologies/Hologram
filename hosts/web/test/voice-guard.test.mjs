// What keeps the answer's own voice out of what the person is heard to say (voice-echo.mjs), and what the loop does
// around it (voice.mjs): the transcriber is told when a question began over the answer, more audio is kept from before
// an interruption, each sentence is made while the one before it plays, and a recording is kept only on the person's
// yes (the voice word's keep). Measured grounds: docs/SPEECH-TO-SPEECH-TEST.md, section 9.
import assert from "node:assert/strict";
import test from "node:test";
import { echoGuard, isEcho, stoppedWithAnswer, withoutEchoAtStart } from "../voice-echo.mjs";
import { PARTIAL_MS, PREROLL_MS, PREROLL_OVER_ANSWER_MS, openVoice } from "../voice.mjs";
import { MICROPHONE } from "../voice-audio.mjs";
import { kernels } from "./helpers.mjs";

const SAID = "The capital of France is Paris. It lies on the river Seine, in the north of the country.";
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const until = async (f, ms = 3000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error("timed out"); await wait(2); } };

test("the answer's own words are echo; a person's are not, and one or two words never are", () => {
  assert.equal(isEcho("the capital of France is Paris", SAID), true);
  assert.equal(isEcho("It lies on the river sane in the north", SAID), true, "a word misheard does not hide it");
  assert.equal(isEcho("Stop, that is not what I asked for.", SAID), false);
  assert.equal(isEcho("Paris", SAID), false, "a word the person repeats is theirs");
  assert.equal(isEcho("the capital", SAID), false);
  assert.equal(isEcho("But the capital.", SAID), true, "three or four words with one misheard, a long word among them: the echo of the answer's first words");
  assert.equal(isEcho("No, not that", SAID), false);
  assert.equal(isEcho("The cap", SAID), true, "a last word cut short is sound that was stopped: the answer's own");
  assert.equal(isEcho("The cowr", SAID), true);
  assert.equal(isEcho("What the cap", SAID), true);
  assert.equal(isEcho("What if the cap", SAID), true);
  assert.equal(isEcho("Wait, what cap", SAID), false, "a word cut short alone is not enough");
  assert.equal(isEcho("The captain.", SAID), true, "another word that begins as the answer's does");
  assert.equal(isEcho("Stop the", SAID), false);
  assert.equal(isEcho("What is the capital of France?", SAID), true, "the answer's echo as it is transcribed: four of six words the answer's, in order");
  assert.equal(isEcho("What is the weather in Oslo today?", SAID), false);
  assert.equal(isEcho("No, wait", SAID), false);
  assert.equal(isEcho("is it the one", SAID), false, "short words the answer also has are not enough");
  assert.equal(isEcho("the capital of France is Paris", ""), false, "nothing was spoken: nothing is echo");
});

test("the answer's words at the beginning of what was heard are taken off, and nothing else", () => {
  assert.equal(withoutEchoAtStart("capital of Frank. Stop. That is not what I asked for.", SAID), "Stop. That is not what I asked for.");
  assert.equal(withoutEchoAtStart("Stop, that is not what I asked for.", SAID), "Stop, that is not what I asked for.");
  assert.equal(withoutEchoAtStart("In the north of the country? Which country?", SAID), "Which country?");
  assert.equal(withoutEchoAtStart("of what?", SAID), "of what?", "one word is not a run");
  assert.equal(withoutEchoAtStart("Is Paris", SAID), "Is Paris", "it never takes everything: that is isEcho's to say");
  assert.equal(withoutEchoAtStart("The cap stop? That is not what I asked for.", SAID), "stop? That is not what I asked for.", "the answer's word cut short is the answer's");
});

test("the guard answers nothing for the answer's echo over the answer, and never touches what was not over it", async () => {
  const echoes = [];
  let heard = "the capital of France is Paris";
  const g = echoGuard({ tts: async (s) => ({ said: s }), stt: async () => heard, onEcho: (t) => echoes.push(t) });
  assert.equal(await g.stt(new Float32Array(1), { overAnswer: true }), heard, "nothing spoken yet: it is the person's");
  await g.tts("The capital of France is Paris.");
  assert.equal(await g.stt(new Float32Array(1), { overAnswer: true }), "");
  assert.equal(await g.stt(new Float32Array(1), { overAnswer: false }), heard, "said after the answer ended, it is the person's own");
  heard = "capital of Frank. Stop. That is not what I asked for.";
  assert.equal(await g.stt(new Float32Array(1), { overAnswer: true }), "Stop. That is not what I asked for.");
  assert.deepEqual(echoes, ["the capital of France is Paris", "capital of Frank."]);
});

test("what was spoken long ago is forgotten", async () => {
  let t = 0;
  const g = echoGuard({ tts: async () => ({}), stt: async () => "the capital of France is Paris", windowMs: 1000, now: () => t });
  await g.tts("The capital of France is Paris.");
  t = 5000;
  assert.equal(await g.stt(new Float32Array(1), { overAnswer: true }), "the capital of France is Paris");
});

/** The loop with stand-ins: the detector follows a script of frames, the answer is three sentences. */
function rig({ script, playMs = 0, ttsMs = 0, keep = null }) {
  let n = 0;
  const log = [], sttCalls = [];
  const voice = openVoice({
    kernels, privacy: "open", keep,
    vad: async () => script[n++] ?? null,
    stt: async (samples, opts) => { sttCalls.push({ samples: samples.length, ...opts }); return "Where is Redwood copied?"; },
    llm: () => ({ cancel() {}, async *[Symbol.asyncIterator]() { yield "Redwood is copied every night. It goes to the Glacier vault in Oslo. That is all."; } }),
    tts: async (s) => { log.push(`make ${s[0]}`); if (ttsMs) await wait(ttsMs); return { s }; },
    audio: { play: async (a) => { log.push(`play ${a.s[0]}`); if (playMs) await wait(playMs); log.push(`end ${a.s[0]}`); }, stop() {} },
  });
  return { voice, log, sttCalls };
}
const frame = () => new Float32Array(512);

test("each sentence is made while the one before it plays", async () => {
  const { voice, log } = rig({ script: { 2: "speech", 8: "silence" }, playMs: 60, ttsMs: 10 });
  await voice.press();
  for (let i = 0; i < 10; i += 1) await voice.feed(frame());
  await until(() => log.includes("end T"));
  assert.ok(log.indexOf("make e") < log.indexOf("end R"), `the second piece was made before the first ended: ${log.join(", ")}`);
  assert.ok(log.indexOf("make I") < log.indexOf("end e") && log.indexOf("make T") < log.indexOf("end I"), "and each after it before the one before it ended");
  assert.deepEqual(log.filter((l) => l.startsWith("play")), ["play R", "play e", "play I", "play T"], "played in order");
  await voice.release();
});

test("the transcriber is told when the question began over the answer, and more is kept from before it", async () => {
  const { voice, sttCalls } = rig({ script: { 2: "speech", 8: "silence", 60: "speech", 70: "silence" }, playMs: 4000 });
  await voice.press();
  for (let i = 0; i < 10; i += 1) await voice.feed(frame());
  await until(() => voice.state === "speaking");
  for (let i = 10; i < 72; i += 1) await voice.feed(frame());
  await until(() => sttCalls.length === 2);
  assert.equal(sttCalls[0].overAnswer, false);
  assert.equal(sttCalls[1].overAnswer, true);
  assert.ok(PREROLL_OVER_ANSWER_MS >= 800 && PREROLL_OVER_ANSWER_MS > PREROLL_MS, "over the answer speech is detected after 640 to 770 ms");
  assert.ok(sttCalls[1].samples > sttCalls[0].samples + 4000, `more audio from before the interruption (${sttCalls[1].samples} against ${sttCalls[0].samples} samples)`);
  await voice.release();
});

test("a recording is kept only on the person's yes: the voice word's keep", async () => {
  for (const [yes, kept] of [[false, 0], [true, 1]]) {
    const saved = [];
    const { voice } = rig({ script: { 2: "speech", 8: "silence" }, keep: { consent: () => yes, save: (samples, text) => saved.push([samples.length, text]) } });
    await voice.press();
    for (let i = 0; i < 10; i += 1) await voice.feed(frame());
    await until(() => voice.state === "listening" || voice.state === "speaking");
    await wait(30);
    assert.equal(saved.length, kept, yes ? "kept on a yes" : "not kept without one");
    if (yes) assert.equal(saved[0][1], "Where is Redwood copied?");
    await voice.release();
  }
});

test("the microphone is asked for echo cancellation and noise suppression, and not for automatic gain", () => {
  assert.deepEqual({ ...MICROPHONE }, { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 });
});

test("at a pause the words so far are transcribed ahead; if the silence holds they are the transcript, if not they are dropped", async () => {
  const held = rig({ script: { 2: "speech", 6: "pause", 9: "silence" } });
  await held.voice.press();
  for (let i = 0; i < 10; i += 1) await held.voice.feed(frame());
  await until(() => held.voice.state === "speaking" || held.voice.state === "listening");
  assert.equal(held.sttCalls.length, 1, "transcribed once, at the pause");
  assert.equal(held.sttCalls[0].samples, 7 * 512, "what had been heard by then: the frames from the first before speech to the pause");
  await held.voice.release();

  const went = rig({ script: { 2: "speech", 5: "pause", 6: "resume", 12: "silence" } });
  await went.voice.press();
  for (let i = 0; i < 13; i += 1) await went.voice.feed(frame());
  await until(() => went.voice.state === "speaking" || went.voice.state === "listening");
  assert.deepEqual(went.sttCalls.map((c) => c.samples), [6 * 512, 13 * 512], "the one made ahead was dropped, and the whole of it transcribed at the end");
  await went.voice.release();
});

test("a few words that stopped as the answer was stopped are its echo if one of them is the answer's; a person's are kept", async () => {
  for (const echo of ["What the", "What the cow", "The cap", "What if the cap"]) assert.equal(stoppedWithAnswer(echo, SAID), true, echo);
  for (const said of ["Stop.", "No, wait.", "Hold up", "What did you say about the river and the city?"]) assert.equal(stoppedWithAnswer(said, SAID), false, said);
  // The cost, stated: a person's two words that share one with the answer and stop with it are taken for its echo.
  // The answer has stopped by then and the loop is listening; the words are not sent as a question.
  assert.equal(stoppedWithAnswer("Hold on", SAID), true);
  const dropped = [];
  const guard = echoGuard({ tts: async () => null, stt: async () => "What the", onEcho: (t) => dropped.push(t) });
  await guard.tts(SAID);
  assert.equal(await guard.stt(new Float32Array(1), { overAnswer: true, endedWithAnswer: true }), "", "stopped with the answer: dropped");
  assert.equal(await guard.stt(new Float32Array(1), { overAnswer: true, endedWithAnswer: false }), "What the", "went on past the answer's end: a person's, kept");
  assert.deepEqual(dropped, ["What the"]);
});

test("the loop tells the transcriber when what it heard over the answer stopped as the answer was stopped", async () => {
  let t = 0;
  const calls = [];
  const script = { 2: "speech", 8: "silence", 12: "speech", 14: "silence" };
  let n = 0;
  const voice = openVoice({
    kernels, privacy: "local", now: () => t,
    vad: async () => { t += 100; return script[n++] ?? null; },
    stt: async (samples, opts) => { calls.push(opts); return calls.length === 1 ? "Where is Redwood copied?" : ""; },
    llm: () => ({ cancel() {}, async *[Symbol.asyncIterator]() { yield "Redwood is copied every night. "; } }),
    tts: async (s) => ({ s }),
    audio: { play: () => new Promise(() => {}), stop() {} },
  });
  await voice.press();
  for (let i = 0; i < 9; i += 1) await voice.feed(frame());
  await until(() => voice.state === "speaking");
  for (let i = 0; i < 6; i += 1) await voice.feed(frame());
  await until(() => calls.length === 2);
  assert.deepEqual([calls[1].overAnswer, calls[1].endedWithAnswer], [true, true], "cut at the 13th frame, silence told at the 15th: 200 ms later, less the 500 ms the detector waits");
  await voice.release();
});

test("while the person speaks the words so far are told, at most every PARTIAL_MS, and never while a pause is pending", async () => {
  let t = 0, n = 0, calls = 0;
  const events = [];
  // Speech at frame 2; a pause at frame 40 and silence at 45. Each frame is 100 ms on this clock.
  const script = { 2: "speech", 40: "pause", 45: "silence" };
  const voice = openVoice({
    kernels, privacy: "local", now: () => t, partials: true,
    vad: async () => { t += 100; return script[n++] ?? null; },
    stt: async (samples) => { calls += 1; return `${samples.length / 512} frames`; },
    llm: () => ({ cancel() {}, async *[Symbol.asyncIterator]() { yield "Yes. "; } }),
    tts: async (s) => ({ s }), audio: { play: async () => {}, stop() {} },
    onEvent: (e) => events.push(e),
  });
  await voice.press();
  for (let i = 0; i < 46; i += 1) { await voice.feed(frame()); await wait(1); }
  await until(() => events.some((e) => e.type === "transcript"));
  const partials = events.filter((e) => e.type === "partial");
  assert.ok(partials.length >= 2 && partials.length <= 4, `every 1.2 s of a 3.8 s question: ${partials.map((p) => p.text)}`);
  assert.ok(partials.every((p, i) => i === 0 || p.at - partials[i - 1].at >= PARTIAL_MS), "not more often than PARTIAL_MS");
  assert.ok(partials.every((p) => p.at < events.find((e) => e.type === "transcript").at), "all before the transcript");
  await voice.release();
});

test("where the transcriber is slow, no words are told while the person speaks: the final transcript is not held back", async () => {
  let t = 0, n = 0;
  const events = [];
  const script = { 2: "speech", 40: "pause", 45: "silence" };
  const voice = openVoice({
    kernels, privacy: "local", now: () => t, partials: true,
    vad: async () => { t += 100; return script[n++] ?? null; },
    stt: async () => { t += 600; return "slow"; }, // more than a quarter of PARTIAL_MS on this clock
    llm: () => ({ cancel() {}, async *[Symbol.asyncIterator]() { yield "Yes. "; } }),
    tts: async (s) => ({ s }), audio: { play: async () => {}, stop() {} },
    onEvent: (e) => events.push(e),
  });
  await voice.press();
  for (let i = 0; i < 46; i += 1) { await voice.feed(frame()); await wait(1); }
  await until(() => events.some((e) => e.type === "transcript"));
  assert.ok(events.filter((e) => e.type === "partial").length <= 1, "at most the first, before the transcriber is known to be slow");
  await voice.release();
});

test("an early transcript that came back empty is not taken as nothing said: the turn is transcribed again", async () => {
  const lengths = [];
  const answers = ["", "Where is Redwood copied?"];
  const { voice } = (() => {
    let n = 0;
    const script = { 2: "speech", 6: "pause", 40: "silence" };
    return { voice: openVoice({
      kernels, privacy: "local",
      vad: async () => script[n++] ?? null,
      stt: async (samples) => { lengths.push(samples.length); return answers.shift() ?? "x"; },
      llm: () => ({ cancel() {}, async *[Symbol.asyncIterator]() { yield "Every night. "; } }),
      tts: async (s) => ({ s }), audio: { play: async () => {}, stop() {} },
    }) };
  })();
  const events = [];
  await voice.press();
  for (let i = 0; i < 41; i += 1) await voice.feed(frame());
  await until(() => voice.state === "listening" && lengths.length >= 2);
  assert.equal(lengths.length, 2, "early (empty), then the whole turn");
  assert.ok(lengths[1] > lengths[0], "the second is the whole turn, longer than what the early one had");
  void events;
  await voice.release();
});
