// Voice activity (voice-engines.mjs openVad): Silero v5 reads each 512-sample frame after the 64 samples that came
// before it. Without them its probabilities stay low: measured in Chromium, speech was detected 544 to 896 ms after it
// began, and the stricter detector used while the answer is spoken never fired on a 1.9 s question
// (docs/SPEECH-TO-SPEECH-TEST.md). The model is stood in for; what it is given is what is held here.
import assert from "node:assert/strict";
import test from "node:test";
import { CONTEXT, FRAME, openVad } from "../voice-engines.mjs";
import { PREROLL_MS } from "../voice.mjs";

const ort = { Tensor: class { constructor(type, data, dims) { Object.assign(this, { type, data, dims }); } } };
const session = (seen, p) => ({ run: async ({ input, state }) => { seen.push(input); return { stateN: state, output: { data: [p(seen.length - 1)] } }; } });
const ramp = (from) => Float32Array.from({ length: FRAME }, (_, i) => from + i);

test("each frame is given to the model after the 64 samples before it; the first after silence", async () => {
  const seen = [];
  const vad = openVad(ort, session(seen, () => 0));
  await vad(ramp(0)); await vad(ramp(1000)); await vad(ramp(5000));
  assert.deepEqual(seen.map((t) => t.dims), [[1, CONTEXT + FRAME], [1, CONTEXT + FRAME], [1, CONTEXT + FRAME]]);
  assert.deepEqual([...seen[0].data.subarray(0, CONTEXT)], new Array(CONTEXT).fill(0));
  assert.deepEqual([...seen[0].data.subarray(CONTEXT)], [...ramp(0)]);
  assert.deepEqual([...seen[1].data.subarray(0, CONTEXT)], [...ramp(0).subarray(FRAME - CONTEXT)], "the context is the end of the frame before");
  assert.deepEqual([...seen[2].data.subarray(0, CONTEXT)], [...ramp(1000).subarray(FRAME - CONTEXT)]);
  assert.deepEqual([...seen[2].data.subarray(CONTEXT)], [...ramp(5000)]);
});

test("two detectors on one model keep their own context", async () => {
  const seen = [];
  const s = session(seen, () => 0);
  const a = openVad(ort, s), b = openVad(ort, s);
  await a(ramp(0)); await b(ramp(9000)); await a(ramp(100));
  assert.deepEqual([...seen[2].data.subarray(0, CONTEXT)], [...ramp(0).subarray(FRAME - CONTEXT)]);
});

test("speech after 160 ms of it, silence after 500 ms without it; a short frame is padded", async () => {
  const seen = [];
  const vad = openVad(ort, session(seen, (n) => (n < 5 ? 0.9 : 0.1)));
  const said = [];
  for (let i = 0; i < 22; i += 1) said.push(await vad(i === 0 ? new Float32Array(100) : new Float32Array(FRAME)));
  assert.equal(said.indexOf("speech"), 4, "the fifth frame: 160 ms");
  assert.equal(said.indexOf("silence"), 20, "sixteen frames later: 512 ms");
  assert.equal(seen[0].data.length, CONTEXT + FRAME);
});

// Measured (test/voice-e2e.browser.test.mjs): the detector says "speech" 320 ms after a person begins, so with 300 ms
// kept from before it the first word was cut ("what your country can do" heard as "we can do", Firefox).
test("the audio kept from before speech was detected covers the detector's delay", () => {
  assert.ok(PREROLL_MS >= 480, `PREROLL_MS is ${PREROLL_MS}`);
});

// Found with the answer's echo in the microphone: a detector of its own for speech over the answer said "speech", the
// loop began hearing, and the ordinary detector, which had not heard it begin, never said "silence".
test("speech found strictly, over the answer, is ended by the same detector's silence", async () => {
  const seen = [];
  // loud for 12 frames (384 ms), then quiet
  const vad = openVad(ort, session(seen, (n) => (n < 12 ? 0.9 : 0.1)));
  const said = [];
  for (let i = 0; i < 12; i += 1) said.push(await vad(new Float32Array(FRAME), true));
  assert.equal(said.indexOf("speech"), 9, "strictly: after 320 ms, the tenth frame");
  for (let i = 0; i < 20; i += 1) said.push(await vad(new Float32Array(FRAME)));
  assert.equal(said.indexOf("silence"), 12 + 15, "and the ordinary asking hears it end, 512 ms later");
});

test("asked strictly, speech must be clearer and last longer", async () => {
  const quiet = openVad(ort, session([], () => 0.6));
  const out = [];
  for (let i = 0; i < 20; i += 1) out.push(await quiet(new Float32Array(FRAME), true));
  assert.ok(!out.includes("speech"), "0.6 is speech when listening, not over the answer");
  assert.equal(await quiet(new Float32Array(FRAME)), null);
});

test("a pause is told once before the silence that ends a turn, and taken back if the person goes on", async () => {
  // 32 ms a frame: speech at once, then 7 quiet frames (a pause at the 6th, 192 ms), speech again, then quiet to the end.
  const p = (i) => (i < 6 ? 1 : i < 13 ? 0 : i < 15 ? 1 : 0);
  const vad = openVad(ort, session([], p));
  const said = [];
  for (let i = 0; i < 32; i += 1) said.push(await vad(ramp(i)));
  const events = said.map((v, i) => (v ? `${v}@${i}` : null)).filter(Boolean);
  assert.deepEqual(events, ["speech@4", "pause@11", "resume@13", "pause@20", "silence@30"]);
});
