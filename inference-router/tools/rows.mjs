// Reads each provider's public model list and writes rows.json for the hub's index build.
// Usage: node rows.mjs [catalogue.json] > rows.json
// The catalogue is the rules app's provider rows (name, address); providers whose list needs a key are reported, not read.
// No key is ever sent. Exact ids only, plus the Hugging Face id a provider states itself; nothing guessed, nothing ranked.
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
    // A plain client name: one provider answers 404 to the default one Node sends.
    const r = await fetch(address + "/models", { headers: { "User-Agent": "hologram-rows" }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return { provider, address, models: null, status: r.status, read };
    // hf: the Hugging Face id the provider itself states for the model (OpenRouter's hugging_face_id), else null.
    const seen = new Map();
    for (const m of (await r.json()).data || []) {
      if (typeof m.id !== "string" || m.id.length >= 200 || seen.has(m.id)) continue;
      const hf = typeof m.hugging_face_id === "string" && m.hugging_face_id && m.hugging_face_id.length < 200 ? m.hugging_face_id : null;
      seen.set(m.id, { id: m.id, hf });
    }
    return { provider, address, models: [...seen.values()].sort((a, b) => a.id < b.id ? -1 : 1), read };
  } catch (e) { return { provider, address, models: null, status: "unreachable", read }; }
}));
process.stdout.write(JSON.stringify(rows, null, 1) + "\n");
