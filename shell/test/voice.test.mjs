// The voice loop (voice.mjs) with stand-in engines, every state change asked of the voice kernel (HK-70, HK-72): a turn
// heard, transcribed, answered and spoken sentence by sentence; the person speaking over the answer stops it at once;
// release closes everything; a private holospace never sends its voice to a remote engine; and the voice word never
// lets an agent or a model open the microphone.
import assert from "node:assert/strict";
import test from "node:test";
import { openVoice, sentencer } from "../voice.mjs";
import { ask } from "../agent-kernel.mjs";
import { kernels } from "./helpers.mjs";

const frame = () => new Float32Array(512);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** Stand-ins: the detector says speech or silence by a script of frames; the model streams; speech is text. */
function rig({ script = {}, answer = "Redwood is copied every night. It goes to the Glacier vault in Oslo. That is all.", playMs = 0, remote } = {}) {
  let n = 0;
  const played = [], events = [];
  let stopped = 0;
  const voice = openVoice({
    kernels, privacy: rig.privacy ?? "open", remote,
    vad: async () => script[n++] ?? null,
    stt: async (samples) => (samples.length ? "Where is Redwood copied?" : ""),
    llm: (q) => {
      let cancelled = false;
      const pieces = answer.match(/.{1,7}/gs);
      return { cancel: () => { cancelled = true; }, async *[Symbol.asyncIterator]() { for (const p of pieces) { if (cancelled) return; await wait(1); yield p; } } };
    },
    tts: async (s) => ({ sentence: s }),
    audio: { play: async (a) => { played.push(a.sentence); if (playMs) await wait(playMs); }, stop: () => { stopped += 1; } },
    onEvent: (e) => events.push(e),
  });
  return { voice, played, events, stopped: () => stopped, frames: () => n };
}
const until = async (f, ms = 2000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error("timed out"); await wait(2); } };

test("the stream is cut into sentences as they end", () => {
  const s = sentencer();
  assert.deepEqual(s.push("Redwood is copied every night. It goes"), ["Redwood is copied every night."]);
  assert.deepEqual(s.push(" to Oslo! Done"), ["It goes to Oslo!"]);
  assert.deepEqual(s.flush(), ["Done"]);
});

test("the first piece ends at a clause, so the first sound waits for a clause; a long piece is cut at its last clause", () => {
  const s = sentencer();
  assert.deepEqual(s.push("The tallest mountain is Mount Everest, located in"), ["The tallest mountain is Mount Everest,"]);
  assert.deepEqual(s.push(" the Himalayas, at 8,848 meters. Then"), ["located in the Himalayas, at 8,848 meters."]);
  const long = sentencer({ long: 40 });
  assert.deepEqual(long.push("Holospace is a browser runtime. "), ["Holospace is a browser runtime."]);
  assert.deepEqual(long.push("It runs on every machine, in every browser, with no server at all and"), ["It runs on every machine, in every browser,"]);
  assert.deepEqual(sentencer().push("Yes, it does, and"), [], "a short first clause waits");
});

test("a turn: heard, transcribed, answered, spoken sentence by sentence, then listening again", async () => {
  const { voice, played, events } = rig({ script: { 2: "speech", 8: "silence" } });
  assert.equal((await voice.press()).answer, "allow");
  assert.equal(voice.state, "listening");
  for (let i = 0; i < 10; i += 1) await voice.feed(frame());
  await until(() => voice.state === "listening" && played.length === 3);
  assert.deepEqual(played, ["Redwood is copied every night.", "It goes to the Glacier vault in Oslo.", "That is all."]);
  const states = events.filter((e) => e.type === "state").map((e) => e.state);
  assert.deepEqual(states, ["listening", "hearing", "transcribing", "thinking", "speaking", "listening"]);
  assert.ok(events.find((e) => e.type === "first-audio").ms >= 0);
});

test("barge-in: the person speaking over the answer stops it at once; the rest is never played", async () => {
  const { voice, played, events, stopped } = rig({ script: { 1: "speech", 3: "silence", 6: "speech" }, playMs: 40 });
  await voice.press();
  for (let i = 0; i < 4; i += 1) await voice.feed(frame());
  await until(() => voice.state === "speaking" && played.length >= 1);
  await voice.feed(frame()); await voice.feed(frame());
  await voice.feed(frame()); // speech while speaking
  assert.equal(voice.state, "hearing");
  assert.ok(stopped() >= 1, "playback stopped");
  assert.ok(events.some((e) => e.type === "barge-in" && e.from === "speaking"));
  const before = played.length;
  await wait(150);
  assert.equal(played.length, before, "nothing more of the interrupted answer is played");
});

test("release closes everything; frames after it are not kept", async () => {
  const { voice, frames } = rig({ script: { 1: "speech" } });
  await voice.press();
  await voice.feed(frame()); await voice.feed(frame());
  assert.equal(voice.state, "hearing");
  await voice.release();
  assert.equal(voice.state, "idle");
  const n = frames();
  await voice.feed(frame());
  assert.equal(frames(), n, "a closed loop does not even run the detector");
});

test("a private holospace never sends its voice to a remote transcriber", async () => {
  rig.privacy = "private";
  try {
    const { voice, events } = rig({ script: { 1: "speech", 3: "silence" }, remote: { stt: true, tts: false } });
    await voice.press();
    for (let i = 0; i < 4; i += 1) await voice.feed(frame());
    await until(() => events.some((e) => e.type === "refused"));
    assert.equal(events.find((e) => e.type === "refused").action, "transcribe");
    assert.ok(!events.some((e) => e.type === "transcript"));
  } finally { rig.privacy = undefined; }
});

test("the voice word: an agent, a model or another script never opens the microphone", async () => {
  for (const principal of ["agent", "model", "page"]) assert.equal(await ask(kernels, "voice", { principal, action: "listen", engine: "local", privacy: "open", consent: "person" }), "refuse");
  assert.equal(await ask(kernels, "voice", { principal: "person", action: "listen", engine: "local", privacy: "open", consent: "none" }), "ask");
  assert.equal(await ask(kernels, "turn", { state: "speaking", event: "speech" }), "hearing");
});
