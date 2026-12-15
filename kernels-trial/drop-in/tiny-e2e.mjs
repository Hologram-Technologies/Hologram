// The drop-in's own plumbing with nothing downloaded and no engine run: a tiny byte-level tokenizer served on the
// Hugging Face routes from 127.0.0.1, and in place of the engine's program a stand-in that records what it is given
// and prints fixed token ids. Checks: the routes, the tokenizer compile, the program's arguments (the count, then the
// prompt's ids) and its weights URL (the <name>-GGUF repository), the cut at the end-of-text token, the streamer, chat
// input, and that a program that stops is an error. The engine itself is checked in q8-e2e, in a real tab.
// Usage: node tiny-e2e.mjs <dir with r4-engine.wasm and r4-tokenizer.wasm>
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const wasmDir = process.argv[2];

// GPT-2 byte-level vocabulary for the 256 bytes, then Qwen's three specials; no merges.
const printable = [...Array(256).keys()].filter((b) => (b >= 33 && b <= 126) || (b >= 161 && b <= 172) || (b >= 174 && b <= 255));
const vocab = {}; let extra = 0;
for (let b = 0; b < 256; b++) vocab[printable.includes(b) ? String.fromCharCode(b) : String.fromCharCode(256 + extra++)] = b;
const specials = ["<|endoftext|>", "<|im_start|>", "<|im_end|>"];
const tokenizer = { model: { type: "BPE", vocab, merges: [] }, added_tokens: specials.map((content, i) => ({ id: 256 + i, content, special: true })) };
// R4's tokenizer reads a whole Qwen3 config, though no weights follow.
const config = { architectures: ["Qwen3ForCausalLM"], model_type: "qwen3", hidden_size: 256, num_attention_heads: 2, num_key_value_heads: 1,
  head_dim: 128, num_hidden_layers: 2, intermediate_size: 512, vocab_size: 288, rms_norm_eps: 1e-6, rope_theta: 1000000,
  bos_token_id: 256, eos_token_id: 258, tie_word_embeddings: true, torch_dtype: "bfloat16" };

const files = { "config.json": JSON.stringify(config), "tokenizer.json": JSON.stringify(tokenizer) };
const seen = [];
const server = createServer((req, res) => {
  seen.push(req.url);
  const wasm = req.url.match(/^\/wasm\/(r4-(engine|tokenizer)\.wasm)$/);
  if (wasm) { res.writeHead(200, { "content-type": "application/wasm" }); return res.end(readFileSync(join(wasmDir, wasm[1]))); }
  const m = req.url.match(/^\/tiny\/qwen3\/resolve\/main\/(.+)$/);
  const body = m && files[m[1]];
  if (!body) { res.writeHead(404); return res.end(); }
  const buf = Buffer.from(body);
  res.writeHead(200, { "content-length": buf.length }); res.end(buf);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;

const t = await import("./transformers.mjs");
t.env.remoteHost = base;
t.env.engineUrl = base + "wasm/r4-engine.wasm";
t.env.tokenizerUrl = base + "wasm/r4-tokenizer.wasm";
// "hi", then the end-of-text token, then "!" that must not reach the reply.
const calls = [];
t.env.run = async (program, weights, args) => { calls.push({ program, weights, args }); return ["wasm: started", "wasm: tokens 104 105 258 33", "wasm: done in the tab"]; };
try {
  const generate = await t.pipeline("text-generation", "tiny/qwen3");
  const streamed = [];
  const first = await generate("hello", { max_new_tokens: 12, streamer: new t.TextStreamer(generate.tokenizer, { callback_function: (s) => streamed.push(s) }) });
  const chat = await generate([{ role: "user", content: "hello" }], { max_new_tokens: 4 });
  console.log(JSON.stringify({ first, chat, streamed, calls: calls.map((c) => ({ ...c, args: c.args.join(" ") })), requests: seen }));
  assert.equal(first[0].generated_text, "hellohi", "the reply is cut at the end-of-text token and follows the prompt");
  assert.deepEqual(generate.pipeline.last, [104, 105]);
  assert.deepEqual(calls[0].args, ["12", ...generate.tokenizer.encode("hello").map(String)], "the program gets the count, then the prompt's ids");
  assert.ok(calls[0].weights.endsWith("/tiny/qwen3-GGUF/resolve/main/qwen3-Q8_0.gguf"), "the weights come from the -GGUF repository");
  assert.equal(streamed.join(""), "hellohi", "the streamer saw the prompt and the reply");
  assert.equal(chat[0].generated_text.at(-1).content, "hi", "chat input gets an assistant message");
  t.env.run = async () => ["wasm: started", "wasm: stopped: a block does not hash to its name"];
  await assert.rejects(generate("hello"), /a block does not hash to its name/, "a program that stops is an error");
  console.log("tiny end to end: ok");
} finally { server.close(); }
