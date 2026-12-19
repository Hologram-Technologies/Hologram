// The drop-in's own plumbing with nothing downloaded and no engine run: a tiny byte-level tokenizer served on the
// Hugging Face routes from 127.0.0.1, and in place of the engine's program a stand-in that records what it is asked
// and gives fixed pieces of text. Checks: the routes, the tokenizer compile, that the program is loaded once, what it is
// asked (count, options, roles, texts) and its weights URL (the <name>-GGUF repository), the words as they come, chat
// input, a refusal, and that a program that stops is an error and is loaded again. Every program is named by κ: with no
// κ, a wrong one, or one changed byte in any of the three, nothing is fetched of the model and nothing is compiled or
// started. The program itself (tools/call_program.rs) and the engine are checked in q8-e2e, in a real tab.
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
// The three programs (the engine's, call, is a stand-in, 600,000 bytes in three blocks) and the manifest that names them,
// held by CID. `firstBlock` is where each program's own bytes begin.
const program = new Uint8Array(600000).map((_, i) => i * 31 + (i >> 8)), links = {}, firstBlock = {};
for (const [name, bytes] of [["call", program], ...["r4-engine", "r4-tokenizer"].map((n) => [n, new Uint8Array(readFileSync(join(wasmDir, `${n}.wasm`)))])]) {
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
// "h", then "i" that ends the answer, whatever is asked; `script` holds other answers to give first.
const calls = [], asked = [], script = [];
const piece = (numbers, goesOn) => ({ lines: [`call: ${numbers.join(" ")}`], returned: goesOn ? 1 : 0 });
t.env.open = async (program, weights) => {
  calls.push({ program, weights });
  return { close() {}, call: async (name, files) => {
    asked.push(name === "ask" ? new TextDecoder().decode(files.ask) : name);
    const other = script.shift();
    if (other instanceof Error) throw other;
    return other ?? (name === "ask" ? piece([0, 104], true) : piece([0, 105], false));
  } };
};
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
  assert.equal(calls.length, 1, "the model is loaded by pipeline(), before any question");
  const streamed = [];
  const first = await generate("hello", { max_new_tokens: 12, streamer: new t.TextStreamer(generate.tokenizer, { callback_function: (s) => streamed.push([s, asked.length]) }) });
  const chat = await generate([{ role: "user", content: "hello" }], { max_new_tokens: 4 });
  console.log(JSON.stringify({ first, chat, streamed, asked, requests: seen }));
  const bytes = (s) => [...new TextEncoder().encode(s)].join(" ");
  assert.equal(first[0].generated_text, "hellohi", "the reply follows the prompt");
  assert.deepEqual(new Uint8Array(calls[0].program), program, "the program started is the one its κ names, byte for byte");
  assert.ok(calls[0].weights.endsWith("/tiny/qwen3-GGUF/resolve/main/qwen3-Q8_0.gguf"), "the weights come from the -GGUF repository");
  assert.deepEqual(asked, [`12\n\n\n\n\n${bytes("hello")}`, "more", `4\n\n\n1\n1\n${bytes("hello")}\n`, "more"], "the count, then the text; for chat the template's opening, the roles and the texts");
  assert.deepEqual(streamed, [["hello", 1], ["h", 1], ["i", 2]], "the streamer sees the prompt, then each piece before the next is asked for");
  assert.equal(chat[0].generated_text.at(-1).content, "hi", "chat input gets an assistant message");
  script.push(piece([24], false));
  await assert.rejects(generate("hello", { do_sample: true }), /the engine refused \(code 24\)/, "a refusal carries the engine's code");
  assert.equal(calls.length, 1, "one load for every question");
  script.push(new Error("the engine stopped: a block does not hash to its name"));
  await assert.rejects(generate("hello"), /a block does not hash to its name/, "a program that stops is an error");
  assert.equal((await generate("hello"))[0].generated_text, "hellohi");
  assert.equal(calls.length, 2, "a program that stopped is loaded again for the next question");
  console.log("tiny end to end: ok");
} finally { server.close(); }
