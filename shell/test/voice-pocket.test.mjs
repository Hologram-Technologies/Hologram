// The voice that gives its sound as it is made (voice-pocket.mjs), and how the loop plays it (voice.mjs). The models
// are stood in for; what is held is the tokenizer's cut, a voice's state, the loop's steps, the sizes of the pieces of
// sound, stopping, and that the loop plays each part as it comes. The real models are measured in
// docs/SPEECH-TO-SPEECH-TEST.md, sections 15 and 16; where the tokenizer's own file is in test/.models it is held to
// SentencePiece's own answers.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { nextSize, openPocket, parseVoices, prepared, sentencePiece, startState, voiceState } from "../voice-pocket.mjs";
import { keptPhrases, workerVoice } from "../voice-local.mjs";
import { echoGuard } from "../voice-echo.mjs";
import { openVoice } from "../voice.mjs";
import { kernels } from "./helpers.mjs";

const ort = { Tensor: class { constructor(type, data, dims) { Object.assign(this, { type, data, dims }); } } };
const BAR = String.fromCharCode(0x2581);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 3000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error("timed out"); await wait(2); } };

// A SentencePiece model file, written by hand: pieces as { piece, score, type }.
const varint = (n) => { const out = []; do { out.push((n & 127) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n > 0); return out; };
const field = (number, bytes) => [...varint((number << 3) | 2), ...varint(bytes.length), ...bytes];
function model(pieces) {
  const out = [];
  for (const [piece, score, type] of pieces) {
    const f = new Uint8Array(4); new DataView(f.buffer).setFloat32(0, score, true);
    out.push(...field(1, [...field(1, [...new TextEncoder().encode(piece)]), (2 << 3) | 5, ...f, (3 << 3) | 0, ...varint(type)]));
  }
  return Uint8Array.from(out);
}
const BYTES = Array.from({ length: 256 }, (_, b) => [`<0x${b.toString(16).toUpperCase().padStart(2, "0")}>`, 0, 6]);
const TINY = model([["<unk>", 0, 2], ["<s>", 0, 3], ...BYTES, [BAR, -3, 1], [`${BAR}the`, -1, 1], [`${BAR}cat`, -2, 1], ["cat", -4, 1], ["c", -6, 1], ["a", -6, 1], ["t", -6, 1], ["h", -6, 1], ["e", -6, 1], ["s", -5, 1], [".", -2, 1]]);

test("the tokenizer takes the cut whose pieces score highest, and writes a letter it has no piece for as its bytes", () => {
  const sp = sentencePiece(TINY);
  const id = (piece) => [["<unk>"], ["<s>"], ...BYTES, [BAR], [`${BAR}the`], [`${BAR}cat`], ["cat"], ["c"], ["a"], ["t"], ["h"], ["e"], ["s"], ["."]].findIndex(([p]) => p === piece);
  assert.equal(sp.pieces, 2 + 256 + 11);
  assert.deepEqual(sp.encode("the cats."), [id(`${BAR}the`), id(`${BAR}cat`), id("s"), id(".")], "whole words where there are pieces for them; a space is the next word's beginning");
  assert.deepEqual(sp.encode("cat"), [id(`${BAR}cat`)], "the text begins as a word does");
  assert.deepEqual(sp.encode("thé"), [id(BAR), id("t"), id("h"), 2 + 0xc3, 2 + 0xa9], "é is no piece: its two UTF-8 bytes");
});

test("with the model's own file, the tokenizer answers as SentencePiece does", async (t) => {
  const bytes = await readFile(new URL("./.models/pocket_tokenizer.model", import.meta.url)).catch(() => null);
  if (!bytes) return t.skip("test/.models/pocket_tokenizer.model is not here (node voice-fetch.mjs)");
  const sp = sentencePiece(new Uint8Array(bytes));
  // SentencePiece 0.2's own answers (python: SentencePieceProcessor(model_file=…).encode).
  assert.deepEqual(sp.encode("The capital of France is Paris."), [364, 2824, 326, 272, 260, 3776, 277, 987, 1303, 263]);
  assert.deepEqual(sp.encode("A naïve café—déjà vu…"), [383, 913, 199, 179, 314, 331, 2250, 745, 3133, 307, 745, 1000, 2112, 1451, 483, 230, 132, 170]);
});

test("the words are given to the model as a sentence: a capital first, a full stop after a letter", () => {
  assert.deepEqual(prepared("  the capital\nof  France "), { text: "The capital of France.", words: 4 });
  assert.deepEqual(prepared("Sure!"), { text: "Sure!", words: 1 });
  assert.deepEqual(prepared("  "), { text: "", words: 0 });
});

test("a voice's state is read from the voices file and written into the beginning of the model's own", () => {
  // One voice, two tensors: what the model kept of 2 frames (of 3 values each, in 2 rows), and how far along it is.
  const text = (s) => [...new TextEncoder().encode(s)], u16 = (n) => [n & 255, n >> 8], u32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24];
  const f32 = (a) => [...new Uint8Array(Float32Array.from(a).buffer)], i64 = (n) => [...new Uint8Array(BigInt64Array.from([BigInt(n)]).buffer)];
  const tensor = (key, code, shape, data) => [...u16(key.length), ...text(key), code, shape.length, ...shape.flatMap(u32), ...u32(data.length), ...data];
  const file = Uint8Array.from([...text("PTVB1"), ...u32(1), ...u16(4), ...text("alba"), ...u16(2),
    ...tensor("layer.0/cache", 0, [2, 2, 3], f32([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])), ...tensor("layer.0/offset", 1, [1], i64(2))]);
  const voices = parseVoices(file);
  assert.deepEqual(Object.keys(voices), ["alba"]);
  assert.deepEqual([...voices.alba["layer.0/cache"].data], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const manifest = [
    { input_name: "state_0", output_name: "out_state_0", module: "layer.0", key: "cache", dtype: "float32", fill: "nan", shape: [2, 4, 3] },
    { input_name: "state_1", output_name: "out_state_1", module: "layer.0", key: "current_end", dtype: "float32", fill: "empty", shape: [0] },
    { input_name: "state_2", output_name: "out_state_2", module: "layer.0", key: "step", dtype: "int64", fill: "zeros", shape: [1] },
  ];
  const state = voiceState(ort, manifest, voices.alba);
  assert.deepEqual([...state.state_0.data].map((v) => (Number.isNaN(v) ? "-" : v)), [1, 2, 3, 4, 5, 6, "-", "-", "-", "-", "-", "-", 7, 8, 9, 10, 11, 12, "-", "-", "-", "-", "-", "-"], "each row's two frames at its beginning, the rest as the model starts with it");
  assert.deepEqual([state.state_1.dims, state.state_2.data[0]], [[0], 2n]);
  assert.ok([...startState(ort, manifest).state_0.data].every(Number.isNaN));
});

test("the next piece of sound is as long as can be made while the one before it plays", () => {
  assert.equal(nextSize(3, 80, 55), 4, "3 frames play for 240 ms; at 55 ms a frame, 4 more are made in that time");
  assert.equal(nextSize(12, 80, 55), 12, "never more than twelve");
  assert.equal(nextSize(3, 80, 200), 2, "never fewer than two, even where the voice is slower than it is played");
});

/** Stand-ins for the four models. The language model says the sound ends at step `ends`. */
function rig({ ends = 9, clock = null } = {}) {
  const calls = { conditioner: [], prompt: 0, steps: 0, decoded: [] };
  const meta = { latent_dim: 2, conditioning_dim: 4, sample_rate: 24000, samples_per_frame: 1920, max_token_per_chunk: 50, model_recommended_frames_after_eos: null,
    flow_lm_state_manifest: [{ input_name: "state_0", output_name: "out_state_0", module: "layer.0", key: "step", dtype: "int64", fill: "zeros", shape: [1] }],
    mimi_state_manifest: [{ input_name: "state_0", output_name: "out_state_0", dtype: "float32", fill: "zeros", shape: [1] }] };
  const sessions = {
    conditioner: { outputNames: ["embeddings"], run: async ({ token_ids }) => { calls.conditioner.push([...token_ids.data].map(Number)); return { embeddings: new ort.Tensor("float32", new Float32Array(token_ids.data.length * 4), [1, token_ids.data.length, 4]) }; } },
    main: { run: async ({ sequence, state_0 }) => {
      if (sequence.dims[1] === 0) { calls.prompt += 1; return { out_state_0: new ort.Tensor("int64", BigInt64Array.from([state_0.data[0] + 100n]), [1]) }; }
      const step = calls.steps; calls.steps += 1; clock?.tick(40);
      return { conditioning: new ort.Tensor("float32", new Float32Array(4), [1, 4]), eos_logit: { data: [step >= ends ? 0 : -10] }, out_state_0: new ort.Tensor("int64", BigInt64Array.from([state_0.data[0] + 1n]), [1]) };
    } },
    flow: { run: async () => ({ flow_dir: { data: new Float32Array(2) } }) },
    decoder: { outputNames: ["audio"], run: async ({ latent, state_0 }) => { calls.decoded.push(latent.dims[1]); clock?.tick(10 * latent.dims[1]); return { audio: { data: new Float32Array(latent.dims[1] * 1920).fill(calls.decoded.length) }, out_state_0: new ort.Tensor("float32", Float32Array.from([state_0.data[0] + latent.dims[1]]), [1]) }; } },
  };
  const tokenizer = { encode: (text) => [...text].map((c) => c.charCodeAt(0)) };
  return { calls, meta, sessions, tokenizer };
}

test("the sound comes in pieces as it is made: a short one first, then as long as the last one's playing allows, to the end", async () => {
  let t = 0; const clock = { tick: (ms) => { t += ms; } };
  const { calls, meta, sessions, tokenizer } = rig({ ends: 20, clock });
  const tts = openPocket(ort, sessions, meta, tokenizer, {}, { now: () => t });
  const sizes = [];
  for await (const part of tts.stream("a longer answer than four words is")) sizes.push(part.samples.length / 1920);
  assert.deepEqual(calls.conditioner, [[..."A longer answer than four words is."].map((c) => c.charCodeAt(0))], "the words, prepared, as one piece of text");
  assert.equal(calls.prompt, 1, "the words are given to the language model once, before the first frame");
  assert.equal(sizes[0], 3, "the first piece is three frames: 240 ms of sound");
  assert.ok(sizes[1] > sizes[0] && sizes.slice(1, -1).every((n) => n <= 12), `then longer, never past twelve: ${sizes}`);
  assert.equal(sizes.reduce((a, b) => a + b, 0), 22, "the frame at which the model says it ends, and one more after a sentence of more than four words");
  assert.deepEqual(calls.decoded, sizes, "each piece is decoded when it is given, the decoder keeping its state between them");
});

test("a few words are given a little more sound after their end; whole, the pieces are one sound", async () => {
  const { meta, sessions, tokenizer } = rig({ ends: 4 });
  const sound = await openPocket(ort, sessions, meta, tokenizer, {})("Sure!");
  assert.equal(sound.samples.length / 1920, 8, "frames 0 to 4, and three after the end for four words or fewer");
  assert.equal(sound.rate, 24000);
});

test("asked to stop, the voice makes no more: the person spoke over the answer", async () => {
  const { calls, meta, sessions, tokenizer } = rig({ ends: 400 });
  const tts = openPocket(ort, sessions, meta, tokenizer, {});
  let parts = 0, stop = false;
  for await (const part of tts.stream("a long answer", { stopped: () => stop })) { parts += 1; assert.ok(part.samples.length > 0); if (parts === 2) stop = true; }
  assert.equal(parts, 2);
  assert.ok(calls.steps < 20, `it stopped at the next frame: ${calls.steps} steps`);
});

test("the loop plays a streaming voice's parts as they come, each given to the speaker while the one before it plays", async () => {
  const log = [];
  let n = 0;
  const script = { 2: "speech", 8: "silence" };
  const stream = async function* (text) { for (let i = 1; i <= 3; i += 1) { await wait(15); log.push(`made ${text[0]}${i}`); yield { samples: new Float32Array(240).fill(i), rate: 24000, tag: `${text[0]}${i}` }; } };
  const voice = openVoice({
    kernels, privacy: "local",
    vad: async () => script[n++] ?? null,
    stt: async () => "Where is Redwood copied?",
    llm: () => ({ cancel() {}, async *[Symbol.asyncIterator]() { yield "Redwood is copied every night. "; } }),
    tts: Object.assign(async () => { throw new Error("the whole voice is not asked when it streams"); }, { stream }),
    audio: { play: async (a) => { log.push(`play ${a.tag}`); await wait(40); log.push(`end ${a.tag}`); }, stop() {} },
  });
  await voice.press();
  for (let i = 0; i < 10; i += 1) await voice.feed(new Float32Array(512));
  await until(() => voice.state === "listening" && log.includes("end e3"));
  assert.ok(log.indexOf("play R1") < log.indexOf("made R2"), `the first part is played before the second is made: ${log.join(", ")}`);
  assert.ok(log.indexOf("play R2") < log.indexOf("end R1"), "the second is given to the speaker while the first plays");
  assert.deepEqual(log.filter((l) => l.startsWith("play")), ["play R1", "play R2", "play R3", "play e1", "play e2", "play e3"], "in order, the next piece of words after the first");
  await voice.release();
});

test("what a streaming voice made to its end is kept by its label and given whole the next time; what was stopped is not kept", async () => {
  let made = 0;
  const voice = Object.assign(async () => ({ samples: new Float32Array(8), rate: 24000 }), { stream: async function* () { made += 1; for (let i = 0; i < 3; i += 1) yield { samples: new Float32Array(100).fill(i), rate: 24000 }; } });
  const tts = keptPhrases(voice, { voice: "Pocket alba" });
  let parts = 0; for await (const p of tts.stream("Sure!")) { parts += 1; void p; }
  assert.equal(parts, 3);
  const again = []; for await (const p of tts.stream("Sure!")) again.push(p);
  assert.deepEqual([again.length, again[0].samples.length, made], [1, 300, 1], "the second time: one sound, the three parts joined, nothing made");
  for await (const p of tts.stream("Stopped part way")) { void p; break; }
  for await (const p of tts.stream("Stopped part way")) void p;
  assert.equal(made, 3, "made again: what was stopped was not kept");
  assert.equal(typeof keptPhrases(async () => null).stream, "undefined", "a voice that does not stream is not given a stream");
});

test("the echo guard remembers what a streaming voice was asked to say", async () => {
  const guard = echoGuard({ tts: Object.assign(async () => null, { stream: async function* () { yield { samples: new Float32Array(1), rate: 24000 }; } }), stt: async () => "the capital of France is Paris" });
  for await (const p of guard.tts.stream("The capital of France is Paris.")) void p;
  assert.equal(await guard.stt(new Float32Array(1), { overAnswer: true }), "", "its echo over the answer is dropped");
  assert.equal(typeof echoGuard({ tts: async () => null, stt: async () => "" }).tts.stream, "undefined");
});

test("from its worker the sound comes part by part, and leaving early tells the worker to stop", async () => {
  const posted = [];
  const worker = { postMessage(m) { posted.push(m); queueMicrotask(() => {
    if (m.open) this.onmessage({ data: { id: m.id, ok: true } });
    else if (m.stream) (async () => { for (let i = 1; i <= 3; i += 1) { await wait(5); this.onmessage({ data: { id: m.id, chunk: new Float32Array(10).fill(i), rate: 24000 } }); } this.onmessage({ data: { id: m.id, done: true } }); })();
  }); }, terminate() {} };
  const tts = await workerVoice({ pocket: { voice: "alba" }, threads: 4 }, (words) => words, { start: () => worker });
  const got = []; for await (const p of tts.stream("Hello.")) got.push(p.samples[0]);
  assert.deepEqual(got, [1, 2, 3]);
  assert.deepEqual(posted.filter((m) => m.stream).map((m) => m.say), ["Hello."], "the words go as they are: this voice needs no phonemes");
  for await (const p of tts.stream("Hello again.")) { void p; break; }
  assert.ok(posted.some((m) => m.cancel === posted.filter((x) => x.stream)[1].id), "left after the first part: the worker is told to stop that one");
});
