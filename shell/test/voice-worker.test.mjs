// The voice in a worker of its own (voice-local.mjs workerVoice, voice-tts-worker.mjs): the page phonemizes and asks,
// the worker makes the sound, and a worker that does not start or fails is said so, so the caller makes the voice on
// the page instead. The worker is stood in for; the real one runs in test/voice-e2e.browser.test.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import { workerVoice } from "../voice-local.mjs";
import { keptPhrases } from "../voice-local.mjs";

/** A stand-in worker: answers as voice-tts-worker.mjs does, by `script(message)`. */
function fake(script) {
  const w = { posted: [], terminated: false, onmessage: null, onerror: null,
    postMessage(m) { w.posted.push(m); queueMicrotask(async () => { const r = await script(m, w); if (r) w.onmessage({ data: { id: m.id, ...r } }); }); },
    terminate() { w.terminated = true; } };
  return w;
}
const phonemize = (text) => `/${text}/`;

test("it opens, then each sentence is phonemized on the page and made in the worker", async () => {
  const w = fake((m) => (m.open ? { ok: true } : { samples: new Float32Array([m.say.length]), rate: 24000 }));
  const tts = await workerVoice({ gpu: false, threads: 4 }, phonemize, { start: () => w });
  assert.deepEqual(w.posted[0].open, { gpu: false, threads: 4 });
  const made = await tts("Hello.", { speed: 1.1 });
  assert.deepEqual(w.posted[1], { id: 2, say: "/Hello./", opts: { speed: 1.1 } });
  assert.deepEqual([made.samples[0], made.rate, made.phonemes], [8, 24000, "/Hello./"]);
});

test("answers come back to the sentence that asked, in any order", async () => {
  const w = fake(async (m) => { if (m.open) return { ok: true }; await new Promise((r) => setTimeout(r, m.say === "/a/" ? 20 : 1)); return { samples: new Float32Array([m.say.charCodeAt(1)]), rate: 24000 }; });
  const tts = await workerVoice({}, phonemize, { start: () => w });
  const [a, b] = await Promise.all([tts("a"), tts("b")]);
  assert.deepEqual([a.samples[0], b.samples[0]], [97, 98]);
});

test("a worker in which the voice does not load is closed and said so", async () => {
  const w = fake((m) => (m.open ? { error: "no available backend found" } : null));
  await assert.rejects(workerVoice({}, phonemize, { start: () => w }), /no available backend/);
  assert.equal(w.terminated, true);
});

test("a worker that does not start is said so; one that fails later fails what waits on it", async () => {
  const dead = fake(() => null);
  const opening = workerVoice({}, phonemize, { start: () => dead });
  await new Promise((r) => setTimeout(r, 5));
  dead.onerror({ message: "404", preventDefault() {} });
  await assert.rejects(opening, /the voice's worker failed: 404/);
  const w = fake((m, self) => { if (m.open) return { ok: true }; self.onerror({ message: "out of memory" }); return null; });
  const tts = await workerVoice({}, phonemize, { start: () => w });
  await assert.rejects(tts("Hello."), /out of memory/);
  await assert.rejects(tts("Again."), /out of memory/, "and what is asked after");
});

test("closed, it makes nothing more", async () => {
  const w = fake((m) => (m.open ? { ok: true } : { samples: new Float32Array(1), rate: 24000 }));
  const tts = await workerVoice({}, phonemize, { start: () => w });
  tts.close();
  assert.equal(w.terminated, true);
  await assert.rejects(tts("Hello."), /closed/);
});

test("a large model is handed over, not copied, and comes back if the voice does not open", async () => {
  const big = new Uint8Array(129 << 20);
  let transferred = null;
  const w = fake((m) => (m.open ? { error: "no GPU here", model: m.open.model } : null));
  const post = w.postMessage; w.postMessage = (m, transfer) => { transferred = transfer; post(m); };
  const failed = await workerVoice({ gpu: true, model: big }, phonemize, { start: () => w }).catch((e) => e);
  assert.deepEqual(transferred, [big.buffer], "its buffer is in the transfer list");
  assert.equal(failed.model, big, "and the error carries the model back");
  const small = new Uint8Array(1 << 20);
  const w2 = fake((m) => (m.open ? { ok: true } : null));
  const post2 = w2.postMessage; w2.postMessage = (m, transfer) => { transferred = transfer; post2(m); };
  await workerVoice({ gpu: false, model: small }, phonemize, { start: () => w2 });
  assert.deepEqual(transferred, [], "a small one is copied, and the page keeps it");
});

test("the same words in the same voice are made once, and kept by content address", async () => {
  let made = 0;
  const voice = async (text, opts = {}) => { made += 1; return { samples: new Float32Array(1000).fill(opts.speed ?? 1), rate: 24000, phonemes: text }; };
  const tts = keptPhrases(voice, { voice: "WebGPU blake3:aa", most: 3 * 4000 });
  const first = await tts("Sure!");
  assert.equal(await tts("Sure!"), first, "the second time it is the sound made the first time");
  assert.equal(made, 1);
  await tts("Sure!", { speed: 1.2 }); await tts("sure!");
  assert.equal(made, 3, "another speed, or other words, is another sound");
  await keptPhrases(voice, { voice: "WebAssembly blake3:aa" })("Sure!");
  assert.equal(made, 4, "and so is another voice");
  assert.deepEqual(tts.kept(), { phrases: 3, bytes: 12000, hits: 1 });
  await tts("One more."); await tts("Sure!");
  assert.deepEqual([tts.kept().phrases, made], [3, 6], "past its size the least lately said is dropped, and made again when asked");
});
