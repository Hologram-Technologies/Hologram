// A real model end to end, as a measurement: the drop-in loads a model from holohub.io's Hugging Face-style
// endpoints into the integer engine and generates greedily; the prompt's token ids and the reply's token ids are
// written out so a float reference (tools/float_reference.py) can be compared with them.
// Usage: node real-e2e.mjs <dir with r4-engine.wasm and r4-tokenizer.wasm> <out.json> [model id] [new tokens]
// It always exits 0 and records what happened: a model the engine cannot load is a finding, not a build failure.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [wasmDir, outPath, model = "Qwen/Qwen3-0.6B", count = "16"] = process.argv.slice(2);
const prompt = "The capital of France is";
const result = { model, prompt, host: process.env.HOLOHUB || "https://holohub.io/", ok: false };
const t = await import("./transformers.mjs");
t.env.remoteHost = result.host;
// The engine's two wasm files come from disk; everything else goes over the network, counted.
let bytesFetched = 0, requests = 0;
const net = globalThis.fetch;
t.env.fetch = async (url, ...rest) => {
  if (String(url).startsWith("file:")) return new Response(readFileSync(new URL(url)));
  requests++;
  const res = await net(url, ...rest);
  if (!res.body) return res;
  const counted = res.body.pipeThrough(new TransformStream({ transform(chunk, c) { bytesFetched += chunk.length; c.enqueue(chunk); } }));
  return new Response(counted, { status: res.status, headers: res.headers });
};
t.env.engineUrl = pathToFileURL(join(wasmDir, "r4-engine.wasm")).href;
t.env.tokenizerUrl = pathToFileURL(join(wasmDir, "r4-tokenizer.wasm")).href;
try {
  let start = Date.now();
  const generate = await t.pipeline("text-generation", model);
  result.loadSeconds = (Date.now() - start) / 1000;
  result.promptIds = generate.tokenizer.encode(prompt);
  const puts = [];
  start = Date.now();
  const out = await generate(prompt, { max_new_tokens: Number(count), return_full_text: false, streamer: { put: (ids) => puts.push(Array.from(ids)), end() {} } });
  result.generateSeconds = (Date.now() - start) / 1000;
  result.replyIds = puts.slice(1).flat();
  result.reply = out[0].generated_text;
  result.tokensPerSecond = result.replyIds.length / result.generateSeconds;
  result.ok = true;
} catch (e) {
  result.error = String(e?.stack || e).slice(0, 1500);
}
Object.assign(result, { requests, bytesFetched, rssMegabytes: Math.round(process.memoryUsage().rss / 2 ** 20) });
writeFileSync(outPath, JSON.stringify(result, null, 2));
console.log("real model, integer engine: " + JSON.stringify(result));
