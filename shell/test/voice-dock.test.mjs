// One thing sounds at a time (voice-dock.mjs; the frame's widget dock, contract 0.1): the spoken voice tells the page
// that frames it when it begins to sound and when it ends, to that page's origin only, under one fixed key; and a
// pause is taken only from that parent at that origin under that key, and ends the spoken answer at once with the
// microphone as it was. Here with a scripted window and the voice's scripted engines.
import assert from "node:assert/strict";
import test from "node:test";
import { ideVoice } from "../ide-voice.mjs";
import { VOICE_DESCRIPTOR, VOICE_KEY, voiceDock } from "../voice-dock.mjs";
import { labelOf } from "../holospace.mjs";
import { kernels } from "./helpers.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 3000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error("timed out"); await wait(2); } };
const ORIGIN = "https://gethologram.ai";

/** A page framed by another at the same origin: what it posts to its parent, and a way to deliver a message to it. */
function framed() {
  const posted = [], listeners = new Set();
  const parent = { postMessage: (data, origin) => posted.push({ data, origin }) };
  const win = { parent, location: { origin: ORIGIN }, addEventListener: (type, f) => { if (type === "message") listeners.add(f); }, removeEventListener: (type, f) => listeners.delete(f) };
  const deliver = (data, { source = parent, origin = ORIGIN } = {}) => { for (const f of [...listeners]) f({ data, source, origin }); };
  return { win, parent, posted, deliver, listeners };
}
const notice = (state) => ({ data: { hologramFrame: 1, type: "widget", key: VOICE_KEY, name: "Voice", state, quiet: true }, origin: ORIGIN });
const PAUSE = { hologramFrame: 1, type: "widget", key: VOICE_KEY, do: "pause" };

test("the voice's key is the label of its fixed descriptor", () => {
  assert.equal(VOICE_KEY, labelOf(new TextEncoder().encode(VOICE_DESCRIPTOR)));
  assert.match(VOICE_KEY, /^blake3:[0-9a-f]{64}$/);
});

test("the notice goes to the parent at this origin, once per change, and a page with no parent says nothing", () => {
  const { win, posted, listeners } = framed();
  const dock = voiceDock({ win });
  dock.sounding(true); dock.sounding(true); dock.sounding(false); dock.sounding(false);
  assert.deepEqual(posted, [notice("playing"), notice("paused")]);
  dock.sounding(true); dock.close();
  assert.deepEqual(posted.slice(2), [notice("playing"), notice("paused")], "closing says the voice is silent");
  assert.equal(listeners.size, 0);
  // The top page, and no window at all (Node, a worker).
  const top = { location: { origin: ORIGIN }, addEventListener() { throw new Error("no listener is set"); } };
  top.parent = top;
  for (const none of [top, undefined, null]) { const d = voiceDock({ win: none }); d.sounding(true); d.close(); }
});

test("a pause is taken only from the parent, at this origin, under the voice's own key", () => {
  const { win, deliver } = framed();
  let paused = 0;
  voiceDock({ win, onPause: () => { paused += 1; } });
  deliver(PAUSE, { source: { postMessage() {} } });
  deliver(PAUSE, { origin: "https://example.com" });
  deliver({ ...PAUSE, key: `blake3:${"0".repeat(64)}` });
  deliver({ ...PAUSE, do: "play" });
  deliver({ ...PAUSE, hologramFrame: 2 });
  deliver({ ...PAUSE, type: "frame" });
  deliver(null); deliver("pause"); deliver({});
  assert.equal(paused, 0);
  deliver(PAUSE);
  assert.equal(paused, 1);
  // Nested one page deeper, the frame is the top page: its pause is taken too, at this origin only.
  const nested = framed();
  nested.win.top = { postMessage() {} };
  let deep = 0;
  voiceDock({ win: nested.win, onPause: () => { deep += 1; } });
  nested.deliver(PAUSE, { source: nested.win.top, origin: "https://example.com" });
  nested.deliver(PAUSE, { source: { postMessage() {} } });
  assert.equal(deep, 0);
  nested.deliver(PAUSE, { source: nested.win.top });
  nested.deliver(PAUSE);
  assert.equal(deep, 2);
});

function rig(win) {
  const played = [], events = [];
  let n = 0, onFrame = null;
  const script = { 2: "speech", 8: "silence" };
  const parts = {
    pinned: async () => ({ answer: "run", bytes: async () => new Uint8Array() }),
    local: async () => ({ vad: () => script[n++] ?? null, bargeVad: () => null, stt: async () => "Is it proved", tts: async (s) => ({ samples: new Float32Array(1), rate: 24000, text: s }), plan: { tts: "cpu" } }),
    audio: async () => ({}),
    microphone: async (_ctx, f) => { onFrame = f; return { close() { onFrame = null; } }; },
    speaker: () => ({ play: async (s) => { played.push(s.text); await wait(40); }, stop() {} }),
    dock: (options) => voiceDock({ ...options, win }),
  };
  const voice = ideVoice({ kernels, store: null, parts });
  const speakAll = async () => { for (let i = 0; i < 10; i += 1) await onFrame(new Float32Array(512)); };
  return { voice, notify: (e) => events.push(e), played, events, speakAll, mic: () => onFrame };
}

test("the frame is told while the voice sounds, and its pause ends the spoken answer with the microphone as it was", async () => {
  const { win, posted, deliver } = framed();
  const { voice, notify, events, speakAll, mic } = rig(win);
  await voice.call({ action: "start", approval: true }, notify);
  await speakAll();
  await until(() => events.some((e) => e.event === "heard"));
  assert.deepEqual(posted, [], "listening and hearing make no sound: nothing is told");
  const spoken = voice.speak({ mark: "voice" });
  spoken.text("The build passed, and all three theorems are proved. ");
  await until(() => events.some((e) => e.event === "state" && e.state === "speaking"));
  assert.deepEqual(posted, [notice("playing")]);
  // Another source begins: the frame says pause.
  deliver(PAUSE);
  await until(() => events.filter((e) => e.event === "state").at(-1).state === "listening");
  assert.deepEqual(posted, [notice("playing"), notice("paused")]);
  assert.ok(mic(), "the microphone stays open");
  spoken.text("Nothing else changed."); spoken.done();
  await wait(30);
  assert.equal(events.filter((e) => e.event === "state").at(-1).state, "listening", "what came after the pause is not spoken");
  assert.equal(posted.length, 2);
  await voice.close();
  assert.equal(posted.length, 2, "already silent: nothing more is told");
});

test("the answer ending by itself, and the person's stop, both tell the frame the voice is silent", async () => {
  const { win, posted } = framed();
  const { voice, notify, events, speakAll } = rig(win);
  await voice.call({ action: "start", approval: true }, notify);
  await speakAll();
  await until(() => events.some((e) => e.event === "heard"));
  const spoken = voice.speak({ mark: "voice" });
  spoken.text("It is proved. "); spoken.done();
  await until(() => posted.length === 2);
  assert.deepEqual(posted, [notice("playing"), notice("paused")]);
  await voice.call({ action: "stop" }, notify);
  assert.equal(posted.length, 2);
});
