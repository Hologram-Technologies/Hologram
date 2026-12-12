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
const began = Date.now(), at = () => `[${((Date.now() - began) / 1000).toFixed(0)}s]`;
const result = { model, prompt, host: process.env.HOLOHUB || "https://holohub.io/", ok: false };
const t = await import("./transformers.mjs");
t.env.remoteHost = result.host;
// The engine's two wasm files come from disk; everything else goes over the network, counted.
let bytesFetched = 0, requests = 0;
const net = globalThis.fetch;
// A weight file is read whole before the engine sees it, resuming by HTTP Range when the connection drops: the
// engine compiles each tensor as it arrives, and a sender closes a stream left unread that long (the first run
// lost its connection at 174 MB). Streaming with back-pressure in the drop-in itself is still to do.
let resumes = 0;
async function whole(url) {
  const parts = []; let have = 0, total = null, status = 200;
  for (let attempt = 0; attempt < 40 && (total === null || have < total); attempt++) {
    try {
      const res = await net(url, have ? { headers: { range: `bytes=${have}-` } } : {});
      if (!res.ok) { status = res.status; break; }
      if (have && res.status !== 206) throw new Error("the sender ignored Range");
      total ??= Number(res.headers.get("content-length"));
      for await (const chunk of res.body) {
        if (Math.floor((have + chunk.length) / 2e8) > Math.floor(have / 2e8)) console.log(`${at()} fetched ${have + chunk.length} of ${total}`);
        parts.push(chunk); have += chunk.length; bytesFetched += chunk.length;
      }
    } catch (e) { resumes++; console.log(`resuming at ${have} of ${total}: ${e.message}`); }
  }
  if (status !== 200) return new Response(null, { status });
  if (have !== total) throw new Error(`got ${have} of ${total} bytes`);
  console.log(`${at()} weight file read whole, ${resumes} resumes; the engine starts packing`);
  let i = 0, given = 0;
  return new Response(new ReadableStream({ pull(c) { if (i < parts.length) {
      if (Math.floor((given + parts[i].length) / 1e8) > Math.floor(given / 1e8)) console.log(`${at()} engine has taken ${given + parts[i].length} of ${total} bytes`);
      given += parts[i].length; c.enqueue(parts[i]); parts[i++] = null;
    } else c.close(); } }));
}
t.env.fetch = async (url, ...rest) => {
  if (String(url).startsWith("file:")) return new Response(readFileSync(new URL(url)));
  requests++;
  if (String(url).endsWith(".safetensors")) return whole(url);
  const res = await net(url, ...rest);
  const body = new Uint8Array(await res.arrayBuffer());
  bytesFetched += body.length;
  return new Response(res.status === 204 || res.status === 304 ? null : body, { status: res.status, headers: res.headers });
};
t.env.engineUrl = pathToFileURL(join(wasmDir, "r4-engine.wasm")).href;
t.env.tokenizerUrl = pathToFileURL(join(wasmDir, "r4-tokenizer.wasm")).href;
try {
  let start = Date.now();
  const generate = await t.pipeline("text-generation", model);
  result.loadSeconds = (Date.now() - start) / 1000;
  console.log(`${at()} model loaded`);
  result.promptIds = generate.tokenizer.encode(prompt);
  const puts = [];
  start = Date.now();
  const out = await generate(prompt, { max_new_tokens: Number(count), return_full_text: false, streamer: { put: (ids) => { puts.push(Array.from(ids)); console.log(`${at()} token ${puts.length - 1}: ${Array.from(ids).slice(0, 8)}`); }, end() {} } });
  result.generateSeconds = (Date.now() - start) / 1000;
  result.replyIds = puts.slice(1).flat();
  result.reply = out[0].generated_text;
  result.tokensPerSecond = result.replyIds.length / result.generateSeconds;
  result.ok = true;
} catch (e) {
  result.error = String(e?.stack || e).slice(0, 1500);
}
Object.assign(result, { requests, resumes, bytesFetched, rssMegabytes: Math.round(process.memoryUsage().rss / 2 ** 20) });
writeFileSync(outPath, JSON.stringify(result, null, 2));
console.log("real model, integer engine: " + JSON.stringify(result));
