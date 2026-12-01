// Model providers (docs/CURSOR-PARITY.md 1.3): one request shape and one stream of events for every provider.
//
// Each adapter turns { model, system, messages, tools, maxTokens } into the provider's own request (URL, headers but
// never a key, body) and reads its server-sent events back as { type: "text", text }, { type: "tool", id, name,
// input }, { type: "stop", reason }, { type: "usage", input, output }. The key is the vault's to add (agent-vault.mjs):
// nothing here sees it. Requests are built in the tab and their bytes are what the provider receives, so the prompt's
// κ shown to the person is the prompt sent.
//
// Browser access (unverified until Phase 1's provider check runs against each host): Anthropic's SDK has an opt-in for
// direct browser calls, sent as the header below; OpenAI-compatible and Gemini endpoints are checked per host.

const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };

/** Reads a fetch body of server-sent events as { event, data } records. */
export async function* sse(body) {
  const reader = body.getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buffer += dec.decode(value, { stream: true });
    let cut;
    while ((cut = buffer.search(/\r?\n\r?\n/)) >= 0) {
      const block = buffer.slice(0, cut);
      buffer = buffer.slice(cut).replace(/^\r?\n\r?\n/, "");
      let event = "message"; const data = [];
      for (const line of block.split(/\r?\n/)) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
      }
      if (data.length) yield { event, data: data.join("\n") };
    }
    if (done) return;
  }
}

const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };

export const anthropic = Object.freeze({
  name: "anthropic",
  host: "api.anthropic.com",
  header: "x-api-key",
  prefix: "",
  request({ model, system = "", messages, tools = [], maxTokens = 16000 }) {
    return {
      url: "https://api.anthropic.com/v1/messages",
      headers: { "content-type": "application/json", "anthropic-version": "2026-10-21", "anthropic-dangerous-direct-browser-access": "true" },
      body: { model, max_tokens: maxTokens, stream: true, ...(system ? { system } : {}), messages,
        ...(tools.length ? { tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema })) } : {}) },
    };
  },
  async *events(body) {
    const blocks = new Map();
    for await (const { data } of sse(body)) {
      const m = parse(data); if (!m) continue;
      if (m.type === "message_start" && m.message?.usage) yield { type: "usage", input: m.message.usage.input_tokens ?? 0, output: m.message.usage.output_tokens ?? 0 };
      else if (m.type === "content_block_start") blocks.set(m.index, { ...m.content_block, json: "" });
      else if (m.type === "content_block_delta") {
        if (m.delta?.type === "text_delta") yield { type: "text", text: m.delta.text };
        else if (m.delta?.type === "input_json_delta") blocks.get(m.index).json += m.delta.partial_json;
      } else if (m.type === "content_block_stop") {
        const b = blocks.get(m.index);
        if (b?.type === "tool_use") yield { type: "tool", id: b.id, name: b.name, input: parse(b.json || "{}") };
      } else if (m.type === "message_delta") {
        if (m.usage) yield { type: "usage", input: 0, output: m.usage.output_tokens ?? 0 };
        if (m.delta?.stop_reason) yield { type: "stop", reason: m.delta.stop_reason };
      } else if (m.type === "error") refuse("provider.error", m.error?.message ?? "the provider answered an error");
    }
  },
});

export function openaiCompatible({ base = "https://api.openai.com", host = new URL(base).host } = {}) {
  return Object.freeze({
    name: "openai-compatible", host, header: "authorization", prefix: "Bearer ",
    request({ model, system = "", messages, tools = [], maxTokens = 16000 }) {
      return {
        url: `${base.replace(/\/$/, "")}/v1/chat/completions`,
        headers: { "content-type": "application/json" },
        body: { model, stream: true, max_completion_tokens: maxTokens, stream_options: { include_usage: true },
          messages: [...(system ? [{ role: "system", content: system }] : []), ...messages],
          ...(tools.length ? { tools: tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.schema } })) } : {}) },
      };
    },
    async *events(body) {
      const calls = new Map();
      for await (const { data } of sse(body)) {
        if (data === "[DONE]") break;
        const m = parse(data); if (!m) continue;
        if (m.usage) yield { type: "usage", input: m.usage.prompt_tokens ?? 0, output: m.usage.completion_tokens ?? 0 };
        const choice = m.choices?.[0]; if (!choice) continue;
        if (choice.delta?.content) yield { type: "text", text: choice.delta.content };
        for (const c of choice.delta?.tool_calls ?? []) {
          const at = calls.get(c.index) ?? { id: c.id, name: c.function?.name, args: "" };
          if (c.function?.arguments) at.args += c.function.arguments;
          calls.set(c.index, at);
        }
        if (choice.finish_reason) {
          for (const at of calls.values()) yield { type: "tool", id: at.id, name: at.name, input: parse(at.args || "{}") };
          calls.clear();
          yield { type: "stop", reason: choice.finish_reason };
        }
      }
    },
  });
}

export const gemini = Object.freeze({
  name: "gemini", host: "generativelanguage.googleapis.com", header: "x-goog-api-key", prefix: "",
  request({ model, system = "", messages, maxTokens = 16000 }) {
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
      headers: { "content-type": "application/json" },
      body: { ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}), generationConfig: { maxOutputTokens: maxTokens },
        contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: typeof m.content === "string" ? m.content : JSON.stringify(m.content) }] })) },
    };
  },
  async *events(body) {
    for await (const { data } of sse(body)) {
      const m = parse(data); if (!m) continue;
      for (const part of m.candidates?.[0]?.content?.parts ?? []) {
        if (typeof part.text === "string") yield { type: "text", text: part.text };
        if (part.functionCall) yield { type: "tool", id: part.functionCall.name, name: part.functionCall.name, input: part.functionCall.args ?? {} };
      }
      if (m.usageMetadata) yield { type: "usage", input: m.usageMetadata.promptTokenCount ?? 0, output: m.usageMetadata.candidatesTokenCount ?? 0 };
      if (m.candidates?.[0]?.finishReason) yield { type: "stop", reason: m.candidates[0].finishReason };
    }
  },
});

/** The request's bytes, exactly as sent: their κ names the prompt. */
export const requestBytes = (request) => enc.encode(JSON.stringify(request.body));
