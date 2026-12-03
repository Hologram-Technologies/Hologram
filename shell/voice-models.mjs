// The voice's files, pinned (docs/SPEECH-TO-SPEECH.md): each by the label of its piece table (models/<label>.json),
// fetched by HTTP Range from its pinned revision, every 1 MiB piece admitted only as its own BLAKE3 and kept in the
// store, so the voice loads again offline. Nothing is fetched without the weights word's answer and the person's yes.
// onnxruntime-web is the embedder's own pinned build (agent-models.mjs): fetched and kept once for both.
import { EMBEDDER, EMBEDDER_GPU, hasGpu } from "./agent-models.mjs";
import { openPinned } from "./agent-local.mjs";
import { largeHearingHere, streamingVoiceHere } from "./voice-local.mjs";

const HF = "https://huggingface.co/";
const KOKORO = `${HF}onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/`;
// Moonshine Base (61M parameters, int8): against Tiny, half the wrong words in noise for 35 MB more and 70 to 150 ms
// on a 3 s question (docs/SPEECH-TO-SPEECH-TEST.md, section 9). Its tokenizer is Tiny's, byte for byte.
const MOONSHINE = `${HF}onnx-community/moonshine-base-ONNX/resolve/b1e9b6aae3c3c7298f10c3798393fdf38e8fbbad/`;
const MOONSHINE_TOKENS = `${HF}onnx-community/moonshine-tiny-ONNX/resolve/a6da1241cd305dcd64eab1edbd615f2bb9aabb95/`;
const MISAKI = "https://raw.githubusercontent.com/hexgrad/misaki/fba1236595f2d2bf21d414ba6e57d25256afada3/misaki/data/";

/** What every machine needs beside a transcriber and a voice: the runtime, voice activity, the dictionaries (24 MB). */
export const VOICE = Object.freeze({
  name: "Silero VAD, Kokoro 82M (af_heart), misaki", licence: "MIT, Apache-2.0, Apache-2.0", engine: "onnxruntime-web@1.31.1 (MIT)",
  files: {
    ort: EMBEDDER.files.bundle, ortWasm: EMBEDDER.files.wasm, ortGlue: EMBEDDER.files.glue,
    // Whether a turn has ended, by how it sounds: Pipecat's Smart Turn v3.2 (BSD-2-Clause, 8.7 MB).
    turn: { label: "blake3:5309332bf68557913f87524a8403f43e245b1c98c4ee2d6f3861240dd6ebd29b", sources: [`${HF}pipecat-ai/smart-turn-v3/resolve/f766f81d3cfdf7737ac64aad813d91bbfd56bf93/smart-turn-v3.2-cpu.onnx`] },
    vad: { label: "blake3:6a57043ba67a056681c1358f0bd8655d086967ae20548d0a67e4877c8eb4b958", sources: [`${HF}onnx-community/silero-vad/resolve/e71cae966052b992a7eca6b17738916ce0eca4ec/onnx/model.onnx`] },
    gold: { label: "blake3:5cba391e3b928a3c24759a98d343d68e4f27b6716f9ebc3d95da7f2dd3a6253d", sources: [`${MISAKI}us_gold.json`] },
    silver: { label: "blake3:a52b4e569234a420b8fb6b80a5e29a5343f4bd89d42680c00ca705876137a466", sources: [`${MISAKI}us_silver.json`] },
    ttsVocab: { label: "blake3:4742a4efe08fc60546f757b13862a27aff8f737be6e8f569fc6a6e29a301b256", sources: [`${KOKORO}tokenizer.json`] },
    ttsVoice: { label: "blake3:e74bd210360a6ddf76f0e26a42a475847ffa98915bfe39f716e24a68cd0c06cc", sources: [`${KOKORO}voices/af_heart.bin`] },
  },
});
/**
 * Hearing, the larger: Parakeet TDT 0.6B v3 (CC-BY-4.0; 670 MB, int8), where the machine can hold it. On accented
 * conversational speech it hears 20.6% of words wrong where Moonshine Base hears 33.5% (docs/SPEECH-TO-SPEECH-TEST.md,
 * section 13), in 0.42 s for a 5 s utterance on four CPU threads.
 */
const PARAKEET = `${HF}istupakov/parakeet-tdt-0.6b-v3-onnx/resolve/8f23f0c03c8761650bdb5b40aaf3e40d2c15f1ce/`;
export const HEAR_LARGE = Object.freeze({ ...VOICE, name: "Parakeet TDT 0.6B v3", licence: "CC-BY-4.0", files: {
  sttFeatures: { label: "blake3:c2c382b496b7776f3bd242ba6c9be6790ee6b89a858d6d4734ca252b4e15685e", sources: [`${PARAKEET}nemo128.onnx`] },
  sttLargeEncoder: { label: "blake3:70e0e4a92bdab0a65d63baed4d1e6ef31a90f857f882cf58714140f8e94c7406", sources: [`${PARAKEET}encoder-model.int8.onnx`] },
  sttLargeDecoder: { label: "blake3:1211f867df25512792a4af718d0d5ef83115dd1f132250970b5b578d98fc631b", sources: [`${PARAKEET}decoder_joint-model.int8.onnx`] },
  sttLargeVocab: { label: "blake3:e3edacdf1d9acbfde1cd5483e77c17ca68075df049842d5ea49e5904951a189e", sources: [`${PARAKEET}vocab.txt`] },
} });
/** Hearing, the smaller: Moonshine Base (MIT; 67 MB, int8): a phone's, and any machine's where the larger does not open. */
export const HEAR_SMALL = Object.freeze({ ...VOICE, name: "Moonshine Base", licence: "MIT", files: {
    sttEncoder: { label: "blake3:c17aff55b344a30c53c4036943c5904bb17d85bc839cd01f8bb3317f260053ed", sources: [`${MOONSHINE}onnx/encoder_model_quantized.onnx`] },
    sttDecoder: { label: "blake3:3b2170cb7f96963db5e17ca87671529e8bb738e08dbf35eb999a3c428d98634b", sources: [`${MOONSHINE}onnx/decoder_model_merged_quantized.onnx`] },
    sttTokenizer: { label: "blake3:0effaa32d425208585e0319970bc1ae0d2062c24c01c07eb75da05ac02110f7d", sources: [`${MOONSHINE_TOKENS}tokenizer.json`] },
} });
/** The CPU voice (Kokoro q8f16, 86 MB). */
export const VOICE_CPU = Object.freeze({ ...VOICE, files: { ttsCpu: { label: "blake3:c96db36bfbf0dc397b2b2fc57ecf1c0d41a6ccbfeb4bdaa57ba47dfc41204a17", sources: [`${KOKORO}onnx/model_q8f16.onnx`] } } });
/** The GPU voice: Kokoro fp32 (326 MB, made right for WebGPU in the browser) and onnxruntime-web's WebGPU build. */
/**
 * The voice that gives its sound as it is made: Kyutai's Pocket TTS (CC-BY-4.0), int8, from its ONNX export
 * (KevinAHM/pocket-tts-onnx at 58a6d00c; the description and the voices as that export's browser demo publishes
 * them, at d0c0c79b). 178 MB, of which the eight voices are 52 MB. For a page with four threads (voice-local.mjs).
 */
const POCKET = `${HF}KevinAHM/pocket-tts-onnx/resolve/58a6d00cf13d239b6748cb0769f35c580a8f606c/onnx/english_2026-04/`;
const MANNERS = `${HF}kyutai/tts-voices/resolve/323332d33f997de8394f24a193e1a76df720e01a/alba-mackenna/`;
const POCKET_DEMO = `${HF}spaces/KevinAHM/pocket-tts-web/resolve/d0c0c79b7712256a32d691c67f20b8ae2e020d00/onnx/english_2026-04/`;
export const VOICE_STREAM = Object.freeze({ ...VOICE, name: "Pocket TTS (english_2026-04, int8)", licence: "CC-BY-4.0", files: {
  streamConditioner: { label: "blake3:e7717bef96269807640c4d38d8bb89557915f24bc96901c48c779e0fb2dd9868", sources: [`${POCKET}text_conditioner_int8.onnx`] },
  streamMain: { label: "blake3:d15eac3c31d8f26d56c5d7ae4b77399e39b1d7691f552c1ab340248d59f5d5a6", sources: [`${POCKET}flow_lm_main_int8.onnx`] },
  streamFlow: { label: "blake3:e7fbd134714ed95516e4108de2b717384607329457a295ba532c90fa5fc92896", sources: [`${POCKET}flow_lm_flow_int8.onnx`] },
  streamDecoder: { label: "blake3:dec7919420bf39e1968468cdaffed5cd45fbb8201fd58678bcf731ef79f1feee", sources: [`${POCKET}mimi_decoder_int8.onnx`] },
  streamTokenizer: { label: "blake3:4258812f968aedbfc2a5c6f84b0da6f507eea1beeebdfb7bf05fff2c90dbb99e", sources: [`${POCKET}tokenizer.model`] },
  streamMeta: { label: "blake3:f8b67c051008c2ff6fe409d73e29a764f8fe857fb140c530962591c8db22496e", sources: [`${POCKET_DEMO}bundle.json`] },
  // Q's voice, made in the tab by the export's own encoder from its recording: the voice actor Alba MacKenna's
  // "casual" (kyutai/tts-voices at 323332d3, alba-mackenna/casual.wav), CC-BY-4.0. So a tab fetches this one
  // recording, and not the export's voices file, which also holds voices it may not use.
  streamEncoder: { label: "blake3:c3b068351447ae7c3e629dcdbe77fe5c881102eb9d0afea016f462fa0a8e8580", sources: [`${POCKET}mimi_encoder_int8.onnx`] },
  streamBos: { label: "blake3:21498f1dc9494e8c35476493aa3cc6f6c8bbbccfbc371db531e950fafb7791dc", sources: [`${POCKET}bos_before_voice.npy`] },
  streamClip: { label: "blake3:bef6a4faedbc176e4c1416158f719423e37b8324540f98b613c40347c4a23c48", sources: [`${MANNERS}casual.wav`] },
} });
/** The export's eight voices in one file (52 MB): fetched only where a voice is asked for by name, on the test page. */
export const VOICE_NAMED = Object.freeze({ ...VOICE, name: "Pocket TTS, its voices file", licence: "CC-BY-4.0, CC0; two of its voices CC-BY-NC-4.0 and never opened", files: {
  streamVoices: { label: "blake3:6b9ac1e01ddd339f593b76e1c4a82501146025b461fe71cc92db94485f8866d5", sources: [`${POCKET_DEMO}voices.bin`] },
} });
/**
 * The other manners of speaking of Q's voice (alba): two more recordings of the same speaker, Alba MacKenna
 * (kyutai/tts-voices at 323332d3, CC-BY-4.0).
 */
export const VOICE_MANNERS = Object.freeze({ ...VOICE, name: "Pocket TTS, manners of alba", licence: "CC-BY-4.0", files: {
  mannerGentle: { label: "blake3:cff6b78a5082ee0a45c93b0ab112325afea8312235025713e634424f56d8abd4", sources: [`${MANNERS}a-moment-by.wav`] },
  mannerLively: { label: "blake3:f03afa4cd0ac350104f58ce6819aa4b4f23f663a06e9e7f6a59e0e59a4b837ea", sources: [`${MANNERS}announcer.wav`] },
} });
export const VOICE_GPU = Object.freeze({
  ...VOICE, engine: "onnxruntime-web@1.31.1 WebGPU (MIT)",
  files: {
    ortGpu: EMBEDDER_GPU.files.bundle, ortGpuWasm: EMBEDDER_GPU.files.wasm, ortGpuGlue: EMBEDDER_GPU.files.glue,
    ttsFp32: { label: "blake3:42fb96fb88a8cdc0d862344cc8434839cf5790a52f268281ff44348edd9d62cf", sources: [`${KOKORO}onnx/model.onnx`] },
  },
});

/**
 * The voice's files for this machine, decided by the weights word: { answer, size, bytes(key)? }. answer "ask": not
 * all held and no yes yet (size is what would be fetched); "run": `bytes(key)` gives each file, verified. The GPU's
 * files where there is a GPU, the CPU voice's elsewhere; should the GPU voice fail its canary, the CPU voice is
 * fetched then, under the same yes.
 */
// `quick`: where not all is held yet, fetch first only what lets the person talk at once (the smaller transcriber and
// the CPU's voice, about 180 MB) and give `upgrade()`, which fetches the rest under the same yes and answers the full
// set's bytes; the page swaps them in between turns (ide-voice.mjs). Where all is held, there is nothing to stage.
export async function openPinnedVoice({ kernels, store, fetch = globalThis.fetch, approval = false, gpu = null, large = null, stream = null, tables = "models/", quick = false }) {
  gpu ??= await hasGpu();
  // Which transcriber and which voice are fetched is what the hear and speak words say this machine tries first.
  large ??= await largeHearingHere(kernels);
  stream ??= await streamingVoiceHere(kernels);
  // A page given the streaming voice fetches that one; the other is fetched later only if it does not speak rightly.
  // (With the streaming voice, its two other manners: Q's voice is the one that has them.)
  const sets = [VOICE, large ? HEAR_LARGE : HEAR_SMALL, stream ? VOICE_STREAM : gpu ? VOICE_GPU : VOICE_CPU, ...(stream ? [VOICE_MANNERS] : [])];
  const model = { ...VOICE, files: Object.assign({}, ...sets.map((s) => s.files)) };
  const first = [VOICE, HEAR_SMALL, VOICE_CPU];
  const staged = quick && approval && sets.some((set) => !first.includes(set)) && (await openPinned({ kernels, store, fetch, approval: false, model, tables })).answer === "ask";
  if (staged) {
    const now = await openPinned({ kernels, store, fetch, approval, model: { ...VOICE, files: Object.assign({}, ...first.map((s) => s.files)) }, tables });
    if (now.answer !== "run") return { answer: now.answer, size: now.size };
    const quickBytes = withLater({ ...now.bytes }, { kernels, store, fetch, approval, tables });
    let full = null;
    const upgrade = () => (full ??= openPinnedVoice({ kernels, store, fetch, approval, gpu, large, stream, tables }).then((r) => { if (r.answer !== "run") throw new Error(`the weights word answered ${r.answer} for the full voice`); return r.bytes; }));
    return { answer: "run", size: now.size, gpu, bytes: quickBytes, upgrade, staged: true };
  }
  const got = await openPinned({ kernels, store, fetch, approval, model, tables });
  if (got.answer !== "run") return { answer: got.answer, size: got.size };
  return { answer: "run", size: got.size, gpu, bytes: withLater({ ...got.bytes }, { kernels, store, fetch, approval, tables }) };
}

/** `bytes(key)` over what is held, fetching what was not given at first when it is asked for, under the same yes. */
function withLater(held, { kernels, store, fetch, approval, tables }) {
  const bytes = async (key) => {
    if (held[key]) return held[key];
    // What this machine was not given at first is fetched when it is asked for, under the same yes: the CPU voice
    // where the GPU's failed its canary, the smaller transcriber where the larger did not open.
    const later = [VOICE_CPU, HEAR_SMALL, VOICE_GPU, VOICE_NAMED, VOICE_MANNERS].find((set) => Object.hasOwn(set.files, key));
    if (!later) throw new Error(`no voice file ${key}`);
    const more = await openPinned({ kernels, store, fetch, approval, model: later, tables });
    if (more.answer !== "run") throw new Error(`the weights word answered ${more.answer} for ${later.name}`);
    Object.assign(held, more.bytes);
    return held[key];
  };
  /** A file's bytes are let go once an engine holds them (the larger transcriber's encoder is 652 MB). */
  bytes.forget = (key) => { delete held[key]; };
  return bytes;
}
