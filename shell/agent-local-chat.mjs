// Q's model in the tab (docs/SELF-EDIT-STRESS.md, blocker 3; HK-25 model, HK-63 weights): with no key at all, Q runs
// on a model that runs here, and nothing it is given leaves the device. Qwen2.5-Coder-1.5B-Instruct (Apache-2.0),
// Q4_K_M GGUF (bartowski, at 1af47f78), run by the same wllama 4.0.0 (MIT) the Tab model uses, each file pinned by its
// BLAKE3 piece table and fetched only on the person's grant, which says its size. It is a provider like the others
// (agent-providers.mjs), with no network: `request` names the prompt, which is kept by its label before it is run,
// and `run` gives the same events a provider's stream gives (text, tool, usage, stop).
//
// A model of this size reads tools as Qwen's own chat template writes them and calls them in <tool_call> blocks. Its
// prompt is read on this device's CPU, so it is offered the few tools a change to a model needs, not Q's whole set.
import { LOCAL_TAB, LOCAL_TAB_COMPAT, modelFile, needsCompat, openPinned, threadsHere, withTrustedWorkers } from "./agent-local.mjs";

const HF = "https://huggingface.co/bartowski/Qwen2.5-Coder-1.5B-Instruct-GGUF/resolve/1af47f78b1f9b0c242fabe43f7a365d5a67f3207/";

/** The chat model: its weights by their piece table's label; the engine's own files are the Tab model's. */
export const LOCAL_CHAT = Object.freeze({
  name: "Qwen2.5-Coder-1.5B-Instruct Q4_K_M", model: "qwen2.5-coder-1.5b-instruct", licence: "Apache-2.0", engine: "wllama 4.0.0 (MIT)", size: 986048800,
  files: {
    model: { label: "blake3:0a9d643844c050b1e93c37bdd05de3047f7ab78f581c07fdb92539f4660cc156", sources: [`${HF}Qwen2.5-Coder-1.5B-Instruct-Q4_K_M.gguf`] },
    module: LOCAL_TAB.files.module,
    wasm: LOCAL_TAB.files.wasm,
  },
});

/** The tools a change to a model needs: what the model in the tab is offered. */
export const LOCAL_TOOLS = Object.freeze(["list_files", "read_file", "search", "surface.read", "surface.patch", "write_file", "lexlean_check", "prism.check"]);

const firstSentence = (text) => String(text ?? "").split(/(?<=\.)\s/)[0].slice(0, 240);
const textOf = (content) => (typeof content === "string" ? content : (Array.isArray(content) ? content : []).filter((b) => b?.type === "text").map((b) => b.text).join(""));
const resultOf = (content) => (typeof content === "string" ? content : Array.isArray(content) ? content.map((b) => (b?.type === "text" ? b.text : JSON.stringify(b))).join("") : JSON.stringify(content ?? null));

/** The prompt as Qwen2.5's chat template writes it, tools and tool results included. `messages` are the session's. */
export function chatPrompt(system, messages, tools = []) {
  const head = tools.length
    ? `${system ? `${system}\n\n` : ""}# Tools\n\nYou may call one or more functions to assist with the user query.\n\nYou are provided with function signatures within <tools></tools> XML tags:\n<tools>\n${tools.map((t) => JSON.stringify({ type: "function", function: { name: t.name, description: firstSentence(t.description), parameters: t.schema ?? { type: "object", properties: {} } } })).join("\n")}\n</tools>\n\nFor each function call, return a json object with function name and arguments within <tool_call></tool_call> XML tags:\n<tool_call>\n{"name": <function-name>, "arguments": <args-json-object>}\n</tool_call>`
    : system;
  let out = head ? `<|im_start|>system\n${head}<|im_end|>\n` : "";
  for (const m of messages) {
    const blocks = typeof m.content === "string" ? [{ type: "text", text: m.content }] : Array.isArray(m.content) ? m.content : [];
    if (m.role === "assistant") {
      const calls = blocks.filter((b) => b.type === "tool_use").map((b) => `<tool_call>\n${JSON.stringify({ name: b.name, arguments: b.input ?? {} })}\n</tool_call>`);
      out += `<|im_start|>assistant\n${[textOf(blocks), ...calls].filter(Boolean).join("\n")}<|im_end|>\n`;
    } else {
      const results = blocks.filter((b) => b.type === "tool_result").map((b) => `<tool_response>\n${resultOf(b.content).slice(0, 6000)}\n</tool_response>`);
      const text = textOf(blocks.filter((b) => b.type === "text"));
      out += `<|im_start|>user\n${[...results, text].filter(Boolean).join("\n")}<|im_end|>\n`;
    }
  }
  return `${out}<|im_start|>assistant\n`;
}

/**
 * What a model in the tab is given, within its budget (PROMPT_MOST characters, about 4,000 of its 8,192 tokens, the
 * rest for its answer; its prompt is read on this device's CPU at about 35 tokens a second on four threads). A run's
 * system prompt is written for a provider's model: the learned skills, Q's own instruction, the project's rules and
 * the files the person named, many thousands of tokens (in the built-in browser, a turn on one thread had not answered
 * after three minutes). Kept: Q's own instruction (from "You are"), cut to SYSTEM_MOST; the first request; then the
 * latest turns that fit. What was left out is counted, not hidden.
 */
export const PROMPT_MOST = 16000;
export const SYSTEM_MOST = 1600;
export function withinBudget(system, messages, tools = []) {
  const at = String(system).indexOf("You are ");
  const own = (at >= 0 ? String(system).slice(at) : String(system)).slice(0, SYSTEM_MOST);
  const size = (ms) => chatPrompt(own, ms, tools).length;
  if (size(messages) <= PROMPT_MOST) return { system: own, messages, dropped: String(system).length > own.length ? { system: String(system).length - own.length } : null };
  const [first, ...rest] = messages;
  const tail = [];
  for (let i = rest.length - 1; i >= 0; i -= 1) {
    if (size([first, rest[i], ...tail]) > PROMPT_MOST) break;
    tail.unshift(rest[i]);
  }
  // A tool's result is kept only with the call that asked for it.
  while (tail.length && tail[0].role === "user" && Array.isArray(tail[0].content) && tail[0].content.some((b) => b?.type === "tool_result")) tail.shift();
  return { system: own, messages: [first, ...tail], dropped: { system: String(system).length - own.length, messages: rest.length - tail.length } };
}

/**
 * The model's reply: its words, and each call it made, by a tool it was offered. A call is a <tool_call> block, as the
 * template asks; a model this size also writes it in a <tools> block, as the template lists the tools (seen in
 * Chromium, 2026-12-05), and that is read the same. A call it wrote wrong is said, not run.
 */
export function parseReply(text, offered = LOCAL_TOOLS) {
  const calls = [];
  const said = String(text).replace(/<(tool_call|tools)>\s*([\s\S]*?)\s*(<\/\1>|$)/g, (_, tag, body) => {
    let call = null;
    try { call = JSON.parse(body); } catch { /* not JSON */ }
    if (call && typeof call.name === "string" && offered.includes(call.name)) calls.push({ name: call.name, input: call.arguments && typeof call.arguments === "object" ? call.arguments : {} });
    else return `(a tool call that could not be read: ${body.slice(0, 200)})`;
    return "";
  }).replace(/<\|im_end\|>[\s\S]*$/, "").trim();
  return { text: said, calls };
}

/**
 * The provider: `open()` gives the engine ({ complete(prompt, { maxTokens, onText }) }), opened once at the first
 * call. `request` builds what is run and kept by its label; `run` runs it and yields the session's events.
 */
export function localChatProvider({ open }) {
  let engine = null;
  return Object.freeze({
    name: "local", inTab: true, host: null,
    request({ model, system = "", messages, tools = [], maxTokens = 1024 }) {
      const offered = tools.filter((t) => LOCAL_TOOLS.includes(t.name));
      const kept = withinBudget(system, messages, offered);
      return { url: "local:", headers: {}, body: { model, max_tokens: Math.min(maxTokens, 1024), tools: offered.map((t) => t.name), prompt: chatPrompt(kept.system, kept.messages, offered), ...(kept.dropped ? { dropped: kept.dropped } : {}) } };
    },
    async *run(request) {
      engine ??= await open();
      let streamed = "", held = "", stopped = false;
      const pending = [];
      let wake = null;
      // `finished` is set before the loop is woken, so the last wake is never missed (it was: the turn hung).
      let finished = false;
      const done = engine.complete(request.body.prompt, { maxTokens: request.body.max_tokens, onText: (chunk) => { pending.push(chunk); wake?.(); } }).finally(() => { finished = true; wake?.(); });
      // Words are given as they come, until a tool call begins: what follows is read whole, at the end.
      while (!finished || pending.length) {
        if (!pending.length) { await new Promise((r) => { wake = r; }); wake = null; continue; }
        held += pending.shift();
        // From the first "<" that may begin a tag (<tool_call>, <tools>, <|im_end|>) the rest is read whole, at the end.
        if (!stopped) {
          const at = held.search(/<(t|\||$)/);
          if (at >= 0) { if (at > 0) { const piece = held.slice(0, at); held = held.slice(at); streamed += piece; yield { type: "text", text: piece }; } stopped = true; }
        }
        if (stopped) continue;
        const safe = held.length - 12;
        if (safe > 0) { const piece = held.slice(0, safe); held = held.slice(safe); streamed += piece; yield { type: "text", text: piece }; }
      }
      const out = await done;
      const reply = parseReply(streamed + held, request.body.tools);
      const rest = reply.text.startsWith(streamed.trim()) ? reply.text.slice(streamed.trim().length) : reply.text.slice(streamed.length);
      if (rest.trim()) yield { type: "text", text: rest };
      let n = 0;
      for (const c of reply.calls) yield { type: "tool", id: `local-${Date.now().toString(36)}-${n++}`, name: c.name, input: c.input };
      yield { type: "usage", input: out.promptTokens ?? Math.ceil(request.body.prompt.length / 4), output: out.tokens ?? 0 };
      yield { type: "stop", reason: reply.calls.length ? "tool_use" : "end_turn" };
    },
  });
}

/**
 * The engine, from the pinned files, decided by the weights word (`approval`: the person's grant, which said the
 * size): { answer, size, engine? }, engine = { complete(prompt, { maxTokens, onText }), stats, exit }.
 */
export async function openLocalChat({ kernels, store, fetch = globalThis.fetch, approval = false, tables = "models/", threads = threadsHere(), context = 8192 }) {
  const got = await openPinned({ kernels, store, fetch, approval, model: LOCAL_CHAT, tables });
  if (got.answer !== "run") return got;
  const moduleUrl = URL.createObjectURL(new Blob([got.bytes.module], { type: "text/javascript" }));
  const wasmUrl = URL.createObjectURL(new Blob([got.bytes.wasm], { type: "application/wasm" }));
  const { Wllama } = await import(/* @vite-ignore */ moduleUrl);
  URL.revokeObjectURL(moduleUrl);
  const none = { list: async () => [], open: async () => null };
  let compatUrl = null;
  if (needsCompat()) {
    const c = await openPinned({ kernels, store, fetch, approval, model: LOCAL_TAB_COMPAT, tables });
    if (c.answer !== "run") return { answer: c.answer, size: got.size + c.size };
    compatUrl = URL.createObjectURL(new Blob([c.bytes.compat], { type: "application/wasm" }));
  }
  const file = await modelFile(got.bytes.model, LOCAL_CHAT.files.model.label);
  const t0 = performance.now();
  const w = await withTrustedWorkers(async () => {
    const made = new Wllama({ default: wasmUrl }, { suppressNativeLog: true, cacheManager: none, modelManager: { cacheManager: none } });
    made.setCompat(compatUrl ? { wasm: compatUrl } : null);
    await made.loadModel([file], { n_ctx: context, n_threads: threads, n_gpu_layers: 0 });
    return made;
  });
  const stats = { loadMs: performance.now() - t0, threads, compat: compatUrl !== null };
  // One completion at a time: the engine holds one context.
  let turn = Promise.resolve();
  const complete = (prompt, { maxTokens = 512, onText = () => {} } = {}) => {
    const run = turn.then(async () => {
      const t = performance.now();
      let first = null, text = "", tokens = 0;
      await w.createCompletion({ prompt, max_tokens: maxTokens, temperature: 0, stream: true, stop: ["<|im_end|>", "<|endoftext|>"], onData: (chunk) => { const piece = chunk?.choices?.[0]?.text ?? ""; first ??= performance.now() - t; tokens += 1; text += piece; onText(piece); } });
      return { text, tokens, firstTokenMs: first, ms: performance.now() - t };
    });
    turn = run.catch(() => {});
    return run;
  };
  return { answer: "run", size: got.size, engine: { complete, stats, exit: async () => { await w.exit(); URL.revokeObjectURL(wasmUrl); } } };
}

// The page's opener, set where the page has its kernels and store (agent-host.mjs), so that a model the person granted
// in any settings can be called. Until it is set, a call to the model in the tab is refused by name.
let opener = null;
let opened = null;
/** Set how this page opens the model in the tab (its kernels and store; the grant is the person's yes). */
export function setLocalOpener(open) { opener = open; opened = null; }
/** The provider agent-grants.mjs gives for a model granted to run in the tab. */
export const localProvider = () => localChatProvider({
  open: async () => {
    if (!opener) throw Object.assign(new Error("this page cannot run a model in the tab"), { code: "local.unavailable" });
    opened ??= Promise.resolve(opener()).then((got) => {
      if (got?.answer !== "run") throw Object.assign(new Error(got?.answer === "ask" ? `the model in the tab is not fetched yet (${Math.round((got.size ?? 0) / 1e6)} MB): grant it in Customize to fetch it once` : `the weights word answered ${got?.answer}`), { code: "local.weights" });
      return got.engine;
    }).catch((error) => { opened = null; throw error; });
    return opened;
  },
});
