// Fetches the voice loop's files into test/.models (what voice.html and voice-local.mjs read), each from a pinned
// revision and checked by its size and SHA-256 (the GPU voice is derived from kokoro_fp32.onnx in the browser, by
// voice-kokoro-gpu.mjs). Files already present and right are kept. A holospace fetches these by piece table instead
// (voice-models.mjs), with the person's yes.
// Usage: node voice-fetch.mjs
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("./test/.models/", import.meta.url));
const HF = "https://huggingface.co/";
const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/";
const WLLAMA = "https://cdn.jsdelivr.net/npm/@wllama/wllama@4.0.0/esm/";
const KOKORO = `${HF}onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/`;
const MOONSHINE = `${HF}onnx-community/moonshine-base-ONNX/resolve/b1e9b6aae3c3c7298f10c3798393fdf38e8fbbad/`;
const MOONSHINE_TOKENS = `${HF}onnx-community/moonshine-tiny-ONNX/resolve/a6da1241cd305dcd64eab1edbd615f2bb9aabb95/`;
const PARAKEET = `${HF}istupakov/parakeet-tdt-0.6b-v3-onnx/resolve/8f23f0c03c8761650bdb5b40aaf3e40d2c15f1ce/`;
const POCKET = `${HF}KevinAHM/pocket-tts-onnx/resolve/58a6d00cf13d239b6748cb0769f35c580a8f606c/onnx/english_2026-04/`;
const MANNERS = `${HF}kyutai/tts-voices/resolve/323332d33f997de8394f24a193e1a76df720e01a/alba-mackenna/`;
const POCKET_DEMO = `${HF}spaces/KevinAHM/pocket-tts-web/resolve/d0c0c79b7712256a32d691c67f20b8ae2e020d00/onnx/english_2026-04/`;
const MISAKI = "https://raw.githubusercontent.com/hexgrad/misaki/fba1236595f2d2bf21d414ba6e57d25256afada3/misaki/data/";

/** [file, source, size, sha256]: Apache-2.0 (Silero VAD is MIT, onnxruntime-web MIT, wllama MIT). */
export const VOICE_FILES = [
  ["silero_vad.onnx", `${HF}onnx-community/silero-vad/resolve/e71cae966052b992a7eca6b17738916ce0eca4ec/onnx/model.onnx`, 2243022, "a4a068cd6cf1ea8355b84327595838ca748ec29a25bc91fc82e6c299ccdc5808"],
  ["moonshine_base_encoder.onnx", `${MOONSHINE}onnx/encoder_model_quantized.onnx`, 20513063, "1dd9ab0a7f987113d30affcba5a068d11c8f90fa0223caa3e491ade431ad9751"],
  ["moonshine_base_decoder.onnx", `${MOONSHINE}onnx/decoder_model_merged_quantized.onnx`, 42498870, "cc9f3cd6698a369c6008b41aa60aa3fb3322e7f03c9bdf19d8e6b7200afca4f3"],
  ["moonshine_tokenizer.json", `${MOONSHINE_TOKENS}tokenizer.json`, 3761754, "7b913404bdd039af4756783218af4440bc07fb7d6d8258d677e34f95b3ec416f"],
  ["parakeet_encoder.onnx", `${PARAKEET}encoder-model.int8.onnx`, 652183999, "6139d2fa7e1b086097b277c7149725edbab89cc7c7ae64b23c741be4055aff09"],
  ["parakeet_decoder.onnx", `${PARAKEET}decoder_joint-model.int8.onnx`, 18202004, "eea7483ee3d1a30375daedc8ed83e3960c91b098812127a0d99d1c8977667a70"],
  ["parakeet_features.onnx", `${PARAKEET}nemo128.onnx`, 139764, "a9fde1486ebfcc08f328d75ad4610c67835fea58c73ba57e3209a6f6cf019e9f"],
  ["parakeet_vocab.txt", `${PARAKEET}vocab.txt`, 93939, "d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d"],
  ["smart_turn.onnx", `${HF}pipecat-ai/smart-turn-v3/resolve/f766f81d3cfdf7737ac64aad813d91bbfd56bf93/smart-turn-v3.2-cpu.onnx`, 8679182, "2bb026316b14a660486a75b1733cd3fbab8c2fd0314dc9af7be49f8cca967e4f"],
  ["pocket_encoder.onnx", `${POCKET}mimi_encoder_int8.onnx`, 20779616, "abb46f1ad0b83c3840fe38c3652ab0eda7d1d97a63f1953bbbff5d04d8f4c855"],
  ["pocket_bos.npy", `${POCKET}bos_before_voice.npy`, 4224, "f46edf4f7007b7ba4ea58831f49d003e59e167b4641c44bb3addfe9231a780b1"],
  ["pocket_voice_fantine.wav", `${HF}kyutai/tts-voices/resolve/323332d33f997de8394f24a193e1a76df720e01a/vctk/p244_023_enhanced.wav`, 674852, "5f07d4e2a3f20a15572aae885156b43ef3fc12ef3812996fd135680d9956448b"],
  ["pocket_manner_gentle.wav", `${MANNERS}a-moment-by.wav`, 958542, "a1805f0e3610f0d5985f4abb51979620a012899e810019960310944bbcba509d"],
  ["pocket_manner_lively.wav", `${MANNERS}announcer.wav`, 958542, "e8b55193435db043833dda62fb759ee2779ace195811340ee8d28c7c4a4ccc24"],
  ["pocket_conditioner.onnx", `${POCKET}text_conditioner_int8.onnx`, 16388384, "24c0642bff11a4e1435c004d0c2aa6c68e093fadfa35f0f0dba849ac67f25ac3"],
  ["pocket_main.onnx", `${POCKET}flow_lm_main_int8.onnx`, 76341079, "f9bd8106b79a0192c1c43399ab938fb24900a95c1c599870d75a884e99000116"],
  ["pocket_flow.onnx", `${POCKET}flow_lm_flow_int8.onnx`, 9962530, "3dd781ee5abee9e195320bf0106bebd6372a852b3b36352524ee78b40554635d"],
  ["pocket_decoder.onnx", `${POCKET}mimi_decoder_int8.onnx`, 22684077, "3630450a3297a101792a6ac66619ebc70ab916b265e6220c2afaef8b1673f925"],
  ["pocket_tokenizer.model", `${POCKET}tokenizer.model`, 59339, "d461765ae179566678c93091c5fa6f2984c31bbe990bf1aa62d92c64d91bc3f6"],
  ["pocket_bundle.json", `${POCKET_DEMO}bundle.json`, 24381, "bab643150f437f37df080a710520ff39ed9ebd9a339f8ebdc739f7eddfc28b3f"],
  ["pocket_voices.bin", `${POCKET_DEMO}voices.bin`, 52401928, "044364b05514d99f72c63830b0675951137c36f836e1e71bb2546e59b8c6d625"],
  ["kokoro_q8f16.onnx", `${KOKORO}onnx/model_q8f16.onnx`, 86033585, "04c658aec1b6008857c2ad10f8c589d4180d0ec427e7e6118ceb487e215c3cd0"],
  ["kokoro_fp32.onnx", `${KOKORO}onnx/model.onnx`, 325532232, "8fbea51ea711f2af382e88c833d9e288c6dc82ce5e98421ea61c058ce21a34cb"],
  ["kokoro_tokenizer.json", `${KOKORO}tokenizer.json`, 3497, "77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34"],
  ["kokoro_af_heart.bin", `${KOKORO}voices/af_heart.bin`, 522240, "d583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b"],
  ["misaki_us_gold.json", `${MISAKI}us_gold.json`, 3000469, "dc414872a49a28ae6c141463d502fd945f3b2fde040484fdc47d00cc4612686f"],
  ["misaki_us_silver.json", `${MISAKI}us_silver.json`, 3099517, "de8f67be911bb6c659187b4a65fd966b6a30e56350e0f790d763210b053ac475"],
  ["qwen2.5-0.5b-instruct-q4_0.gguf", `${HF}Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_0.gguf`, 428730208, "7671c0c304e6ce5a7fc577bcb12aba01e2c155cc2efd29b2213c95b18edaf6ed"],
  ["wllama.index.js", `${WLLAMA}index.js`, 196172, "062c3fbaa266dea3ee991c699c176c21cf22e7199b0cac6481182b8708fc703b"],
  ["wllama.wasm", "https://cdn.jsdelivr.net/npm/@wllama/wllama@4.0.0/esm/wasm/wllama.wasm", 10838652, "b012436a101ede8c877f2d26644c3181429d4fb8da4fd90c356110d86bfd74a6"],
  ["wllama-compat.wasm", "https://cdn.jsdelivr.net/npm/@wllama/wllama-compat@4.0.0/wasm/wllama.wasm", 17641894, "6c5445f579a152c19ccad65aacebb57084d1db2f1b87ad473fa3acc0051ac72f"],
  // A person speaking, for the end-to-end test (test/voice-e2e.browser.test.mjs): John F. Kennedy, 1961, public domain.
  ["jfk.wav", "https://raw.githubusercontent.com/ggerganov/whisper.cpp/v1.7.4/samples/jfk.wav", 352078, "59dfb9a4acb36fe2a2affc14bacbee2920ff435cb13cc314a08c13f66ba7860e"],
  ["ort.wasm.bundle.min.mjs", `${ORT}ort.wasm.bundle.min.mjs`, 77024, "51bd7168175767324ab0acfcfc4ca94a096a3826e3ebac9ccc4f195eb865f8dd"],
  ["ort-wasm-simd-threaded.wasm", `${ORT}ort-wasm-simd-threaded.wasm`, 14848852, "4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d"],
  ["ort-wasm-simd-threaded.mjs", `${ORT}ort-wasm-simd-threaded.mjs`, 24738, "30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3"],
  ["ort.webgpu.bundle.min.mjs", `${ORT}ort.webgpu.bundle.min.mjs`, 122491, "c90275ffcd0e74e8929f527840ce9339399bfd45f11a74887e4b81a893907b70"],
  ["ort-wasm-simd-threaded.asyncify.wasm", `${ORT}ort-wasm-simd-threaded.asyncify.wasm`, 28747738, "ca319e9539cd0f1e291cf56074760121eaf39650f5dbf84b6e52c07f4b2944ec"],
  ["ort-wasm-simd-threaded.asyncify.mjs", `${ORT}ort-wasm-simd-threaded.asyncify.mjs`, 53457, "59cf781530e1a16df2a291d78798e3ec1152467edaec402d6f9599d85047c302"],
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const right = async (f, size, hash) => { try { if ((await stat(dir + f)).size !== size) return false; return sha(await readFile(dir + f)) === hash; } catch { return false; } };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await mkdir(dir, { recursive: true });
  for (const [f, url, size, hash] of VOICE_FILES) {
    if (await right(f, size, hash)) continue;
    process.stdout.write(`${f} (${(size / 1e6).toFixed(1)} MB)… `);
    let bytes = null;
    for (let i = 0; i < 5 && !bytes; i += 1) { try { const r = await fetch(url); if (r.ok) bytes = new Uint8Array(await r.arrayBuffer()); } catch { /* retry */ } }
    if (!bytes || bytes.length !== size || sha(bytes) !== hash) throw new Error(`${f}: not the pinned bytes from ${url}`);
    await writeFile(dir + f + ".part", bytes); await rename(dir + f + ".part", dir + f);
    console.log("ok");
  }
  console.log("voice files: all present and right");
}
