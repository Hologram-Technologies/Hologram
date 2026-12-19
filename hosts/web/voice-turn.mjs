// Whether a person has finished their turn, told from how what they said sounds and not from silence alone: Pipecat's
// Smart Turn v3.2 (BSD-2-Clause, 8 M parameters, 8.7 MB int8; pipecat-ai/smart-turn-v3 at f766f81d). A fixed silence
// answers late when the person is done and cuts them off when they pause in the middle of a thought; this model reads
// the last eight seconds of sound and says how likely it is that the turn is over.
//
// What it is given is what its own reference gives it (inference.py there): the last 8 s at 16 kHz, silence before it
// where there is less, the whole brought to zero mean and unit variance, then Whisper's log-mel features (80 bins,
// 25 ms windows each 10 ms). Those are computed here, held to the reference's own numbers in test/voice-turn.test.mjs.

export const TURN_SECONDS = 8;
const RATE = 16000, N_FFT = 400, HOP = 160, MELS = 80, FRAMES = (TURN_SECONDS * RATE) / HOP, BINS = N_FFT / 2 + 1;

// The window, the transform's tables and the mel filters, made once.
let tables = null;
function made() {
  if (tables) return tables;
  const window = Float64Array.from({ length: N_FFT }, (_, n) => 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / N_FFT));
  const cos = new Float64Array(N_FFT), sin = new Float64Array(N_FFT);
  for (let i = 0; i < N_FFT; i += 1) { cos[i] = Math.cos((2 * Math.PI * i) / N_FFT); sin[i] = Math.sin((2 * Math.PI * i) / N_FFT); }
  // Slaney's mel scale and area normalisation, as Whisper's feature extractor has them: each filter as [first bin, weights].
  const toMel = (f) => (f < 1000 ? (3 * f) / 200 : 15 + (Math.log(f / 1000) * 27) / Math.log(6.4));
  const toHz = (m) => (m < 15 ? (200 * m) / 3 : 1000 * Math.exp(((m - 15) * Math.log(6.4)) / 27));
  const edges = Float64Array.from({ length: MELS + 2 }, (_, i) => toHz((toMel(RATE / 2) * i) / (MELS + 1)));
  const filters = [];
  for (let m = 0; m < MELS; m += 1) {
    const weights = [];
    let first = -1;
    for (let k = 0; k < BINS; k += 1) {
      const f = (k * RATE) / N_FFT;
      const w = Math.max(0, Math.min((f - edges[m]) / (edges[m + 1] - edges[m]), (edges[m + 2] - f) / (edges[m + 2] - edges[m + 1]))) * (2 / (edges[m + 2] - edges[m]));
      if (w > 0) { if (first < 0) first = k; weights.push(w); } else if (first >= 0) break;
    }
    filters.push([Math.max(0, first), Float64Array.from(weights)]);
  }
  return (tables = { window, cos, sin, filters });
}

/** One frame's power in each bin: the 400 samples at `from` of `x` (reflected at its ends), windowed, transformed. */
function power(x, from, t, out) {
  const frame = new Float64Array(N_FFT);
  for (let n = 0; n < N_FFT; n += 1) {
    let i = from + n;
    if (i < 0) i = -i; else if (i >= x.length) i = 2 * (x.length - 1) - i;
    frame[n] = x[i] * t.window[n];
  }
  for (let k = 0; k < BINS; k += 1) {
    let re = 0, im = 0, at = 0;
    for (let n = 0; n < N_FFT; n += 1) { re += frame[n] * t.cos[at]; im -= frame[n] * t.sin[at]; at += k; if (at >= N_FFT) at -= N_FFT; }
    out[k] = re * re + im * im;
  }
}

/**
 * The features the model reads, [80 × 800] row by row, from 16 kHz samples: their last 8 s, after silence where there
 * is less. Frames that lie wholly in that leading silence are all alike and are computed once.
 */
export function turnFeatures(samples) {
  const t = made(), size = TURN_SECONDS * RATE;
  const x = new Float64Array(size), lead = Math.max(0, size - samples.length);
  x.set(samples.length > size ? samples.subarray(samples.length - size) : samples, lead);
  let mean = 0; for (let i = 0; i < size; i += 1) mean += x[i]; mean /= size;
  let variance = 0; for (let i = 0; i < size; i += 1) variance += (x[i] - mean) ** 2; variance /= size;
  const scale = 1 / Math.sqrt(variance + 1e-7);
  for (let i = 0; i < size; i += 1) x[i] = (x[i] - mean) * scale;

  const mel = new Float32Array(MELS * FRAMES), bins = new Float64Array(BINS);
  let quiet = null, most = -Infinity;
  for (let f = 0; f < FRAMES; f += 1) {
    const from = f * HOP - N_FFT / 2;
    const silent = from >= 0 && from + N_FFT <= lead;
    if (silent && quiet) { for (let m = 0; m < MELS; m += 1) mel[m * FRAMES + f] = quiet[m]; continue; }
    power(x, from, t, bins);
    for (let m = 0; m < MELS; m += 1) {
      const [first, weights] = t.filters[m];
      let sum = 0; for (let k = 0; k < weights.length; k += 1) sum += weights[k] * bins[first + k];
      const v = Math.log10(Math.max(sum, 1e-10));
      mel[m * FRAMES + f] = v; if (v > most) most = v;
    }
    if (silent) quiet = Float32Array.from({ length: MELS }, (_, m) => mel[m * FRAMES + f]);
  }
  for (let i = 0; i < mel.length; i += 1) mel[i] = (Math.max(mel[i], most - 8) + 4) / 4;
  return mel;
}

/** Opens the model: ended(samples) → how likely it is, 0 to 1, that the person who said this has finished. */
export function openTurnEnd(ort, session) {
  const input = session.inputNames[0], output = session.outputNames[0];
  return async function ended(samples) {
    const out = await session.run({ [input]: new ort.Tensor("float32", turnFeatures(samples), [1, MELS, FRAMES]) });
    return Number(out[output].data[0]);
  };
}
