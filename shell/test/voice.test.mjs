// The voice loop (voice.mjs) with stand-in engines, every state change asked of the voice kernel (HK-70, HK-72): a turn
// heard, transcribed, answered and spoken sentence by sentence; the person speaking over the answer stops it at once;
// release closes everything; a private holospace never sends its voice to a remote engine; and the voice word never
// lets an agent or a model open the microphone.
import assert from "node:assert/strict";
import test from "node:test";
import { openVoice, sentencer, trimmed } from "../voice.mjs";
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

const cut = (text, options) => { const s = sentencer(options); const out = []; for (const word of text.split(/(?<= )/)) out.push(...s.push(word)); return [...out, ...s.flush()]; };

test("the first piece is the answer's first words, not its first sentence", () => {
  assert.deepEqual(cut("Redwood is copied every night. It goes to Oslo! Done"), ["Redwood is copied", "every night.", "It goes to Oslo!", "Done"]);
  assert.deepEqual(cut("The capital of France is Paris."), ["The capital of France", "is Paris."], "it does not end on a word that leans on the next");
  assert.deepEqual(sentencer().push("The capital of"), [], "and waits for the word that follows");
  assert.deepEqual(cut("Sure! Here is a joke."), ["Sure!", "Here is a joke."], "a sentence of one word is a piece");
  assert.deepEqual(cut("Yes, it does."), ["Yes,", "it does."], "so is a clause");
  assert.deepEqual(sentencer().push("Paris."), [], "a word is not said until it is known to be whole");
  assert.deepEqual(sentencer().push("Redwood is copied every night. It goes"), ["Redwood is copied", "every night."], "the same when the text comes all at once");
});

test("later pieces end at sentences; one past its size is cut at a clause, or else at a word, and the sizes grow", () => {
  assert.deepEqual(cut("The tallest mountain is Mount Everest, located in the Himalayas, on the border of Nepal and China, at 8,848 meters. Then"), ["The tallest mountain", "is Mount Everest, located in the Himalayas,", "on the border of Nepal and China, at 8,848 meters.", "Then"]);
  assert.deepEqual(cut("I am sorry, but I am a text-based model and cannot move the screen."), ["I am sorry,", "but I am a text-based model and cannot move the screen."], "a sentence that ends a little past the size is left whole");
  const pieces = cut("Holospace runs the same holo on every machine and in every browser with no server at all and nothing to install or to keep up to date at any time of the day.");
  assert.deepEqual(pieces.slice(0, 2), ["Holospace runs the same", "holo on every machine and in every browser"], "no clause: cut at a word that does not lean on the next");
  assert.ok(pieces[2].length > pieces[1].length, `the third piece may be longer than the second: ${JSON.stringify(pieces)}`);
});

test("the quiet at a join is cut, and only there", () => {
  const sound = { rate: 1000, samples: Float32Array.from([...new Array(50).fill(0), 0.5, -0.5, 0.5, ...new Array(200).fill(0)]) };
  assert.equal(trimmed(sound, {}).samples.length, 253, "a whole sentence is left as the voice made it");
  assert.equal(trimmed(sound, { tail: 30 }).samples.length, 83, "a piece that runs into the next keeps 30 ms after its last sound");
  assert.equal(trimmed(sound, { head: 10, tail: 120 }).samples.length, 133, "the piece after it keeps 10 ms before its first");
  assert.equal(trimmed({ rate: 1000, samples: new Float32Array(40) }, { head: 10, tail: 30 }).samples.length, 40, "silence alone is left alone");
});

test("a turn: heard, transcribed, answered, spoken sentence by sentence, then listening again", async () => {
  const { voice, played, events } = rig({ script: { 2: "speech", 8: "silence" } });
  assert.equal((await voice.press()).answer, "allow");
  assert.equal(voice.state, "listening");
  for (let i = 0; i < 10; i += 1) await voice.feed(frame());
  await until(() => voice.state === "listening" && played.length === 4);
  assert.deepEqual(played, ["Redwood is copied", "every night.", "It goes to the Glacier vault in Oslo.", "That is all."]);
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
