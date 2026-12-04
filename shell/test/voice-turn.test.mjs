// When the person's turn has ended, by how what they said sounds (voice-turn.mjs, the end word), and in which manner
// a sentence is spoken (the manner word). The models are stood in for. What is held: the features the turn-end model
// reads are the reference's own (Whisper's feature extractor, on a fixed tone); the loop ends a turn at the first
// pause after what sounds finished and waits out what does not; a sentence's manner is asked once, by how it opens.
// The real models are measured in docs/SPEECH-TO-SPEECH-TEST.md, section 18.
import assert from "node:assert/strict";
import test from "node:test";
import { ask } from "../agent-kernel.mjs";
import { openTurnEnd, turnFeatures } from "../voice-turn.mjs";
import { clipAt, openPocket, parseNpy, voiceFromClip } from "../voice-pocket.mjs";
import { LONG_SILENCE_MS, cueOf, openVoice } from "../voice.mjs";
import { kernels } from "./helpers.mjs";

const ort = { Tensor: class { constructor(type, data, dims) { Object.assign(this, { type, data, dims }); } } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 3000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error("timed out"); await wait(2); } };
const frame = () => new Float32Array(512);

test("the turn-end model is given Whisper's own features of the last eight seconds, silence before them", () => {
  // One second of two tones. The numbers are transformers' WhisperFeatureExtractor(chunk_length=8) on the same samples,
  // padded at the beginning and normalised, as the model's reference does: mel bins 0, 10, 22, 40, 79 at five frames.
  const tone = Float32Array.from({ length: 16000 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 440 * i) / 16000) + 0.1 * Math.sin((2 * Math.PI * 1200 * i) / 16000));
  const f = turnFeatures(tone);
  assert.equal(f.length, 80 * 800);
  const reference = [[-0.1217, -0.1217, 1.2972, -0.1217, 0.9401], [-0.1217, -0.1217, 1.71, 1.7888, 1.7907], [-0.1217, -0.1217, 0.8155, -0.1217, 0.6205], [-0.1217, -0.1217, 0.9182, -0.1217, 0.5502], [-0.1217, -0.1217, 0.35, -0.1217, -0.0126]];
  [0, 10, 22, 40, 79].forEach((mel, i) => [0, 350, 700, 750, 799].forEach((at, j) => assert.ok(Math.abs(f[mel * 800 + at] - reference[i][j]) < 2e-3, `mel ${mel}, frame ${at}: ${f[mel * 800 + at]} for ${reference[i][j]}`)));
  // More than eight seconds: only the last eight are read.
  const long = new Float32Array(16000 * 9); long.set(tone, long.length - tone.length);
  assert.deepEqual([...turnFeatures(long).subarray(0, 50)].map((v) => +v.toFixed(4)), [...f.subarray(0, 50)].map((v) => +v.toFixed(4)));
});

test("the model answers how likely it is that the turn is over", async () => {
  const seen = [];
  const ended = openTurnEnd(ort, { inputNames: ["input_features"], outputNames: ["logits"], run: async (feeds) => { seen.push(feeds.input_features.dims); return { logits: { data: [0.93] } }; } });
  assert.equal(await ended(new Float32Array(16000)), 0.93);
  assert.deepEqual(seen, [[1, 80, 800]]);
});

test("the end word: finished ends at a pause, unknown at a silence, unfinished only at a long silence", async () => {
  const end = (quiet, sounds) => ask(kernels, "end", { quiet, sounds });
  assert.deepEqual([await end("pause", "finished"), await end("pause", "unfinished"), await end("pause", "unknown")], ["end", "wait", "wait"]);
  assert.deepEqual([await end("silence", "finished"), await end("silence", "unfinished"), await end("silence", "unknown")], ["end", "wait", "end"]);
  assert.deepEqual([await end("long", "finished"), await end("long", "unfinished"), await end("long", "unknown")], ["end", "end", "end"]);
});

/** A loop whose detector follows a script of frames and whose turn-end model answers `likely`. */
function rig({ script, likely }) {
  let n = 0, t = 0;
  const calls = { ended: 0, stt: [] }, events = [];
  const voice = openVoice({
    kernels, privacy: "local", now: () => t,
    vad: async () => { t += 32; return script[n++] ?? null; },
    ended: async () => { calls.ended += 1; return typeof likely === "function" ? likely(calls.ended) : likely; },
    stt: async (samples) => { calls.stt.push(samples.length / 512); return "Where is Redwood copied?"; },
    llm: () => ({ cancel() {}, async *[Symbol.asyncIterator]() { yield "Redwood is copied every night. "; } }),
    tts: async (s) => ({ s }), audio: { play: async () => {}, stop() {} },
    onEvent: (e) => events.push(e),
  });
  return { voice, calls, events, frames: () => n };
}

test("what sounds finished is answered at the first pause, not after the detector's whole silence", async () => {
  const { voice, calls, events, frames } = rig({ script: { 2: "speech", 6: "pause" }, likely: 0.9 });
  await voice.press();
  for (let i = 0; i < 8; i += 1) await voice.feed(frame());
  await until(() => events.some((e) => e.type === "transcript"));
  assert.ok(frames() <= 8, "the turn ended at the pause: no silence was told by the detector");
  assert.equal(calls.ended, 1);
  assert.deepEqual(calls.stt, [7], "and what was transcribed ahead at that pause is the transcript");
  assert.deepEqual(events.filter((e) => e.type === "turn-end").map((e) => [e.sounds, e.quiet]), [["finished", "pause"]]);
  await voice.release();
});

test("what sounds unfinished is waited out: not ended at the detector's silence, ended at a long one", async () => {
  const { voice, events } = rig({ script: { 2: "speech", 6: "pause", 16: "silence" }, likely: 0.1 });
  await voice.press();
  for (let i = 0; i < 18; i += 1) await voice.feed(frame());
  assert.equal(voice.state, "hearing", "a silence after what sounds unfinished does not end the turn");
  const more = Math.ceil((LONG_SILENCE_MS - 500) / 32) + 1;
  for (let i = 0; i < more; i += 1) await voice.feed(frame());
  await until(() => events.some((e) => e.type === "transcript"));
  assert.ok(events.some((e) => e.type === "turn-end" && e.waiting), "it was told that the loop waits");
  await voice.release();
});

test("a person who goes on after a pause is heard to their end: the first check is dropped", async () => {
  const { voice, calls, events } = rig({ script: { 2: "speech", 6: "pause", 8: "resume", 14: "pause" }, likely: (nth) => (nth === 1 ? 0.1 : 0.9) });
  await voice.press();
  for (let i = 0; i < 16; i += 1) await voice.feed(frame());
  await until(() => events.some((e) => e.type === "transcript"));
  assert.equal(calls.ended, 2);
  assert.deepEqual(calls.stt, [7, 15], "transcribed ahead twice; the second, the whole of it, is the transcript");
  assert.equal(events.find((e) => e.type === "transcript").text, "Where is Redwood copied?");
  await voice.release();
});

test("how a sentence opens is its cue, and the manner word turns it into a manner only where the voice has it", async () => {
  assert.deepEqual(["Great! The build passed.", "Congratulations, it works.", "I'm sorry, but I can't do that.", "Unfortunately the proof failed.", "The capital of France is Paris.", "That is great."].map(cueOf), ["glad", "glad", "sorry", "sorry", "plain", "plain"]);
  const manner = (cue, loaded) => ask(kernels, "manner", { cue, loaded });
  assert.deepEqual([await manner("glad", "yes"), await manner("sorry", "yes"), await manner("plain", "yes")], ["lively", "gentle", "own"]);
  assert.deepEqual([await manner("glad", "no"), await manner("sorry", "no")], ["own", "own"], "a manner that is not loaded is not spoken in");
});

test("a sentence's manner is asked at its first piece and kept to its end; the next sentence is asked again", async () => {
  const said = [];
  let n = 0;
  const script = { 2: "speech", 8: "silence" };
  const stream = async function* (text, opts) { said.push([text, opts.manner]); yield { samples: new Float32Array(24).fill(1), rate: 24000 }; };
  const voice = openVoice({
    kernels, privacy: "local",
    vad: async () => script[n++] ?? null,
    stt: async () => "Did it pass?",
    llm: () => ({ cancel() {}, async *[Symbol.asyncIterator]() { yield "Sorry, the first run failed on a typo. Great news though, it passes now. The holo is signed. "; } }),
    tts: Object.assign(async () => null, { stream, manners: ["gentle", "lively"] }),
    audio: { play: async () => {}, stop() {} },
  });
  await voice.press();
  for (let i = 0; i < 10; i += 1) await voice.feed(frame());
  await until(() => voice.state === "listening" && said.length >= 4);
  assert.deepEqual(said, [["Sorry,", "gentle"], ["the first run failed on a typo.", "gentle"], ["Great news though, it passes now.", "lively"], ["The holo is signed.", null]], "the rest of the first sentence keeps its opening's manner, though it does not open with an apology itself");
  await voice.release();
});

test("a voice is made from a clip of someone speaking, and the voice speaks from it when its manner is asked for", async () => {
  // A 16-bit stereo WAV at 48 kHz, 8 frames: halved to 24 kHz, its channels averaged.
  const pcm = [100, 300, 200, 400, -100, -300, -200, -400, 1000, 1000, 2000, 2000, 0, 0, 0, 0];
  const wav = new Uint8Array(44 + pcm.length * 2), view = new DataView(wav.buffer);
  wav.set([...new TextEncoder().encode("RIFF")], 0); wav.set([...new TextEncoder().encode("WAVEfmt ")], 8); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 2, true); view.setUint32(24, 48000, true); view.setUint16(34, 16, true);
  wav.set([...new TextEncoder().encode("data")], 36); view.setUint32(40, pcm.length * 2, true); pcm.forEach((v, i) => view.setInt16(44 + i * 2, v, true));
  assert.deepEqual([...clipAt(wav, 24000)].map((v) => Math.round(v * 32768)), [250, -250, 1500, 0]);

  const npy = (() => { const header = "{'descr': '<f4', 'fortran_order': False, 'shape': (1, 1, 4), }".padEnd(118) + "\n"; const out = new Uint8Array(10 + header.length + 16); out.set([0x93, 78, 85, 77, 80, 89, 1, 0, header.length & 255, header.length >> 8]); out.set([...new TextEncoder().encode(header)], 10); out.set(new Uint8Array(Float32Array.from([9, 9, 9, 9]).buffer), 10 + header.length); return out; })();
  const bos = parseNpy(npy);
  assert.deepEqual([bos.shape, [...bos.data]], [[1, 1, 4], [9, 9, 9, 9]]);

  const meta = { latent_dim: 2, conditioning_dim: 4, sample_rate: 24000, samples_per_frame: 1920, insert_bos_before_voice: true,
    flow_lm_state_manifest: [{ input_name: "state_0", output_name: "out_state_0", module: "layer.0", key: "step", dtype: "int64", fill: "zeros", shape: [1] }],
    mimi_state_manifest: [{ input_name: "state_0", output_name: "out_state_0", dtype: "float32", fill: "zeros", shape: [1] }] };
  const given = [];
  const main = { run: async ({ sequence, text_embeddings, state_0 }) => {
    if (sequence.dims[1] === 0) { given.push([text_embeddings.dims, [...text_embeddings.data.subarray(0, 4)], state_0.data[0]]); return { out_state_0: new ort.Tensor("int64", BigInt64Array.from([state_0.data[0] + BigInt(text_embeddings.dims[1])]), [1]) }; }
    return { conditioning: new ort.Tensor("float32", new Float32Array(4), [1, 4]), eos_logit: { data: [0] }, out_state_0: state_0 };
  } };
  const encoder = { outputNames: ["latents"], run: async ({ audio }) => ({ latents: { data: new Float32Array(3 * 4).fill(audio.dims[2]) } }) };
  const state = await voiceFromClip(ort, { encoder, main }, meta, bos, new Float32Array(7));
  assert.deepEqual(given[0], [[1, 4, 4], [9, 9, 9, 9], 0n], "the export's mark, then the clip's three frames, given to the model from its start");
  assert.equal(state.state_0.data[0], 4n);

  const sessions = { main, conditioner: { outputNames: ["e"], run: async ({ token_ids }) => ({ e: new ort.Tensor("float32", new Float32Array(token_ids.data.length * 4), [1, token_ids.data.length, 4]) }) }, flow: { run: async () => ({ flow_dir: { data: new Float32Array(2) } }) }, decoder: { outputNames: ["a"], run: async ({ latent, state_0 }) => ({ a: { data: new Float32Array(latent.dims[1] * 1920) }, out_state_0: state_0 }) } };
  const tts = openPocket(ort, sessions, meta, { encode: () => [1, 2] }, {}, { manners: { gentle: state } });
  assert.deepEqual(tts.manners, ["gentle"]);
  given.length = 0;
  for await (const p of tts.stream("Sorry.", { manner: "gentle" })) void p;
  for await (const p of tts.stream("Sorry.", { manner: "lively" })) void p;
  for await (const p of tts.stream("Sorry.")) void p;
  assert.deepEqual(given.map((g) => g[2]), [4n, 0n, 0n], "from the clip's state when its manner is asked for; from the voice's own when it is not, or is not there");
});
