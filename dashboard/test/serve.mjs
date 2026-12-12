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
  usage.push({ at, model, provider, app: apps[Math.floor(rand() * apps.length)], key: keys[Math.floor(rand() * keys.length)], cost: Math.floor(((input + output) * price) / 1000), in: input, out: output, cached, ttft: 80 + Math.floor(rand() * 600), tps: 20 + Math.floor(rand() * 90), checked: price === 0 ? "recomputed" : rand() < 0.5 ? "checkable" : "unchecked", finish: rand() < 0.94 ? "stop" : "length", paid: price === 0 ? "free" : provider === "Featherless" ? "own" : "house" });
}
usage.sort((a, b) => a.at - b.at);
const sites = { granted: [{ name: "Notes", origin: "https://notes.example", kind: "site", since: now - 20 * 86400 }, { name: "My agent", origin: "https://agent.example", kind: "site", since: now - 3 * 86400 }], providers: [{ name: "Feather", address: "https://api.feather.example/v1", models: "2 models" }] };
// The wallet frame stand-in answers in Payments' message shapes (hologram.wallet/1, hologram.receipts/1, hologram.policy/1).
const walletPage = `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:14px system-ui;color:#f6f5f4}.s{background:#1e1c1b;border:1px solid #ffffff22;border-radius:14px;padding:18px}button{margin-top:12px;padding:8px 14px;border-radius:10px;border:0;background:#e93b01;color:#fff}input{width:100%;padding:8px;margin-top:6px;border-radius:8px;border:1px solid #ffffff33;background:#0003;color:#fff}</style>
<div class="s" id="s" hidden><b id="t"></b><p id="p"></p><label id="l" hidden>Most per day ($)<input id="d"></label><button id="ok">Done</button></div>
<script>
const ALLOWED = ["http://127.0.0.1:${port}"];
const state = JSON.parse(localStorage.getItem("w") || "null") || { balance: "18420000", spentToday: "310000", perPayment: "1000000", perDay: "5000000", askAbove: "250000",
  receipts: [{ kappa: "k1", name: "Feather", amount: "4200", paidBy: "session", transaction: "0x9f3a1c2e7b44d1aa", at: ${(now - 3600) * 1000} },
             { kappa: "k2", name: "Deposit to Feather", amount: "2000000", paidBy: "wallet", transaction: "0x4be81f09aa71c3d2", at: ${(now - 2 * 86400) * 1000} }] };
const save = () => localStorage.setItem("w", JSON.stringify(state));
let opener = null;
addEventListener("message", (e) => {
  if (!ALLOWED.includes(e.origin)) return;
  const t = e.data && e.data.type, reply = (m) => e.source.postMessage(m, e.origin);
  if (t === "hologram.wallet/1") reply({ type: t, balance: state.balance, spentToday: state.spentToday });
  if (t === "hologram.receipts/1") reply({ type: t, receipts: state.receipts });
  if (t === "hologram.policy/1") reply({ type: t, perPayment: state.perPayment, perDay: state.perDay, askAbove: state.askAbove });
  if (t === "hologram.open/1") { opener = e; const limits = e.data.sheet === "limits";
    document.getElementById("t").textContent = limits ? "Change limits (test wallet)" : "Add funds (test wallet)";
    document.getElementById("p").textContent = limits ? "The real wallet asks for your passkey before raising a limit." : "Card top-up is off in the sandbox. Send test USDC to your wallet address.";
    document.getElementById("l").hidden = !limits; document.getElementById("d").value = (state.perDay / 1e6).toFixed(2);
    document.getElementById("s").hidden = false; reply({ type: "hologram.frame/1", height: limits ? 240 : 190 }); }
});
document.getElementById("ok").onclick = () => {
  if (!document.getElementById("l").hidden) { state.perDay = String(Math.round(Number(document.getElementById("d").value) * 1e6)); save(); }
  document.getElementById("s").hidden = true; opener && opener.source.postMessage({ type: "hologram.frame/1", height: 0 }, opener.origin);
};
</script>`;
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
    return send(res, 200, types[".json"], JSON.stringify({ router: `${o}/router/`, sites: `${o}/router/__test/sites`, usage: `${o}/router/api/buckets/you/usage`, pay: `${o}/pay/`, walletFrame: `http://127.0.0.1:${port + 10}/wallet.html`, buckets: `${o}/storage/buckets` }));
  }
  if (p.startsWith("/dashboard/vendor/")) return file(res, normalize(join(repo, "shell", "vendor", p.slice("/dashboard/vendor/".length))));
  if (p.startsWith("/shell/")) return file(res, normalize(join(repo, p)));
  if (p === "/router/__test/sites") return send(res, 200, types[".json"], JSON.stringify(sites));
  if (p === "/router/api/buckets/you/usage") return send(res, 200, types[".json"], JSON.stringify(usage));
  if (p === "/storage/buckets") return send(res, 200, types[".json"], JSON.stringify(buckets));
  if (p.startsWith("/pay/")) return send(res, 200, types[".html"], `<!doctype html><title>Add funds</title><p style="font:16px system-ui;margin:40px">Test stand-in for the payments page (${url.searchParams.get("with") === "crypto" ? "crypto" : "card, Stripe sandbox"}). Nothing is charged here.</p>`);
  if (req.method === "POST" && p === "/router/__test/sites/revoke") { const v = await body(req); sites.granted = sites.granted.filter((s) => s.origin !== v.origin); return send(res, 200, types[".json"], `{"revoked":true}`); }
  if (req.method === "POST" && p === "/router/__test/gateway") { const v = await body(req); sites.providers.push({ name: String(v.name), address: String(v.address), models: "checking…" }); return send(res, 200, types[".json"], `{"added":true}`); }
  if (req.method === "POST" && p === "/router/__test/gateway/remove") { const v = await body(req); sites.providers = sites.providers.filter((g) => g.name !== v.name); return send(res, 200, types[".json"], `{"removed":true}`); }
  send(res, 404, "text/plain", "not found");
}).listen(port, "127.0.0.1", () => console.log(`Dashboard test page: http://127.0.0.1:${port}/dashboard/`));

// The wallet frame stand-in, on its own origin as Payments' frame is.
createServer((req, res) => (new URL(req.url, "http://x").pathname === "/wallet.html" ? send(res, 200, types[".html"], walletPage) : send(res, 404, "text/plain", "not found")))
  .listen(port + 10, "127.0.0.1");
