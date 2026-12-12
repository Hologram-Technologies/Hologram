// Reads each provider's public model list and writes rows.json for the hub's index build.
// Usage: node rows.mjs [catalogue.json] > rows.json
// The catalogue is the rules app's provider rows (name, address); providers whose list needs a key are reported, not read.
// No key is ever sent. Exact model ids only; nothing is ranked.
import { readFileSync } from "node:fs";
const fallback = [
  ["OpenRouter", "https://openrouter.ai/api/v1"], ["DeepInfra", "https://api.deepinfra.com/v1/openai"],
  ["Venice", "https://api.venice.ai/api/v1"], ["NEAR AI Cloud", "https://cloud-api.near.ai/v1"],
  ["Featherless", "https://api.featherless.ai/v1"], ["Phala", "https://inference.phala.com/v1"],
  ["Chutes", "https://llm.chutes.ai/v1"], ["Engy", "https://api.engy.ai/v1"],
  ["Fireworks", "https://api.fireworks.ai/inference/v1"], ["Together", "https://api.together.xyz/v1"],
  ["Groq", "https://api.groq.com/openai/v1"], ["Cerebras", "https://api.cerebras.ai/v1"],
  ["AkashML", "https://api.akashml.com/v1"], ["FLock.io", "https://api.flock.io/v1"],
  ["Nosana", "https://inference.nosana.com/v1"], ["Hyperbolic", "https://api.hyperbolic.xyz/v1"],
  ["Mistral", "https://api.mistral.ai/v1"],
];
const list = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")).map(r => [r.name, r.address]).filter(r => r[1]) : fallback;
const read = new Date().toISOString().slice(0, 10);
const rows = await Promise.all(list.map(async ([provider, address]) => {
  try {
    const r = await fetch(address + "/models", { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return { provider, address, models: null, status: r.status, read };
    const ids = ((await r.json()).data || []).map(m => m.id).filter(id => typeof id === "string" && id.length < 200);
    return { provider, address, models: [...new Set(ids)].sort(), read };
  } catch (e) { return { provider, address, models: null, status: "unreachable", read }; }
}));
process.stdout.write(JSON.stringify(rows, null, 1) + "\n");
