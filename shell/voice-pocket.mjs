// A voice that gives its sound as it is made: Kyutai's Pocket TTS (CC-BY-4.0), from its ONNX export
// (KevinAHM/pocket-tts-onnx, english_2026-04, int8: a text conditioner, a language model over sound that is run once
// for each 80 ms, a flow head that turns its answer into one frame of sound, and a decoder that keeps its own state
// from frame to frame). Kokoro makes a piece whole, so the first sound waited about 1.2 s for a piece of four words;
// here the first 240 ms of sound is ready about 0.25 s after the words (docs/SPEECH-TO-SPEECH-TEST.md, section 15).
//
// The steps follow that export's own browser demo (Apache-2.0); nothing of the demo's code is used. What is here is
// written for the runtime this repository pins: the tokenizer (SentencePiece, unigram, read from the model's own
// file), a voice's state read from the export's own voices file, and the loop, which gives sound in pieces whose
// sizes are chosen so that the next is made before the one before it has played.

const BAR = String.fromCharCode(0x2581);

/** Reads a protobuf message's fields: [[number, wire, value]], value a number (varint), or bytes. */
function fields(bytes) {
  const out = [];
  let p = 0;
  const varint = () => { let v = 0, shift = 0; for (;;) { const c = bytes[p++]; v += (c & 127) * 2 ** shift; shift += 7; if (c < 128) return v; } };
  while (p < bytes.length) {
    const key = varint(), wire = key & 7;
    if (wire === 0) out.push([key >>> 3, wire, varint()]);
    else if (wire === 2) { const n = varint(); out.push([key >>> 3, wire, bytes.subarray(p, p + n)]); p += n; }
    else if (wire === 5) { out.push([key >>> 3, wire, bytes.subarray(p, p + 4)]); p += 4; }
    else if (wire === 1) { out.push([key >>> 3, wire, bytes.subarray(p, p + 8)]); p += 8; }
    else throw new Error(`a protobuf field of wire type ${wire}`);
  }
  return out;
}

/**
 * A SentencePiece unigram tokenizer from its model file: encode(text) → piece numbers, as SentencePiece gives them
 * for a model with the identity normalizer, a dummy prefix and byte fallback (this one's settings; held to
 * SentencePiece's own answers in test/voice-pocket.test.mjs). The best cut is the one whose pieces' scores sum
 * highest (Viterbi); a character no piece holds is written as its UTF-8 bytes.
 */
export function sentencePiece(modelBytes) {
  const NORMAL = 1, USER = 4, BYTE = 6, UNKNOWN_PENALTY = 10;
  const text = new TextDecoder();
  const scoreOf = new Map(), idOf = new Map(), byteId = new Array(256).fill(-1);
  let n = 0, least = Infinity, longest = 1, unknown = 0;
  for (const [number, , value] of fields(modelBytes)) {
    if (number !== 1) continue;
    let piece = "", score = 0, type = NORMAL;
    for (const [f, wire, v] of fields(value)) {
      if (f === 1) piece = text.decode(v);
      else if (f === 2 && wire === 5) score = new DataView(v.buffer, v.byteOffset, 4).getFloat32(0, true);
      else if (f === 3) type = v;
    }
    if (type === NORMAL || type === USER) { scoreOf.set(piece, score); idOf.set(piece, n); least = Math.min(least, score); longest = Math.max(longest, [...piece].length); }
    else if (type === BYTE) byteId[parseInt(piece.slice(3, 5), 16)] = n;
    else if (type === 2) unknown = n;
    n += 1;
  }
  const utf8 = new TextEncoder();
  return {
    pieces: n,
    encode(input) {
      const chars = [...(BAR + String(input).replaceAll(" ", BAR))];
      const best = new Float64Array(chars.length + 1).fill(-Infinity), from = new Int32Array(chars.length + 1), piece = new Array(chars.length + 1);
      best[0] = 0;
      for (let i = 0; i < chars.length; i += 1) {
        if (best[i] === -Infinity) continue;
        let one = false, s = "";
        for (let k = 1; k <= longest && i + k <= chars.length; k += 1) {
          s += chars[i + k - 1];
          const score = scoreOf.get(s);
          if (score === undefined) continue;
          if (k === 1) one = true;
          if (best[i] + score > best[i + k]) { best[i + k] = best[i] + score; from[i + k] = i; piece[i + k] = s; }
        }
        // A character that is no piece of its own: unknown, at a cost, so a longer piece that holds it is preferred.
        if (!one && best[i] + least - UNKNOWN_PENALTY > best[i + 1]) { best[i + 1] = best[i] + least - UNKNOWN_PENALTY; from[i + 1] = i; piece[i + 1] = null; }
      }
      const ids = [];
      for (let at = chars.length; at > 0; at = from[at]) {
        if (piece[at] !== null) ids.push(idOf.get(piece[at]));
        else { const bytes = utf8.encode(chars[at - 1]); for (let b = bytes.length - 1; b >= 0; b -= 1) ids.push(byteId[bytes[b]] >= 0 ? byteId[bytes[b]] : unknown); }
      }
      return ids.reverse();
    },
  };
}

/** The voices of a voices file ("PTVB1"): { name: { "module/key": { data, shape, dtype } } }. */
export function parseVoices(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), text = new TextDecoder();
  let p = 0;
  const str = (n) => { const s = text.decode(bytes.subarray(p, p + n)); p += n; return s; };
  if (str(5) !== "PTVB1") throw new Error("not a voices file");
  const voices = {};
  const count = view.getUint32(p, true); p += 4;
  for (let v = 0; v < count; v += 1) {
    const name = str(view.getUint16(p, true), p += 2);
    const tensors = {};
    const many = view.getUint16(p, true); p += 2;
    for (let t = 0; t < many; t += 1) {
      const key = str(view.getUint16(p, true), p += 2);
      const code = view.getUint8(p), rank = view.getUint8(p + 1); p += 2;
      const shape = []; for (let d = 0; d < rank; d += 1) { shape.push(view.getUint32(p, true)); p += 4; }
      const size = view.getUint32(p, true); p += 4;
      const raw = bytes.slice(p, p + size).buffer; p += size;
      tensors[key] = { shape, dtype: ["float32", "int64", "bool"][code], data: code === 0 ? new Float32Array(raw) : code === 1 ? new BigInt64Array(raw) : new Uint8Array(raw) };
    }
    voices[name] = tensors;
  }
  return voices;
}

const sizeOf = (shape) => shape.reduce((a, b) => a * b, 1);
const filled = (entry) => {
  const n = sizeOf(entry.shape);
  return entry.dtype === "int64" ? new BigInt64Array(n) : entry.dtype === "bool" ? new Uint8Array(n).fill(entry.fill === "ones" ? 1 : 0) : new Float32Array(n).fill(entry.fill === "nan" ? NaN : 0);
};
/** A state as the model starts with it: each tensor of its manifest, filled as the manifest says. */
export const startState = (ort, manifest) => Object.fromEntries(manifest.map((e) => [e.input_name, new ort.Tensor(e.dtype, filled(e), e.shape)]));

/**
 * The language model's state once it has heard a voice: the voice's kept attention (shorter than the model's own
 * room for it, so written into the beginning of each row) and how far along it is.
 */
export function voiceState(ort, manifest, record) {
  const state = startState(ort, manifest);
  for (const entry of manifest) {
    const cache = record[`${entry.module}/${entry.key}`];
    if (entry.key === "step") {
      const offset = record[`${entry.module}/offset`] ?? record[`${entry.module}/step`];
      if (offset) state[entry.input_name] = new ort.Tensor("int64", BigInt64Array.from([BigInt(offset.data[0])]), entry.shape);
    } else if (cache && cache.shape.length === entry.shape.length) {
      // Copied index by index where both have room: only the length of what was heard differs.
      const target = filled(entry), to = entry.shape, of = cache.shape, rank = to.length;
      const most = of.map((d, i) => Math.min(d, to[i])), at = new Array(rank).fill(0);
      if (most.every((d) => d > 0)) for (;;) {
        let s = 0, t = 0;
        for (let i = 0; i < rank; i += 1) { s = s * of[i] + at[i]; t = t * to[i] + at[i]; }
        // The last dimension is copied whole in one go.
        target.set(cache.data.subarray(s, s + most[rank - 1]), t);
        let d = rank - 2;
        for (; d >= 0; d -= 1) { at[d] += 1; if (at[d] < most[d]) break; at[d] = 0; }
        if (d < 0) break;
      }
      state[entry.input_name] = new ort.Tensor(entry.dtype, target, entry.shape);
    }
  }
  return state;
}

/** A NumPy file of 32-bit floats: { data, shape }. */
export function parseNpy(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes[0] !== 0x93 || String.fromCharCode(...bytes.subarray(1, 6)) !== "NUMPY") throw new Error("not a NumPy file");
  const wide = bytes[6] !== 1, length = wide ? view.getUint32(8, true) : view.getUint16(8, true), at = (wide ? 12 : 10) + length;
  const header = new TextDecoder().decode(bytes.subarray(wide ? 12 : 10, at));
  const shape = (/\(([0-9,\s]*)\)/.exec(header)?.[1] ?? "").split(",").map((d) => d.trim()).filter(Boolean).map(Number);
  return { data: new Float32Array(bytes.slice(at).buffer), shape };
}

/** A WAV file (16-bit PCM) as mono samples at `rate`: channels averaged, each sample the mean of its span. */
export function clipAt(bytes, rate = 24000) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 12, fmt = null, data = null;
  while (at + 8 <= bytes.length) {
    const id = String.fromCharCode(...bytes.subarray(at, at + 4)), size = view.getUint32(at + 4, true);
    if (id === "fmt ") fmt = { format: view.getUint16(at + 8, true), channels: view.getUint16(at + 10, true), rate: view.getUint32(at + 12, true), bits: view.getUint16(at + 22, true) };
    if (id === "data") { data = [at + 8, Math.min(size, bytes.length - at - 8)]; break; }
    at += 8 + size + (size & 1);
  }
  if (!fmt || !data || fmt.bits !== 16) throw new Error("not a 16-bit WAV file");
  const frames = Math.floor(data[1] / (2 * fmt.channels)), mono = new Float32Array(frames);
  for (let i = 0; i < frames; i += 1) { let s = 0; for (let c = 0; c < fmt.channels; c += 1) s += view.getInt16(data[0] + (i * fmt.channels + c) * 2, true); mono[i] = s / fmt.channels / 32768; }
  if (fmt.rate === rate) return mono;
  const ratio = fmt.rate / rate, out = new Float32Array(Math.floor(frames / ratio));
  for (let i = 0; i < out.length; i += 1) { const a = Math.floor(i * ratio), b = Math.min(frames, Math.max(a + 1, Math.floor((i + 1) * ratio))); let s = 0; for (let j = a; j < b; j += 1) s += mono[j]; out[i] = s / (b - a); }
  return out;
}

/**
 * The language model's state once it has heard a clip of someone speaking: the voice it then speaks in, and the
 * manner (the model takes how the clip is spoken along with who speaks it). `encoder` turns the clip into what the
 * model hears; `bos` is the export's mark that comes before a voice.
 */
export async function voiceFromClip(ort, { encoder, main }, meta, bos, samples) {
  const heard = (await encoder.run({ audio: new ort.Tensor("float32", samples, [1, 1, samples.length]) }))[encoder.outputNames[0]];
  const C = meta.conditioning_dim, frames = heard.data.length / C;
  const before = meta.insert_bos_before_voice && bos ? bos.data : new Float32Array(0);
  const all = new Float32Array(before.length + heard.data.length);
  all.set(before); all.set(heard.data, before.length);
  const state = startState(ort, meta.flow_lm_state_manifest);
  const out = await main.run({ sequence: new ort.Tensor("float32", new Float32Array(0), [1, 0, meta.latent_dim]), text_embeddings: new ort.Tensor("float32", all, [1, before.length / C + frames, C]), ...state });
  for (const e of meta.flow_lm_state_manifest) state[e.input_name] = out[e.output_name];
  return state;
}

/** The words as the model is given them: one line, a capital first, a full stop if it ends in a letter or digit. */
export function prepared(text) {
  let s = String(text).replace(/\s+/g, " ").trim();
  if (!s) return { text: "", words: 0 };
  const words = s.split(" ").length;
  if (!/[A-ZÀ-Þ]/.test(s[0])) s = s[0].toUpperCase() + s.slice(1);
  if (/[0-9A-Za-zÀ-ÿ]/.test(s[s.length - 1])) s += ".";
  return { text: s, words };
}

/**
 * How many frames the next piece of sound may hold: as many as can be made while the piece before it plays (`frames`
 * of `frameMs` each, a frame costing `costMs` to make), never fewer than two or more than `most`. So the sound is not
 * broken while the voice is made faster than it is played, and the first piece is short.
 */
export const nextSize = (frames, frameMs, costMs, most = 12) => Math.max(2, Math.min(most, Math.floor((frames * frameMs) / Math.max(1, costMs))));

/**
 * Opens the voice. `sessions` is { conditioner, main, flow, decoder }; `meta` the export's bundle.json; `tokenizer`
 * from sentencePiece; `voice` a voice's record from parseVoices. Gives tts(text) → { samples, rate } whole, and
 * tts.stream(text, { stopped }) → an async iterator of { samples, rate } as the sound is made. `stopped()` is asked
 * before each frame: true ends it (the person spoke over the answer).
 */
// `manners`: { name: state } of other manners of speaking (voiceFromClip); stream(text, { manner }) speaks in one of
// them, and in the voice's own where it is not named or not there.
export function openPocket(ort, sessions, meta, tokenizer, voice, { first = 3, most = 12, temperature = 0.7, maxFrames = 500, random = Math.random, now = () => performance.now(), manners = {}, state = null } = {}) {
  const { conditioner, main, flow, decoder } = sessions;
  const L = meta.latent_dim, C = meta.conditioning_dim, rate = meta.sample_rate, frameMs = (meta.samples_per_frame / rate) * 1000;
  const T = (type, data, dims) => new ort.Tensor(type, data, dims);
  // `state`: the voice as a state already made (voiceFromClip), in place of a record from a voices file.
  const heard = state ?? voiceState(ort, meta.flow_lm_state_manifest, voice);
  const noText = T("float32", new Float32Array(0), [1, 0, C]), noSound = T("float32", new Float32Array(0), [1, 0, L]);
  const S = T("float32", Float32Array.from([0]), [1, 1]), E = T("float32", Float32Array.from([1]), [1, 1]);
  const std = Math.sqrt(temperature);
  const normal = () => { let u = 0, v = 0; while (u === 0) u = random(); while (v === 0) v = random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const keep = (state, out, manifest) => { for (const e of manifest) state[e.input_name] = out[e.output_name]; };

  async function* stream(text, { stopped = () => false, manner = null } = {}) {
    const spoken = (manner && manners[manner]) || heard;
    const { text: words, words: count } = prepared(text);
    if (!words) return;
    const ids = tokenizer.encode(words);
    // A few words are given a little more sound after their end, as the export's demo gives them.
    const afterEnd = meta.model_recommended_frames_after_eos ?? (count <= 4 ? 3 : 1);
    const room = meta.max_token_per_chunk ?? 50;
    for (let from = 0; from < ids.length; from += room) {
      const state = { ...spoken }, sound = startState(ort, meta.mimi_state_manifest);
      let emb = (await conditioner.run({ token_ids: T("int64", BigInt64Array.from(ids.slice(from, from + room).map(BigInt)), [1, Math.min(room, ids.length - from)]) }))[conditioner.outputNames[0]];
      if (emb.dims.length === 2) emb = T("float32", emb.data, [1, emb.dims[0], emb.dims[1]]);
      keep(state, await main.run({ sequence: noSound, text_embeddings: emb, ...state }), meta.flow_lm_state_manifest);
      let latent = T("float32", new Float32Array(L).fill(NaN), [1, 1, L]);
      let waiting = [], ended = null, size = first, cost = 0, made = 0;
      for (let step = 0; step < maxFrames; step += 1) {
        if (stopped()) return;
        const began = now();
        const answer = await main.run({ sequence: latent, text_embeddings: noText, ...state });
        if (ended === null && answer.eos_logit.data[0] > -4) ended = step;
        const last = ended !== null && step >= ended + afterEnd;
        const x = new Float32Array(L);
        for (let i = 0; i < L; i += 1) x[i] = normal() * std;
        const way = (await flow.run({ c: answer.conditioning, s: S, t: E, x: T("float32", x, [1, L]) })).flow_dir.data;
        for (let i = 0; i < L; i += 1) x[i] += way[i];
        latent = T("float32", x, [1, 1, L]);
        keep(state, answer, meta.flow_lm_state_manifest);
        waiting.push(x);
        if (waiting.length >= size || last) {
          const flat = new Float32Array(waiting.length * L);
          waiting.forEach((frame, i) => flat.set(frame, i * L));
          const out = await decoder.run({ latent: T("float32", flat, [1, waiting.length, L]), ...sound });
          keep(sound, out, meta.mimi_state_manifest);
          cost += now() - began; made += 1;
          // What a frame has cost so far, this piece's decoding included, sets how long the next piece may be.
          const perFrame = cost / (step + 1);
          const frames = waiting.length;
          waiting = [];
          size = nextSize(frames, frameMs, perFrame, most);
          yield { samples: new Float32Array(out[decoder.outputNames[0]].data), rate };
        } else cost += now() - began;
        if (last) break;
      }
    }
  }

  const tts = async (text, options = {}) => {
    const parts = [];
    for await (const piece of stream(text, options)) parts.push(piece.samples);
    const samples = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0; for (const p of parts) { samples.set(p, at); at += p.length; }
    return { samples, rate };
  };
  return Object.assign(tts, { stream, rate, manners: Object.keys(manners) });
}
