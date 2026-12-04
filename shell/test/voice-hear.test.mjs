// The larger transcriber (voice-engines.mjs openParakeet): a transducer with durations, read greedily. The three
// models are stood in for; what is held is the reading: a word piece or blank at each frame, the frames moved on by
// the duration the network gives, the decoder's state kept only when a piece is written, and an end to a decoder that
// never moves on. The real models are measured in docs/SPEECH-TO-SPEECH-TEST.md, section 13.
import assert from "node:assert/strict";
import test from "node:test";
import { openParakeet, parakeetTokens } from "../voice-engines.mjs";
import { deviceHere, largeHearingHere, streamingVoiceHere } from "../voice-local.mjs";
import { ask } from "../agent-kernel.mjs";
import { kernels } from "./helpers.mjs";

const ort = { Tensor: class { constructor(type, data, dims) { Object.assign(this, { type, data, dims }); } } };
const BAR = String.fromCharCode(0x2581);
const VOCAB = [`<unk> 0`, `${BAR}hel 1`, `lo 2`, `${BAR}there 3`, `<blk> 4`].join("\n");
const BLANK = 4, DURATIONS = 5;

/** Stand-ins: `frames` encoder frames, and a decoder that answers by `script(frame, lastPiece, calls)` → [piece, move]. */
function rig(frames, script) {
  const calls = [];
  const features = { run: async ({ waveforms }) => ({ features: new ort.Tensor("float32", waveforms.data, [1, 128, 4]), features_lens: new ort.Tensor("int64", [4n], [1]) }) };
  // [1, width 2, frames]: the first row holds each frame's number, so the decoder can tell which frame it was given.
  const encoder = { run: async () => ({ outputs: new ort.Tensor("float32", Float32Array.from([...Array.from({ length: frames }, (_, t) => t), ...new Array(frames).fill(0)]), [1, 2, frames]), encoded_lengths: new ort.Tensor("int64", [BigInt(frames)], [1]) }) };
  const decoder = { run: async ({ encoder_outputs, targets, input_states_1 }) => {
    const frame = encoder_outputs.data[0], last = targets.data[0];
    const [piece, move] = script(frame, last, calls.length);
    calls.push({ frame, last, state: input_states_1.data[0] });
    const logits = new Float32Array(5 + DURATIONS).fill(-9); logits[piece] = 1; logits[5 + move] = 1;
    return { outputs: new ort.Tensor("float32", logits, [1, 1, 1, logits.length]), output_states_1: new ort.Tensor("float32", Float32Array.from([calls.length]), [2, 1, 640]), output_states_2: new ort.Tensor("float32", new Float32Array(1), [2, 1, 640]) };
  } };
  return { stt: openParakeet(ort, features, encoder, decoder, VOCAB), calls };
}
const sound = () => new Float32Array(16000);

test("the word pieces are read from the vocabulary by number, blank among them", () => {
  const { pieces, blank } = parakeetTokens(VOCAB);
  assert.deepEqual([pieces.length, pieces[1], pieces[3], blank], [5, `${BAR}hel`, `${BAR}there`, BLANK]);
});

test("pieces are written, frames moved on by the duration given, and the pieces joined into words", async () => {
  // frame 0: "hel", stay; then "lo", move 2; frame 2: blank, move 1; frame 3: "there", move 4 (past the end).
  const { stt, calls } = rig(6, (frame, last) => (frame === 0 ? (last === BLANK ? [1, 0] : [2, 2]) : frame === 2 ? [BLANK, 1] : [3, 4]));
  assert.equal(await stt(sound()), "hello there");
  assert.deepEqual(calls.map((c) => c.frame), [0, 0, 2, 3], "frame 1 was skipped by the duration, and it ended past the last frame");
  assert.deepEqual(calls.map((c) => c.last), [BLANK, 1, 2, 2], "the decoder is given the last piece written, and blank at the start");
});

test("the decoder's state is kept only when a piece is written", async () => {
  const { stt, calls } = rig(4, (frame) => (frame === 1 ? [1, 1] : [BLANK, 1]));
  await stt(sound());
  assert.deepEqual(calls.map((c) => c.state), [0, 0, 2, 2], "a blank leaves the state as it was; the piece at frame 1 changed it");
});

test("a blank that moves no frame still moves one, and a decoder that never moves on is ended", async () => {
  const still = rig(3, () => [BLANK, 0]);
  assert.equal(await still.stt(sound()), "");
  assert.equal(still.calls.length, 3, "one step for each frame");
  const stuck = rig(2, () => [2, 0]);
  const text = await stuck.stt(sound());
  assert.equal(stuck.calls.length, 20, "ten pieces at a frame, then the next frame");
  assert.equal(text, "lo".repeat(20));
});

test("too little sound is nothing heard, and no model is run", async () => {
  const { stt, calls } = rig(3, () => [1, 1]);
  assert.equal(await stt(new Float32Array(100)), "");
  assert.equal(calls.length, 0);
});

test("which transcriber is the hear word's to say: a phone or tablet the smaller, anything else the larger, until it does not open", async () => {
  const was = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const as = (navigator) => { Object.defineProperty(globalThis, "navigator", { value: navigator, configurable: true }); return deviceHere(); };
  try {
    assert.equal(as({ userAgentData: { mobile: true }, userAgent: "x" }), "phone");
    assert.equal(await largeHearingHere(kernels), false);
    assert.equal(as({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" }), "phone");
    assert.equal(as({ userAgentData: { mobile: false }, userAgent: "x" }), "other");
    assert.equal(as({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/142.0" }), "other");
    assert.equal(await largeHearingHere(kernels), true);
  } finally { if (was) Object.defineProperty(globalThis, "navigator", was); else delete globalThis.navigator; }
  assert.equal(await ask(kernels, "hear", { device: "other", opened: "no" }), "small", "where the larger one did not open, the smaller one hears");
  assert.equal(await ask(kernels, "hear", { device: "phone", opened: "yes" }), "small");
});

test("whether the voice streams is the speak word's to say: tried with four threads, and only after its check", async () => {
  assert.equal(await streamingVoiceHere(kernels, 4), true);
  assert.equal(await streamingVoiceHere(kernels, 1), false, "with fewer threads it is made slower than it is played");
  assert.equal(await ask(kernels, "speak", { threads: "four", check: "pass" }), "stream");
  assert.equal(await ask(kernels, "speak", { threads: "four", check: "fail" }), "whole", "a voice that did not say its words never serves");
  assert.equal(await ask(kernels, "speak", { threads: "fewer", check: "pass" }), "whole");
});
