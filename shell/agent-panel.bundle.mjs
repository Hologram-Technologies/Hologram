var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// agent-providers.mjs
var agent_providers_exports = {};
__export(agent_providers_exports, {
  anthropic: () => anthropic,
  gemini: () => gemini,
  geminiContents: () => geminiContents,
  holoName: () => holoName,
  openaiCompatible: () => openaiCompatible,
  openaiMessages: () => openaiMessages,
  requestBytes: () => requestBytes,
  sse: () => sse,
  wireName: () => wireName
});
async function* sse(body) {
  const reader = body.getReader();
  let buffer = "";
  for (; ; ) {
    const { value, done } = await reader.read();
    if (value) buffer += dec3.decode(value, { stream: true });
    let cut;
    while ((cut = buffer.search(/\r?\n\r?\n/)) >= 0) {
      const block = buffer.slice(0, cut);
      buffer = buffer.slice(cut).replace(/^\r?\n\r?\n/, "");
      let event = "message";
      const data = [];
      for (const line of block.split(/\r?\n/)) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
      }
      if (data.length) yield { event, data: data.join("\n") };
    }
    if (done) return;
  }
}
function openaiMessages(system, messages) {
  const out = system ? [{ role: "system", content: system }] : [];
  for (const m of messages) {
    const blocks = blocksOf(m.content);
    if (m.role === "assistant") {
      const calls = blocks.filter((b) => b.type === "tool_use").map((b) => ({ id: b.id, type: "function", function: { name: wireName(b.name), arguments: JSON.stringify(b.input ?? {}) } }));
      out.push({ role: "assistant", content: textOfBlocks(blocks) || null, ...calls.length ? { tool_calls: calls } : {} });
    } else {
      for (const b of blocks.filter((x) => x.type === "tool_result")) out.push({ role: "tool", tool_call_id: b.tool_use_id, content: resultText(b.content) });
      const text = textOfBlocks(blocks);
      if (text) out.push({ role: "user", content: text });
    }
  }
  return out;
}
function openaiCompatible({ base = "https://api.openai.com", host = new URL(base).host } = {}) {
  return Object.freeze({
    name: "openai-compatible",
    host,
    header: "authorization",
    prefix: "Bearer ",
    request({ model, system = "", messages, tools = [], maxTokens = 16e3 }) {
      return {
        url: `${base.replace(/\/$/, "")}/v1/chat/completions`,
        headers: { "content-type": "application/json" },
        body: {
          model,
          stream: true,
          max_completion_tokens: maxTokens,
          stream_options: { include_usage: true },
          messages: openaiMessages(system, messages),
          ...tools.length ? { tools: tools.map((t) => ({ type: "function", function: { name: wireName(t.name), description: t.description, parameters: t.schema } })) } : {}
        }
      };
    },
    async *events(body) {
      const calls = /* @__PURE__ */ new Map();
      for await (const { data } of sse(body)) {
        if (data === "[DONE]") break;
        const m = parse(data);
        if (!m) continue;
        if (m.usage) yield { type: "usage", input: m.usage.prompt_tokens ?? 0, output: m.usage.completion_tokens ?? 0 };
        const choice = m.choices?.[0];
        if (!choice) continue;
        if (choice.delta?.content) yield { type: "text", text: choice.delta.content };
        for (const c of choice.delta?.tool_calls ?? []) {
          const at = calls.get(c.index) ?? { id: c.id, name: c.function?.name, args: "" };
          if (c.function?.arguments) at.args += c.function.arguments;
          calls.set(c.index, at);
        }
        if (choice.finish_reason) {
          for (const at of calls.values()) yield { type: "tool", id: at.id, name: holoName(at.name), input: parse(at.args || "{}") };
          calls.clear();
          yield { type: "stop", reason: choice.finish_reason };
        }
      }
    }
  });
}
function geminiContents(messages) {
  const names = /* @__PURE__ */ new Map();
  const out = [];
  for (const m of messages) {
    const parts = [];
    for (const b of blocksOf(m.content)) {
      if (b.type === "text" && b.text) parts.push({ text: b.text });
      else if (b.type === "tool_use") {
        names.set(b.id, wireName(b.name));
        parts.push({ functionCall: { name: wireName(b.name), args: b.input ?? {} } });
      } else if (b.type === "tool_result") parts.push({ functionResponse: { name: names.get(b.tool_use_id) ?? String(b.tool_use_id), response: { content: resultText(b.content), error: Boolean(b.is_error) } } });
    }
    if (parts.length) out.push({ role: m.role === "assistant" ? "model" : "user", parts });
  }
  return out;
}
var enc3, dec3, refuse, wireName, holoName, parse, blocksOf, textOfBlocks, resultText, anthropic, geminiCall, gemini, requestBytes;
var init_agent_providers = __esm({
  "agent-providers.mjs"() {
    enc3 = new TextEncoder();
    dec3 = new TextDecoder();
    refuse = (code, message) => {
      throw Object.assign(new Error(message), { code });
    };
    wireName = (name) => String(name).replace(/\./g, "__");
    holoName = (name) => String(name).replace(/__/g, ".");
    parse = (text) => {
      try {
        return JSON.parse(text);
      } catch {
        return null;
      }
    };
    blocksOf = (content) => typeof content === "string" ? [{ type: "text", text: content }] : Array.isArray(content) ? content : [];
    textOfBlocks = (blocks) => blocks.filter((b) => b.type === "text").map((b) => b.text).join("");
    resultText = (content) => typeof content === "string" ? content : JSON.stringify(content);
    anthropic = Object.freeze({
      name: "anthropic",
      host: "api.anthropic.com",
      header: "x-api-key",
      prefix: "",
      request({ model, system = "", messages, tools = [], maxTokens = 16e3 }) {
        const wire = messages.map((m) => ({ role: m.role, content: typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content.map((b) => b.type === "tool_use" ? { ...b, name: wireName(b.name) } : b) }));
        const cache = { type: "ephemeral" };
        const last = wire.at(-1);
        if (last?.content.length) last.content[last.content.length - 1] = { ...last.content[last.content.length - 1], cache_control: cache };
        const toolList = tools.map((t, i) => ({ name: wireName(t.name), description: t.description, input_schema: t.schema, ...i === tools.length - 1 ? { cache_control: cache } : {} }));
        return {
          url: "https://api.anthropic.com/v1/messages",
          headers: { "content-type": "application/json", "anthropic-version": "2026-10-21", "anthropic-dangerous-direct-browser-access": "true" },
          body: { model, max_tokens: maxTokens, stream: true, ...tools.length ? { tools: toolList } : {}, ...system ? { system: [{ type: "text", text: system, cache_control: cache }] } : {}, messages: wire }
        };
      },
      async *events(body) {
        const blocks = /* @__PURE__ */ new Map();
        for await (const { data } of sse(body)) {
          const m = parse(data);
          if (!m) continue;
          if (m.type === "message_start" && m.message?.usage) yield { type: "usage", input: m.message.usage.input_tokens ?? 0, output: m.message.usage.output_tokens ?? 0 };
          else if (m.type === "content_block_start") blocks.set(m.index, { ...m.content_block, json: "" });
          else if (m.type === "content_block_delta") {
            if (m.delta?.type === "text_delta") yield { type: "text", text: m.delta.text };
            else if (m.delta?.type === "input_json_delta") blocks.get(m.index).json += m.delta.partial_json;
          } else if (m.type === "content_block_stop") {
            const b = blocks.get(m.index);
            if (b?.type === "tool_use") yield { type: "tool", id: b.id, name: holoName(b.name), input: parse(b.json || "{}") };
          } else if (m.type === "message_delta") {
            if (m.usage) yield { type: "usage", input: 0, output: m.usage.output_tokens ?? 0 };
            if (m.delta?.stop_reason) yield { type: "stop", reason: m.delta.stop_reason };
          } else if (m.type === "error") refuse("provider.error", m.error?.message ?? "the provider answered an error");
        }
      }
    });
    geminiCall = 0;
    gemini = Object.freeze({
      name: "gemini",
      host: "generativelanguage.googleapis.com",
      header: "x-goog-api-key",
      prefix: "",
      request({ model, system = "", messages, tools = [], maxTokens = 16e3 }) {
        return {
          url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
          headers: { "content-type": "application/json" },
          body: {
            ...system ? { systemInstruction: { parts: [{ text: system }] } } : {},
            generationConfig: { maxOutputTokens: maxTokens },
            contents: geminiContents(messages),
            ...tools.length ? { tools: [{ functionDeclarations: tools.map((t) => ({ name: wireName(t.name), description: t.description, parameters: t.schema })) }] } : {}
          }
        };
      },
      async *events(body) {
        for await (const { data } of sse(body)) {
          const m = parse(data);
          if (!m) continue;
          for (const part of m.candidates?.[0]?.content?.parts ?? []) {
            if (typeof part.text === "string") yield { type: "text", text: part.text };
            if (part.functionCall) yield { type: "tool", id: `g${++geminiCall}`, name: holoName(part.functionCall.name), input: part.functionCall.args ?? {} };
          }
          if (m.usageMetadata) yield { type: "usage", input: m.usageMetadata.promptTokenCount ?? 0, output: m.usageMetadata.candidatesTokenCount ?? 0 };
          if (m.candidates?.[0]?.finishReason) yield { type: "stop", reason: m.candidates[0].finishReason };
        }
      }
    });
    requestBytes = (request) => enc3.encode(JSON.stringify(request.body));
  }
});

// vendor/prism-code/src/blake3.mjs
var IV = new Uint32Array([
  1779033703,
  3144134277,
  1013904242,
  2773480762,
  1359893119,
  2600822924,
  528734635,
  1541459225
]);
var MSG_PERMUTATION = [2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8];
var SCHEDULE = (() => {
  const rows = [[...Array(16).keys()]];
  for (let round = 1; round < 7; round++) rows.push(MSG_PERMUTATION.map((from) => rows[round - 1][from]));
  return Uint8Array.from(rows.flat());
})();
var BLOCK_LEN = 64;
var BLOCKS_IN_CHUNK = 16;
var CHUNK_START = 1;
var CHUNK_END = 2;
var PARENT = 4;
var ROOT = 8;
var TWO_32 = 4294967296;
function compress(cv, cvAt, m, counterLow, counterHigh, blockLen, flags, out, outAt, wide) {
  let s0 = cv[cvAt + 0] | 0;
  let s1 = cv[cvAt + 1] | 0;
  let s2 = cv[cvAt + 2] | 0;
  let s3 = cv[cvAt + 3] | 0;
  let s4 = cv[cvAt + 4] | 0;
  let s5 = cv[cvAt + 5] | 0;
  let s6 = cv[cvAt + 6] | 0;
  let s7 = cv[cvAt + 7] | 0;
  let s8 = IV[0] | 0;
  let s9 = IV[1] | 0;
  let s10 = IV[2] | 0;
  let s11 = IV[3] | 0;
  let s12 = counterLow | 0;
  let s13 = counterHigh | 0;
  let s14 = blockLen | 0;
  let s15 = flags | 0;
  for (let at = 0; at < 112; at += 16) {
    s0 = s0 + s4 + m[SCHEDULE[at + 0]] | 0;
    s12 ^= s0;
    s12 = s12 >>> 16 | s12 << 16;
    s8 = s8 + s12 | 0;
    s4 ^= s8;
    s4 = s4 >>> 12 | s4 << 20;
    s0 = s0 + s4 + m[SCHEDULE[at + 1]] | 0;
    s12 ^= s0;
    s12 = s12 >>> 8 | s12 << 24;
    s8 = s8 + s12 | 0;
    s4 ^= s8;
    s4 = s4 >>> 7 | s4 << 25;
    s1 = s1 + s5 + m[SCHEDULE[at + 2]] | 0;
    s13 ^= s1;
    s13 = s13 >>> 16 | s13 << 16;
    s9 = s9 + s13 | 0;
    s5 ^= s9;
    s5 = s5 >>> 12 | s5 << 20;
    s1 = s1 + s5 + m[SCHEDULE[at + 3]] | 0;
    s13 ^= s1;
    s13 = s13 >>> 8 | s13 << 24;
    s9 = s9 + s13 | 0;
    s5 ^= s9;
    s5 = s5 >>> 7 | s5 << 25;
    s2 = s2 + s6 + m[SCHEDULE[at + 4]] | 0;
    s14 ^= s2;
    s14 = s14 >>> 16 | s14 << 16;
    s10 = s10 + s14 | 0;
    s6 ^= s10;
    s6 = s6 >>> 12 | s6 << 20;
    s2 = s2 + s6 + m[SCHEDULE[at + 5]] | 0;
    s14 ^= s2;
    s14 = s14 >>> 8 | s14 << 24;
    s10 = s10 + s14 | 0;
    s6 ^= s10;
    s6 = s6 >>> 7 | s6 << 25;
    s3 = s3 + s7 + m[SCHEDULE[at + 6]] | 0;
    s15 ^= s3;
    s15 = s15 >>> 16 | s15 << 16;
    s11 = s11 + s15 | 0;
    s7 ^= s11;
    s7 = s7 >>> 12 | s7 << 20;
    s3 = s3 + s7 + m[SCHEDULE[at + 7]] | 0;
    s15 ^= s3;
    s15 = s15 >>> 8 | s15 << 24;
    s11 = s11 + s15 | 0;
    s7 ^= s11;
    s7 = s7 >>> 7 | s7 << 25;
    s0 = s0 + s5 + m[SCHEDULE[at + 8]] | 0;
    s15 ^= s0;
    s15 = s15 >>> 16 | s15 << 16;
    s10 = s10 + s15 | 0;
    s5 ^= s10;
    s5 = s5 >>> 12 | s5 << 20;
    s0 = s0 + s5 + m[SCHEDULE[at + 9]] | 0;
    s15 ^= s0;
    s15 = s15 >>> 8 | s15 << 24;
    s10 = s10 + s15 | 0;
    s5 ^= s10;
    s5 = s5 >>> 7 | s5 << 25;
    s1 = s1 + s6 + m[SCHEDULE[at + 10]] | 0;
    s12 ^= s1;
    s12 = s12 >>> 16 | s12 << 16;
    s11 = s11 + s12 | 0;
    s6 ^= s11;
    s6 = s6 >>> 12 | s6 << 20;
    s1 = s1 + s6 + m[SCHEDULE[at + 11]] | 0;
    s12 ^= s1;
    s12 = s12 >>> 8 | s12 << 24;
    s11 = s11 + s12 | 0;
    s6 ^= s11;
    s6 = s6 >>> 7 | s6 << 25;
    s2 = s2 + s7 + m[SCHEDULE[at + 12]] | 0;
    s13 ^= s2;
    s13 = s13 >>> 16 | s13 << 16;
    s8 = s8 + s13 | 0;
    s7 ^= s8;
    s7 = s7 >>> 12 | s7 << 20;
    s2 = s2 + s7 + m[SCHEDULE[at + 13]] | 0;
    s13 ^= s2;
    s13 = s13 >>> 8 | s13 << 24;
    s8 = s8 + s13 | 0;
    s7 ^= s8;
    s7 = s7 >>> 7 | s7 << 25;
    s3 = s3 + s4 + m[SCHEDULE[at + 14]] | 0;
    s14 ^= s3;
    s14 = s14 >>> 16 | s14 << 16;
    s9 = s9 + s14 | 0;
    s4 ^= s9;
    s4 = s4 >>> 12 | s4 << 20;
    s3 = s3 + s4 + m[SCHEDULE[at + 15]] | 0;
    s14 ^= s3;
    s14 = s14 >>> 8 | s14 << 24;
    s9 = s9 + s14 | 0;
    s4 ^= s9;
    s4 = s4 >>> 7 | s4 << 25;
  }
  if (wide) {
    out[outAt + 8] = s8 ^ cv[cvAt + 0];
    out[outAt + 9] = s9 ^ cv[cvAt + 1];
    out[outAt + 10] = s10 ^ cv[cvAt + 2];
    out[outAt + 11] = s11 ^ cv[cvAt + 3];
    out[outAt + 12] = s12 ^ cv[cvAt + 4];
    out[outAt + 13] = s13 ^ cv[cvAt + 5];
    out[outAt + 14] = s14 ^ cv[cvAt + 6];
    out[outAt + 15] = s15 ^ cv[cvAt + 7];
  }
  out[outAt + 0] = s0 ^ s8;
  out[outAt + 1] = s1 ^ s9;
  out[outAt + 2] = s2 ^ s10;
  out[outAt + 3] = s3 ^ s11;
  out[outAt + 4] = s4 ^ s12;
  out[outAt + 5] = s5 ^ s13;
  out[outAt + 6] = s6 ^ s14;
  out[outAt + 7] = s7 ^ s15;
}
function loadBlock(m, bytes, at) {
  for (let i = 0, o = at; i < 16; i++, o += 4) m[i] = bytes[o] | bytes[o + 1] << 8 | bytes[o + 2] << 16 | bytes[o + 3] << 24;
}
var Blake3 = class {
  constructor() {
    this.cv = Uint32Array.from(IV);
    this.blocks = 0;
    this.chunks = 0;
    this.block = new Uint8Array(BLOCK_LEN);
    this.blockLen = 0;
    this.stack = new Uint32Array(8 * 54);
    this.depth = 0;
    this.m = new Uint32Array(16);
    this.pair = new Uint32Array(16);
    this.top = new Uint32Array(8);
  }
  /** Compress the block at `bytes[at..]`, which more input follows. */
  full(bytes, at) {
    const m = this.m;
    loadBlock(m, bytes, at);
    const low = this.chunks >>> 0;
    const high = this.chunks / TWO_32 >>> 0;
    const start = this.blocks === 0 ? CHUNK_START : 0;
    if (this.blocks < BLOCKS_IN_CHUNK - 1) {
      compress(this.cv, 0, m, low, high, BLOCK_LEN, start, this.cv, 0, false);
      this.blocks++;
      return;
    }
    const top = this.top;
    compress(this.cv, 0, m, low, high, BLOCK_LEN, start | CHUNK_END, top, 0, false);
    const pair = this.pair;
    for (let total = this.chunks + 1; total % 2 === 0; total /= 2) {
      this.depth--;
      pair.set(this.stack.subarray(this.depth * 8, this.depth * 8 + 8), 0);
      pair.set(top, 8);
      compress(IV, 0, pair, 0, 0, BLOCK_LEN, PARENT, top, 0, false);
    }
    this.stack.set(top, this.depth * 8);
    this.depth++;
    this.cv.set(IV);
    this.blocks = 0;
    this.chunks++;
  }
  update(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    const end = bytes.length;
    let at = 0;
    while (at < end) {
      if (this.blockLen === BLOCK_LEN) {
        this.full(this.block, 0);
        this.blockLen = 0;
      }
      if (this.blockLen === 0) for (; end - at > BLOCK_LEN; at += BLOCK_LEN) this.full(bytes, at);
      const take = Math.min(BLOCK_LEN - this.blockLen, end - at);
      this.block.set(bytes.subarray(at, at + take), this.blockLen);
      this.blockLen += take;
      at += take;
    }
    return this;
  }
  /** The digest of what was read so far. Reading may go on after it. */
  digest(length = 32) {
    const last = new Uint8Array(BLOCK_LEN);
    last.set(this.block.subarray(0, this.blockLen));
    const m = new Uint32Array(16);
    loadBlock(m, last, 0);
    let cv = Uint32Array.from(this.cv);
    let low = this.chunks >>> 0;
    let high = this.chunks / TWO_32 >>> 0;
    let blockLen = this.blockLen;
    let flags = (this.blocks === 0 ? CHUNK_START : 0) | CHUNK_END;
    for (let d = this.depth - 1; d >= 0; d--) {
      const right = new Uint32Array(8);
      compress(cv, 0, m, low, high, blockLen, flags, right, 0, false);
      m.set(this.stack.subarray(d * 8, d * 8 + 8), 0);
      m.set(right, 8);
      cv = IV;
      low = 0;
      high = 0;
      blockLen = BLOCK_LEN;
      flags = PARENT;
    }
    const out = new Uint8Array(length);
    const words = new Uint32Array(16);
    for (let written = 0, block = 0; written < length; block++) {
      compress(cv, 0, m, block >>> 0, block / TWO_32 >>> 0, blockLen, flags | ROOT, words, 0, true);
      for (let i = 0; i < 16 && written < length; i++) {
        const w = words[i];
        for (let b = 0; b < 4 && written < length; b++) out[written++] = w >>> 8 * b & 255;
      }
    }
    return out;
  }
};
function blake3(bytes, length = 32) {
  return new Blake3().update(bytes).digest(length);
}
var HEX = Array.from({ length: 256 }, (_, b) => b.toString(16).padStart(2, "0"));
function toHex(bytes) {
  let s = "";
  for (const b of bytes) s += HEX[b];
  return s;
}

// vendor/prism-code/src/sha256.mjs
var K = Uint32Array.of(
  1116352408,
  1899447441,
  3049323471,
  3921009573,
  961987163,
  1508970993,
  2453635748,
  2870763221,
  3624381080,
  310598401,
  607225278,
  1426881987,
  1925078388,
  2162078206,
  2614888103,
  3248222580,
  3835390401,
  4022224774,
  264347078,
  604807628,
  770255983,
  1249150122,
  1555081692,
  1996064986,
  2554220882,
  2821834349,
  2952996808,
  3210313671,
  3336571891,
  3584528711,
  113926993,
  338241895,
  666307205,
  773529912,
  1294757372,
  1396182291,
  1695183700,
  1986661051,
  2177026350,
  2456956037,
  2730485921,
  2820302411,
  3259730800,
  3345764771,
  3516065817,
  3600352804,
  4094571909,
  275423344,
  430227734,
  506948616,
  659060556,
  883997877,
  958139571,
  1322822218,
  1537002063,
  1747873779,
  1955562222,
  2024104815,
  2227730452,
  2361852424,
  2428436474,
  2756734187,
  3204031479,
  3329325298
);

// hash/wasm.mjs
var LABEL = "blake3:734f2d363866e0e40b9a230f00b0e1f92222c076ed8aa2efbefb24b1558e1605";
var SIZE = 39892;
var PROBE_LENGTH = 66567;
var PROBE_BLAKE3 = "8af09ae7e354d0a5a963a9f1c20adf72b9429af3c8d9a07c373f40fc33db3b00";
var PROBE_SHA256 = "f97543ca696c49966d2d7542710c754e456875de0661f39bbaa154d5ad5d6110";
var BASE64 = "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AAOwicCAAP0LAxAgB0EA/QADoInAgAD9CwMAIAcgAUHAACAQIBEQhoCAgAAgByABQcAAakHAACAQIAMQhoCAgAAgByABQYABakHAACAQIAMQhoCAgAAgByABQcABakHAACAQIAMQhoCAgAAgByABQYACakHAACAQIAMQhoCAgAAgByABQcACakHAACAQIAMQhoCAgAAgByABQYADakHAACAQIAMQhoCAgAAgByABQcADakHAACAQIAMQhoCAgAAgByABQYAEakHAACAQIAMQhoCAgAAgByABQcAEakHAACAQIAMQhoCAgAAgByABQYAFakHAACAQIAMQhoCAgAAgByABQcAFakHAACAQIAMQhoCAgAAgByABQYAGakHAACAQIAMQhoCAgAAgByABQcAGakHAACAQIAMQhoCAgAAgByABQYAHakHAACAQIAMQhoCAgAAgByABQcAHakHAACAQIA8QhoCAgAAgCCAH/QADEP0LABAgCCAH/QADAP0LAAAgCUEEaiEJIAhBIGohCCAQQgF8IRAgCkF/aiIKDQAMAgsLIAZBBXYiASAMIAEgDEkbIgpFDQAgA0ECciEPIANBAXIhESAFIQggAiEQA0AgCSgCACEBIAdBAP0AA7CJwIAA/QsEECAHQQD9AAOgicCAAP0LBAAgByABQcAAIBAgERCHgICAACAHIAFBwABqQcAAIBAgAxCHgICAACAHIAFBgAFqQcAAIBAgAxCHgICAACAHIAFBwAFqQcAAIBAgAxCHgICAACAHIAFBgAJqQcAAIBAgAxCHgICAACAHIAFBwAJqQcAAIBAgAxCHgICAACAHIAFBgANqQcAAIBAgAxCHgICAACAHIAFBwANqQcAAIBAgAxCHgICAACAHIAFBgARqQcAAIBAgAxCHgICAACAHIAFBwARqQcAAIBAgAxCHgICAACAHIAFBgAVqQcAAIBAgAxCHgICAACAHIAFBwAVqQcAAIBAgAxCHgICAACAHIAFBgAZqQcAAIBAgAxCHgICAACAHIAFBwAZqQcAAIBAgAxCHgICAACAHIAFBgAdqQcAAIBAgAxCHgICAACAHIAFBwAdqQcAAIBAgDxCHgICAACAIIAf9AAQA/QsAACAIQRBqIAf9AAQQ/QsAACAJQQRqIQkgCEEgaiEIIBBCAXwhECAKQX9qIgoNAAsLIA1FDQAgB/0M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AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";

// hash.mjs
var wasm = null;
var chosen = { blake3: "js", sha256: "js" };
var FIRST = typeof globalThis.InternalError === "function" ? "js" : "wasm";
var pinned = false;
var bytesOf = (base64) => {
  const text = atob(base64);
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out;
};
function digestIn(prefix, bytes) {
  wasm[`${prefix}_reset`]();
  return feed(prefix, bytes);
}
function feed(prefix, bytes) {
  const e = wasm;
  for (let at = 0; at < bytes.length; at += e.size) {
    const part = bytes.subarray(at, Math.min(at + e.size, bytes.length));
    new Uint8Array(e.memory.buffer, e.at, part.length).set(part);
    e[`${prefix}_update`](part.length);
  }
  if (bytes.length === 0) e[`${prefix}_update`](0);
  return new Uint8Array(e.memory.buffer, e[`${prefix}_finish`](), 32).slice();
}
var ready = (async () => {
  try {
    if (typeof WebAssembly !== "object" || typeof atob !== "function") return "js";
    const code = bytesOf(BASE64);
    if (code.length !== SIZE || `blake3:${toHex(blake3(code))}` !== LABEL) return "js";
    const { instance } = await WebAssembly.instantiate(code, {});
    const e = instance.exports;
    const candidate = { memory: e.memory, at: e.window(), size: e.window_size(), b3_reset: e.b3_reset, b3_update: e.b3_update, b3_finish: e.b3_finish, sha256_reset: e.sha256_reset, sha256_update: e.sha256_update, sha256_finish: e.sha256_finish };
    const probe = new Uint8Array(PROBE_LENGTH);
    for (let i = 0; i < probe.length; i++) probe[i] = i * 151 + 7 & 255;
    wasm = candidate;
    if (toHex(digestIn("b3", probe)) !== PROBE_BLAKE3 || toHex(digestIn("sha256", probe)) !== PROBE_SHA256) {
      wasm = null;
      return "js";
    }
    chosen.blake3 = chosen.sha256 = FIRST;
    const later = typeof setTimeout === "function" && typeof performance === "object" ? setTimeout(() => timed(probe), 1e3) : null;
    later?.unref?.();
    return "wasm";
  } catch {
    wasm = null;
    return "js";
  }
})();
function timed(probe) {
  if (wasm === null) return;
  const rate = (digest) => {
    const start = performance.now();
    let bytes = 0;
    do {
      digest(probe);
      bytes += probe.length;
    } while (performance.now() - start < 2);
    return bytes / (performance.now() - start);
  };
  const byModule = (bytes) => digestIn("b3", bytes);
  blake3(probe);
  const best = { wasm: 0, js: 0 };
  for (let round = 0; round < 2; round++) {
    best.wasm = Math.max(best.wasm, rate(byModule));
    best.js = Math.max(best.js, rate(blake3));
    if (best.wasm >= 2 * best.js || best.js >= 2 * best.wasm) break;
  }
  if (!pinned) chosen.blake3 = chosen.sha256 = best.wasm >= best.js ? "wasm" : "js";
}

// trusted-types.mjs
var HELD = Symbol.for("holospace.trusted-types");

// store.mjs
var enc = new TextEncoder();
var dec = new TextDecoder();

// agent-kernel.mjs
var FIELDS = Object.freeze({
  egress: ["host", "scheme", "cors", "relay", "pack"],
  secret: ["principal", "action", "host", "consent"],
  model: ["grant", "pack", "privacy", "provider", "weights", "budget"],
  context: ["place", "ignored", "kind", "grant", "origin", "fetch", "size"],
  tool: ["granted", "live", "signed", "bound", "scoped", "effect", "allowed", "offline", "tainted", "consent"],
  bridge: ["key", "signature", "nonce", "time", "session", "channel", "frame"],
  apply: ["principal", "action", "target", "base", "accept", "grant"],
  memo: ["inputs", "step", "source", "signed", "rederived"],
  toolchain: ["files", "integrity", "version", "approval", "chooser", "pins"],
  hunk: ["principal", "action", "state", "base"],
  ghost: ["version", "cursor", "cancelled", "pack", "model"],
  instruct: ["source", "kind", "matched", "mention"],
  exec: ["mode", "listed", "network", "inside", "tainted", "consent"],
  taint: ["state", "event", "principal"],
  index: ["place", "ignored", "kind", "grant", "target", "privacy"],
  claim: ["verdict", "tree", "toolchain", "scope"],
  remember: ["principal", "consent", "tainted"],
  weights: ["table", "pieces", "engine", "licence", "approval"],
  review: ["action", "target", "effect"],
  policy: ["signer", "signature", "change"]
});
var GO = Object.freeze({ egress: ["direct", "relay"], secret: ["allow"], model: ["call"], context: ["admit", "untrusted"], tool: ["ok"], bridge: ["admit"], apply: ["apply"], memo: ["reuse"], toolchain: ["run"], hunk: ["accepted", "rejected", "pending"], ghost: ["show"], instruct: ["include"], exec: ["run"], taint: ["clean", "tainted"], index: ["index"], claim: ["verified"], remember: ["save"], weights: ["run"], review: ["admit"], policy: ["apply"] });

// agent-context.mjs
var IGNORE_FILES = Object.freeze([".cursorignore", ".holoignore", ".gitignore"]);
var DEFAULT_IGNORES = Object.freeze([".env", ".env.*", ".git/", "package-lock.json", "pnpm-lock.yaml", "yarn.lock"]);
var SECRET_PATTERNS = Object.freeze([".env", ".env.*", "*.pem", "*.key", "*.p12", "*.pfx", "id_rsa", "id_rsa*", "id_ed25519*", ".npmrc", ".netrc", "credentials.json", "*.keystore"]);
var enc2 = new TextEncoder();
var dec2 = new TextDecoder();
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value);
}
function compile(raw) {
  let pattern = raw.trim();
  if (pattern === "" || pattern.startsWith("#")) return null;
  const negate = pattern.startsWith("!");
  if (negate) pattern = pattern.slice(1);
  const dirOnly = pattern.endsWith("/");
  if (dirOnly) pattern = pattern.slice(0, -1);
  const anchored = pattern.startsWith("/") || pattern.slice(0, -1).includes("/");
  if (pattern.startsWith("/")) pattern = pattern.slice(1);
  let re = "";
  for (let i = 0; i < pattern.length; i += 1) {
    const c = pattern[i];
    if (c === "*" && pattern[i + 1] === "*") {
      re += pattern[i + 2] === "/" ? "(?:.*/)?" : ".*";
      i += pattern[i + 2] === "/" ? 2 : 1;
    } else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  const test = new RegExp(anchored ? `^${re}$` : `(?:^|/)${re}$`);
  return { negate, dirOnly, test };
}
function ignoreMatcher(...texts) {
  const rules = texts.flatMap((t) => String(t ?? "").split(/\r?\n/)).map(compile).filter(Boolean);
  const one = (path, dir) => {
    let ignored = false;
    for (const r of rules) if ((!r.dirOnly || dir) && r.test.test(path)) ignored = !r.negate;
    return ignored;
  };
  return (path, dir = false) => {
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i += 1) if (one(parts.slice(0, i).join("/"), true)) return true;
    return one(path, dir);
  };
}
var secretMatcher = ignoreMatcher(SECRET_PATTERNS.join("\n"));

// agent-grants.mjs
init_agent_providers();

// prism-ipfs.mjs
var refuse2 = (code, message) => {
  throw Object.assign(new Error(message), { code });
};
function ipfsApi(text = "http://127.0.0.1:5001") {
  let u;
  try {
    u = new URL(text);
  } catch {
    refuse2("publish.api", `${text} is not an origin`);
  }
  const loopback = u.hostname === "127.0.0.1" || u.hostname === "localhost" || u.hostname === "[::1]";
  if (!(u.protocol === "https:" || u.protocol === "http:" && loopback) || u.pathname !== "/" && u.pathname !== "") refuse2("publish.api", `${text} is not an origin: http://127.0.0.1:<port>, or https://<host>`);
  return u.origin;
}

// agent-grants.mjs
var SETTINGS_SCHEMA = "holospace/agent-settings/1";
var enc4 = new TextEncoder();
var dec4 = new TextDecoder();
var refuse3 = (code, message) => {
  throw Object.assign(new Error(message), { code });
};
var PROVIDERS = Object.freeze({ anthropic: () => anthropic, openai: () => openaiCompatible(), gemini: () => gemini });
var CLASSES = ["read", "write", "network"];
function checkSettings(s) {
  if (s?.schema !== SETTINGS_SCHEMA) refuse3("agent.settings", "not agent settings");
  if (!Array.isArray(s.models) || !s.models.every((m) => typeof m.model === "string" && m.model && PROVIDERS[m.provider] && /^[a-z0-9][a-z0-9-]{0,62}$/.test(m.secret ?? "") && ["standard", "noretention"].includes(m.providerClass))) refuse3("agent.settings", "a model grant names a model, a provider, a secret and a provider class");
  if (!["open", "private", "local"].includes(s.privacy)) refuse3("agent.settings", "privacy is open, private or local");
  if (!CLASSES.includes(s.allowed)) refuse3("agent.settings", "the agent's class is read, write or network");
  if (!Number.isSafeInteger(s.budget?.perDay) || s.budget.perDay < 0) refuse3("agent.settings", "a daily budget in tokens");
  if (s.runMode !== void 0 && !["ask", "allowlist", "auto", "everything"].includes(s.runMode)) refuse3("agent.settings", "the run mode is ask, allowlist, auto or everything");
  if (!Array.isArray(s.allowlist ?? []) || !(s.allowlist ?? []).every((c) => /^[A-Za-z0-9._-]{1,64}$/.test(c))) refuse3("agent.settings", "the allowlist holds command names");
  if (!Array.isArray(s.secrets ?? []) || !(s.secrets ?? []).every((n) => /^[a-z0-9][a-z0-9-]{0,62}$/.test(n))) refuse3("agent.settings", "the vault's names are short lower-case names");
  if (!Array.isArray(s.mcp ?? []) || !(s.mcp ?? []).every((m) => typeof m.name === "string" && typeof m.url === "string" && typeof m.grant === "string" && Object.values(m.classes ?? {}).every((c) => CLASSES.includes(c)))) refuse3("agent.settings", "an MCP server names its URL, its grant and its tools' classes");
  const host = (h) => typeof h === "string" && /^[a-z0-9.-]+(:\d{1,5})?$/i.test(h);
  const https = (u) => {
    try {
      return new URL(u).protocol === "https:";
    } catch {
      return false;
    }
  };
  if (s.web?.search !== void 0 && !(["tavily", "exa"].includes(s.web.search.provider) && /^[a-z0-9][a-z0-9-]{0,62}$/.test(s.web.search.secret ?? ""))) refuse3("agent.settings", "web search names a provider (tavily or exa) and the name of its key");
  if (s.web !== void 0 && (typeof s.web !== "object" || !(s.web.hosts ?? []).every(host) || !(s.web.docs ?? []).every((d) => typeof d.name === "string" && /^[A-Za-z0-9 ._-]{1,64}$/.test(d.name) && https(d.url)))) refuse3("agent.settings", "web names granted hosts and docs pages by name and HTTPS address");
  if (s.publish !== void 0) {
    try {
      if (typeof s.publish !== "object" || Object.keys(s.publish).some((k) => k !== "ipfs") || s.publish.ipfs !== void 0 && ipfsApi(s.publish.ipfs) !== s.publish.ipfs) throw 0;
    } catch {
      refuse3("agent.settings", "publish names an IPFS node's API: http://127.0.0.1:<port>, or https://<host>");
    }
  }
  return s;
}
var repositoryOf = (space) => {
  if (!/^blake3:[0-9a-f]{64}$/.test(space ?? "")) refuse3("agent.space", "a holospace is named by its \u03BA");
  return "holospace/agent";
};
var tagOf = (space) => space.slice("blake3:".length);
async function writeSettings(store, space, settings) {
  const { label } = await store.putBlob(enc4.encode(canonical(checkSettings(settings))));
  await store.setTag(repositoryOf(space), tagOf(space), label);
  return label;
}
async function readSettings(store, space) {
  const label = await store.getTag(repositoryOf(space), tagOf(space));
  if (!label) return null;
  try {
    return checkSettings(JSON.parse(dec4.decode(await store.getBlob(label))));
  } catch {
    return null;
  }
}

// agent-search.mjs
var SEARCH = Object.freeze({
  tavily: { host: "api.tavily.com", route: "/search", header: "Authorization", prefix: "Bearer ", url: "https://api.tavily.com/search", body: (q, n) => ({ query: q, max_results: n, search_depth: "basic" }), results: (j) => (j.results ?? []).map((r) => ({ title: r.title, url: r.url, text: r.content ?? "" })) },
  exa: { host: "api.exa.ai", route: "/search", header: "x-api-key", prefix: "", url: "https://api.exa.ai/search", body: (q, n) => ({ query: q, numResults: n, contents: { text: { maxCharacters: 1500 } } }), results: (j) => (j.results ?? []).map((r) => ({ title: r.title, url: r.url, text: r.text ?? r.summary ?? "" })) }
});

// agent-mcp-client.mjs
var refuse4 = (code, message, extra = {}) => {
  throw Object.assign(new Error(message), { code, ...extra });
};
var VERSION = "2025-11-25";
async function answerOf(response, id) {
  const type = response.headers.get("content-type") ?? "";
  if (type.includes("application/json")) return response.json();
  if (type.includes("text/event-stream")) {
    const { sse: sse2 } = await Promise.resolve().then(() => (init_agent_providers(), agent_providers_exports));
    for await (const { data } of sse2(response.body)) {
      let m;
      try {
        m = JSON.parse(data);
      } catch {
        continue;
      }
      if (m.id === id) return m;
    }
  }
  refuse4("mcp.answer", `the server answered ${response.status} ${type || "with no type"}`);
}
function remoteMcp({ vault, server }) {
  if (!/^[a-z0-9][a-z0-9-]{0,30}$/.test(server?.name ?? "")) refuse4("mcp.server", `${JSON.stringify(server?.name)} is not a server's name`);
  let session = null, version = null, next2 = 0, listed = [];
  async function rpc(method, params, notification = false) {
    const id = notification ? void 0 : ++next2;
    const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" };
    if (session) headers["mcp-session-id"] = session;
    if (version) headers["mcp-protocol-version"] = version;
    const body = JSON.stringify({ jsonrpc: "2.0", ...notification ? {} : { id }, method, ...params ? { params } : {} });
    const { response } = await vault.send(server.grant, server.url, { method: "POST", headers, body: new TextEncoder().encode(body) }, { principal: "worker", pack: "none" });
    if (notification) return null;
    if (!response.ok) refuse4("mcp.status", `${server.name} answered ${response.status}`, { status: response.status });
    if (method === "initialize") session = response.headers.get("mcp-session-id");
    const answer = await answerOf(response, id);
    if (answer?.error) refuse4("mcp.error", `${server.name}: ${answer.error.message}`, { error: answer.error });
    return answer?.result;
  }
  async function connect() {
    const init = await rpc("initialize", { protocolVersion: VERSION, capabilities: {}, clientInfo: { name: "holospace", version: "0.1.0" } });
    version = init?.protocolVersion ?? VERSION;
    await rpc("notifications/initialized", null, true);
    const { tools: tools2 = [] } = await rpc("tools/list", {}) ?? {};
    listed = tools2.filter((t) => typeof t?.name === "string" && /^[A-Za-z0-9_.-]{1,64}$/.test(t.name));
    return listed.length;
  }
  const tools = () => listed.map((t) => ({ name: `mcp.${server.name}.${t.name}`, description: String(t.description ?? "").slice(0, 2e3), schema: t.inputSchema ?? { type: "object" }, effect: server.classes?.[t.name] ?? "other" }));
  async function call(name, args) {
    const tool = name.slice(`mcp.${server.name}.`.length);
    const result = await rpc("tools/call", { name: tool, arguments: args ?? {} });
    return { isError: Boolean(result?.isError), content: (result?.content ?? []).map((c) => c.type === "text" ? { type: "text", text: String(c.text).slice(0, 65536) } : { type: c.type }) };
  }
  return Object.freeze({ name: server.name, connect, tools, call });
}

// agent-secrets.mjs
var next = 0;
function secrets(worker) {
  const pending = /* @__PURE__ */ new Map();
  worker.addEventListener("message", ({ data }) => {
    const p = pending.get(data?.id);
    if (!p) return;
    if (data.error) {
      pending.delete(data.id);
      (p.controller ? p.controller.error.bind(p.controller) : p.reject)(Object.assign(new Error(data.error.message), data.error));
      if (p.controller) p.reject(Object.assign(new Error(data.error.message), data.error));
      return;
    }
    if ("value" in data) {
      pending.delete(data.id);
      p.resolve(data.value);
      return;
    }
    if ("status" in data) {
      p.resolve({ response: new Response(p.stream, { status: data.status, headers: data.headers }), path: data.path });
      return;
    }
    if (data.chunk) p.controller.enqueue(new Uint8Array(data.chunk));
    if (data.done) {
      pending.delete(data.id);
      p.controller.close();
    }
  });
  const call = (message) => new Promise((resolve, reject) => {
    const id = ++next;
    pending.set(id, { resolve, reject });
    worker.postMessage({ ...message, id });
  });
  return Object.freeze({
    grant: (secret) => call({ op: "grant", secret }),
    grantHost: (host) => call({ op: "grantHost", host }),
    revoke: (name) => call({ op: "revoke", name }),
    list: (names) => call({ op: "list", names }),
    reveal: (name, { principal, consent }) => call({ op: "reveal", name, principal, consent }),
    /** Same shape as the vault's send: { response, path }. The key never comes back. */
    send(name, url, init = {}, { principal = "worker", pack = "none" } = {}) {
      return new Promise((resolve, reject) => {
        const id = ++next;
        const entry = { resolve, reject };
        entry.stream = new ReadableStream({ start(controller) {
          entry.controller = controller;
        } });
        pending.set(id, entry);
        worker.postMessage({ op: "send", id, name, url, init, principal, pack }, init.body instanceof Uint8Array ? [] : []);
      });
    }
  });
}

// agent-panel.mjs
var PROVIDERS2 = Object.freeze({
  anthropic: { label: "Anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", prefix: "" },
  openai: { label: "OpenAI", host: "api.openai.com", route: "/v1/", header: "authorization", prefix: "Bearer " },
  gemini: { label: "Google Gemini", host: "generativelanguage.googleapis.com", route: "/v1beta/", header: "x-goog-api-key", prefix: "" }
});
var CLASSES2 = [["read", "read only"], ["write", "write the workspace"], ["network", "reach the network"]];
var EMPTY = Object.freeze({ schema: SETTINGS_SCHEMA, models: [], privacy: "private", allowed: "write", budget: { perDay: 2e5 }, mcp: [], secrets: [] });
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "on") for (const [type, fn] of Object.entries(v)) node.addEventListener(type, fn);
    else if (k === "text") node.textContent = v;
    else if (k in node && k !== "list") node[k] = v;
    else node.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null) node.append(c);
  return node;
}
var select = (id, options, value) => el("select", { id }, options.map(([v, t]) => el("option", { value: v, text: t, selected: v === value })));
var field = (id, label, input) => el("label", { for: id, class: "agent-field" }, el("span", { text: label }), input);
var nameOf = (text) => String(text ?? "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 62) || "key";
async function agentPanel({ root, secrets: secrets2, store, space, connect = (server) => remoteMcp({ vault: secrets2, server }) }) {
  let settings = await readSettings(store, space) ?? structuredClone(EMPTY);
  const status = el("p", { id: "agent-status", role: "status" });
  const tell = (text) => {
    status.textContent = text;
  };
  const save = async (next2, said) => {
    try {
      await writeSettings(store, space, next2);
      settings = next2;
      tell(said);
      paint();
    } catch (error) {
      tell(`Not saved: ${error?.message ?? error}`);
    }
  };
  const keyProvider = select("agent-key-provider", Object.entries(PROVIDERS2).map(([k, p]) => [k, p.label]), "anthropic");
  const keyName = el("input", { id: "agent-key-name", type: "text", placeholder: "anthropic", autocomplete: "off", spellcheck: false });
  const keyValue = el("input", { id: "agent-key-value", type: "password", autocomplete: "off", spellcheck: false });
  const keyForm = el("form", { id: "agent-key-form", on: { submit: async (event) => {
    event.preventDefault();
    const p = PROVIDERS2[keyProvider.value];
    const name = nameOf(keyName.value || keyProvider.value);
    const value = keyValue.value;
    keyValue.value = "";
    if (!value) return tell("Not kept: no key was typed.");
    try {
      await secrets2.grant({ name, host: p.host, route: p.route, header: p.header, prefix: p.prefix, value });
      await save({ ...settings, secrets: [.../* @__PURE__ */ new Set([...settings.secrets ?? [], name])] }, `Kept sealed as ${name}, for ${p.host} only. It is never shown again.`);
    } catch (error) {
      tell(`Not kept: ${error?.message ?? error}`);
    }
  } } }, field("agent-key-provider", "Provider", keyProvider), field("agent-key-name", "Name", keyName), field("agent-key-value", "Key", keyValue), el("button", { type: "submit", text: "Keep sealed" }));
  const keyList = el("ul", { id: "agent-keys" });
  const modelId = el("input", { id: "agent-model-id", type: "text", placeholder: "claude-opus-5-5", autocomplete: "off", spellcheck: false });
  const modelProvider = select("agent-model-provider", Object.entries(PROVIDERS2).map(([k, p]) => [k, p.label]), "anthropic");
  const modelKey = el("select", { id: "agent-model-key" });
  const modelClass = select("agent-model-class", [["standard", "may keep requests"], ["noretention", "keeps nothing (zero retention agreed)"]], "standard");
  const modelForm = el("form", { id: "agent-model-form", on: { submit: async (event) => {
    event.preventDefault();
    const model = modelId.value.trim();
    if (!model || !modelKey.value) return tell("Not granted: a model needs its name and a key.");
    const others = settings.models.filter((m) => m.model !== model);
    await save({ ...settings, models: [...others, { model, provider: modelProvider.value, secret: modelKey.value, providerClass: modelClass.value }] }, `${model} may be called in this holospace.`);
    modelId.value = "";
  } } }, field("agent-model-id", "Model", modelId), field("agent-model-provider", "Provider", modelProvider), field("agent-model-key", "Key", modelKey), field("agent-model-class", "Provider keeps", modelClass), el("button", { type: "submit", text: "Grant" }));
  const modelList = el("ul", { id: "agent-models" });
  const privacy = select("agent-privacy", [["open", "open: any granted model"], ["private", "private: only models that keep nothing"], ["local", "local: never leaves this device"]], settings.privacy);
  const allowed = select("agent-allowed", CLASSES2, settings.allowed);
  const budget = el("input", { id: "agent-budget", type: "number", min: "0", step: "1000", value: String(settings.budget.perDay) });
  const limits = el("form", { id: "agent-limits", on: { submit: async (event) => {
    event.preventDefault();
    const perDay = Number(budget.value);
    await save({ ...settings, privacy: privacy.value, allowed: allowed.value, budget: { perDay: Number.isSafeInteger(perDay) && perDay >= 0 ? perDay : settings.budget.perDay } }, "Saved.");
  } } }, field("agent-privacy", "Your code", privacy), field("agent-allowed", "The agent may", allowed), field("agent-budget", "Tokens a day", budget), el("button", { type: "submit", text: "Save" }));
  const mcpName = el("input", { id: "agent-mcp-name", type: "text", placeholder: "docs", autocomplete: "off", spellcheck: false });
  const mcpUrl = el("input", { id: "agent-mcp-url", type: "url", placeholder: "https://mcp.example.com/mcp", autocomplete: "off", spellcheck: false });
  const mcpForm = el("form", { id: "agent-mcp-form", on: { submit: async (event) => {
    event.preventDefault();
    let url;
    try {
      url = new URL(mcpUrl.value);
    } catch {
      return tell("Not added: that is not an address.");
    }
    if (url.protocol !== "https:") return tell("Not added: a remote server is reached only over HTTPS.");
    const name = nameOf(mcpName.value || url.hostname.split(".")[0]);
    const grant = `mcp-${name}`.slice(0, 63);
    try {
      await secrets2.grantHost({ name: grant, host: url.host, route: url.pathname });
      const server = { name, url: url.href, grant, classes: {} };
      const remote = connect(server);
      const count = await remote.connect();
      const tools = remote.tools().map((t) => t.name.slice(`mcp.${name}.`.length));
      await save({ ...settings, mcp: [...settings.mcp.filter((m) => m.name !== name), { ...server, tools }], secrets: [.../* @__PURE__ */ new Set([...settings.secrets ?? [], grant])] }, `${name}: ${count} tools found. Give each a class to let the agent use it.`);
    } catch (error) {
      tell(`Not added: ${error?.message ?? error}`);
    }
  } } }, field("agent-mcp-name", "Name", mcpName), field("agent-mcp-url", "Server", mcpUrl), el("button", { type: "submit", text: "Add" }));
  const mcpList = el("div", { id: "agent-mcp" });
  const webName = el("input", { id: "agent-web-name", type: "text", placeholder: "React docs (optional)", autocomplete: "off", spellcheck: false });
  const webUrl = el("input", { id: "agent-web-url", type: "url", placeholder: "https://react.dev/reference/react", autocomplete: "off", spellcheck: false });
  const webForm = el("form", { id: "agent-web-form", on: { submit: async (event) => {
    event.preventDefault();
    let url;
    try {
      url = new URL(webUrl.value);
    } catch {
      return tell("Not added: that is not an address.");
    }
    if (url.protocol !== "https:") return tell("Not added: a page is read only over HTTPS.");
    const web = settings.web ?? { hosts: [], docs: [] };
    const name = webName.value.trim().replace(/[^A-Za-z0-9 ._-]/g, "").slice(0, 64);
    const next2 = { hosts: [.../* @__PURE__ */ new Set([...web.hosts ?? [], url.host])], docs: name ? [...(web.docs ?? []).filter((d) => d.name !== name), { name, url: url.href }] : web.docs ?? [] };
    await save({ ...settings, web: next2 }, name ? `@Docs ${name}: ${url.host} may be read.` : `${url.host} may be read for @Web.`);
  } } }, field("agent-web-name", "Name", webName), field("agent-web-url", "Page or site", webUrl), el("button", { type: "submit", text: "Grant" }));
  const webList = el("ul", { id: "agent-web" });
  const searchProvider = select("agent-search-provider", [["tavily", "Tavily"], ["exa", "Exa"]], "tavily");
  const searchKey = el("input", { id: "agent-search-key", type: "password", autocomplete: "off", spellcheck: false });
  const searchForm = el("form", { id: "agent-search-form", on: { submit: async (event) => {
    event.preventDefault();
    const provider = searchProvider.value, p = SEARCH[provider], value = searchKey.value;
    searchKey.value = "";
    if (!p || !value) return tell("Not kept: no key was typed.");
    const name = `search-${provider}`;
    try {
      await secrets2.grant({ name, host: p.host, route: p.route, header: p.header, prefix: p.prefix, value });
      const web = settings.web ?? { hosts: [], docs: [] };
      await save({ ...settings, web: { ...web, search: { provider, secret: name } }, secrets: [.../* @__PURE__ */ new Set([...settings.secrets ?? [], name])] }, `Web search by ${provider}: the key is sealed, for ${p.host} only. What comes back is read as untrusted.`);
    } catch (error) {
      tell(`Not kept: ${error?.message ?? error}`);
    }
  } } }, field("agent-search-provider", "Provider", searchProvider), field("agent-search-key", "Key", searchKey), el("button", { type: "submit", text: "Keep sealed" }));
  const ipfsUrl = el("input", { id: "agent-ipfs-api", type: "url", placeholder: "http://127.0.0.1:5001", autocomplete: "off", spellcheck: false });
  const ipfsNow = el("p", { id: "agent-ipfs-now" });
  const ipfsForm = el(
    "form",
    { id: "agent-ipfs-form", on: { submit: async (event) => {
      event.preventDefault();
      let api;
      try {
        api = ipfsApi(ipfsUrl.value.trim());
      } catch (error) {
        return tell(`Not kept: ${error.message}.`);
      }
      await save({ ...settings, publish: { ipfs: api } }, `share publishes to the IPFS node at ${api}. Allow ${location.origin} in its API headers (kubo: API.HTTPHeaders.Access-Control-Allow-Origin).`);
    } } },
    field("agent-ipfs-api", "IPFS node API", ipfsUrl),
    el("button", { type: "submit", text: "Use" }),
    el("button", { type: "button", id: "agent-ipfs-clear", text: "Stop publishing", on: { click: () => {
      const { publish, ...rest } = settings;
      return save(rest, "share hands the holo over as a file again; nothing is published.");
    } } })
  );
  function paint() {
    const web = settings.web ?? { hosts: [], docs: [] };
    webList.replaceChildren(
      ...(web.docs ?? []).map((d) => el("li", {}, el("span", { text: `@Docs ${d.name}: ${d.url}` }), el("button", { type: "button", text: "Remove", on: { click: () => save({ ...settings, web: { ...web, docs: web.docs.filter((x) => x.name !== d.name) } }, `@Docs ${d.name} removed.`) } }))),
      ...(web.hosts ?? []).map((h) => el("li", {}, el("span", { text: `${h} may be read` }), el("button", { type: "button", text: "Revoke", on: { click: () => save({ ...settings, web: { hosts: web.hosts.filter((x) => x !== h), docs: (web.docs ?? []).filter((d) => new URL(d.url).host !== h) } }, `${h} may no longer be read.`) } })))
    );
    keyList.replaceChildren();
    const names = settings.secrets ?? [];
    secrets2.list(names).then((held) => {
      keyList.replaceChildren(...held.filter((k) => k.header).map((k) => el("li", {}, el("span", { text: `${k.name}: ${k.host} (${k.header})` }), el("button", { type: "button", text: "Remove", "data-key": k.name, on: { click: async () => {
        await secrets2.revoke(k.name);
        await save({ ...settings, secrets: names.filter((n) => n !== k.name), models: settings.models.filter((m) => m.secret !== k.name) }, `${k.name} removed, and every model that used it.`);
      } } }))));
      modelKey.replaceChildren(...held.filter((k) => k.header).map((k) => el("option", { value: k.name, text: k.name })));
    }).catch((error) => tell(`The keys could not be listed: ${error?.message ?? error}`));
    modelList.replaceChildren(...settings.models.map((m) => el("li", {}, el("span", { text: `${m.model} (${PROVIDERS2[m.provider]?.label}, key ${m.secret}, ${m.providerClass === "noretention" ? "keeps nothing" : "may keep requests"})` }), el("button", { type: "button", text: "Remove", "data-model": m.model, on: { click: () => save({ ...settings, models: settings.models.filter((x) => x.model !== m.model) }, `${m.model} may no longer be called.`) } }))));
    ipfsUrl.value = settings.publish?.ipfs ?? "";
    ipfsNow.textContent = settings.publish?.ipfs ? `share publishes to the IPFS node at ${settings.publish.ipfs}.` : "share hands the holo over as a file: no IPFS node is named.";
    privacy.value = settings.privacy;
    allowed.value = settings.allowed;
    budget.value = String(settings.budget.perDay);
    mcpList.replaceChildren(...settings.mcp.map((m) => el(
      "fieldset",
      { "data-server": m.name },
      el("legend", { text: `${m.name}: ${m.url}` }),
      (m.tools ?? []).map((t) => field(`agent-mcp-${m.name}-${t}`, t, (() => {
        const s = select(`agent-mcp-${m.name}-${t}`, [["", "not allowed"], ...CLASSES2], m.classes?.[t] ?? "");
        s.addEventListener("change", () => {
          const classes = { ...m.classes };
          if (s.value) classes[t] = s.value;
          else delete classes[t];
          save({ ...settings, mcp: settings.mcp.map((x) => x.name === m.name ? { ...x, classes } : x) }, `${t}: ${s.value || "not allowed"}.`);
        });
        return s;
      })())),
      el("button", { type: "button", text: "Remove server", on: { click: async () => {
        await secrets2.revoke(m.grant).catch(() => {
        });
        save({ ...settings, mcp: settings.mcp.filter((x) => x.name !== m.name), secrets: (settings.secrets ?? []).filter((n) => n !== m.grant) }, `${m.name} removed.`);
      } } })
    )));
  }
  root.replaceChildren(
    el("p", { text: "Nothing is sent to any model until you grant one here. Keys are sealed in this browser and sent only to their provider; this page never shows them again." }),
    el("h3", { text: "Keys" }),
    keyForm,
    keyList,
    el("h3", { text: "Models" }),
    modelForm,
    modelList,
    el("h3", { text: "Limits" }),
    limits,
    el("h3", { text: "MCP servers" }),
    mcpForm,
    mcpList,
    el("h3", { text: "Web pages" }),
    webForm,
    webList,
    el("h3", { text: "Web search" }),
    searchForm,
    el("h3", { text: "Publishing" }),
    ipfsNow,
    ipfsForm,
    status
  );
  paint();
  return Object.freeze({ settings: () => structuredClone(settings), refresh: paint });
}
export {
  EMPTY,
  PROVIDERS2 as PROVIDERS,
  agentPanel,
  secrets as secretsOf
};
