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
  const heard = events.find((e) => e.event === "heard");
  assert.deepEqual({ ...heard, at: undefined }, { stream: 0, kind: "voice", event: "heard", text: "Is it proved", at: undefined });
  assert.equal(typeof heard.at, "number", "it names its utterance");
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

test("on a first use the person talks at once on the first engines, and the better ones are swapped in while it listens", async () => {
  const events = [], opened = [], exited = [];
  let upgradeAsked = 0, release = null;
  const engine = (name) => ({ vad: () => null, bargeVad: () => null, stt: async () => "", tts: async (s) => ({ samples: new Float32Array(1), rate: 24000, text: s }), plan: { name }, exit: async () => { exited.push(name); } });
  let onFrame = null;
  const voice = ideVoice({ kernels, store: null, parts: {
    pinned: async ({ approval, quick }) => (!approval ? { answer: "ask", size: 789e6 } : { answer: "run", staged: quick === true, bytes: async () => new Uint8Array(), upgrade: () => { upgradeAsked += 1; return new Promise((r) => { release = () => r(async () => new Uint8Array()); }); } }),
    local: async ({ large, stream }) => { const name = large === false && stream === false ? "first" : "better"; opened.push(name); return engine(name); },
    audio: async () => ({}), microphone: async (_c, f) => { onFrame = f; return { close() { onFrame = null; } }; }, speaker: () => ({ play: async () => {}, stop() {} }),
  } });
  const notify = (e) => events.push(e);
  assert.equal((await voice.call({ action: "start", approval: true }, notify)).answer, "listening", "listening on the first engines, before the rest has arrived");
  assert.deepEqual(opened, ["first"]);
  assert.equal(upgradeAsked, 1, "the rest is fetched behind, under the same yes");
  release();
  await until(() => events.some((e) => e.event === "ready" && e.upgraded));
  assert.deepEqual([opened, exited], [["first", "better"], ["first"]], "the better engines replace the first, which are let go");
  assert.equal(events.filter((e) => e.event === "ready").at(-1).plan.name, "better");
  assert.ok(!events.some((e) => e.event === "state" && e.state === "idle"), "the loop let go at the swap says nothing: the button stays on");
  await onFrame(new Float32Array(512));
  assert.equal((await voice.call({ action: "stop" }, notify)).answer, "stopped");
});

test("Stop hushes the spoken answer at once and keeps listening", async () => {
  const { voice, notify, events, speakAll, mic } = rig();
  await voice.call({ action: "start", approval: true }, notify);
  await speakAll();
  await until(() => events.some((e) => e.event === "heard"));
  const spoken = voice.speak({ mark: "voice" });
  spoken.text("The build passed, and all three theorems are proved. ");
  await until(() => events.some((e) => e.event === "state" && e.state === "speaking"));
  assert.deepEqual(await voice.call({ action: "hush" }, notify), { answer: "listening" });
  assert.equal(events.filter((e) => e.event === "state").at(-1).state, "listening", "listening again");
  assert.ok(mic(), "the microphone stays open");
  spoken.text("Nothing else changed."); spoken.done();
  await wait(20);
  assert.equal(events.filter((e) => e.event === "state").at(-1).state, "listening", "what came after Stop is not spoken");
  await voice.call({ action: "stop" }, notify);
});

test("while it listens the microphone's level is told, 0 to 1, at most ten times a second", async () => {
  const { voice, notify, events, mic } = rig();
  await voice.call({ action: "start", approval: true }, notify);
  const loud = Float32Array.from({ length: 512 }, (_, i) => 0.3 * Math.sin(i / 3)), quiet = new Float32Array(512);
  for (let i = 0; i < 3; i += 1) { await mic()(quiet); await wait(110); }
  await mic()(loud);
  const levels = events.filter((e) => e.event === "level").map((e) => e.value);
  assert.ok(levels.length >= 3 && levels.length <= 5, `${levels}`);
  assert.ok(levels.every((v) => v >= 0 && v <= 1));
  assert.equal(levels[0], 0, "silence is 0");
  assert.ok(levels.at(-1) > 0.6, `speech is high: ${levels.at(-1)}`);
  await voice.call({ action: "stop" }, notify);
});
