// The local voice engines, each on the best hardware this machine has: the default for every Holospace.
// Where each runs is the place word's (HK-74, the voice kernel): the GPU (WebGPU) wherever it is there and answers its
// canary as the CPU does; WebAssembly with threads everywhere else, and whenever a GPU path fails or computes wrong
// (measured: Firefox's WebGPU gave the Tab engine wrong answers, 2026-12-01). Its rules, by measurement (2026-12-02):
//   voice activity (Silero, 2 MB): WebAssembly, one frame of 32 ms in 0.5 ms; a GPU round trip costs more than that.
//   speech to text (Moonshine Base): WebAssembly with threads; its decoder is one token at a time, small matrices.
//   the voice (Kokoro 82M): WebGPU by default, the fp32 model made right for the GPU in the browser
//   (voice-kokoro-gpu.mjs): real-time factor 0.22 there, against 0.42 on four CPU threads and 1.5 on one.
//   the answer (Qwen2.5 0.5B Instruct, wllama), where the loop has its own: WebGPU, its layers offloaded; else CPU
//   threads. In the IDE the agent answers, and no language model is loaded here.
// `bytes(key)` gives a file's bytes by its key in FILES (the caller decides where files come from and verifies them).
import { ask } from "./agent-kernel.mjs";
import { needsCompat, threadsHere } from "./agent-local.mjs";
import { kokoroForGpu } from "./voice-kokoro-gpu.mjs";
import * as E from "./voice-engines.mjs";
import { scriptURL } from "./trusted-types.mjs";
import { labelOf } from "./store.mjs";
import { openTurnEnd } from "./voice-turn.mjs";

const blobUrl = (b, type = "text/javascript") => URL.createObjectURL(new Blob([b], { type }));
export const FILES = Object.freeze({
  ort: "ort.wasm.bundle.min.mjs", ortWasm: "ort-wasm-simd-threaded.wasm", ortGlue: "ort-wasm-simd-threaded.mjs",
  ortGpu: "ort.webgpu.bundle.min.mjs", ortGpuWasm: "ort-wasm-simd-threaded.asyncify.wasm", ortGpuGlue: "ort-wasm-simd-threaded.asyncify.mjs",
  vad: "silero_vad.onnx", sttEncoder: "moonshine_base_encoder.onnx", sttDecoder: "moonshine_base_decoder.onnx", sttTokenizer: "moonshine_tokenizer.json",
  sttFeatures: "parakeet_features.onnx", sttLargeEncoder: "parakeet_encoder.onnx", sttLargeDecoder: "parakeet_decoder.onnx", sttLargeVocab: "parakeet_vocab.txt",
  gold: "misaki_us_gold.json", silver: "misaki_us_silver.json", ttsVocab: "kokoro_tokenizer.json", ttsVoice: "kokoro_af_heart.bin",
  ttsFp32: "kokoro_fp32.onnx", ttsCpu: "kokoro_q8f16.onnx",
  streamConditioner: "pocket_conditioner.onnx", streamMain: "pocket_main.onnx", streamFlow: "pocket_flow.onnx", streamDecoder: "pocket_decoder.onnx",
  streamMeta: "pocket_bundle.json", streamTokenizer: "pocket_tokenizer.model", streamVoices: "pocket_voices.bin",
  streamEncoder: "pocket_encoder.onnx", streamBos: "pocket_bos.npy", streamClip: "pocket_voice_alba.wav", mannerGentle: "pocket_manner_gentle.wav", mannerLively: "pocket_manner_lively.wav",
  turn: "smart_turn.onnx",
  llm: "qwen2.5-0.5b-instruct-q4_0.gguf", llmWasm: "wllama.wasm", llmCompat: "wllama-compat.wasm", llmModule: "wllama.index.js",
});

/**
 * What kind of machine this is, for the hear word (HK-88), which decides which transcriber it is given: "phone" (a
 * phone or tablet) or "other". Cores and memory are not asked: some browsers answer them at random, for privacy.
 */
export const deviceHere = () => {
  const n = globalThis.navigator;
  if (!n) return "phone";
  return (n.userAgentData?.mobile ?? /Mobi|Android|iPhone|iPad|iPod/.test(n.userAgent ?? "")) ? "phone" : "other";
};
/** Whether this machine is given the larger transcriber (Parakeet, 670 MB) first: the hear word's answer. */
export const largeHearingHere = async (kernels) => (await ask(kernels, "hear", { device: deviceHere(), opened: "untried" })) === "large";

/**
 * Whether this page tries the voice that streams (Pocket TTS): the speak word's answer (HK-89), given whether the page
 * has four threads. There it is made faster than it is played (2.2 s for 3.2 s of sound, measured); on one thread a
 * little slower (3.3 s), and the sound would break, so such a page keeps the voice that makes a piece whole.
 */
export const streamingVoiceHere = async (kernels, threads = threadsHere()) => (await ask(kernels, "speak", { threads: threads >= 4 ? "four" : "fewer", check: "untried" })) === "try";
/**
 * The streaming voice's voices that may be used, by where each recording comes from (Kyutai's own list of them, in
 * kyutai/pocket-tts-without-voice-cloning's README and kyutai/tts-voices):
 *   marius, javert   volunteers' donated voices, CC0 (voice-donations/Selfie.wav, Butter.wav)
 *   azelma, eponine, fantine   unnamed speakers of the VCTK corpus, CC-BY-4.0
 *   alba   the voice actor Alba MacKenna, CC-BY-4.0 (alba-mackenna/casual.wav): a named person, and Q's voice by the
 *          owner's choice
 * The same file also holds cosette and jean, made from recordings licensed for non-commercial use only (Expresso,
 * EARS): they are never opened.
 */
export const STREAM_VOICES = Object.freeze(["alba", "fantine", "eponine", "azelma", "marius", "javert"]);
/**
 * Q's voice where it streams: alba, the voice actor Alba MacKenna's (CC-BY-4.0, credited on the page and in
 * docs/SPEECH-TO-SPEECH.md), made from her "Casual" recording. The owner chose it by ear from all six, knowing it is a
 * named person's (2026-12-03; docs/SPEECH-TO-SPEECH-TEST.md, section 21), and asked for one tone, clear and
 * confident: of her recordings, "Casual" was the clearer and quicker (section 23).
 */
export const STREAM_VOICE = "alba";
/**
 * The voice with other manners of speaking (recordings of the same speaker), and whether they are used: not, by the
 * owner's choice, so Q speaks in one tone, clear and confident (docs/SPEECH-TO-SPEECH-TEST.md, section 23).
 */
const VOICE_WITH_MANNERS = "alba";
export const ONE_TONE = true;

/** What this machine offers: threads (D22: several only where the page is isolated), and the GPU with its features. */
export async function hardware() {
  const adapter = await globalThis.navigator?.gpu?.requestAdapter?.({ powerPreference: "high-performance" }).catch(() => null);
  return { threads: threadsHere(), gpu: Boolean(adapter), f16: Boolean(adapter?.features?.has("shader-f16")), cores: globalThis.navigator?.hardwareConcurrency ?? 1 };
}

const HAND_OVER = 128 << 20; // a model larger than this is handed to the worker, not copied to it

/**
 * The voice in a worker of its own (voice-tts-worker.mjs), so making a sentence does not keep the page from hearing:
 * tts(text, opts) → { samples, rate, phonemes }, with close(). Throws if the worker does not start or Kokoro does not
 * load in it (the caller then makes the voice on the page, as before).
 */
export async function workerVoice(open, phonemize, { start = () => new Worker(scriptURL(new URL("./voice-tts-worker.mjs", import.meta.url)), { type: "module" }) } = {}) {
  const worker = start();
  const waiting = new Map();
  let next = 1, broken = null;
  const fail = (error) => { broken = error; for (const [, w] of waiting) w.reject(error); waiting.clear(); };
  worker.onmessage = ({ data }) => { const w = waiting.get(data.id); if (!w) return; if (data.chunk) { w.chunk?.(data); return; } waiting.delete(data.id); if (data.error) w.reject(Object.assign(new Error(data.error), data.model ? { model: data.model } : {})); else w.resolve(data); };
  worker.onerror = (e) => { e.preventDefault?.(); fail(new Error(`the voice's worker failed: ${e.message ?? "it did not start"}`)); };
  const call = (message, transfer = []) => (broken ? Promise.reject(broken) : new Promise((resolve, reject) => { const id = next++; waiting.set(id, { resolve, reject }); worker.postMessage({ id, ...message }, transfer); }));
  // A large model that is the whole of its buffer is handed over, not copied: copying the GPU's 326 MB failed outright
  // on a page with little memory to spare ("Data cannot be cloned, out of memory", measured). If the voice does not
  // open in the worker the model comes back on the error (`error.model`).
  const m = open.model, whole = m?.buffer && !(m.buffer instanceof (globalThis.SharedArrayBuffer ?? class {})) && m.byteOffset === 0 && m.byteLength === m.buffer.byteLength && m.byteLength > HAND_OVER;
  let manners = [], turn = false;
  try { const opened = await call({ open }, whole ? [m.buffer] : []); manners = opened.manners ?? []; turn = opened.turn === true; } catch (error) { worker.terminate(); throw error; }
  // Whether a turn has ended, asked of the worker where its model opened there: the last eight seconds are enough.
  const ended = async (samples) => (await call({ ended: samples.length > 128000 ? samples.slice(samples.length - 128000) : samples })).likely;
  const tts = async (text, opts = {}) => {
    const phonemes = phonemize(text);
    const { samples, rate } = await call({ say: phonemes, opts });
    return { samples, rate, phonemes };
  };
  // A voice that gives its sound as it is made: the parts as the worker posts them. Leaving the loop early (the
  // person spoke over the answer) tells the worker to stop making the rest.
  const stream = async function* (text, opts = {}) {
    if (broken) throw broken;
    const parts = [];
    let wake = null, over = false, failed = null;
    const id = next++;
    const told = () => { wake?.(); wake = null; };
    waiting.set(id, { chunk: (d) => { parts.push({ samples: d.chunk, rate: d.rate }); told(); }, resolve: () => { over = true; told(); }, reject: (e) => { failed = e; over = true; told(); } });
    worker.postMessage({ id, say: phonemize(text), opts: { speed: opts.speed, manner: opts.manner ?? null }, stream: true });
    try {
      for (;;) {
        if (parts.length) { yield parts.shift(); continue; }
        if (failed) throw failed;
        if (over) return;
        await new Promise((r) => { wake = r; });
      }
    } finally { if (!over) { waiting.delete(id); worker.postMessage({ cancel: id }); } }
  };
  return Object.assign(tts, { close: () => { fail(new Error("the voice was closed")); worker.terminate(); } }, open.pocket ? { stream, manners } : {}, turn ? { ended } : {});
}

const TTS_PROBE = ["The capital of France", "It lies on the river Seine."];

/**
 * What the voice has made before, kept by content address: the BLAKE3 label of the voice (`voice`: its engine and its
 * own data's label), the speed and the words. The same words in the same voice are the same sound, so they are made
 * once: an answer that begins as an earlier one did ("Sure!", "I'm sorry,") begins at once. Held in memory for this
 * visit, the least lately said dropped past `most` bytes. `said.kept()` tells { phrases, bytes, hits }.
 */
export function keptPhrases(tts, { voice = "", most = 24e6 } = {}) {
  const kept = new Map();
  let held = 0, hits = 0;
  const keyOf = (text, opts) => labelOf(new TextEncoder().encode(["holospace/voice-phrase/1", voice, opts.speed ?? 1, opts.manner ?? "", text].join(String.fromCharCode(10))));
  const had = (key) => { const have = kept.get(key); if (have) { hits += 1; kept.delete(key); kept.set(key, have); } return have; };
  const keep = (key, made) => {
    const size = made?.samples?.byteLength ?? 0;
    if (size <= 0 || size > most) return;
    kept.set(key, made); held += size;
    for (const [k, v] of kept) { if (held <= most) break; kept.delete(k); held -= v.samples.byteLength; }
  };
  const said = async (text, opts = {}) => {
    const key = keyOf(text, opts);
    const have = had(key);
    if (have) return have;
    const made = await tts(text, opts);
    keep(key, made);
    return made;
  };
  // A voice that streams: what was kept is given whole, at once; what is new is given as it is made, and kept once it
  // has been made to its end (not when it was stopped part way).
  const stream = async function* (text, opts = {}) {
    const key = keyOf(text, opts);
    const have = had(key);
    if (have) { yield have; return; }
    const parts = [];
    let rate = 24000;
    for await (const part of tts.stream(text, opts)) { parts.push(part.samples); rate = part.rate; yield part; }
    if (parts.length) { const samples = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { samples.set(p, at); at += p.length; } keep(key, { samples, rate }); }
  };
  return Object.assign(said, { close: () => tts.close?.(), kept: () => ({ phrases: kept.size, bytes: held, hits }) }, typeof tts.stream === "function" ? { stream, manners: tts.manners ?? [] } : {});
}

// Written to be said aloud: the voice takes its intonation from the words and their punctuation.
const SYSTEM = "You are Q, the voice of Hologram, talking with someone out loud. Answer in English, in one to three short sentences, the way a person speaks: contractions, plain words, no lists or markup. Open with a word of feeling where it fits (Great, Sorry, Hmm).";
const chat = (history, question) => `<|im_start|>system\n${SYSTEM}<|im_end|>\n${history.slice(-6).map(([u, a]) => `<|im_start|>user\n${u}<|im_end|>\n<|im_start|>assistant\n${a}<|im_end|>\n`).join("")}<|im_start|>user\n${question}<|im_end|>\n<|im_start|>assistant\n`;
/** A fixed question whose greedy answer the CPU gives: a GPU that does not give it is not used. */
const LLM_CANARY = Object.freeze({ question: "What is the capital of France? Answer with one word.", answer: /paris/i });
/** A fixed phrase the voice must say so that the transcriber hears it: a GPU voice that does not is not used. */
const TTS_CANARY = Object.freeze({ text: "Hello there, good morning.", heard: /hello/i });

/**
 * A stream of text pieces as an async iterable, with push(text), end() and cancel(): what the voice loop speaks from.
 * `onCancel` runs on the loop's cancel (a barge-in or release).
 */
export function textStream({ onCancel = () => {} } = {}) {
  const queue = [], waiters = [];
  let over = false;
  const put = (v) => { const w = waiters.shift(); if (w) w(v); else queue.push(v); };
  return {
    push(text) { if (!over && text) put({ value: String(text) }); },
    end() { if (!over) { over = true; put({ done: true }); } },
    cancel() { if (!over) { over = true; put({ done: true }); onCancel(); } },
    get over() { return over; },
    async *[Symbol.asyncIterator]() { for (;;) { const v = queue.length ? queue.shift() : await new Promise((r) => waiters.push(r)); if (v.done) return; yield v.value; } },
  };
}

/**
 * Opens every engine of the voice loop: { vad, bargeVad, stt, tts, llm, plan }. `plan` says where each runs and why
 * (for the page to show). `status(text)` reports progress. `prefer` forces a path ("cpu") for comparison. `answer`:
 * whether to load the loop's own language model (false where something else answers, as the IDE's agent does).
 * `kernels` holds the voice kernel: the place word decides where each engine runs.
 */
export async function openLocalVoice({ kernels, bytes, status = () => {}, prefer = "best", hw = null, answer = true, worker = true, large = null, compare = true, stream = "auto", streamVoice = STREAM_VOICE }) {
  hw ??= await hardware();
  // Which transcriber, and whether the voice streams, are the kernel's to say (hear, speak); `large` and `stream`
  // given as true or false are a test's or a comparison's own choice of what to open.
  const device = deviceHere();
  large ??= (await ask(kernels, "hear", { device, opened: "untried" })) === "large";
  const speaks = (check) => ask(kernels, "speak", { threads: hw.threads >= 4 ? "four" : "fewer", check });
  const gpu = hw.gpu && prefer !== "cpu";
  const place = (engine, canary = "untried") => ask(kernels, "place", { engine, gpu: gpu ? "yes" : "no", canary });
  for (const engine of ["vad", "stt"]) if ((await place(engine)) !== "cpu") throw new Error(`the place word put ${engine} on a GPU this loop has no path for`);
  const text = async (f) => new TextDecoder().decode(await bytes(f));
  const plan = { threads: hw.threads, gpu: hw.gpu, f16: hw.f16, vad: "WebAssembly", stt: "WebAssembly", hears: "Moonshine Base", voice: "Kokoro", tts: "WebAssembly", ttsIn: "the page", llm: "WebAssembly", notes: [] };
  const t0 = performance.now();

  status(`Loading speech recognition (${hw.threads} thread${hw.threads > 1 ? "s" : ""})…`);
  const ort = await import(blobUrl(await bytes("ort")));
  const wasm = await bytes("ortWasm");
  ort.env.wasm.numThreads = hw.threads;
  ort.env.wasm.wasmBinary = wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength);
  if (hw.threads > 1) ort.env.wasm.wasmPaths = { mjs: blobUrl(await bytes("ortGlue")), wasm: blobUrl(wasm, "application/wasm") };
  const cpuSession = async (f) => ort.InferenceSession.create(await bytes(f), { graphOptimizationLevel: "all" });
  const vadS = await cpuSession("vad");
  // The larger transcriber where this machine is given it and it opens; the smaller everywhere else.
  let stt = null;
  if (large) {
    try {
      const [f, e, d] = [await cpuSession("sttFeatures"), await cpuSession("sttLargeEncoder"), await cpuSession("sttLargeDecoder")];
      bytes.forget?.("sttLargeEncoder");
      const larger = E.openParakeet(ort, f, e, d, await text("sttLargeVocab"));
      if ((await ask(kernels, "hear", { device, opened: "yes" })) === "large") { stt = larger; plan.hears = "Parakeet 0.6B"; }
    } catch (why) {
      const said = await ask(kernels, "hear", { device, opened: "no" });
      plan.notes.push(`the larger transcriber did not open (${String(why?.message ?? why).slice(0, 80)}); the hear word answered ${said}`);
    }
  }
  if (!stt) { const [enc, dec] = [await cpuSession("sttEncoder"), await cpuSession("sttDecoder")]; stt = E.openMoonshine(ort, enc, dec, await text("sttTokenizer")); }
  const vad = E.openVad(ort, vadS);
  // Whether a turn has ended, by how what was said sounds (voice-turn.mjs): where its model is here and opens.
  // In the voice's worker where there is one (the voice is idle while the person speaks); on the page otherwise.
  let ended = null, turnBytes = null;
  try { turnBytes = await bytes("turn"); ended = openTurnEnd(ort, await ort.InferenceSession.create(turnBytes, { graphOptimizationLevel: "all" })); plan.turn = "by how it sounds (Smart Turn)"; }
  catch (why) { plan.turn = "by silence"; plan.notes.push(`the turn-end model did not open (${String(why?.message ?? why).slice(0, 60)}); a turn ends at a silence`); }
  // While the answer is spoken, barge-in needs clearer, longer speech: the answer's own echo should not interrupt it.
  // The same detector, asked strictly: what it finds then is ended by the silence it hears after.
  const bargeVad = (frame) => vad(frame, true);

  status("Loading the voice…");
  const canary = async (made) => { const s = await made(TTS_CANARY.text); return s.samples.every(Number.isFinite) && TTS_CANARY.heard.test(await stt(E.to16k([s.samples], s.rate))); };
  // The voice that gives its sound as it is made, where this page is given it (four threads) and it speaks rightly;
  // the voice that makes a piece whole everywhere else.
  let tts = null, voiceLabel = "";
  if (worker && (stream === true || (stream === "auto" && (await speaks("untried")) === "try"))) {
    let made = null;
    try {
      // Q's own voice is made in the tab from its recording, so only that recording is fetched; a voice asked for by
      // name (the test page) is read from the export's voices file, which holds all of them.
      const own = streamVoice === STREAM_VOICE;
      const names = { conditioner: "streamConditioner", main: "streamMain", flow: "streamFlow", decoder: "streamDecoder", meta: "streamMeta", tokenizer: "streamTokenizer", ...(own ? { clip: "streamClip", encoder: "streamEncoder", bos: "streamBos" } : { voices: "streamVoices" }) };
      if (!STREAM_VOICES.includes(streamVoice)) throw new Error(`${streamVoice} is not a voice that may be used`);
      const pocket = { voice: streamVoice };
      for (const [part, file] of Object.entries(names)) pocket[part] = await bytes(file);
      // Its other manners, where this voice has them and their files are there: without them it speaks in its own
      // manner throughout (the manner word is then told none is loaded).
      if (!ONE_TONE && streamVoice === VOICE_WITH_MANNERS) try { pocket.encoder = await bytes("streamEncoder"); pocket.bos = await bytes("streamBos"); pocket.manners = { gentle: await bytes("mannerGentle"), lively: await bytes("mannerLively") }; }
      catch { delete pocket.encoder; delete pocket.manners; plan.notes.push("the voice's other manners are not here; it speaks in its own"); }
      voiceLabel = `Pocket ${streamVoice} ${labelOf(pocket.tokenizer)}`;
      made = await workerVoice({ pocket, turn: turnBytes, ort: await bytes("ort"), wasm: await bytes("ortWasm"), glue: await bytes("ortGlue"), threads: hw.threads }, (words) => words);
      const right = await canary(made);
      if (stream === true ? right : (await speaks(right ? "pass" : "fail")) === "stream") { tts = made; plan.manners = made.manners ?? []; plan.voice = `Pocket TTS (${streamVoice}${own ? ", made here from its recording" : ""}), as it is made`; plan.ttsIn = "a worker"; }
      else { made.close?.(); plan.notes.push("the streaming voice failed its canary; the other voice instead"); }
    } catch (why) { made?.close?.(); plan.notes.push(`the streaming voice did not open (${String(why?.message ?? why).slice(0, 80)}); the other voice instead`); }
  }
  if (!tts) {
  const phonemize = E.openPhonemizer(JSON.parse(await text("gold")), JSON.parse(await text("silver")));
  const vocab = JSON.parse(await text("ttsVocab")).model.vocab;
  const vb = await bytes("ttsVoice");
  const voice = new Float32Array(vb.buffer.slice(vb.byteOffset, vb.byteOffset + vb.byteLength));
  voiceLabel = labelOf(vb);
  const heardRight = async (tts) => { const s = await tts(TTS_CANARY.text); return s.samples.every(Number.isFinite) && TTS_CANARY.heard.test(await stt(E.to16k([s.samples], s.rate))); };
  // The voice is made in a worker of its own wherever one starts, on the GPU or the CPU as the place word says; where
  // none does (`worker: false`, or a browser that will not start it), on the page as before.
  const inWorker = async (onGpu) => {
    if (!worker) throw new Error("not asked for");
    const made = await workerVoice({ gpu: onGpu, turn: turnBytes, ort: await bytes(onGpu ? "ortGpu" : "ort"), wasm: await bytes(onGpu ? "ortGpuWasm" : "ortWasm"), glue: await bytes(onGpu ? "ortGpuGlue" : "ortGlue"), model: await bytes(onGpu ? "ttsFp32" : "ttsCpu"), vocab, voice, threads: hw.threads }, phonemize);
    return made;
  };
  const onPage = (why) => { if (worker) plan.notes.push(`the voice's worker did not open (${String(why?.message ?? why).slice(0, 80)}); the voice is made on the page`); };
  if ((await place("tts")) === "try") {
    let candidate = null, where = "a worker";
    let returned = null; // the GPU's model, handed back by a worker in which it did not open
    try { candidate = await inWorker(true); } catch (why) { returned = why?.model ?? null; onPage(why); where = "the page"; }
    try {
      if (!candidate) {
      const ortGpu = await import(blobUrl(await bytes("ortGpu")));
      const gw = await bytes("ortGpuWasm");
      // The WebAssembly is handed over as bytes, not as a blob: URL to fetch: space.html's policy lets a page connect
      // to its own origin and HTTPS, not to blob:, and there the GPU voice never opened (docs/SPEECH-TO-SPEECH-TEST.md).
      ortGpu.env.wasm.wasmBinary = gw.buffer.slice(gw.byteOffset, gw.byteOffset + gw.byteLength);
      ortGpu.env.wasm.wasmPaths = { mjs: blobUrl(await bytes("ortGpuGlue")) };
      ortGpu.env.wasm.numThreads = 1;
      const s = await ortGpu.InferenceSession.create(kokoroForGpu(returned ?? (await bytes("ttsFp32"))), { executionProviders: ["webgpu"], graphOptimizationLevel: "all" });
      candidate = E.openKokoro(ortGpu, s, { vocab, voice, phonemize });
      }
      if ((await place("tts", (await heardRight(candidate)) ? "pass" : "fail")) === "gpu") {
        tts = candidate; plan.tts = "WebGPU"; plan.ttsIn = where;
        // The word allows the GPU; whether it is the faster is measured. With four threads the CPU's voice can be the
        // quicker (here 0.45 of real time against 0.81), and it leaves the GPU to the language model. The same words
        // in each: a first phrase unmeasured, which pays for what is set up once, then one of another length timed,
        // since an answer's pieces are each of a new length (and a new length is what the GPU's voice is slow at).
        if (hw.threads >= 4 && worker && compare) {
          try {
            const timed = async (v) => { await v(TTS_PROBE[0]); const t = performance.now(); await v(TTS_PROBE[1]); return performance.now() - t; };
            const onGpu = await timed(candidate);
            const cpu = await inWorker(false);
            const onCpu = await timed(cpu);
            if (onCpu < onGpu) { candidate.close?.(); tts = cpu; plan.tts = "WebAssembly"; plan.ttsIn = "a worker"; plan.notes.push(`the CPU voice is the faster here (${onCpu.toFixed(0)} ms against ${onGpu.toFixed(0)} ms on the GPU for the same words)`); }
            else { cpu.close?.(); plan.notes.push(`the GPU voice is the faster here (${onGpu.toFixed(0)} ms against ${onCpu.toFixed(0)} ms on the CPU for the same words)`); }
          } catch (why) { plan.notes.push(`the voices were not compared (${String(why?.message ?? why).slice(0, 60)})`); }
        }
      }
      else { candidate.close?.(); plan.notes.push("the GPU voice failed its canary; the CPU voice instead"); }
    } catch (e) { candidate?.close?.(); plan.notes.push(`the GPU voice did not open (${String(e?.message ?? e).slice(0, 80)}); the CPU voice instead`); }
  }
  if (!tts) {
    try { tts = await inWorker(false); await tts("Ready."); plan.ttsIn = "a worker"; }
    catch (why) { if (plan.tts !== "WebGPU" && !plan.notes.some((n) => n.startsWith("the voice's worker"))) onPage(why); tts?.close?.(); tts = E.openKokoro(ort, await cpuSession("ttsCpu"), { vocab, voice, phonemize }); await tts("Ready."); }
  }
  }
  if (ended && tts.ended) ended = tts.ended;
  // What it makes is kept by content address, so the same words are made once.
  tts = keptPhrases(tts, { voice: `${plan.tts} ${voiceLabel}` });
  if (!answer) { plan.llm = null; plan.loadMs = performance.now() - t0; return { vad, bargeVad, stt, tts, ended, llm: null, plan, exit: async () => { tts.close?.(); } }; }

  status("Loading the language model…");
  const { Wllama } = await import(blobUrl(await bytes("llmModule")));
  const wasmUrl = blobUrl(await bytes("llmWasm"), "application/wasm");
  const compatUrl = needsCompat() ? blobUrl(await bytes("llmCompat"), "application/wasm") : null;
  const file = new File([await bytes("llm")], "model.gguf");
  const none = { list: async () => [], open: async () => null };
  const load = async (onGpu) => {
    const w = new Wllama({ default: wasmUrl }, { suppressNativeLog: true, cacheManager: none, modelManager: { cacheManager: none } });
    w.setCompat(compatUrl ? { wasm: compatUrl } : null);
    await w.loadModel([file], { n_ctx: 2048, n_threads: hw.threads, ...(onGpu ? {} : { n_gpu_layers: 0 }) });
    return w;
  };
  const tryGpu = (await place("llm")) === "try";
  let wllama = await load(tryGpu);
  if (tryGpu) {
    const said = await wllama.createCompletion({ prompt: chat([], LLM_CANARY.question), max_tokens: 8, temperature: 0 }).catch(() => null);
    if ((await place("llm", LLM_CANARY.answer.test(said?.choices?.[0]?.text ?? "") ? "pass" : "fail")) === "gpu") plan.llm = "WebGPU";
    else { plan.notes.push("the GPU language model failed its canary; CPU threads instead"); await wllama.exit(); wllama = await load(false); }
  }
  plan.loadMs = performance.now() - t0;

  const history = [];
  /** The answer as it is made: an async iterable of text pieces, with cancel() (barge-in). `first` reports its latency. */
  function llm(question, { first = () => {} } = {}) {
    const queue = [], waiters = [];
    const abort = new AbortController();
    const push = (v) => { const w = waiters.shift(); if (w) w(v); else queue.push(v); };
    const started = performance.now();
    let answer = "", got = false;
    wllama.createCompletion({ prompt: chat(history, question), max_tokens: 120, temperature: 0.3, stream: true, abortSignal: abort.signal, onData: (chunk) => {
      const t = chunk?.choices?.[0]?.text ?? "";
      if (!got) { got = true; first(performance.now() - started); }
      answer += t; push({ value: t });
    } }).catch(() => {}).finally(() => { if (answer.trim()) history.push([question, answer.trim()]); push({ done: true }); });
    return {
      cancel: () => abort.abort(),
      async *[Symbol.asyncIterator]() { for (;;) { const v = queue.length ? queue.shift() : await new Promise((r) => waiters.push(r)); if (v.done) return; yield v.value; } },
    };
  }
  return { vad, bargeVad, stt, tts, ended, llm, plan, exit: async () => { tts.close?.(); await wllama.exit(); } };
}
