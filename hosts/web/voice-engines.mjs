// The voice loop's engines in the tab (docs/SPEECH-TO-SPEECH.md): voice activity by Silero VAD and speech to text by
// Moonshine Base, each an ONNX model run by the pinned onnxruntime-web, with no other dependency. Both MIT: Silero VAD
// (onnx-community/silero-vad at e71cae96, model.onnx 2.2 MB) and Moonshine Base (onnx-community/moonshine-base-ONNX at b1e9b6aa; Tiny before it,
// a6da1241, int8 encoder 7.9 MB and merged decoder 20.2 MB, its tokenizer.json). huggingface/speech-to-speech runs the
// same stages in Python (Silero, then Whisper or another recogniser); here they run in a worker of the page.
//
// Every file is pinned by its BLAKE3 piece table (agent-pieces.mjs) and runs only on the weights word (HK-63), as the
// embedder does (agent-models.mjs); the session is given its verified bytes and fetches nothing.
export const RATE = 16000;
export const FRAME = 512; // Silero's frame at 16 kHz: 32 ms
export const CONTEXT = 64; // and the samples before each frame that Silero v5 reads with it

/** Audio at any rate and channel count as 16 kHz mono: channels averaged, then each output sample the mean of its span. */
export function to16k(channels, rate) {
  const n = channels[0].length;
  const mono = new Float32Array(n);
  for (const c of channels) for (let i = 0; i < n; i += 1) mono[i] += c[i] / channels.length;
  if (rate === RATE) return mono;
  const ratio = rate / RATE, out = new Float32Array(Math.floor(n / ratio));
  for (let i = 0; i < out.length; i += 1) {
    const a = Math.floor(i * ratio), b = Math.min(n, Math.floor((i + 1) * ratio));
    let s = 0; for (let j = a; j < b; j += 1) s += mono[j];
    out[i] = s / Math.max(1, b - a);
  }
  return out;
}

/** A WAV file's samples (PCM 16-bit or float 32) as 16 kHz mono. */
export function wav16k(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 12, fmt = null, data = null;
  while (at + 8 <= bytes.length) {
    const id = String.fromCharCode(...bytes.subarray(at, at + 4)), size = v.getUint32(at + 4, true);
    if (id === "fmt ") fmt = { format: v.getUint16(at + 8, true), channels: v.getUint16(at + 10, true), rate: v.getUint32(at + 12, true), bits: v.getUint16(at + 22, true) };
    if (id === "data") { data = [at + 8, Math.min(size, bytes.length - at - 8)]; break; }
    at += 8 + size + (size & 1);
  }
  if (!fmt || !data) throw Object.assign(new Error("not a WAV file"), { code: "voice.wav" });
  const width = fmt.bits / 8, frames = Math.floor(data[1] / (width * fmt.channels));
  const channels = Array.from({ length: fmt.channels }, () => new Float32Array(frames));
  for (let i = 0; i < frames; i += 1) for (let c = 0; c < fmt.channels; c += 1) {
    const o = data[0] + (i * fmt.channels + c) * width;
    channels[c][i] = fmt.format === 3 ? v.getFloat32(o, true) : v.getInt16(o, true) / 32768;
  }
  return to16k(channels, fmt.rate);
}

/**
 * Voice activity: Silero VAD over 512-sample frames, with hysteresis, as the voice loop asks it (voice.mjs `vad`).
 * Answers "speech" when speech has lasted `minSpeechMs`, "silence" when silence after it has lasted `minSilenceMs`,
 * else null. (speech-to-speech's defaults: threshold 0.3, min speech 500 ms, min silence 1,000 ms; here quicker turns.)
 */
// `vad(frame, true)` asks strictly, as while the answer is spoken (`strict`: clearer, longer speech, so the answer's own
// echo does not interrupt it). It is one detector either way: speech found strictly is ended by the same silence. Two
// detectors, one for each, left a short interruption never ended: the other one had not heard it begin, so it never
// said it stopped, and the loop went on hearing for 30 s (docs/SPEECH-TO-SPEECH-TEST.md, section 9).
export function openVad(ort, session, { threshold = 0.5, low = 0.35, minSpeechMs = 160, minSilenceMs = 500, pauseMs = 192, strict = { threshold: 0.8, minSpeechMs: 320 } } = {}) {
  let state = new ort.Tensor("float32", new Float32Array(2 * 128), [2, 1, 128]);
  const sr = new ort.Tensor("int64", BigInt64Array.from([BigInt(RATE)]), []);
  let talking = false, paused = false, run = 0, context = new Float32Array(CONTEXT);
  const frameMs = (FRAME / RATE) * 1000;
  return async function vad(frame, strictly = false) {
    // Silero v5 reads each frame after the 64 samples that came before it (its own wrapper prepends them). Without
    // them its probabilities stay low, and speech is detected late or not at all.
    const x = new Float32Array(CONTEXT + FRAME);
    x.set(context); x.set(frame.length === FRAME ? frame : frame.subarray(0, FRAME), CONTEXT);
    context = x.slice(FRAME);
    const input = new ort.Tensor("float32", x, [1, x.length]);
    const out = await session.run({ input, state, sr });
    state = out.stateN;
    const p = out.output.data[0];
    if (!talking) {
      run = p >= (strictly ? strict.threshold : threshold) ? run + frameMs : 0;
      if (run >= (strictly ? strict.minSpeechMs : minSpeechMs)) { talking = true; run = 0; return "speech"; }
    } else {
      // A pause is told once, well before the silence that ends the turn, and taken back if the person goes on: the
      // loop transcribes ahead in that time (voice.mjs).
      if (p >= low) { run = 0; if (paused) { paused = false; return "resume"; } return null; }
      run += frameMs;
      if (run >= minSilenceMs) { talking = false; paused = false; run = 0; return "silence"; }
      if (!paused && run >= pauseMs) { paused = true; return "pause"; }
    }
    return null;
  };
}

/** Moonshine's tokenizer (BPE with byte fallback): ids back to text. */
export function moonshineTokens(tokenizerJson) {
  const t = typeof tokenizerJson === "string" ? JSON.parse(tokenizerJson) : tokenizerJson;
  const inv = new Map(Object.entries(t.model.vocab).map(([k, i]) => [i, k]));
  for (const a of t.added_tokens ?? []) inv.set(a.id, a.special ? "" : a.content);
  const dec = new TextDecoder();
  return (ids) => {
    const bytes = [];
    for (const id of ids) {
      const p = inv.get(id) ?? "";
      const m = /^<0x([0-9A-F]{2})>$/.exec(p);
      if (m) bytes.push(parseInt(m[1], 16));
      else if (id > 2) for (const b of new TextEncoder().encode(p.replaceAll("▁", " "))) bytes.push(b);
    }
    return dec.decode(new Uint8Array(bytes)).trim();
  };
}

/**
 * Speech to text by Moonshine Base: the encoder over the samples, then greedy decoding with the decoder's cache of past
 * keys and values (8 layers, 8 heads of 52; Tiny is 6 layers, 8 heads of 36), from the start token (1) to the end token (2), at most about 6.5 tokens a
 * second of audio. Gives stt(samples) → text, as the voice loop asks it.
 */
export function openMoonshine(ort, encoder, decoder, tokenizerJson, { layers = 8, heads = 8, dim = 52 } = {}) {
  const decode = moonshineTokens(tokenizerJson);
  const empty = () => new ort.Tensor("float32", new Float32Array(0), [1, heads, 0, dim]);
  return async function stt(samples) {
    if (samples.length < RATE / 10) return "";
    const enc = await encoder.run({ input_values: new ort.Tensor("float32", samples, [1, samples.length]) });
    const hidden = enc.last_hidden_state;
    const most = Math.ceil((samples.length / RATE) * 6.5) + 8;
    const ids = [];
    let token = 1n;
    const past = {};
    for (let l = 0; l < layers; l += 1) for (const kind of ["decoder", "encoder"]) for (const kv of ["key", "value"]) past[`past_key_values.${l}.${kind}.${kv}`] = empty();
    for (let step = 0; step < most; step += 1) {
      const feeds = { input_ids: new ort.Tensor("int64", BigInt64Array.from([token]), [1, 1]), encoder_hidden_states: hidden, ...past };
      if (decoder.inputNames.includes("use_cache_branch")) feeds.use_cache_branch = new ort.Tensor("bool", [step > 0], [1]);
      const out = await decoder.run(feeds);
      const logits = out.logits.data, vocab = out.logits.dims.at(-1), base = logits.length - vocab;
      let best = 0; for (let i = 1; i < vocab; i += 1) if (logits[base + i] > logits[base + best]) best = i;
      if (best === 2) break;
      ids.push(best);
      token = BigInt(best);
      for (let l = 0; l < layers; l += 1) for (const kv of ["key", "value"]) {
        past[`past_key_values.${l}.decoder.${kv}`] = out[`present.${l}.decoder.${kv}`];
        if (step === 0) past[`past_key_values.${l}.encoder.${kv}`] = out[`present.${l}.encoder.${kv}`]; // the encoder's keys, once
      }
    }
    return decode(ids);
  };
}

// ---- Speech to text, where the machine can hold it: Parakeet TDT 0.6B v3 -----------------------------------------------
//
// NVIDIA's Parakeet TDT 0.6B v3 (CC-BY-4.0; istupakov/parakeet-tdt-0.6b-v3-onnx at 8f23f0c0: the int8 encoder 652 MB,
// the decoder and joint network 18 MB, NeMo's own feature extractor as a third model, 8,193 word pieces). Measured on
// 67 accented conversational utterances (EdAcc; docs/SPEECH-TO-SPEECH-TEST.md, section 13): 20.8% of words wrong where
// Moonshine Base has 33.5%, in 0.59 s for a 5 s utterance on four CPU threads (1.13 s on one). No GPU is needed.
//
// It is a transducer with durations (TDT): the encoder gives one frame for each 80 ms; at each frame the decoder and
// joint network give a word piece or blank, and how many frames to move on.

/** Parakeet's word pieces by number, from vocab.txt ("piece number" a line), and the number of blank. */
export function parakeetTokens(vocabText) {
  const pieces = [];
  for (const line of String(vocabText).split(String.fromCharCode(10))) { const at = line.lastIndexOf(" "); if (at > 0) pieces[Number(line.slice(at + 1))] = line.slice(0, at); }
  return { pieces, blank: pieces.indexOf("<blk>") };
}

/**
 * Speech to text by Parakeet TDT: `features` (waveform to 128 log-mel bins), `encoder`, and `decoder` (the prediction
 * and joint networks in one), greedy. Gives stt(samples) → text, as the voice loop asks it. `maxSymbols` bounds the
 * pieces written at one frame, so a decoder that never moves on cannot loop.
 */
export function openParakeet(ort, features, encoder, decoder, vocabText, { layers = 2, hidden = 640, maxSymbols = 10 } = {}) {
  const { pieces, blank } = parakeetTokens(vocabText);
  const one = new ort.Tensor("int32", Int32Array.from([1]), [1]);
  return async function stt(samples) {
    if (samples.length < RATE / 10) return "";
    const f = await features.run({ waveforms: new ort.Tensor("float32", samples, [1, samples.length]), waveforms_lens: new ort.Tensor("int64", BigInt64Array.from([BigInt(samples.length)]), [1]) });
    const e = await encoder.run({ audio_signal: f.features, length: f.features_lens });
    const [, width, frames] = e.outputs.dims, heard = e.outputs.data;
    const most = Math.min(frames, Number(e.encoded_lengths.data[0]));
    let s1 = new ort.Tensor("float32", new Float32Array(layers * hidden), [layers, 1, hidden]);
    let s2 = new ort.Tensor("float32", new Float32Array(layers * hidden), [layers, 1, hidden]);
    const ids = [];
    let last = blank, here = 0;
    for (let t = 0; t < most;) {
      const frame = new Float32Array(width);
      for (let d = 0; d < width; d += 1) frame[d] = heard[d * frames + t];
      const out = await decoder.run({ encoder_outputs: new ort.Tensor("float32", frame, [1, width, 1]), targets: new ort.Tensor("int32", Int32Array.from([last]), [1, 1]), target_length: one, input_states_1: s1, input_states_2: s2 });
      const logits = out.outputs.data;
      let best = 0; for (let i = 1; i < pieces.length; i += 1) if (logits[i] > logits[best]) best = i;
      let move = 0; for (let i = 1; pieces.length + i < logits.length; i += 1) if (logits[pieces.length + i] > logits[pieces.length + move]) move = i;
      if (best !== blank) { ids.push(best); last = best; s1 = out.output_states_1; s2 = out.output_states_2; here += 1; }
      if (move > 0) { t += move; here = 0; } else if (best === blank || here >= maxSymbols) { t += 1; here = 0; }
    }
    return ids.map((i) => pieces[i]).join("").replaceAll(String.fromCharCode(0x2581), " ").replace(/ +/g, " ").trim();
  };
}

// ---- Text to speech: Kokoro-82M with a licence-clean phonemizer ----------------------------------------------------
//
// Kokoro-82M v1.0 (Apache-2.0; onnx-community/Kokoro-82M-v1.0-ONNX at 1939ad2a, model_q8f16.onnx 86 MB, one 510 x 256
// style table per voice) speaks phonemes in misaki's alphabet. kokoro-js turns text into them through the phonemizer
// package, which carries eSpeak NG (GPL-3.0); here they come from misaki's own dictionaries instead (hexgrad/misaki at
// fba12365, Apache-2.0: us_gold.json and us_silver.json, 183,562 words), read by misaki's rules for plurals, past
// tenses, -ing and numbers; a word in neither is read as a compound of two known words, by letter-to-sound rules, or,
// an acronym, spelled. No GPL code, nothing fetched at run time.

const LETTERS = { a: "ˈA", b: "bˈi", c: "sˈi", d: "dˈi", e: "ˈi", f: "ˈɛf", g: "ʤˈi", h: "ˈAʧ", i: "ˈI", j: "ʤˈA", k: "kˈA", l: "ˈɛl", m: "ˈɛm", n: "ˈɛn", o: "ˈO", p: "pˈi", q: "kjˈu", r: "ˈɑɹ", s: "ˈɛs", t: "tˈi", u: "jˈu", v: "vˈi", w: "dˈʌbəljˌu", x: "ˈɛks", y: "wˈI", z: "zˈi" };
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
/** A whole number below a billion in words. */
export function numberWords(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : "");
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${numberWords(n % 100)}` : ""}`;
  for (const [size, name] of [[1e6, "million"], [1e3, "thousand"]]) if (n >= size) return `${numberWords(Math.floor(n / size))} ${name}${n % size ? ` ${numberWords(n % size)}` : ""}`;
  return String(n);
}

/**
 * The phonemizer: text to phonemes in misaki's alphabet, from misaki's dictionaries (gold first, then silver). Gives
 * phonemize(text) → string, punctuation kept as Kokoro reads it.
 */
export function openPhonemizer(gold, silver) {
  const dict = (w) => {
    for (const d of [gold, silver]) {
      const v = d[w] ?? d[w.toLowerCase()];
      if (v) return typeof v === "string" ? v : v.DEFAULT ?? Object.values(v).find(Boolean) ?? null;
    }
    return null;
  };
  const last = (p) => p.replace(/[ˈˌ]/g, "").slice(-1);
  const VOICELESS = new Set(["p", "t", "k", "f", "θ"]), SIBILANT = new Set(["s", "z", "ʃ", "ʒ", "ʧ", "ʤ"]);
  const plural = (p) => { const e = last(p); return p + (SIBILANT.has(e) ? "ᵻz" : VOICELESS.has(e) ? "s" : "z"); };
  const past = (p) => { const e = last(p); return p + (e === "t" || e === "d" ? "ᵻd" : VOICELESS.has(e) || SIBILANT.has(e) ? "t" : "d"); };
  // misaki's suffix rules: -s, -'s, -ed, -ing on a known stem.
  function stem(lw) {
    const on = (base, f) => { const p = dict(base); return p ? f(p) : null; };
    if (lw.endsWith("'s")) { const p = word(lw.slice(0, -2)); if (p) return plural(p); }
    if (lw.endsWith("ies") && lw.length > 4) return on(lw.slice(0, -3) + "y", plural);
    if (lw.endsWith("es") && lw.length > 3) return on(lw.slice(0, -2), plural) ?? on(lw.slice(0, -1), plural);
    if (lw.endsWith("s") && lw.length > 2) return on(lw.slice(0, -1), plural);
    if (lw.endsWith("ied") && lw.length > 4) return on(lw.slice(0, -3) + "y", past);
    if (lw.endsWith("ed") && lw.length > 3) return on(lw.slice(0, -2), past) ?? on(lw.slice(0, -1), past) ?? (lw.at(-3) === lw.at(-4) ? on(lw.slice(0, -3), past) : null);
    if (lw.endsWith("ing") && lw.length > 4) return on(lw.slice(0, -3), (p) => `${p}ɪŋ`) ?? on(lw.slice(0, -3) + "e", (p) => `${p.replace(/[ə]$/, "")}ɪŋ`) ?? (lw.at(-4) === lw.at(-5) ? on(lw.slice(0, -4), (p) => `${p}ɪŋ`) : null);
    return null;
  }
  function word(w) { return dict(w) ?? stem(w.toLowerCase()); }
  const spell = (w) => [...w.toLowerCase()].map((c) => LETTERS[c] ?? "").filter(Boolean).join(" ");
  // A compound of two known words ("holospace": holo, space): the first stressed, the second's stress made secondary.
  function compound(w) {
    const lw = w.toLowerCase();
    for (let i = Math.min(lw.length - 3, 10); i >= 3; i -= 1) {
      const a = dict(lw.slice(0, i)), b = a && word(lw.slice(i));
      if (a && b) return a + b.replace(/ˈ/g, "ˌ");
    }
    return null;
  }
  // Letter-to-sound for a name in no dictionary: digraphs first, a vowel read long at the end of a syllable and short
  // before a consonant cluster, the first vowel stressed. Plain rules, not a model: names read as words, not letters.
  const DIGRAPHS = [["tch", "ʧ"], ["sch", "sk"], ["ch", "ʧ"], ["sh", "ʃ"], ["th", "θ"], ["ph", "f"], ["ck", "k"], ["ng", "ŋ"], ["qu", "kw"], ["wh", "w"], ["ee", "i"], ["ea", "i"], ["oo", "u"], ["ou", "W"], ["ow", "O"], ["ai", "A"], ["ay", "A"], ["oi", "Y"], ["oy", "Y"], ["au", "ɔ"], ["aw", "ɔ"], ["ie", "i"], ["ei", "A"], ["ey", "A"]];
  const CONS = { b: "b", c: "k", d: "d", f: "f", g: "ɡ", h: "h", j: "ʤ", k: "k", l: "l", m: "m", n: "n", p: "p", r: "ɹ", s: "s", t: "t", v: "v", w: "w", x: "ks", y: "j", z: "z" };
  const LONG = { a: "A", e: "i", i: "I", o: "O", u: "u", y: "I" }, SHORT = { a: "æ", e: "ɛ", i: "ɪ", o: "ɑ", u: "ʌ", y: "ɪ" };
  function sound(w) {
    const lw = w.toLowerCase().replace(/e$/, (m) => (w.length > 3 ? "" : m));
    let out = "", stressed = false, i = 0;
    const vowel = (c) => "aeiouy".includes(c);
    while (i < lw.length) {
      const d = DIGRAPHS.find(([g]) => lw.startsWith(g, i));
      if (d) { if (vowel(d[0][0]) && !stressed) { out += "ˈ"; stressed = true; } out += d[1]; i += d[0].length; continue; }
      const c = lw[i];
      if (vowel(c) && !(c === "y" && i === 0)) {
        const next = lw.slice(i + 1), closed = /^[^aeiouy]{2}/.test(next) || (next.length === 1 && !vowel(next));
        if (!stressed) { out += "ˈ"; stressed = true; }
        out += closed ? SHORT[c] : LONG[c];
      } else if (c === "c" && "eiy".includes(lw[i + 1] ?? "")) out += "s";
      else if (c === "g" && "eiy".includes(lw[i + 1] ?? "") && i > 0) out += "ʤ";
      else out += CONS[c] ?? "";
      i += 1;
    }
    return out;
  }
  const unknown = (w) => (/^[A-Z]{1,5}s?$/.test(w) ? spell(w) : compound(w) ?? sound(w));
  return function phonemize(text) {
    const out = [];
    const tokens = String(text).replace(/(\d+)/g, (m) => ` ${numberWords(Number(m))} `).match(/[A-Za-z][A-Za-z'’-]*|[.,!?;:—…"()“”]/g) ?? [];
    for (const t of tokens) {
      if (/^[.,!?;:—…"()“”]$/.test(t)) { out.push(t); continue; }
      const w = t.replace(/’/g, "'");
      for (const p of (w.includes("-") ? w.split("-").filter(Boolean) : [w])) out.push(word(p) ?? unknown(p));
    }
    // Punctuation sits against the word before it, as misaki writes it.
    return out.join(" ").replace(/ ([.,!?;:…])/g, "$1").replace(/\s+/g, " ").trim();
  };
}

/**
 * Text to speech by Kokoro: phonemes to ids by Kokoro's own vocabulary (one per symbol, padded with 0 at both ends),
 * the voice's style row for that length, 24 kHz audio out. Gives tts(text, { speed }) → { samples, rate, phonemes }.
 */
export function openKokoro(ort, session, { vocab, voice, phonemize, speed = 1 }) {
  const STYLE = 256, MOST = 510;
  return async function tts(text, opts = {}) {
    const phonemes = phonemize(text);
    const ids = [...phonemes].map((c) => vocab[c]).filter((i) => i !== undefined).slice(0, MOST - 2);
    if (!ids.length) return { samples: new Float32Array(0), rate: 24000, phonemes };
    const input = BigInt64Array.from([0, ...ids, 0].map(BigInt));
    const row = Math.min(ids.length, voice.length / STYLE - 1);
    const out = await session.run({
      input_ids: new ort.Tensor("int64", input, [1, input.length]),
      style: new ort.Tensor("float32", voice.slice(row * STYLE, (row + 1) * STYLE), [1, STYLE]),
      speed: new ort.Tensor("float32", Float32Array.from([opts.speed ?? speed]), [1]),
    });
    return { samples: out.waveform.data, rate: 24000, phonemes };
  };
}
