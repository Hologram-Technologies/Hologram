// The IDE's voice (ide-voice.mjs) with scripted engines and the real voice kernel: the person's press opens the
// microphone, what they say reaches the IDE as "heard", and only the answer to a spoken request is spoken, sentence by
// sentence: the voice, turn and relay words decide each step.
import assert from "node:assert/strict";
import test from "node:test";
import { ideVoice } from "../ide-voice.mjs";
import { kernels } from "./helpers.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 3000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error("timed out"); await wait(2); } };

function rig() {
  const played = [], events = [];
  let n = 0, onFrame = null;
  const script = { 2: "speech", 8: "silence" };
  const parts = {
    pinned: async ({ approval }) => (approval ? { answer: "run", bytes: async () => new Uint8Array() } : { answer: "ask", size: 135e6 }),
    local: async () => ({ vad: () => script[n++] ?? null, bargeVad: () => null, stt: async () => "Is it proved", tts: async (s) => ({ samples: new Float32Array(1), rate: 24000, text: s }), plan: { tts: "test" } }),
    audio: async () => ({}),
    microphone: async (_ctx, f) => { onFrame = f; return { close() { onFrame = null; } }; },
    speaker: () => ({ play: async (s) => { played.push(s.text); }, stop() {} }),
  };
  const voice = ideVoice({ kernels, store: null, parts });
  const notify = (e) => events.push(e);
  const speakAll = async () => { for (let i = 0; i < 10; i += 1) await onFrame(new Float32Array(512)); };
  return { voice, notify, played, events, speakAll, mic: () => onFrame };
}

test("the IDE's voice asks before its one download, then listens on the person's press", async () => {
  const { voice, notify, mic } = rig();
  assert.deepEqual(await voice.call({ action: "start" }, notify), { answer: "ask", size: 135e6 });
  assert.equal(mic(), null, "no microphone before the person's yes");
  assert.equal((await voice.call({ action: "start", approval: true }, notify)).answer, "listening");
  assert.ok(mic(), "the microphone is open");
  assert.equal((await voice.call({ action: "stop" }, notify)).answer, "stopped");
  assert.equal(mic(), null, "stop closes the microphone");
});

test("what the person says reaches the IDE, and only a spoken request's answer is spoken, sentence by sentence", async () => {
  const { voice, notify, played, events, speakAll } = rig();
  await voice.call({ action: "start", approval: true }, notify);
  assert.equal(voice.speak({ mark: "typed" }), null, "nothing waits for an answer before the person speaks");
  await speakAll();
  await until(() => events.some((e) => e.event === "heard"));
  assert.deepEqual(events.find((e) => e.event === "heard"), { stream: 0, kind: "voice", event: "heard", text: "Is it proved" });
  // A typed request while the loop waits is never spoken; the spoken one is.
  const typed = voice.speak({ mark: "typed" });
  typed.text("This is typed. It is not spoken. "); typed.done();
  const spoken = voice.speak({ mark: "voice" });
  spoken.text("Yes, all three theorems are proved. "); spoken.text("Lean's kernel checked them."); spoken.done();
  await until(() => played.length === 3);
  assert.deepEqual(played, ["Yes,", "all three theorems are proved.", "Lean's kernel checked them."]);
  assert.ok(events.some((e) => e.event === "state" && e.state === "speaking"));
  await voice.call({ action: "stop" }, notify);
});
