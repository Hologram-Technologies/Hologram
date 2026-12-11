// A drop-in for @huggingface/transformers' text generation, on an integer-only engine.
//
// Same names and call shapes: `env`, `pipeline(task, model, options)`, `AutoTokenizer.from_pretrained`,
// `TextStreamer`. A model id resolves against `env.remoteHost` (holohub by default), which answers the
// Hugging Face routes unchanged: config.json, tokenizer.json, then the safetensors files. Each tensor is
// streamed into the engine as it arrives, and the engine compiles it to integers, so there is no ONNX
// export and no float anywhere in the computation. Greedy decoding: the same prompt gives the same bytes
// on every device.

import { toBlocks, fromBlocks } from "../../shell/kappa-blocks.mjs";

export const env = {
  remoteHost: "https://holohub.io/",
  remotePathTemplate: "{model}/resolve/{revision}/",
  allowRemoteModels: true,
  engineUrl: new URL("./r4-engine.wasm", import.meta.url).href,
  // Compiles tokenizer.json to R4's UORTK13 bytes once per model; the engine never parses JSON.
  tokenizerUrl: new URL("./r4-tokenizer.wasm", import.meta.url).href,
  fetch: (...args) => globalThis.fetch(...args),
  // Saved conversation states, by the κ of (model, prefix tokens): a prompt that starts the same way as an earlier
  // one loads that state and computes only what follows. Any store with get/set/values works (a peer, the hub).
  // An entry holds no state bytes, only the state's κ: the CID of the first block of its UOR Containers chain.
  states: new Map(),
  // The blocks themselves, by CID. Any store with get/set works; a block is used only after its bytes hash to its
  // name, so the store need not be trusted.
  blocks: new Map(),
};

const TASKS = new Set(["text-generation"]);

function fileUrl(model, revision, file) {
  const path = env.remotePathTemplate.replace("{model}", model).replace("{revision}", encodeURIComponent(revision));
  return new URL(path + file, env.remoteHost).href;
}

async function getText(model, revision, file) {
  const res = await env.fetch(fileUrl(model, revision, file));
  if (!res.ok) throw new Error(`${model}: ${file} answered ${res.status}`);
  return res.text();
}

// Instantiates a module with every import it names given as a function that throws: R4 is built with
// wasm-bindgen, whose glue the engine's paths never call, so a call to one is a fault, not a feature.
async function instantiate(bytes) {
  const module = await WebAssembly.compile(bytes);
  const imports = {};
  for (const { module: m, name, kind } of WebAssembly.Module.imports(module)) {
    if (kind !== "function") throw new Error(`the engine imports a ${kind} ${m}.${name}`);
    (imports[m] ??= {})[name] = () => { throw new Error(`the engine called ${m}.${name}, which it should never need`); };
  }
  return WebAssembly.instantiate(module, imports);
}

// The engine: one wasm instance, the C ABI of kernels-trial/r4-engine.
class Engine {
  static async load(url) {
    const bytes = await (await env.fetch(url)).arrayBuffer();
    const instance = await instantiate(bytes);
    return new Engine(instance.exports);
  }
  // As the original's byte-level decoder: a byte-order mark is kept, and a cut character reads as U+FFFD.
  constructor(x) { this.x = x; this.enc = new TextEncoder(); this.dec = new TextDecoder("utf-8", { fatal: false, ignoreBOM: true }); }
  bytes(data) {
    const p = this.x.alloc(data.length);
    new Uint8Array(this.x.memory.buffer, p, data.length).set(data);
    return [p, data.length];
  }
  str(s) { return this.bytes(this.enc.encode(s)); }
  words(ids) {
    const p = this.x.alloc(ids.length * 4);
    new Uint32Array(this.x.memory.buffer, p, ids.length).set(ids);
    return [p, ids.length];
  }
  free(...regions) { for (const [p, n] of regions) this.x.release(p, n); }
  check(code, what) { if (code < 0) throw new Error(`engine refused ${what} (${code})`); return code; }
  begin(id, config, tokenizerBytes) {
    const r = [this.str(id), this.str(config), this.bytes(tokenizerBytes)];
    try { return this.check(this.x.begin(...r.flat()), "the model's config or tokenizer"); } finally { this.free(...r); }
  }
  tensor(name, dtype, shape, raw) {
    const n = this.str(name), d = this.str(dtype), s = this.words(shape), b = this.bytes(raw);
    try { return this.check(this.x.tensor(...n, ...d, ...s, ...b), `tensor ${name}`); }
    finally { this.free(n, d, [s[0], s[1] * 4], b); }
  }
  finish() { return this.check(this.x.finish(), "the model"); }
  encode(text) {
    const t = this.str(text);
    try {
      const n = this.check(this.x.encode(...t), "the text");
      return Array.from(new Uint32Array(this.x.memory.buffer.slice(this.x.out_ptr(), this.x.out_ptr() + n * 4)));
    } finally { this.free(t); }
  }
  decode(ids) {
    const w = this.words(ids);
    try {
      const n = this.check(this.x.decode(...w), "the tokens");
      return this.dec.decode(new Uint8Array(this.x.memory.buffer, this.x.out_ptr(), n).slice());
    } finally { this.free([w[0], w[1] * 4]); }
  }
  reset() { this.x.reset(); }
  out(n) { return new Uint8Array(this.x.memory.buffer, this.x.out_ptr(), n).slice(); }
  saveState() { return this.out(this.check(this.x.save_state(), "saving the state")); }
  loadState(bytes) { const r = this.bytes(bytes); try { return this.check(this.x.load_state(...r), "a saved state") === 0; } finally { this.free(r); } }
  kappa(bytes) { const r = this.bytes(bytes); try { this.x.kappa(...r); return "blake3:" + [...this.out(32)].map((b) => b.toString(16).padStart(2, "0")).join(""); } finally { this.free(r); } }
  prefill(ids) { const w = this.words(ids); try { return this.check(this.x.prefill(...w), "the prompt"); } finally { this.free([w[0], w[1] * 4]); } }
  step(id) { return this.check(this.x.step(id), "a step"); }
  get eos() { return this.x.eos(); }
}

// Safetensors: an 8-byte little-endian header length, a JSON header, then the tensors' bytes.
// Tensors are read in file order, so a file streams through once; nothing is converted here.
async function* tensorsOf(model, revision, file) {
  const res = await env.fetch(fileUrl(model, revision, file));
  if (!res.ok) throw new Error(`${model}: ${file} answered ${res.status}`);
  const reader = res.body.getReader();
  let buf = new Uint8Array(0), offset = 0;
  const need = async (n) => {
    while (buf.length < n) {
      const { done, value } = await reader.read();
      if (done) throw new Error(`${file} ended early`);
      const next = new Uint8Array(buf.length + value.length); next.set(buf); next.set(value, buf.length); buf = next;
    }
  };
  const take = async (n) => { await need(n); const out = buf.subarray(0, n); buf = buf.slice(n); offset += n; return out; };
  const len = Number(new DataView((await take(8)).slice().buffer).getBigUint64(0, true));
  const header = JSON.parse(new TextDecoder().decode(await take(len)));
  const base = 8 + len;
  const entries = Object.entries(header).filter(([k]) => k !== "__metadata__")
    .sort((a, b) => a[1].data_offsets[0] - b[1].data_offsets[0]);
  for (const [name, { dtype, shape, data_offsets: [start, end] }] of entries) {
    if (base + start > offset) await take(base + start - offset);
    yield { name, dtype, shape, bytes: await take(end - start) };
  }
}

async function weightFiles(model, revision) {
  try {
    const index = JSON.parse(await getText(model, revision, "model.safetensors.index.json"));
    return [...new Set(Object.values(index.weight_map))].sort();
  } catch {
    return ["model.safetensors"];
  }
}

export class PreTrainedTokenizer {
  // `tokenizer` is the parsed tokenizer.json: its special added tokens and its normalizer are read here.
  constructor(engine, config, tokenizer = {}) {
    this.engine = engine; this.config = config;
    this.special = new Set((tokenizer.added_tokens ?? []).filter((t) => t.special).map((t) => t.id));
    this.nfc = tokenizer.normalizer?.type === "NFC";
  }
  encode(text) { return this.engine.encode(this.nfc ? text.normalize("NFC") : text); }
  decode(ids, { skip_special_tokens = false } = {}) {
    // As the original: an empty list is refused, and every special token is dropped when asked.
    if (!ids || ids.length === 0) throw new Error("token_ids must be a non-empty array of integers.");
    const keep = skip_special_tokens ? Array.from(ids).filter((id) => !this.special.has(id)) : ids;
    return keep.length ? this.engine.decode(Array.from(keep, Number)) : "";
  }
  // Qwen3's chat template without tools, ported by hand from its Jinja text and held to the original's answers
  // (vectors/tokenizer.json). Not a Jinja interpreter: another model family's template is not covered.
  apply_chat_template(messages, { add_generation_prompt = true, tokenize = false, enable_thinking } = {}) {
    let text = "", lastQuery = messages.length - 1, open = true;
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (open && m.role === "user" && typeof m.content === "string" && !(m.content.startsWith("<tool_response>") && m.content.endsWith("</tool_response>"))) { open = false; lastQuery = i; }
    }
    const stripStart = (s) => s.replace(/^\n+/, ""), stripEnd = (s) => s.replace(/\n+$/, "");
    messages.forEach((m, i) => {
      let content = typeof m.content === "string" ? m.content : "";
      if (m.role === "system" && i === 0) text += `<|im_start|>system\n${content}<|im_end|>\n`;
      else if (m.role === "user" || m.role === "system") text += `<|im_start|>${m.role}\n${content}<|im_end|>\n`;
      else if (m.role === "assistant") {
        let reasoning = "";
        if (typeof m.reasoning_content === "string") reasoning = m.reasoning_content;
        else if (content.includes("</think>")) {
          reasoning = stripStart(stripEnd(content.split("</think>")[0]).split("<think>").at(-1));
          content = stripStart(content.split("</think>").at(-1));
        }
        const last = i === messages.length - 1;
        if (i > lastQuery && (last || reasoning)) text += `<|im_start|>assistant\n<think>\n${stripStart(stripEnd(reasoning))}\n</think>\n\n${stripStart(content)}`;
        else text += `<|im_start|>assistant\n${content}`;
        text += "<|im_end|>\n";
      }
    });
    if (add_generation_prompt) text += "<|im_start|>assistant\n" + (enable_thinking === false ? "<think>\n\n</think>\n\n" : "");
    return tokenize ? this.encode(text) : text;
  }
}

export class TextStreamer {
  constructor(tokenizer, { skip_prompt = false, skip_special_tokens = false, callback_function } = {}) {
    Object.assign(this, { tokenizer, skip_prompt, skip_special_tokens, callback_function, ids: [], printed: 0, prompt: true });
  }
  put(ids) {
    if (this.prompt && this.skip_prompt) { this.prompt = false; return; }
    this.prompt = false;
    this.ids.push(...ids);
    const text = this.tokenizer.decode(this.ids, { skip_special_tokens: this.skip_special_tokens });
    if (text.endsWith("\uFFFD")) return; // wait for the rest of a multi-byte character
    const piece = text.slice(this.printed);
    this.printed = text.length;
    if (piece) (this.callback_function ?? ((t) => globalThis.process?.stdout?.write(t)))(piece);
  }
  end() {}
}

class TextGenerationPipeline {
  constructor(engine, tokenizer, model) { this.engine = engine; this.tokenizer = tokenizer; this.model = model; }
  async _call(input, { max_new_tokens = 64, streamer, return_full_text = true } = {}) {
    const chat = Array.isArray(input) && input.length && typeof input[0] === "object";
    const prompt = chat ? this.tokenizer.apply_chat_template(input) : input;
    const ids = this.tokenizer.encode(prompt);
    streamer?.put(ids);
    // Every token but the last is the prompt's head: the longest saved head it starts with is loaded, the rest
    // computed and the new head saved under its κ. The last token then gives the first reply token.
    const head = ids.slice(0, -1), model = this.model;
    const keyOf = (tokens) => this.engine.kappa(new TextEncoder().encode(`${model}\n${tokens.join(",")}`));
    let from = null;
    for (const s of env.states.values()) if (s.model === model && s.tokens.length <= head.length && (!from || s.tokens.length > from.tokens.length) && s.tokens.every((t, i) => t === head[i])) from = s;
    this.engine.reset();
    // The saved state is read back block by block, each checked against its κ; a missing or altered block means
    // the head is computed afresh.
    const held = from && await fromBlocks(from.kappa, async (cid) => (await env.blocks.get(cid)) ?? null).catch(() => null);
    if (from && !(held && this.engine.loadState(held))) from = null;
    if (!from) this.engine.reset();
    const fresh = head.slice(from ? from.tokens.length : 0);
    if (fresh.length) this.engine.prefill(fresh);
    if (head.length && fresh.length) {
      const state = this.engine.saveState(), { root, blocks } = toBlocks(state);
      for (const [cid, block] of blocks) await env.blocks.set(cid, block);
      env.states.set(keyOf(head), { model, tokens: head, kappa: root, bytes: state.length, blocks: blocks.size });
    }
    this.reused = from ? from.tokens.length : 0;
    const out = [];
    let next = this.engine.prefill(ids.slice(-1));
    while (out.length < max_new_tokens && next !== this.engine.eos) {
      out.push(next);
      streamer?.put([next]);
      if (out.length === max_new_tokens) break;
      next = this.engine.step(next);
    }
    streamer?.end();
    const reply = out.length ? this.tokenizer.decode(out, { skip_special_tokens: true }) : "";
    const generated_text = chat
      ? [...input, { role: "assistant", content: reply }]
      : (return_full_text ? prompt + reply : reply);
    return [{ generated_text }];
  }
}

// tokenizer.json -> UORTK13 bytes, by the converter module (kernels-trial/r4-tokenizer).
async function compileTokenizer(json) {
  const bytes = await (await env.fetch(env.tokenizerUrl)).arrayBuffer();
  const { exports: x } = await instantiate(bytes);
  const data = new TextEncoder().encode(json);
  const p = x.alloc(data.length);
  new Uint8Array(x.memory.buffer, p, data.length).set(data);
  const n = x.convert(p, data.length);
  x.release(p, data.length);
  if (n < 0) throw new Error("tokenizer.json was refused");
  return new Uint8Array(x.memory.buffer, x.out_ptr(), n).slice();
}

async function loadModel(model, { revision = "main", progress_callback } = {}) {
  const engine = await Engine.load(env.engineUrl);
  const [config, tokenizer] = await Promise.all([getText(model, revision, "config.json"), getText(model, revision, "tokenizer.json")]);
  engine.begin(model, config, await compileTokenizer(tokenizer));
  let count = 0;
  for (const file of await weightFiles(model, revision)) {
    for await (const t of tensorsOf(model, revision, file)) {
      engine.tensor(t.name, t.dtype, t.shape, t.bytes);
      progress_callback?.({ status: "progress", file, name: t.name, loaded: ++count });
    }
  }
  engine.finish();
  progress_callback?.({ status: "ready", model });
  return { engine, tokenizer: new PreTrainedTokenizer(engine, JSON.parse(config), JSON.parse(tokenizer)) };
}

export async function pipeline(task, model, options = {}) {
  if (!TASKS.has(task)) throw new Error(`task ${task} is not supported yet; supported: ${[...TASKS].join(", ")}`);
  const { engine, tokenizer } = await loadModel(model, options);
  const p = new TextGenerationPipeline(engine, tokenizer, model);
  const call = (input, opts) => p._call(input, opts);
  return Object.assign(call, { task, model, tokenizer, pipeline: p, dispose: async () => {} });
}

export const AutoTokenizer = {
  // Only config.json and tokenizer.json are fetched: a tokenizer needs no weights.
  async from_pretrained(model, { revision = "main" } = {}) {
    const engine = await Engine.load(env.engineUrl);
    const [config, tokenizer] = await Promise.all([getText(model, revision, "config.json"), getText(model, revision, "tokenizer.json")]);
    engine.begin(model, config, await compileTokenizer(tokenizer));
    return new PreTrainedTokenizer(engine, JSON.parse(config), JSON.parse(tokenizer));
  },
};
