// The voice, in a worker of its own (docs/SPEECH-TO-SPEECH-TEST.md, section 10). Made on the page's thread, a sentence
// kept that thread busy for as long as it took, and the microphone's frames waited behind it: speech over the answer
// was noticed late (1.25 to 3.7 s measured, against 0.7 s) or not at all. Here the page stays free to listen.
//
// Messages: { id, open: { gpu, ort, wasm, glue, model, vocab, voice, threads } } → { id, ok } once Kokoro is loaded;
// { id, say: phonemes, opts } → { id, samples, rate }. A failure answers { id, error }. The page phonemizes (it holds
// the dictionaries); the place word, asked by the page, decided whether this is the GPU's voice or the CPU's.
import * as E from "./voice-engines.mjs";
import { kokoroForGpu } from "./voice-kokoro-gpu.mjs";
import { openTurnEnd } from "./voice-turn.mjs";
import { clipAt, openPocket, parseNpy, parseVoices, sentencePiece, voiceFromClip } from "./voice-pocket.mjs";

const blobUrl = (b, type = "text/javascript") => URL.createObjectURL(new Blob([b], { type }));
let tts = null, turnEnd = null;

async function open({ gpu, ort: bundle, wasm, glue, model, vocab, voice, threads, pocket = null, turn = null }) {
  const ort = await import(blobUrl(bundle));
  // Whether a turn has ended, by how it sounds (voice-turn.mjs), is asked here too: the voice is idle while the person
  // speaks, and on the page this model's work held back the transcriber's (measured: the transcript came 180 ms later).
  const withTurn = async () => { if (turn) try { turnEnd = openTurnEnd(ort, await ort.InferenceSession.create(turn, { executionProviders: ["wasm"], graphOptimizationLevel: "all" })); } catch { turnEnd = null; } };
  if (pocket) {
    // The voice that streams (voice-pocket.mjs), on the CPU's threads: { conditioner, main, flow, decoder, meta, tokenizer, voices, voice }.
    ort.env.wasm.wasmBinary = wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength);
    ort.env.wasm.numThreads = threads;
    if (threads > 1) ort.env.wasm.wasmPaths = { mjs: blobUrl(glue), wasm: blobUrl(wasm, "application/wasm") };
    const session = (bytes) => ort.InferenceSession.create(bytes, { graphOptimizationLevel: "all" });
    const sessions = { conditioner: await session(pocket.conditioner), main: await session(pocket.main), flow: await session(pocket.flow), decoder: await session(pocket.decoder) };
    const meta = JSON.parse(new TextDecoder().decode(pocket.meta));
    // The voice: made here from its own recording by the export's encoder (pocket.clip), so that only that recording
    // is fetched; or, for a voice asked for by name, read from the export's voices file.
    let record = null, state = null;
    if (pocket.clip) {
      const encoder = await session(pocket.encoder);
      state = await voiceFromClip(ort, { encoder, main: sessions.main }, meta, pocket.bos ? parseNpy(pocket.bos) : null, clipAt(pocket.clip, meta.sample_rate));
      await encoder.release?.();
    } else {
      record = parseVoices(pocket.voices)[pocket.voice];
      if (!record) throw new Error(`no voice named ${pocket.voice}`);
    }
    // Its other manners of speaking: each a recording of the same speaker, made into a state the voice speaks from.
    // A manner that cannot be made is left out; the voice then has its own manner for it.
    const manners = {};
    if (pocket.encoder && pocket.manners) {
      try {
        const encoder = await session(pocket.encoder), bos = pocket.bos ? parseNpy(pocket.bos) : null;
        for (const [name, clip] of Object.entries(pocket.manners)) manners[name] = await voiceFromClip(ort, { encoder, main: sessions.main }, meta, bos, clipAt(clip, meta.sample_rate));
        await encoder.release?.();
      } catch { for (const name of Object.keys(manners)) delete manners[name]; }
    }
    tts = openPocket(ort, sessions, meta, sentencePiece(pocket.tokenizer), record, { manners, state });
    await withTurn();
    return tts.manners;
  }
  ort.env.wasm.wasmBinary = wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength);
  ort.env.wasm.numThreads = gpu ? 1 : threads;
  if (gpu) ort.env.wasm.wasmPaths = { mjs: blobUrl(glue) };
  else if (threads > 1) ort.env.wasm.wasmPaths = { mjs: blobUrl(glue), wasm: blobUrl(wasm, "application/wasm") };
  const session = await ort.InferenceSession.create(gpu ? kokoroForGpu(model) : model, gpu ? { executionProviders: ["webgpu"], graphOptimizationLevel: "all" } : { graphOptimizationLevel: "all" });
  tts = E.openKokoro(ort, session, { vocab, voice, phonemize: (phonemes) => phonemes });
  await withTurn();
}

// One at a time, in the order asked. After an interruption the page may ask for the next answer's first sentence while
// the old answer's last is still being made, and two runs at once on the GPU never came back (measured: the loop hung).
let last = Promise.resolve();
// A request to stop is heard at once, not in its turn: it ends the sound being made.
const stopped = new Set();
self.onmessage = ({ data }) => { if (data.cancel) { stopped.add(data.cancel); return; } last = last.then(() => answer(data)); };

async function answer(data) {
  const { id } = data;
  try {
    if (data.open) {
      // The model came whole, not as a copy (326 MB for the GPU's): if it does not open here it is handed back, so the
      // page can still make the voice itself.
      let manners = [];
      try { manners = (await open(data.open)) ?? []; } catch (error) {
        const model = data.open.model, whole = model?.buffer?.byteLength > 0;
        self.postMessage({ id, error: String(error?.message ?? error), ...(whole ? { model } : {}) }, whole ? [model.buffer] : []);
        return;
      }
      self.postMessage({ id, ok: true, manners, turn: turnEnd !== null });
      return;
    }
    if (data.ended) { self.postMessage({ id, likely: await turnEnd(data.ended) }); return; }
    if (data.stream) {
      // As it is made: { id, chunk, rate } for each part, then { id, done }.
      try {
        if (!stopped.has(id)) for await (const part of tts.stream(data.say, { ...(data.opts ?? {}), stopped: () => stopped.has(id) })) self.postMessage({ id, chunk: part.samples, rate: part.rate }, [part.samples.buffer]);
      } finally { stopped.delete(id); }
      self.postMessage({ id, done: true });
      return;
    }
    const made = await tts(data.say, data.opts ?? {});
    const samples = new Float32Array(made.samples); // its own buffer, handed over whole
    self.postMessage({ id, samples, rate: made.rate }, [samples.buffer]);
  } catch (error) { self.postMessage({ id, error: String(error?.message ?? error) }); }
}
