// A drop-in for @huggingface/transformers' text generation, on an integer-only engine written in LexLean.
//
// Same names and call shapes: `env`, `pipeline(task, model, options)`, `AutoTokenizer.from_pretrained`,
// `TextStreamer`. A model id resolves against `env.remoteHost` (holohub by default), which answers the
// Hugging Face routes unchanged. The weights are a GGUF file from the repository <name>-GGUF (Q8_0 unless
// `model_file_name` says otherwise); config.json and tokenizer.json come from <name>. The engine is LexLean's
// generated code: Text.Template.prompt writes the chat prompt and Surface.Stream.turn opens the file, reads the text,
// checks the options and gives the answer piece by piece, in whole numbers. The program (tools/call_program.rs) is
// loaded once, in a worker, and keeps the model. No sampling yet: the likeliest token is taken, and what the engine
// does not do is refused with a code, never ignored. This file is written by hand, a stopgap until LexLean generates
// JavaScript. R4's tokenizer is loaded only for code that uses `generate.tokenizer` itself, and to show a streamer the
// prompt; no answer depends on it.

export const env = {
  remoteHost: "https://holohub.io/",
  remotePathTemplate: "{model}/resolve/{revision}/",
  allowRemoteModels: true,
  fetch: (...args) => globalThis.fetch(...args),
  // Every program by κ: `programs` is the CID of the manifest that names them (call, r4-engine, r4-tokenizer), and only
  // the caller can give it; `blocksUrl` is where blocks are fetched by CID. A program with a byte that is not its κ, or
  // with no κ to check it by, is never compiled.
  programs: undefined,
  blocksUrl: new URL("./blocks/", import.meta.url).href,
  // The worker that hosts the engine's WASI program (tools/browser/worker.js).
  workerUrl: new URL("../tools/browser/worker.js", import.meta.url).href,
  // Starts the program on the weights and keeps it. Resolves, once the model is in memory, with { call, close }:
  // call(name, files) runs one function of the program, with these small files under /data, and resolves with the lines
  // it printed and the number it returned. One call at a time. A program that stops rejects, and is gone.
  open: async (program, weights) => {
    const worker = new Worker(env.workerUrl);
    let lines, settle;
    const next = () => new Promise((resolve, reject) => { lines = []; settle = { resolve, reject }; });
    const stop = (why) => { worker.terminate(); settle.reject(new Error(why)); };
    worker.onerror = (e) => stop(`the engine's worker failed: ${e.message}`);
    worker.onmessage = ({ data }) => {
      lines.push(data);
      if (data.startsWith("wasm: stopped")) return stop(`the engine stopped: ${lines.slice(-4).join(" ")}`);
      const end = /^wasm: (?:ready|\w+ answered (\d+))$/.exec(data);
      if (end) settle.resolve({ lines, returned: Number(end[1] ?? 0) });
    };
    const ready = next();
    worker.postMessage({ program, files: { "model.gguf": weights }, args: ["/data/model.gguf"], keep: true });
    await ready;
    return {
      call: (name, files = {}) => { const answer = next(); worker.postMessage({ call: name, files }); return answer; },
      close: () => stop("the engine was closed"),
    };
  },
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
    this.on_finalized_text(piece, false);
  }
  // As the original: given every finished piece of text. The engine gives text, not token ids, so it calls this itself.
  on_finalized_text(text, stream_end) {
    if (text) (this.callback_function ?? ((t) => globalThis.process?.stdout?.write(t)))(text);
  }
  end() { this.on_finalized_text("", true); }
}

// The options by Surface.Call's numbers, each with its value as a whole number. LexLean decides which are served. Without
// sampling, temperature, top_k and top_p change nothing, so their value is not passed on. 99 is no option of its.
const OPTIONS = {
  return_full_text: (v) => [1, v ? 1 : 0],
  do_sample: (v) => [2, v ? 1 : 0],
  num_beams: (v) => [3, Number.isSafeInteger(v) && v >= 0 ? v : 2],
  temperature: () => [4, 0],
  top_k: () => [5, 0],
  top_p: () => [6, 0],
  repetition_penalty: (v) => [7, v === 1 ? 65536 : 0],
};
// The roles by Text.Template's numbers: 3 is an assistant message that brings its reasoning, 5 one about tools, 4 any other.
const roleOf = (m) => (m.role === "tool" || m.tool_calls?.length ? 5 : m.role === "assistant" ? (typeof m.reasoning_content === "string" ? 3 : 2) : { system: 0, user: 1 }[m.role] ?? 4);

// What tools/call_program.rs reads from /data/ask.
function request(input, { max_new_tokens = 64, ...options }, nfc) {
  const encoder = new TextEncoder(), numbers = (s) => (typeof s === "string" ? encoder.encode(nfc ? s.normalize("NFC") : s).join(" ") : "");
  const given = Object.entries(options).filter(([, v]) => v !== undefined && v !== null).map(([name, v]) => (Object.hasOwn(OPTIONS, name) ? OPTIONS[name](v) : [99, 0]));
  const chat = typeof input !== "string";
  return encoder.encode([
    Number.isSafeInteger(max_new_tokens) && max_new_tokens > 0 ? max_new_tokens : 0,
    given.map(([option]) => option).join(" "), given.map(([, value]) => value).join(" "),
    chat ? "1" : "", chat ? input.map(roleOf).join(" ") : "",
    ...(chat ? input.flatMap((m) => [numbers(m.content), numbers(m.reasoning_content)]) : [numbers(input)]),
  ].join("\n"));
}

class TextGenerationPipeline {
  constructor(program, weights, tokenizer) { Object.assign(this, { program, weights, tokenizer, host: undefined, closed: false, last: Promise.resolve() }); }
  // The program, loaded once; again only after it stopped.
  async open() {
    if (this.closed) throw new Error("this pipeline was disposed");
    const host = (this.host ??= env.open(this.program, this.weights));
    try { return await host; } catch (e) { if (this.host === host) this.host = undefined; throw e; }
  }
  // The program answers one question at a time: a second call waits for the first.
  _call(input, options = {}) {
    const answer = this.last.then(() => this.answer(input, options));
    this.last = answer.catch(() => {});
    return answer;
  }
  async answer(input, { streamer, ...options }) {
    const chat = Array.isArray(input) && input.length > 0 && input.every((m) => m && typeof m === "object");
    if (!chat && typeof input !== "string") throw new Error("the input must be one text or one list of messages");
    if (streamer && typeof streamer.on_finalized_text !== "function") throw new Error("the engine gives text, not token ids: the streamer needs on_finalized_text, as TextStreamer has");
    const asked = request(input, options, this.tokenizer.nfc), host = await this.open();
    const step = async (name, files) => {
      let said;
      try { said = await host.call(name, files); } catch (e) { this.host = undefined; throw e; }
      const line = said.lines.find((l) => l.startsWith("call: "));
      if (!line) throw new Error(`the engine gave no answer: ${said.lines.at(-2) ?? ""}`);
      const [code, ...bytes] = line.slice("call: ".length).split(" ").map(Number);
      const reason = code && new TextDecoder().decode(new Uint8Array(bytes));
      if (code) throw new Error(`the engine refused (code ${code})${reason ? `: ${reason}` : ""}; asked with ${JSON.stringify(options)}`);
      // Each piece is whole characters. A byte-order mark is kept.
      return { text: new TextDecoder("utf-8", { ignoreBOM: true }).decode(new Uint8Array(bytes)), goesOn: said.returned === 1 };
    };
    let piece = await step("ask", { ask: asked }), reply = piece.text;
    if (streamer && !streamer.skip_prompt) streamer.put(this.tokenizer.encode(chat ? this.tokenizer.apply_chat_template(input) : input));
    if (piece.text) streamer?.on_finalized_text(piece.text, false);
    while (piece.goesOn) {
      piece = await step("more");
      reply += piece.text;
      if (piece.text) streamer?.on_finalized_text(piece.text, false);
    }
    streamer?.end?.();
    const generated_text = chat ? [...input, { role: "assistant", content: reply }] : (options.return_full_text ?? true ? input + reply : reply);
    return [{ generated_text }];
  }
  async dispose() {
    this.closed = true;
    const host = this.host;
    this.host = undefined;
    try { (await host)?.close(); } catch { /* it had stopped already */ }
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
async function loadModel(model, { revision = "main", model_file_name = `${model.replace(/-GGUF$/, "").split("/").at(-1)}-Q8_0.gguf` } = {}) {
  const source = model.replace(/-GGUF$/, "");
  const tokenizer = await AutoTokenizer.from_pretrained(source, { revision });
  return { tokenizer, weights: fileUrl(source + "-GGUF", revision, model_file_name) };
}

export async function pipeline(task, model, options = {}) {
  if (!TASKS.has(task)) throw new Error(`task ${task} is not supported yet; supported: ${[...TASKS].join(", ")}`);
  // The engine first: nothing of the model is fetched, and nothing runs, until its every block is checked.
  const { bytes } = await checkedProgram("call", env.programs, env.blocksUrl);
  const { tokenizer, weights } = await loadModel(model, options);
  const p = new TextGenerationPipeline(bytes, weights, tokenizer);
  await p.open();
  options.progress_callback?.({ status: "ready", model });
  const call = (input, opts) => p._call(input, opts);
  return Object.assign(call, { task, model, tokenizer, pipeline: p, dispose: () => p.dispose() });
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
