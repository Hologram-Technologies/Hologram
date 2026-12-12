// TEST ONLY: the Dashboard on 127.0.0.1 with made-up records standing in for the router, payments and storage.
// node dashboard/test/serve.mjs [port]   then open http://127.0.0.1:<port>/dashboard/
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const dashboard = join(here, "..");
const repo = join(dashboard, "..");
const port = Number(process.argv[2] ?? 8790);
const types = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".holo": "application/octet-stream", ".css": "text/css" };

// Made-up records, the same every run.
let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const now = Math.floor(Date.now() / 1000);
const models = [["qwen/qwen3-8b", "This device", 0], ["meta-llama/llama-3.1-8b-instruct", "Your machine", 0], ["mistralai/mistral-small-3.2", "Feather", 140], ["deepseek/deepseek-v3.2", "Feather", 420], ["google/gemma-3-27b", "Featherless", 90]];
const apps = ["holohub chat", "Notes", "cli", "My agent"];
const keys = ["Notes", "My agent", "This device"];
const usage = [];
for (let i = 0; i < 520; i++) {
  const [model, provider, price] = models[Math.floor(rand() ** 1.6 * models.length)];
  const at = now - Math.floor(rand() ** 1.3 * 30 * 86400);
  const input = 200 + Math.floor(rand() * 4000), output = 40 + Math.floor(rand() * 900), cached = Math.floor(input * rand() * 0.6);
  usage.push({ at, model, provider, app: apps[Math.floor(rand() * apps.length)], key: keys[Math.floor(rand() * keys.length)], cost: Math.floor(((input + output) * price) / 1000), in: input, out: output, cached, ttft: 80 + Math.floor(rand() * 600), tps: 20 + Math.floor(rand() * 90), checked: price === 0 ? "verified" : "unchecked", finish: rand() < 0.94 ? "stop" : "length" });
}
usage.sort((a, b) => a.at - b.at);
const sites = { granted: [{ name: "Notes", origin: "https://notes.example", kind: "site", since: now - 20 * 86400 }, { name: "My agent", origin: "https://agent.example", kind: "site", since: now - 3 * 86400 }], providers: [{ name: "Feather", address: "https://api.feather.example/v1", models: "2 models" }] };
const wallet = { wallet: { balance: 18_420_000, address: "0x5e1f…a3c9" }, receipts: [{ at: now - 9 * 86400, amount: 20_000_000, kind: "card", note: "Added by card", ref: "test session cs_test_1" }, { at: now - 2 * 86400, amount: 5_000_000, kind: "crypto", note: "Added from a wallet", ref: "Base Sepolia" }] };
const buckets = [{ name: "chats", private: 1, files: 42, bytes: 1_843_200, updated: now - 3600, verified: 1 }, { name: "notes", private: 1, files: 9, bytes: 52_100, updated: now - 5 * 86400, verified: 1 }, { name: "qwen3-8b-gguf", private: 0, files: 4, bytes: 5_030_000_000, updated: now - 12 * 86400, verified: 1 }];

const send = (res, status, type, body) => { res.writeHead(status, { "content-type": type, "cache-control": "no-store" }); res.end(body); };
const body = (req) => new Promise((resolve) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => { try { resolve(JSON.parse(b || "{}")); } catch { resolve({}); } }); });

async function file(res, path) {
  try { send(res, 200, types[extname(path)] ?? "application/octet-stream", await readFile(path)); } catch { send(res, 404, "text/plain", "not found"); }
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  const p = decodeURIComponent(url.pathname);
  if (p.includes("..")) return send(res, 400, "text/plain", "no");
  if (p === "/") { res.writeHead(302, { location: "/dashboard/" }); return res.end(); }
  if (p === "/dashboard/") return file(res, join(dashboard, "web", "index.html"));
  if (p === "/dashboard/dashboard.mjs" || p === "/dashboard/worker.mjs") return file(res, join(dashboard, "web", p.slice("/dashboard/".length)));
  if (p === "/dashboard/account.mjs") return file(res, join(here, "account-standin.mjs"));
  if (p === "/dashboard/dashboard.holo") return file(res, join(dashboard, "app", ".prism", "build", "dashboard.holo"));
  if (p === "/dashboard/sources.json") {
    const o = `http://127.0.0.1:${port}`;
    return send(res, 200, types[".json"], JSON.stringify({ router: `${o}/router/`, sites: `${o}/router/__test/sites`, usage: `${o}/router/api/buckets/you/usage`, pay: `${o}/pay/`, wallet: `${o}/pay/wallet`, buckets: `${o}/storage/buckets` }));
  }
  if (p.startsWith("/dashboard/vendor/")) return file(res, normalize(join(repo, "shell", "vendor", p.slice("/dashboard/vendor/".length))));
  if (p.startsWith("/shell/")) return file(res, normalize(join(repo, p)));
  if (p === "/router/__test/sites") return send(res, 200, types[".json"], JSON.stringify(sites));
  if (p === "/router/api/buckets/you/usage") return send(res, 200, types[".json"], JSON.stringify(usage));
  if (p === "/pay/wallet") return send(res, 200, types[".json"], JSON.stringify(wallet));
  if (p === "/storage/buckets") return send(res, 200, types[".json"], JSON.stringify(buckets));
  if (p.startsWith("/pay/")) return send(res, 200, types[".html"], `<!doctype html><title>Add funds</title><p style="font:16px system-ui;margin:40px">Test stand-in for the payments page (${url.searchParams.get("with") === "crypto" ? "crypto" : "card, Stripe sandbox"}). Nothing is charged here.</p>`);
  if (req.method === "POST" && p === "/router/__test/sites/revoke") { const v = await body(req); sites.granted = sites.granted.filter((s) => s.origin !== v.origin); return send(res, 200, types[".json"], `{"revoked":true}`); }
  if (req.method === "POST" && p === "/router/__test/gateway") { const v = await body(req); sites.providers.push({ name: String(v.name), address: String(v.address), models: "checking…" }); return send(res, 200, types[".json"], `{"added":true}`); }
  if (req.method === "POST" && p === "/router/__test/gateway/remove") { const v = await body(req); sites.providers = sites.providers.filter((g) => g.name !== v.name); return send(res, 200, types[".json"], `{"removed":true}`); }
  send(res, 404, "text/plain", "not found");
}).listen(port, "127.0.0.1", () => console.log(`Dashboard test page: http://127.0.0.1:${port}/dashboard/`));
