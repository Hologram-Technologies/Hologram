// The drop-in's own plumbing with nothing downloaded and no engine run: a tiny byte-level tokenizer served on the
// Hugging Face routes from 127.0.0.1, and in place of the engine's program a stand-in that records what it is given
// and prints fixed token ids. Checks: the routes, the tokenizer compile, the program's arguments (the count, then the
// prompt's ids) and its weights URL (the <name>-GGUF repository), the cut at the end-of-text token, the streamer, chat
// input, and that a program that stops is an error. Every program is named by κ: with no κ, a wrong one, or one
// changed byte in any of the three, nothing is fetched of the model and nothing is compiled or started. The engine itself is checked in q8-e2e, in a real tab.
// Usage: node tiny-e2e.mjs <dir with r4-engine.wasm and r4-tokenizer.wasm>
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { toTree } from "../../../hosts/web/kappa-tree.mjs";
import { encode, cidOfBlock, Link } from "../../../hosts/web/kappa-blocks.mjs";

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

// What the server holds, by path: the model's two files, and the blocks below.
const held = new Map([["/tiny/qwen3/resolve/main/config.json", JSON.stringify(config)], ["/tiny/qwen3/resolve/main/tokenizer.json", JSON.stringify(tokenizer)]]);
// The three programs (the engine's is a stand-in, 600,000 bytes in three blocks) and the manifest that names them,
// held by CID. `firstBlock` is where each program's own bytes begin.
const program = new Uint8Array(600000).map((_, i) => i * 31 + (i >> 8)), links = {}, firstBlock = {};
for (const [name, bytes] of [["engine", program], ...["r4-engine", "r4-tokenizer"].map((n) => [n, new Uint8Array(readFileSync(join(wasmDir, `${n}.wasm`)))])]) {
  const { root, chain, blocks } = toTree(bytes);
  links[name] = new Link(root); firstBlock[name] = "/blocks/" + chain;
  for (const [cid, block] of blocks) held.set("/blocks/" + cid, block);
}
const manifest = encode({ kind: "hologram.engine-programs/1", model: "a stand-in", programs: links }), programs = cidOfBlock(manifest);
held.set("/blocks/" + programs, manifest);
const seen = [];
const server = createServer((req, res) => {
  seen.push(req.url);
  const body = held.get(req.url);
  if (!body) { res.writeHead(404); return res.end(); }
  const buf = Buffer.from(body);
  res.writeHead(200, { "content-length": buf.length }); res.end(buf);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;

const t = await import("./transformers.mjs");
t.env.remoteHost = base;
// "hi", then the end-of-text token, then "!" that must not reach the reply.
const calls = [];
t.env.run = async (program, weights, args) => { calls.push({ program, weights, args }); return ["wasm: started", "wasm: tokens 104 105 258 33", "wasm: done in the tab"]; };
t.env.blocksUrl = base + "blocks/";
// Every program the drop-in compiles itself goes through here.
let compiled = 0;
const compile = WebAssembly.compile;
WebAssembly.compile = (bytes) => { compiled += 1; return compile(bytes); };
try {
  // Refused before anything starts, each with its own reason.
  const refused = async (what, why, start = () => t.pipeline("text-generation", "tiny/qwen3")) => {
    seen.length = 0;
    await assert.rejects(start(), why, what);
    assert.deepEqual([calls.length + compiled, seen.filter((u) => !u.startsWith("/blocks/"))], [0, []], `${what}: nothing is started and nothing else is fetched`);
    console.log(`refused, nothing started: ${what}`);
  };
  await refused("no κ given", /κ is missing/);
  await refused("no κ given, the tokenizer alone", /κ is missing/, () => t.AutoTokenizer.from_pretrained("tiny/qwen3"));
  t.env.programs = cidOfBlock(encode({ kind: "another object" }));
  await refused("a κ nothing is held under", /is not held, or its bytes are not this κ/);
  held.set("/blocks/" + t.env.programs, manifest);
  await refused("a wrong κ, answered with the real manifest", /its bytes are not this κ/);
  t.env.programs = programs;
  for (const [name, at] of Object.entries(firstBlock)) {
    const whole = held.get(at), changed = whole.slice();
    changed[changed.length >> 1] ^= 1; held.set(at, changed);
    await refused(`one changed byte in ${name}`, /its bytes are not this κ/);
    held.set(at, whole);
  }
  const generate = await t.pipeline("text-generation", "tiny/qwen3");
  const streamed = [];
  const first = await generate("hello", { max_new_tokens: 12, streamer: new t.TextStreamer(generate.tokenizer, { callback_function: (s) => streamed.push(s) }) });
  const chat = await generate([{ role: "user", content: "hello" }], { max_new_tokens: 4 });
  console.log(JSON.stringify({ first, chat, streamed, calls: calls.map((c) => ({ ...c, program: c.program.byteLength, args: c.args.join(" ") })), requests: seen }));
  assert.equal(first[0].generated_text, "hellohi", "the reply is cut at the end-of-text token and follows the prompt");
  assert.deepEqual(generate.pipeline.last, [104, 105]);
  assert.deepEqual(new Uint8Array(calls[0].program), program, "the program started is the one its κ names, byte for byte");
  assert.deepEqual(calls[0].args, ["12", ...generate.tokenizer.encode("hello").map(String)], "the program gets the count, then the prompt's ids");
  assert.ok(calls[0].weights.endsWith("/tiny/qwen3-GGUF/resolve/main/qwen3-Q8_0.gguf"), "the weights come from the -GGUF repository");
  assert.equal(streamed.join(""), "hellohi", "the streamer saw the prompt and the reply");
  assert.equal(chat[0].generated_text.at(-1).content, "hi", "chat input gets an assistant message");
  t.env.run = async () => ["wasm: started", "wasm: stopped: a block does not hash to its name"];
  await assert.rejects(generate("hello"), /a block does not hash to its name/, "a program that stops is an error");
  console.log("tiny end to end: ok");
} finally { server.close(); }
