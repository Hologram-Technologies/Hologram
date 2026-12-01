// Local models, pinned (docs/CURSOR-PARITY.md 2.4, 2.7; D18, D21; HK-63 weights): each file a model needs (its
// weights, its vocabulary, and its engine's module and WebAssembly) is pinned by the BLAKE3 label of its piece table,
// fetched in verified pieces from any source (agent-pieces.mjs), kept in the store by κ, and handed to the engine only
// when the weights word says run. The engine's module is imported from its own verified bytes and given its verified
// WebAssembly, so it fetches nothing itself. Licences were checked when the pins were made: bge-small-en-v1.5 MIT
// (BAAI, upstream 5c38ec7c; this ONNX int8 conversion Xenova ea104dac), onnxruntime-web 1.31.1 MIT (npm integrity
// sha512-5GeH+bWQ…, held when pinned).
import { ask } from "./agent-kernel.mjs";
import { openPieces } from "./agent-pieces.mjs";

const HF = "https://huggingface.co/Xenova/bge-small-en-v1.5/resolve/ea104dacec62c0de699686887e3f920caeb4f3e3/";
const NPM = ["https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/", "https://unpkg.com/onnxruntime-web@1.31.1/dist/"];
const PINS = {"model":{"label":"blake3:37f4ad34254cf9147bc9f14ef9b371e889f4729962af91d40667dea3c79a2efc","table":{"schema":"holospace/piece-table/1","name":"bge-small-en-v1.5/onnx/model_quantized.onnx","size":34014426,"piece":1048576,"pieces":["blake3:d7990422c86d488694c3164fead689a279c824682bf8722a73358840ecf7cd74","blake3:d31357b1e0f38ffdee187617573a0d6201a055e61b4875b738a4558787348fb4","blake3:750bea308516fbaf632dfb1972270bdfc0f8187c84d60ea0418895aefd594164","blake3:f2270c4b6fd4c37c598a0f1519d6ea1c78622ad46ce63f80a0399f8d73eeb59f","blake3:3520bd1c0524025943e0790a473482bbbc1b01d7711dd52bf3303f4a1c930b63","blake3:cd208d5d9bb499251eb397b6ff64a9b65edcd19a118207efc46bae5ae8cf7505","blake3:ac7c928d98edc293b6d8b851f4b85bc01c5cb46916e13f448b4f65b4328fcf08","blake3:8945bcef30dab1828b990b646f51c933213b9ac225ed5c3b5ae825fc9f25cfd2","blake3:afc8042010af02cfbf7292e0264cc80cd2e692bb6142cf2e8558faa944ebe317","blake3:ee0dfa2c1c0f01f1da2004cc1d0f23a63f15d978cbbd2d34211bcbfaea92b668","blake3:7d8c08f44f51400241aebcbe63f1fc2622db7abc560bd72e17e4e3bab37fefb3","blake3:a431b4250512d27194bb8a71a92c0de6e234d77f2ec7710444362244f81d4e88","blake3:5c857617770a8194c786f5ff6d895540f40c30bfba40f70959583cd88883b7de","blake3:c7bcee669acb369cb5956694cbb8e34cc34657ee68a5e03635d0965b22a4ae71","blake3:3ea1d9badd4425dd271d7c11871e582c0c745967cb3eb8ed8780e5ec098cf855","blake3:69684f273cb74094f1814f1de8c0e0042a53b889cc87fae81ad4331b41ee110a","blake3:690426b79ef71053f6147f415bc0147fd8305af799ea3cb944a3b05be2252496","blake3:8a4ceda14707a5f444345a7d71b65eee25df1ba331b59a2d68d0b32c309789eb","blake3:f5c6de00f912f4c744bc98f4e9d0c3f7ad4cf0ad25f730ac1612382fb67804fd","blake3:60e7e84ad17a957db0d6dfde1cda85d5abc7ad0e37e1eec235af71348dfb76c4","blake3:59b2e46a463d9340faa1ac34a6883283d040f30b75d081a8679eec307bc62f89","blake3:6eb7b5430eb128f12928ebba91a72286daa4fd1b758e656f588c47166a1428e4","blake3:0ee0a6d135bf31a2d371838cf7db2eba1aa89c9492d51dc1a795d2f2b1446057","blake3:84847647608753fdb079f7f4324909be49fe1d51f589908526d87ef371fda778","blake3:02b99a7f0b6b31dbbdc203e4e182199f81749b0abfae5ab17709a0fad95cba0e","blake3:93279a7762f770a69e7cc9d3ddaef02bde40f558686774bba2aa0900088c741a","blake3:f99805f850b250ea734abb1b1a9756491c85762dc83a100e1fe45a084d2a8071","blake3:8c968a751efa875e4ff9048c53d2023c79d051ab2e4eef865fd8d3262540c512","blake3:86bb0d2071e21b5ba51837cfeda120c43c83b69d8b0fafa1f0de4ac7d4a8cf63","blake3:4c8c948c764e9068cd6520ebec1c98c96743618c423fa7682754df99be89dc87","blake3:9de4f2a024aa27a75e23aa9a66aa06578500f2dd7e68d92f9136556450fb5ce5","blake3:5c900ff4d192e649d57acab132b1d0c0b1c01ab2767252d02fa42765f91d9726","blake3:69a0862ef51f49906793928a31b9d91e7b7679dd19bb9c06c1b5e34797557154"]}},"vocab":{"label":"blake3:7219cfa312a9900ea295bf98a5e6c18bc86c0f97a5496dc8eb53a7067b22a94f","table":{"schema":"holospace/piece-table/1","name":"bge-small-en-v1.5/vocab.txt","size":231508,"piece":1048576,"pieces":["blake3:29a772c92cf4b7bc8f4c52d801f03d36ad8528ef964f856dadc4c4e7cb14e451"]}},"bundle":{"label":"blake3:07f82b9932bc8cba75180665fcc6ca4746e7967ee26bd968a05b810422772ea1","table":{"schema":"holospace/piece-table/1","name":"onnxruntime-web/dist/ort.wasm.bundle.min.mjs","size":77024,"piece":1048576,"pieces":["blake3:8c94f81b87a092b49891f28f79a369054146a7881cb73d5b669f4c627de5f8bf"]}},"wasm":{"label":"blake3:f49c96569fce82fe02644d723a97656e2ef07c2e2b20fa2d8f62fed552634eb4","table":{"schema":"holospace/piece-table/1","name":"onnxruntime-web/dist/ort-wasm-simd-threaded.wasm","size":14848852,"piece":1048576,"pieces":["blake3:26b37259ec89e6c6f078e3fad075ee9c71d0a615c1dfb1337ca64a25acb060cb","blake3:61c261ebed66c1822625e0534a83775877e0bb34792f5831944c49565df426b2","blake3:a462abe9eabcd45039e8a4a04544f9503a92b6387f1ada7428d632c9a5bf5964","blake3:b4cc5e97e1dde1f143c055a882ed9189e6606b74424c3e84fef7d83f1fde2387","blake3:2c2fb7f576bb138121407d4c5f8448dc235fd8f607a199b2e47de865db0e5c06","blake3:a155afa57c05c63b2a2d7c6ba588ed7737e8699a7bc19d1c5d82e5ec603a9f48","blake3:8c0520f3a987d2de203e28a875d1f4d33e02ec49bb261a945437aae878252c7d","blake3:2eb83ad179b070e7d8b9f817c20dec693d693e119726d3d187a6ba8215347cce","blake3:60c60483734f0b84b7b6e3ab0cb9badab051b70087c3708abd8dac44753f8a6e","blake3:68a021968eaa7e26f93c200510e64b3f169280aaf411186b1e91dc038ffb4b70","blake3:d77e6a940e2292a56d5c49ff52711449234ddfc65e240e27187cc4d3b02dbeb2","blake3:4503efef10cc6d26207ea0a78d80f935b6e2f3190170ae564338e700e7dd5d8e","blake3:725d4f60d81940180263f25036fcf02891e801b0671efecea519b949518b9899","blake3:2516e51ba34e9a75b308caab99c7367e1b631ba2e7b1ab8273a20423a1d1fa27","blake3:d3eed9b5204a1d312871821538d213941414a3da9e6f8dd89af685b5a9b81bd1"]}}};

/** The embedding model for semantic search: its files, their sources (none trusted), what it costs to fetch. */
export const EMBEDDER = Object.freeze({
  name: "bge-small-en-v1.5", licence: "MIT", engine: "onnxruntime-web@1.31.1 (MIT)", dim: 384,
  files: {
    model: { ...PINS.model, sources: [`${HF}onnx/model_quantized.onnx`] },
    vocab: { ...PINS.vocab, sources: [`${HF}vocab.txt`] },
    bundle: { ...PINS.bundle, sources: NPM.map((b) => `${b}ort.wasm.bundle.min.mjs`) },
    wasm: { ...PINS.wasm, sources: NPM.map((b) => `${b}ort-wasm-simd-threaded.wasm`) },
  },
});
/** Bytes to fetch for a model, all files (what the person is shown before saying yes). */
export const sizeOf = (m) => Object.values(m.files).reduce((n, f) => n + f.table.size, 0);

/** A module from its verified bytes: a blob: URL in a page, a data: URL elsewhere. */
async function importBytes(bytes) {
  if (typeof Blob !== "undefined" && typeof URL?.createObjectURL === "function" && typeof window !== "undefined") {
    const url = URL.createObjectURL(new Blob([bytes], { type: "text/javascript" }));
    try { return await import(url); } finally { URL.revokeObjectURL(url); }
  }
  let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return import(`data:text/javascript;base64,${btoa(s)}`);
}

/**
 * The pinned embedder, decided by the weights word: { answer, size, embedder? }. answer "ask": pieces are missing and
 * the person has not said yes (size is what would be fetched); "fetch" then "run": fetched, verified, run; "refuse":
 * a pin did not hold. `approval`: the person's yes to fetching. Nothing runs until every piece of every file is held.
 */
export async function openPinnedEmbedder({ kernels, store, fetch = globalThis.fetch, approval = false, model = EMBEDDER, threads = 1 }) {
  const opened = {};
  let table = "pinned";
  for (const [k, f] of Object.entries(model.files)) {
    try { opened[k] = openPieces({ label: f.label, table: f.table, sources: f.sources, fetch, store }); } catch { table = "other"; }
  }
  const held = async (f) => (await Promise.all(f.table.pieces.map((p) => store.getBlob(p).then((b) => b !== null).catch(() => false)))).every(Boolean);
  const all = table === "pinned" && (await Promise.all(Object.values(model.files).map(held))).every(Boolean);
  const facts = (pieces) => ({ table, pieces, engine: table, licence: model.licence ? "checked" : "unknown", approval: approval ? "person" : "none" });
  let answer = await ask(kernels, "weights", facts(all ? "all" : "missing"));
  const size = all ? 0 : sizeOf(model);
  if (answer === "ask" || answer === "refuse" || answer === "invalid") return { answer, size };
  const bytes = {};
  for (const [k, o] of Object.entries(opened)) bytes[k] = await o.bytes(); // every piece admitted by its κ, or this throws
  if (answer === "fetch") answer = await ask(kernels, "weights", facts("all"));
  if (answer !== "run") return { answer, size };
  const { openEmbedder, ortEngine } = await import("./agent-embed.mjs");
  const ort = await importBytes(bytes.bundle);
  ort.env.wasm.wasmBinary = bytes.wasm.buffer.slice(bytes.wasm.byteOffset, bytes.wasm.byteOffset + bytes.wasm.byteLength);
  const run = await ortEngine(ort, bytes.model, { threads });
  return { answer, size, embedder: openEmbedder({ run, vocabText: new TextDecoder().decode(bytes.vocab), model: model.files.model.label, dim: model.dim }) };
}
