// A drop-in for @huggingface/transformers' text generation, on an integer-only engine written in LexLean.
//
// Same names and call shapes: `env`, `pipeline(task, model, options)`, `AutoTokenizer.from_pretrained`,
// `TextStreamer`. A model id resolves against `env.remoteHost` (holohub by default), which answers the
// Hugging Face routes unchanged. The weights are a GGUF file from the repository <name>-GGUF (Q8_0 unless
// `model_file_name` says otherwise); config.json and tokenizer.json come from <name>. The engine is LexLean's
// generated code, two roots in one program: Load.File.plan opens the file and reads its layout from the header, and
// Quant.Cached.generate generates on it, with no float anywhere in the computation. Greedy decoding: the same prompt gives the same bytes on
// every device. For now the program runs whole per call, in a worker, and tokenizing is still R4's
// (r4-engine.wasm); both are a stopgap until the engine has a call surface and the tokenizer is LexLean's.

export const env = {
  remoteHost: "https://holohub.io/",
  remotePathTemplate: "{model}/resolve/{revision}/",
  allowRemoteModels: true,
  fetch: (...args) => globalThis.fetch(...args),
  // Every program by κ: `programs` is the CID of the manifest that names them (engine, r4-engine, r4-tokenizer), and only
  // the caller can give it; `blocksUrl` is where blocks are fetched by CID. A program with a byte that is not its κ, or
  // with no κ to check it by, is never compiled.
  programs: undefined,
  blocksUrl: new URL("./blocks/", import.meta.url).href,
  // The worker that hosts the engine's WASI program (tools/browser/worker.js).
  workerUrl: new URL("../tools/browser/worker.js", import.meta.url).href,
  // Runs the program on the weights with these arguments and resolves with the lines it printed. Any host that
  // runs a WASI program with the file at /data/model.gguf will do (Node: tools/wasi_run.mjs).
  run: (program, weights, args) => new Promise((resolve, reject) => {
    const worker = new Worker(env.workerUrl), lines = [];
    const end = (settle, value) => { worker.terminate(); settle(value); };
    worker.onerror = (e) => end(reject, new Error(e.message));
    worker.onmessage = ({ data }) => { lines.push(data); if (/^wasm: (done in the tab|stopped)/.test(data)) end(resolve, lines); };
    worker.postMessage({ program, files: { "model.gguf": weights }, args: ["/data/model.gguf", ...args] });
  }),
};

const TASKS = new Set(["text-generation"]);

function fileUrl(model, revision, file) {
  const path = env.remotePathTemplate.replace("{model}", model).replace("{revision}", encodeURIComponent(revision));
  return new URL(path + file, env.remoteHost).href;
}

// A program named by a programs manifest (tools/browser/programs.mjs), with every block checked against its κ before
// any of it is used: { bytes, model }, the model being the semantic id the manifest gives. Throws on any difference.
export async function checkedProgram(name, manifestCid, blocksUrl) {
  if (!manifestCid) throw new Error("the engine's κ is missing: set env.programs to the CID of its programs manifest");
  const { decode, cidOfBlock } = await import("../../../hosts/web/kappa-blocks.mjs"), { fromTree } = await import("../../../hosts/web/kappa-tree.mjs");
  const get = async (cid) => { const r = await env.fetch(blocksUrl + cid); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; };
  const block = await get(manifestCid);
  if (!block || cidOfBlock(block) !== manifestCid) throw new Error(`the programs manifest ${manifestCid} is not held, or its bytes are not this κ`);
  const manifest = decode(block), link = manifest.programs?.[name];
  if (manifest.kind !== "hologram.engine-programs/1" || !link) throw new Error(`the manifest names no program ${name}`);
  return { bytes: await fromTree(link.cid, get), model: manifest.model };
}

async function getText(model, revision, file) {
  const res = await env.fetch(fileUrl(model, revision, file));
  if (!res.ok) throw new Error(`${model}: ${file} answered ${res.status}`);
  return res.text();
}

// Instantiates a module with every import it names given as a function that throws: R4 is built with
// wasm-bindgen, whose glue the tokenizer's paths never call, so a call to one is a fault, not a feature.
async function instantiate(bytes) {
  const module = await WebAssembly.compile(bytes);
  const imports = {};
  for (const { module: m, name, kind } of WebAssembly.Module.imports(module)) {
    if (kind !== "function") throw new Error(`the engine imports a ${kind} ${m}.${name}`);
    (imports[m] ??= {})[name] = () => { throw new Error(`the engine called ${m}.${name}, which it should never need`); };
  }
  return WebAssembly.instantiate(module, imports);
}

// The tokenizer: one wasm instance of R4's engine, of whose C ABI (tools/engine-harness/r4-engine) only begin, encode and
// decode are used.
class Engine {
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
  constructor(program, weights, tokenizer, model, eos) { Object.assign(this, { program, weights, tokenizer, model, eos }); }
  async _call(input, { max_new_tokens = 64, streamer, return_full_text = true } = {}) {
    const chat = Array.isArray(input) && input.length && typeof input[0] === "object";
    const prompt = chat ? this.tokenizer.apply_chat_template(input) : input;
    const ids = this.tokenizer.encode(prompt);
    streamer?.put(ids);
    // The program generates exactly the count it is given; the reply is cut at the end-of-text token here.
    const lines = await env.run(this.program, this.weights, [String(max_new_tokens), ...ids.map(String)]);
    const made = lines.find((l) => l.startsWith("wasm: tokens "));
    // The reader's own reason when it refused the file, else the last line.
    if (!made) throw new Error(`the engine gave no tokens: ${lines.join("\n").match(/wasm: refused.*|[^\n]*$/)[0]}`);
    const all = made.slice("wasm: tokens ".length).split(" ").map(Number);
    const end = all.indexOf(this.eos);
    const out = end < 0 ? all : all.slice(0, end);
    this.last = out;
    for (const id of out) streamer?.put([id]);
    streamer?.end();
    const reply = out.length ? this.tokenizer.decode(out, { skip_special_tokens: true }) : "";
    const generated_text = chat
      ? [...input, { role: "assistant", content: reply }]
      : (return_full_text ? prompt + reply : reply);
    return [{ generated_text }];
  }
}

// tokenizer.json -> UORTK13 bytes, by the converter module's exports (tools/engine-harness/r4-tokenizer), once per model: the
// engine never parses JSON.
function compileTokenizer(x, json) {
  const data = new TextEncoder().encode(json);
  const p = x.alloc(data.length);
  new Uint8Array(x.memory.buffer, p, data.length).set(data);
  const n = x.convert(p, data.length);
  x.release(p, data.length);
  if (n < 0) throw new Error("tokenizer.json was refused");
  return new Uint8Array(x.memory.buffer, x.out_ptr(), n).slice();
}

// A model's tokenizer from <name>, its weights from <name>-GGUF: `model` may name either.
async function loadModel(model, { revision = "main", model_file_name = `${model.replace(/-GGUF$/, "").split("/").at(-1)}-Q8_0.gguf`, progress_callback } = {}) {
  const source = model.replace(/-GGUF$/, "");
  const tokenizer = await AutoTokenizer.from_pretrained(source, { revision });
  progress_callback?.({ status: "ready", model });
  return { tokenizer, weights: fileUrl(source + "-GGUF", revision, model_file_name) };
}

export async function pipeline(task, model, options = {}) {
  if (!TASKS.has(task)) throw new Error(`task ${task} is not supported yet; supported: ${[...TASKS].join(", ")}`);
  // The engine first: nothing of the model is fetched, and nothing runs, until its every block is checked.
  const { bytes } = await checkedProgram("engine", env.programs, env.blocksUrl);
  const { tokenizer, weights } = await loadModel(model, options);
  const p = new TextGenerationPipeline(bytes.buffer, weights, tokenizer, model, tokenizer.config.eos_token_id);
  const call = (input, opts) => p._call(input, opts);
  return Object.assign(call, { task, model, tokenizer, pipeline: p, dispose: async () => {} });
}

export const AutoTokenizer = {
  // Only config.json and tokenizer.json are fetched: a tokenizer needs no weights.
  async from_pretrained(model, { revision = "main" } = {}) {
    // Both programs are checked before either is compiled, and before anything of the model is fetched.
    const checked = await Promise.all(["r4-engine", "r4-tokenizer"].map((name) => checkedProgram(name, env.programs, env.blocksUrl)));
    const [r4, converter] = await Promise.all(checked.map(({ bytes }) => instantiate(bytes)));
    const engine = new Engine(r4.exports);
    const [config, tokenizer] = await Promise.all([getText(model, revision, "config.json"), getText(model, revision, "tokenizer.json")]);
    engine.begin(model, config, compileTokenizer(converter.exports, tokenizer));
    return new PreTrainedTokenizer(engine, JSON.parse(config), JSON.parse(tokenizer));
  },
};
