// Semantic codebase search (docs/CURSOR-PARITY.md 2.4; D18, D21): embeddings computed in the tab, never sent.
//
// The model is bge-small-en-v1.5 (MIT, 33M parameters, int8 ONNX), pinned by its BLAKE3 piece table and run only
// when the weights word (HK-63) says run; the engine is onnxruntime-web, pinned file by file. This module is the
// rest, and has no dependency: BERT's WordPiece tokenizer (uncased), CLS pooling and L2 normalisation as bge does,
// and int8 vectors. A chunk's embedding is kept by the κ of (model, chunk text), so the same chunk in any file,
// branch or tree is embedded once, and a tree seen before costs no inference at all.
import { canonical } from "./agent-context.mjs";
import { labelOf } from "./store.mjs";

const enc = new TextEncoder();
const QUERY = "Represent this sentence for searching relevant passages: "; // bge v1.5's retrieval instruction

/** BERT's basic tokenizer (uncased) and WordPiece over `vocab` (vocab.txt's text). Gives ids(text, most). */
export function wordPiece(vocabText) {
  const vocab = new Map(vocabText.split(/\r?\n/).map((w, i) => [w, i]).filter(([w]) => w !== ""));
  const id = (w) => vocab.get(w);
  const [CLS, SEP, UNK] = [id("[CLS]"), id("[SEP]"), id("[UNK]")];
  const punct = (c) => { const n = c.codePointAt(0); return (n >= 33 && n <= 47) || (n >= 58 && n <= 64) || (n >= 91 && n <= 96) || (n >= 123 && n <= 126) || /\p{P}/u.test(c); };
  const cjk = (n) => (n >= 0x4e00 && n <= 0x9fff) || (n >= 0x3400 && n <= 0x4dbf) || (n >= 0xf900 && n <= 0xfaff) || (n >= 0x20000 && n <= 0x2fa1f);
  function basic(text) {
    let t = "";
    for (const c of text) {
      const n = c.codePointAt(0);
      if (n === 0 || n === 0xfffd || (/\p{Cc}/u.test(c) && !/\s/.test(c))) continue;
      t += cjk(n) ? ` ${c} ` : /\s/.test(c) ? " " : c;
    }
    const words = [];
    for (const w of t.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "").split(" ").filter(Boolean)) {
      let cur = "";
      for (const c of w) { if (punct(c)) { if (cur) words.push(cur); words.push(c); cur = ""; } else cur += c; }
      if (cur) words.push(cur);
    }
    return words;
  }
  function pieces(word) {
    if ([...word].length > 100) return [UNK];
    const out = [];
    let start = 0;
    while (start < word.length) {
      let end = word.length, found = null;
      while (start < end) { const sub = (start > 0 ? "##" : "") + word.slice(start, end); if (vocab.has(sub)) { found = vocab.get(sub); break; } end -= 1; }
      if (found === null) return [UNK];
      out.push(found); start = end;
    }
    return out;
  }
  return { ids: (text, most = 256) => [CLS, ...basic(text).flatMap(pieces).slice(0, most - 2), SEP], size: vocab.size };
}

/**
 * An embedder over an engine: `run({ ids, mask, types, batch, length })` gives the last hidden state as a Float32Array
 * [batch, length, dim] (onnxruntime-web adapter below). `model` is the model's pin (its piece table label), part of
 * every kept embedding's key. Gives { embed(texts, { query }), dim }: unit vectors, Float32Array each.
 */
// most: tokens a chunk is embedded by (its opening, where a signature and its comment are); lexical search sees all of it.
export function openEmbedder({ run, vocabText, model, dim = 384, most = 128, cache = new Map(), batch = 16 }) {
  const tok = wordPiece(vocabText);
  async function embed(texts, { query = false } = {}) {
    const keys = texts.map((t) => labelOf(enc.encode(canonical({ model, query, text: t }))));
    const todo = [...new Set(keys.map((k, i) => (cache.has(k) ? null : i)).filter((i) => i !== null))];
    if (todo.length) {
      const seqs = todo.map((i) => tok.ids(query ? QUERY + texts[i] : texts[i], most));
      const length = Math.max(...seqs.map((s) => s.length));
      const ids = new BigInt64Array(seqs.length * length), mask = new BigInt64Array(seqs.length * length), types = new BigInt64Array(seqs.length * length);
      seqs.forEach((s, b) => s.forEach((t, j) => { ids[b * length + j] = BigInt(t); mask[b * length + j] = 1n; }));
      const hidden = await run({ ids, mask, types, batch: seqs.length, length });
      todo.forEach((i, b) => {
        const v = hidden.slice(b * length * dim, b * length * dim + dim); // CLS: the first token's state
        let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n) || 1;
        for (let k = 0; k < dim; k += 1) v[k] /= n;
        cache.set(keys[i], v);
      });
    }
    return keys.map((k) => cache.get(k));
  }
  return { embed, dim, tokenizer: tok, model, batch };
}

/** onnxruntime-web as the engine: a session from the model's verified bytes, run on CPU (WebAssembly). */
export async function ortEngine(ort, modelBytes, { threads = 1, providers = ["wasm"] } = {}) {
  ort.env.wasm.numThreads = threads;
  const session = await ort.InferenceSession.create(modelBytes, { executionProviders: providers, graphOptimizationLevel: "all" });
  return async ({ ids, mask, types, batch, length }) => {
    const feeds = { input_ids: new ort.Tensor("int64", ids, [batch, length]), attention_mask: new ort.Tensor("int64", mask, [batch, length]) };
    if (session.inputNames.includes("token_type_ids")) feeds.token_type_ids = new ort.Tensor("int64", types, [batch, length]);
    const out = await session.run(feeds);
    const data = (out.last_hidden_state ?? out[session.outputNames[0]]).data;
    if (data instanceof Float32Array) return data;
    // fp16 (a GPU model): half floats as 32-bit floats, whether the runtime gives Float16Array or their raw bits.
    if (!(data instanceof Uint16Array)) return Float32Array.from(data);
    const f = new Float32Array(data.length);
    for (let i = 0; i < data.length; i += 1) { const h = data[i], e = (h >> 10) & 31, m = h & 1023, sign = h & 32768 ? -1 : 1; f[i] = sign * (e === 0 ? m * 2 ** -24 : e === 31 ? (m ? NaN : Infinity) : (1 + m / 1024) * 2 ** (e - 15)); }
    return f;
  };
}

/** int8 with one scale per vector: a quarter of the bytes, the same ranking to within rounding. */
export function quantize(v) {
  let m = 0; for (const x of v) m = Math.max(m, Math.abs(x));
  const scale = m / 127 || 1, q = new Int8Array(v.length);
  for (let i = 0; i < v.length; i += 1) q[i] = Math.round(v[i] / scale);
  return { q, scale };
}

/** Files cut into chunks of whole blank-line blocks, at most `lines` lines each: [{ path, line, text }]. */
export function chunksOf(path, text, { lines = 30 } = {}) {
  const all = text.split("\n"), out = [];
  let start = 0;
  while (start < all.length) {
    let end = Math.min(start + lines, all.length);
    for (let j = end - 1; j > start + lines / 2; j -= 1) if (all[j].trim() === "") { end = j + 1; break; }
    const body = all.slice(start, end).join("\n");
    if (body.trim()) out.push({ path, line: start + 1, text: body });
    start = end;
  }
  return out;
}
