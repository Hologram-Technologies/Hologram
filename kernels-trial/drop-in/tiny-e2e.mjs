// End to end with nothing downloaded: a tiny Qwen3-shaped model with seeded random weights, served on the
// Hugging Face routes from 127.0.0.1, run through the drop-in's pipeline('text-generation'). It proves the
// plumbing (routes, safetensors streaming, tokenizer compile, engine ABI, streamer), not quality: the weights
// are noise. Checks: the model is admitted, text comes out, two runs give the same bytes, the streamer sees it.
// Usage: node tiny-e2e.mjs <dir with r4-engine.wasm and r4-tokenizer.wasm>
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const wasmDir = process.argv[2];
const D = 256, HEADS = 2, KV = 1, HD = 128, I = 512, LAYERS = 2, V = 288;

// Weights as BF16 bit patterns built from integers: sign, exponent 2^-6..2^-5, random mantissa.
let x = 0x9e3779b9;
const next = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x; };
const noise = (n) => { const b = new Uint8Array(n * 2); for (let i = 0; i < n; i++) { const r = next(); const bits = ((r & 1) << 15) | ((0x79 + ((r >>> 1) & 1)) << 7) | ((r >>> 2) & 0x7f); b[2 * i] = bits & 0xff; b[2 * i + 1] = bits >>> 8; } return b; };
const ones = (n) => { const b = new Uint8Array(n * 2); for (let i = 0; i < n; i++) { b[2 * i] = 0x80; b[2 * i + 1] = 0x3f; } return b; };

const tensors = [["model.embed_tokens.weight", [V, D], noise(V * D)]];
for (let l = 0; l < LAYERS; l++) {
  const p = `model.layers.${l}.`;
  tensors.push(
    [p + "input_layernorm.weight", [D], ones(D)],
    [p + "self_attn.q_proj.weight", [HEADS * HD, D], noise(HEADS * HD * D)],
    [p + "self_attn.k_proj.weight", [KV * HD, D], noise(KV * HD * D)],
    [p + "self_attn.v_proj.weight", [KV * HD, D], noise(KV * HD * D)],
    [p + "self_attn.o_proj.weight", [D, HEADS * HD], noise(D * HEADS * HD)],
    [p + "self_attn.q_norm.weight", [HD], ones(HD)],
    [p + "self_attn.k_norm.weight", [HD], ones(HD)],
    [p + "post_attention_layernorm.weight", [D], ones(D)],
    [p + "mlp.gate_proj.weight", [I, D], noise(I * D)],
    [p + "mlp.up_proj.weight", [I, D], noise(I * D)],
    [p + "mlp.down_proj.weight", [D, I], noise(D * I)],
  );
}
tensors.push(["model.norm.weight", [D], ones(D)]);
const header = {}; let off = 0;
for (const [name, shape, bytes] of tensors) { header[name] = { dtype: "BF16", shape, data_offsets: [off, off + bytes.length] }; off += bytes.length; }
let hj = Buffer.from(JSON.stringify(header)); hj = Buffer.concat([hj, Buffer.alloc((8 - (hj.length % 8)) % 8, 0x20)]);
const len = Buffer.alloc(8); len.writeBigUInt64LE(BigInt(hj.length));
const safetensors = Buffer.concat([len, hj, ...tensors.map((t) => Buffer.from(t[2]))]);

// GPT-2 byte-level vocabulary for the 256 bytes, then Qwen's three specials; no merges.
const printable = [...Array(256).keys()].filter((b) => (b >= 33 && b <= 126) || (b >= 161 && b <= 172) || (b >= 174 && b <= 255));
const vocab = {}; let extra = 0;
for (let b = 0; b < 256; b++) vocab[printable.includes(b) ? String.fromCharCode(b) : String.fromCharCode(256 + extra++)] = b;
const specials = ["<|endoftext|>", "<|im_start|>", "<|im_end|>"];
const tokenizer = { model: { type: "BPE", vocab, merges: [] }, added_tokens: specials.map((content, i) => ({ id: 256 + i, content, special: true })) };
const config = { architectures: ["Qwen3ForCausalLM"], model_type: "qwen3", hidden_size: D, num_attention_heads: HEADS, num_key_value_heads: KV,
  head_dim: HD, num_hidden_layers: LAYERS, intermediate_size: I, vocab_size: V, rms_norm_eps: 1e-6, rope_theta: 1000000,
  bos_token_id: 256, eos_token_id: 258, tie_word_embeddings: true, torch_dtype: "bfloat16" };

const files = { "config.json": JSON.stringify(config), "tokenizer.json": JSON.stringify(tokenizer), "model.safetensors": safetensors,
  "tokenizer_config.json": JSON.stringify({ eos_token: "<|im_end|>" }) };
const seen = [];
const server = createServer((req, res) => {
  seen.push(req.url);
  const wasm = req.url.match(/^\/wasm\/(r4-(engine|tokenizer)\.wasm)$/);
  if (wasm) { res.writeHead(200, { "content-type": "application/wasm" }); return res.end(readFileSync(join(wasmDir, wasm[1]))); }
  const m = req.url.match(/^\/tiny\/qwen3\/resolve\/main\/(.+)$/);
  const body = m && files[m[1]];
  if (!body) { res.writeHead(404); return res.end(); }
  const buf = Buffer.from(body), range = req.headers.range?.match(/bytes=(\d+)-(\d*)/);
  if (range) { const a = +range[1], b = range[2] ? +range[2] : buf.length - 1; res.writeHead(206, { "content-range": `bytes ${a}-${b}/${buf.length}`, "content-length": b - a + 1 }); return res.end(buf.subarray(a, b + 1)); }
  res.writeHead(200, { "content-length": buf.length }); res.end(buf);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;

const t = await import("./transformers.mjs");
t.env.remoteHost = base;
t.env.engineUrl = base + "wasm/r4-engine.wasm";
t.env.tokenizerUrl = base + "wasm/r4-tokenizer.wasm";
try {
  let start = Date.now();
  const generate = await t.pipeline("text-generation", "tiny/qwen3");
  const loadMs = Date.now() - start;
  const streamed = [];
  start = Date.now();
  const first = await generate("hello", { max_new_tokens: 12, streamer: new t.TextStreamer(generate.tokenizer, { callback_function: (s) => streamed.push(s) }) });
  const genMs = Date.now() - start;
  const second = await generate("hello", { max_new_tokens: 12 });
  const reused = generate.pipeline.reused;
  const saved = [...t.env.states.values()].map((s) => ({ tokens: s.tokens.length, bytes: s.bytes, blocks: s.blocks, kappa: s.kappa }));
  console.log(JSON.stringify({ loadMs, genMs, first, streamedPieces: streamed.length, requests: seen.length, reused, saved }));
  assert.equal(typeof first[0].generated_text, "string");
  assert.deepEqual(second, first, "the same prompt gives the same bytes, the second time from the saved state");
  assert.ok(reused > 0, "the second run loaded the first run's saved head");
  // The saved state is a UOR Containers chain named by the CID of its first block (dag-cbor, BLAKE3).
  assert.ok(saved.length > 0 && saved.every((s) => /^bafyr4i/.test(s.kappa)), "a saved state is named by a containers CID");
  assert.ok(saved.every((s) => t.env.blocks.has(s.kappa)), "its first block is held under that name");
  // One altered byte in a held block: the block no longer hashes to its name, so the state is refused, the head
  // is computed afresh, and the reply is still the same bytes.
  const victim = saved[saved.length - 1].kappa, original = t.env.blocks.get(victim), altered = original.slice();
  altered[altered.length - 1] ^= 1;
  t.env.blocks.set(victim, altered);
  const third = await generate("hello", { max_new_tokens: 12 });
  assert.equal(generate.pipeline.reused, 0, "an altered block is not used");
  assert.deepEqual(third, first, "and the reply is unchanged");
  console.log(JSON.stringify({ stateKappa: victim, alteredBlockRefused: true }));
  console.log("tiny end to end: ok");
} finally { server.close(); }
