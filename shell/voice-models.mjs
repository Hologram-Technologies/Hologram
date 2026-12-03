// The voice's files, pinned (docs/SPEECH-TO-SPEECH.md): each by the label of its piece table (models/<label>.json),
// fetched by HTTP Range from its pinned revision, every 1 MiB piece admitted only as its own BLAKE3 and kept in the
// store, so the voice loads again offline. Nothing is fetched without the weights word's answer and the person's yes.
// onnxruntime-web is the embedder's own pinned build (agent-models.mjs): fetched and kept once for both.
import { EMBEDDER, EMBEDDER_GPU, hasGpu } from "./agent-models.mjs";
import { openPinned } from "./agent-local.mjs";

const HF = "https://huggingface.co/";
const KOKORO = `${HF}onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/`;
// Moonshine Base (61M parameters, int8): against Tiny, half the wrong words in noise for 35 MB more and 70 to 150 ms
// on a 3 s question (docs/SPEECH-TO-SPEECH-TEST.md, section 9). Its tokenizer is Tiny's, byte for byte.
const MOONSHINE = `${HF}onnx-community/moonshine-base-ONNX/resolve/b1e9b6aae3c3c7298f10c3798393fdf38e8fbbad/`;
const MOONSHINE_TOKENS = `${HF}onnx-community/moonshine-tiny-ONNX/resolve/a6da1241cd305dcd64eab1edbd615f2bb9aabb95/`;
const MISAKI = "https://raw.githubusercontent.com/hexgrad/misaki/fba1236595f2d2bf21d414ba6e57d25256afada3/misaki/data/";

/** Hearing and the CPU voice: what every machine needs (about 177 MB with onnxruntime-web). */
export const VOICE = Object.freeze({
  name: "Silero VAD, Moonshine Base, Kokoro 82M (af_heart), misaki", licence: "MIT, MIT, Apache-2.0, Apache-2.0", engine: "onnxruntime-web@1.31.1 (MIT)",
  files: {
    ort: EMBEDDER.files.bundle, ortWasm: EMBEDDER.files.wasm, ortGlue: EMBEDDER.files.glue,
    vad: { label: "blake3:6a57043ba67a056681c1358f0bd8655d086967ae20548d0a67e4877c8eb4b958", sources: [`${HF}onnx-community/silero-vad/resolve/e71cae966052b992a7eca6b17738916ce0eca4ec/onnx/model.onnx`] },
    sttEncoder: { label: "blake3:c17aff55b344a30c53c4036943c5904bb17d85bc839cd01f8bb3317f260053ed", sources: [`${MOONSHINE}onnx/encoder_model_quantized.onnx`] },
    sttDecoder: { label: "blake3:3b2170cb7f96963db5e17ca87671529e8bb738e08dbf35eb999a3c428d98634b", sources: [`${MOONSHINE}onnx/decoder_model_merged_quantized.onnx`] },
    sttTokenizer: { label: "blake3:0effaa32d425208585e0319970bc1ae0d2062c24c01c07eb75da05ac02110f7d", sources: [`${MOONSHINE_TOKENS}tokenizer.json`] },
    gold: { label: "blake3:5cba391e3b928a3c24759a98d343d68e4f27b6716f9ebc3d95da7f2dd3a6253d", sources: [`${MISAKI}us_gold.json`] },
    silver: { label: "blake3:a52b4e569234a420b8fb6b80a5e29a5343f4bd89d42680c00ca705876137a466", sources: [`${MISAKI}us_silver.json`] },
    ttsVocab: { label: "blake3:4742a4efe08fc60546f757b13862a27aff8f737be6e8f569fc6a6e29a301b256", sources: [`${KOKORO}tokenizer.json`] },
    ttsVoice: { label: "blake3:e74bd210360a6ddf76f0e26a42a475847ffa98915bfe39f716e24a68cd0c06cc", sources: [`${KOKORO}voices/af_heart.bin`] },
  },
});
/** The CPU voice (Kokoro q8f16, 86 MB). */
export const VOICE_CPU = Object.freeze({ ...VOICE, files: { ttsCpu: { label: "blake3:c96db36bfbf0dc397b2b2fc57ecf1c0d41a6ccbfeb4bdaa57ba47dfc41204a17", sources: [`${KOKORO}onnx/model_q8f16.onnx`] } } });
/** The GPU voice: Kokoro fp32 (326 MB, made right for WebGPU in the browser) and onnxruntime-web's WebGPU build. */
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
export async function openPinnedVoice({ kernels, store, fetch = globalThis.fetch, approval = false, gpu = null, tables = "models/" }) {
  gpu ??= await hasGpu();
  const sets = [VOICE, gpu ? VOICE_GPU : VOICE_CPU];
  const model = { ...VOICE, files: Object.assign({}, ...sets.map((s) => s.files)) };
  const got = await openPinned({ kernels, store, fetch, approval, model, tables });
  if (got.answer !== "run") return { answer: got.answer, size: got.size };
  const held = { ...got.bytes };
  const bytes = async (key) => {
    if (held[key]) return held[key];
    if (!Object.hasOwn(VOICE_CPU.files, key)) throw new Error(`no voice file ${key}`);
    const more = await openPinned({ kernels, store, fetch, approval, model: VOICE_CPU, tables });
    if (more.answer !== "run") throw new Error(`the weights word answered ${more.answer} for the CPU voice`);
    Object.assign(held, more.bytes);
    return held[key];
  };
  return { answer: "run", size: got.size, gpu, bytes };
}
