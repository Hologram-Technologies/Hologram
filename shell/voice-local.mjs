// The local voice engines, each on the best hardware this machine has: the default for every Holospace.
// The GPU (WebGPU) is used wherever it is there and answers its canary as the CPU does; WebAssembly with threads is
// the baseline everywhere else, and the fallback whenever a GPU path fails or computes wrong (measured: Firefox's
// WebGPU gave the Tab engine wrong answers, 2026-12-01). Placement, by measurement on one machine (2026-12-02):
//   voice activity (Silero, 2 MB): WebAssembly, one frame of 32 ms in 0.5 ms; a GPU round trip costs more than that.
//   speech to text (Moonshine Tiny): WebAssembly with threads; its decoder is one token at a time, small matrices.
//   the voice (Kokoro 82M): WebGPU in fp32 by default; on one CPU thread it ran slower than real time (q8f16 RTF 1.5).
//   Its fp16 export gives only NaN on WebGPU (every sample, at every optimization level, 2026-12-02): not used.
//   the answer (Qwen2.5 0.5B Instruct, wllama): WebGPU by default, its layers offloaded; else CPU threads.
// `bytes(path)` gives a file's bytes (the caller decides where files come from and verifies them).
import { needsCompat, threadsHere } from "./agent-local.mjs";
import * as E from "./voice-engines.mjs";

const blobUrl = (b, type = "text/javascript") => URL.createObjectURL(new Blob([b], { type }));
export const FILES = Object.freeze({
  ort: "ort.wasm.bundle.min.mjs", ortWasm: "ort-wasm-simd-threaded.wasm", ortGlue: "ort-wasm-simd-threaded.mjs",
  ortGpu: "ort.webgpu.bundle.min.mjs", ortGpuWasm: "ort-wasm-simd-threaded.asyncify.wasm", ortGpuGlue: "ort-wasm-simd-threaded.asyncify.mjs",
  vad: "silero_vad.onnx", sttEncoder: "moonshine_encoder.onnx", sttDecoder: "moonshine_decoder.onnx", sttTokenizer: "moonshine_tokenizer.json",
  gold: "misaki_us_gold.json", silver: "misaki_us_silver.json", ttsVocab: "kokoro_tokenizer.json", ttsVoice: "kokoro_af_heart.bin",
  ttsGpu: "kokoro_fp32.onnx", ttsCpu: "kokoro_q8f16.onnx",
  llm: "qwen2.5-0.5b-instruct-q4_0.gguf", llmWasm: "wllama.wasm", llmCompat: "wllama-compat.wasm", llmModule: "wllama.index.js",
});

/** What this machine offers: threads (D22: several only where the page is isolated), and the GPU with its features. */
export async function hardware() {
  const adapter = await globalThis.navigator?.gpu?.requestAdapter?.({ powerPreference: "high-performance" }).catch(() => null);
  return { threads: threadsHere(), gpu: Boolean(adapter), f16: Boolean(adapter?.features?.has("shader-f16")), cores: globalThis.navigator?.hardwareConcurrency ?? 1 };
}

const SYSTEM = "You are the voice of Holospace. Answer in one to three short spoken sentences, plainly, with no lists or markup.";
const chat = (history, question) => `<|im_start|>system\n${SYSTEM}<|im_end|>\n${history.slice(-6).map(([u, a]) => `<|im_start|>user\n${u}<|im_end|>\n<|im_start|>assistant\n${a}<|im_end|>\n`).join("")}<|im_start|>user\n${question}<|im_end|>\n<|im_start|>assistant\n`;
/** A fixed question whose greedy answer the CPU gives: a GPU that does not give it is not used. */
const LLM_CANARY = Object.freeze({ question: "What is the capital of France? Answer with one word.", answer: /paris/i });
/** A fixed phrase the voice must say so that the transcriber hears it: a GPU voice that does not is not used. */
const TTS_CANARY = Object.freeze({ text: "Hello there, good morning.", heard: /hello/i });

/**
 * Opens every engine of the voice loop: { vad, bargeVad, stt, tts, llm, plan }. `plan` says where each runs and why
 * (for the page to show). `status(text)` reports progress. `prefer` forces a path ("cpu") for comparison.
 */
export async function openLocalVoice({ bytes, status = () => {}, prefer = "best", hw = null }) {
  hw ??= await hardware();
  const gpu = hw.gpu && prefer !== "cpu";
  const text = async (f) => new TextDecoder().decode(await bytes(f));
  const plan = { threads: hw.threads, gpu: hw.gpu, f16: hw.f16, vad: "WebAssembly", stt: "WebAssembly", tts: "WebAssembly", llm: "WebAssembly", notes: [] };
  const t0 = performance.now();

  status(`Loading speech recognition (${hw.threads} thread${hw.threads > 1 ? "s" : ""})…`);
  const ort = await import(blobUrl(await bytes(FILES.ort)));
  const wasm = await bytes(FILES.ortWasm);
  ort.env.wasm.numThreads = hw.threads;
  ort.env.wasm.wasmBinary = wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength);
  if (hw.threads > 1) ort.env.wasm.wasmPaths = { mjs: blobUrl(await bytes(FILES.ortGlue)), wasm: blobUrl(wasm, "application/wasm") };
  const cpuSession = async (f) => ort.InferenceSession.create(await bytes(f), { graphOptimizationLevel: "all" });
  const [vadS, enc, dec] = await Promise.all([cpuSession(FILES.vad), cpuSession(FILES.sttEncoder), cpuSession(FILES.sttDecoder)]);
  const stt = E.openMoonshine(ort, enc, dec, await text(FILES.sttTokenizer));
  const vad = E.openVad(ort, vadS);
  // While the answer is spoken, barge-in needs clearer, longer speech: the answer's own echo should not interrupt it.
  const bargeVad = E.openVad(ort, vadS, { threshold: 0.8, low: 0.5, minSpeechMs: 320 });

  status("Loading the voice…");
  const phonemize = E.openPhonemizer(JSON.parse(await text(FILES.gold)), JSON.parse(await text(FILES.silver)));
  const vocab = JSON.parse(await text(FILES.ttsVocab)).model.vocab;
  const vb = await bytes(FILES.ttsVoice);
  const voice = new Float32Array(vb.buffer.slice(vb.byteOffset, vb.byteOffset + vb.byteLength));
  const heardRight = async (tts) => { const s = await tts(TTS_CANARY.text); return s.samples.every(Number.isFinite) && TTS_CANARY.heard.test(await stt(E.to16k([s.samples], s.rate))); };
  let tts = null;
  if (gpu) {
    try {
      const ortGpu = await import(blobUrl(await bytes(FILES.ortGpu)));
      const gw = await bytes(FILES.ortGpuWasm);
      ortGpu.env.wasm.wasmPaths = { mjs: blobUrl(await bytes(FILES.ortGpuGlue)), wasm: blobUrl(gw, "application/wasm") };
      ortGpu.env.wasm.numThreads = 1;
      const s = await ortGpu.InferenceSession.create(await bytes(FILES.ttsGpu), { executionProviders: ["webgpu"], graphOptimizationLevel: "all" });
      const candidate = E.openKokoro(ortGpu, s, { vocab, voice, phonemize });
      if (await heardRight(candidate)) { tts = candidate; plan.tts = "WebGPU"; }
      else plan.notes.push("the GPU voice failed its canary; the CPU voice instead");
    } catch (e) { plan.notes.push(`the GPU voice did not open (${String(e?.message ?? e).slice(0, 80)}); the CPU voice instead`); }
  }
  if (!tts) { tts = E.openKokoro(ort, await cpuSession(FILES.ttsCpu), { vocab, voice, phonemize }); await tts("Ready."); }

  status("Loading the language model…");
  const { Wllama } = await import(blobUrl(await bytes(FILES.llmModule)));
  const wasmUrl = blobUrl(await bytes(FILES.llmWasm), "application/wasm");
  const compatUrl = needsCompat() ? blobUrl(await bytes(FILES.llmCompat), "application/wasm") : null;
  const file = new File([await bytes(FILES.llm)], "model.gguf");
  const none = { list: async () => [], open: async () => null };
  const load = async (onGpu) => {
    const w = new Wllama({ default: wasmUrl }, { suppressNativeLog: true, cacheManager: none, modelManager: { cacheManager: none } });
    w.setCompat(compatUrl ? { wasm: compatUrl } : null);
    await w.loadModel([file], { n_ctx: 2048, n_threads: hw.threads, ...(onGpu ? {} : { n_gpu_layers: 0 }) });
    return w;
  };
  let wllama = await load(gpu);
  if (gpu) {
    const said = await wllama.createCompletion({ prompt: chat([], LLM_CANARY.question), max_tokens: 8, temperature: 0 }).catch(() => null);
    if (LLM_CANARY.answer.test(said?.choices?.[0]?.text ?? "")) plan.llm = "WebGPU";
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
  return { vad, bargeVad, stt, tts, llm, plan, exit: () => wllama.exit() };
}
