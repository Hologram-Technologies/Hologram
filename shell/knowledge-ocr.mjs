// OCR for the knowledge base (docs/RAG-ANYTHING.md RA-18; D27): text read from figures and scanned pages in the tab,
// on the person's yes. tesseract.js 7.0.0 and its core 6.1.2 (Apache-2.0; npm integrity sha512-exPBkd+z…,
// sha512-pv4Gjmra…), with English LSTM int8 data (@tesseract.js-data/eng 1.0.0, 4.0.0_best_int, MIT; sha512-mbTumm6K…),
// each file pinned by its BLAKE3 piece table and fetched in verified pieces from any source, none trusted. The weights
// word (HK-63) decides fetch and run, the size shown first. The engine is started from its own verified bytes: its
// worker and core by blob: addresses, the language data handed to it as bytes, its cache off, so it fetches and keeps
// nothing itself. It runs in a page or worker (tesseract.js starts a Worker); in Node it needs its npm package instead.
import { ask } from "./agent-kernel.mjs";
import { openPieces } from "./agent-pieces.mjs";

const NPM = (pkg, path) => [`https://cdn.jsdelivr.net/npm/${pkg}/${path}`, `https://unpkg.com/${pkg}/${path}`];
const PINS = {"module":{"label":"blake3:f411e90a84adc66aef56e90779b606022cf97796c40d85ccfa9759c074902ed1","table":{"schema":"holospace/piece-table/1","name":"tesseract.js@7.0.0/dist/tesseract.esm.min.js","size":63220,"piece":1048576,"pieces":["blake3:5b04a714d4f58cae5cc5d6ac81c773b2cb88b14308acbc54de4c385cb92d8853"]}},"worker":{"label":"blake3:56632e10c83a422840c75349b7c29f69a89a61e52cb25ede89a8b96720e245d4","table":{"schema":"holospace/piece-table/1","name":"tesseract.js@7.0.0/dist/worker.min.js","size":111307,"piece":1048576,"pieces":["blake3:d24016ba3a445fc434bff536ce61238885aa096c06dc389f7691bdd459fc362b"]}},"core":{"label":"blake3:ac906f9a28b1530cf1b3aec930f79fc3466536d6f4a05d8017ad1024d3bceb6d","table":{"schema":"holospace/piece-table/1","name":"tesseract.js-core@6.1.2/tesseract-core-simd-lstm.wasm.js","size":3954569,"piece":1048576,"pieces":["blake3:ba948640c20dcf6ae467a26d5c98e61da1b13518b91b90fb36038b6f40e74452","blake3:708e817e9bf7adf1cf95731121f1f32dd10618fe7f939406679c2e905f12761f","blake3:ff815c2a03d0eca1c1ed0799baabb68760550d10e037ebf018dcd84073fc13ca","blake3:d65762ce62dd73b50de9a7f364ca821782f9dfea25edf8aee2caa282c6f7c617"]}},"eng":{"label":"blake3:3883f14cf28de4840056873f739057b81858c3fd2f60003f828334b21c98ea54","table":{"schema":"holospace/piece-table/1","name":"@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz","size":2952873,"piece":1048576,"pieces":["blake3:32f34f3f2e28dd0449df16d31e79ebb13c90a2404e2f7bf0cd6c2919094b6bb3","blake3:98073f8148184f8eab7c2f7af07000d48e47d563e036a032113ab35a4e2e06e4","blake3:cb8cb84c5d73b4f2b12b324ab41202f49627baac4016ea58bda1119d6a65fe7b"]}}};

export const OCR = Object.freeze({
  name: "tesseract.js 7.0.0 (eng, LSTM int8)", licence: "Apache-2.0, MIT",
  files: {
    module: { ...PINS.module, sources: NPM("tesseract.js@7.0.0", "dist/tesseract.esm.min.js") },
    worker: { ...PINS.worker, sources: NPM("tesseract.js@7.0.0", "dist/worker.min.js") },
    core: { ...PINS.core, sources: NPM("tesseract.js-core@6.1.2", "tesseract-core-simd-lstm.wasm.js") },
    eng: { ...PINS.eng, sources: NPM("@tesseract.js-data/eng@1.0.0", "4.0.0_best_int/eng.traineddata.gz") },
  },
});
export const OCR_ENGINE = PINS.core.label; // part of a digest's parser when OCR read it
export const ocrSize = () => Object.values(OCR.files).reduce((n, f) => n + f.table.size, 0);

const blobUrl = (bytes, type = "text/javascript") => URL.createObjectURL(new Blob([bytes], { type }));

/**
 * The OCR engine, decided by the weights word: { answer, size, read? }. answer "ask": pieces are missing and the
 * person has not said yes (size is what would be fetched); "run": read(pngBytes) gives the text it finds. `files`
 * (optional) are the four files' bytes, held to their pins (tests).
 */
export async function openOcr({ kernels, store, fetch = globalThis.fetch, approval = false, files = null }) {
  const opened = {};
  let table = "pinned";
  for (const [k, f] of Object.entries(OCR.files)) {
    try { opened[k] = openPieces({ label: f.label, table: f.table, sources: f.sources, fetch, store }); } catch { table = "other"; }
  }
  const held = async (f) => (await Promise.all(f.table.pieces.map((p) => store.getBlob(p).then((b) => b !== null).catch(() => false)))).every(Boolean);
  const all = files ? true : table === "pinned" && (await Promise.all(Object.values(OCR.files).map(held))).every(Boolean);
  const facts = (pieces) => ({ table, pieces, engine: table, licence: "checked", approval: approval ? "person" : "none" });
  let answer = await ask(kernels, "weights", facts(all ? "all" : "missing"));
  const size = all ? 0 : ocrSize();
  if (answer !== "run" && answer !== "fetch") return { answer, size };
  const bytes = {};
  if (files) {
    const { pieceTable } = await import("./agent-pieces.mjs");
    for (const [k, f] of Object.entries(OCR.files)) { if (pieceTable(files[k], { name: f.table.name }).label !== f.label) return { answer: "refuse", size }; bytes[k] = files[k]; }
  } else for (const [k, o] of Object.entries(opened)) bytes[k] = await o.bytes(); // every piece admitted by its κ
  if (answer === "fetch") answer = await ask(kernels, "weights", facts("all"));
  if (answer !== "run") return { answer, size };
  const moduleUrl = blobUrl(bytes.module);
  let tesseract;
  try { tesseract = await import(moduleUrl); } finally { URL.revokeObjectURL(moduleUrl); }
  // A blob: address carries no name, so a fragment gives it one: tesseract.js takes a core path ending in "js" as the
  // file itself (getCore.js), and fetches `${langPath}/eng.traineddata.gz`, which a fragment keeps from the blob's
  // address. (Its { code, data } form is not used: 7.0.0's initialize names such a language by its data, not its code.)
  const worker = await (tesseract.createWorker ?? tesseract.default.createWorker)("eng", 1, {
    workerPath: blobUrl(bytes.worker), corePath: `${blobUrl(bytes.core)}#core.js`, langPath: `${blobUrl(bytes.eng, "application/gzip")}#`,
    workerBlobURL: false, cacheMethod: "none", gzip: true, logger: () => {}, errorHandler: () => {},
  });
  async function read(png) {
    const { data } = await worker.recognize(new Blob([png], { type: "image/png" }));
    return String(data?.text ?? "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  return { answer, size, read, close: () => worker.terminate() };
}
