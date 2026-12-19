// TEST ONLY: the Dashboard on 127.0.0.1 with made-up records standing in for the router, payments and storage.
// node services/dashboard/test/serve.mjs [port]   then open http://127.0.0.1:<port>/dashboard/
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const dashboard = join(here, "..");
const repo = join(dashboard, "..", "..");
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
  usage.push({ at, model, provider, app: apps[Math.floor(rand() * apps.length)], key: keys[Math.floor(rand() * keys.length)], cost: Math.floor(((input + output) * price) / 1000), in: input, out: output, cached, ttft: 80 + Math.floor(rand() * 600), tps: 20 + Math.floor(rand() * 90), checked: price === 0 ? "recomputed" : rand() < 0.5 ? "checkable" : "unchecked", finish: rand() < 0.94 ? "stop" : "length", paid: price === 0 ? "free" : provider === "Featherless" ? "own" : "wallet" });
}
usage.sort((a, b) => a.at - b.at);
const sites = { granted: [{ name: "Notes", origin: "https://notes.example", kind: "site", since: now - 20 * 86400 }, { name: "My agent", origin: "https://agent.example", kind: "site", since: now - 3 * 86400 }], providers: [{ name: "Feather", address: "https://api.feather.example/v1", models: "2 models" }] };
// The wallet frame stand-in speaks Payments' envelope ({type, id} asked; wallet/receipts answered), and opens its own
// sheet when its address asks for one (&with=card, &with=crypto, &edit=limits), as Payments' wallet.html does.
// node test/serve.mjs 8790 --wallet <url> uses Payments' real local wallet instead.
const apiKeys = [{ label: "hh_sk_...9f2c", name: "Notes app", hash: "Notes", created_at: new Date(Date.now() - 20 * 86400000).toISOString(), limit: 10, limit_remaining: 9.96, usage: 0.04, disabled: false }];
const walletArg = process.argv.indexOf("--wallet");
const realWallet = walletArg > 0 ? process.argv[walletArg + 1] : null;
// --terms <checkout>: the Terms session's checkout, whose services/legal module draws "Your terms" (its own LexLean holo).
const termsArg = process.argv.indexOf("--terms");
const termsRepo = termsArg > 0 ? process.argv[termsArg + 1] : null;
const walletPage = `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:14px system-ui;color:#f6f5f4}.s{background:#1e1c1b;border:1px solid #ffffff22;border-radius:14px;padding:18px}button{margin-top:12px;padding:8px 14px;border-radius:10px;border:0;background:#e93b01;color:#fff}input{width:100%;padding:8px;margin-top:6px;border-radius:8px;border:1px solid #ffffff33;background:#0003;color:#fff;box-sizing:border-box}</style>
<div class="s" id="s" hidden><b id="t"></b><p id="p"></p><label id="l" hidden>Most per day ($)<input id="d"></label><button id="ok">Done</button></div>
<script>
const PARENT = "http://127.0.0.1:${port}";
const q = new URLSearchParams(location.search);
const state = JSON.parse(localStorage.getItem("w2") || "null") || { balance: 18420000, spentToday: 310000, limits: { per_payment: 1000000, per_day: 5000000, ask_above: 250000 },
  receipts: [{ receipt: "blake3:68b5", provider: "Feather", amount: 4200, paidBy: "session", ref: "session:s1:4200", at: ${now - 3600}, verified: true },
             { receipt: null, provider: "Feather", amount: 100000, paidBy: "fee", ref: "0x4be81f09aa71c3d2", at: ${now - 2 * 86400 + 60}, verified: false },
             { receipt: "blake3:91c0", provider: "Feather", amount: 2000000, paidBy: "wallet", ref: "0x9f3a1c2e7b44d1aa", at: ${now - 2 * 86400}, verified: true }] };
const save = () => localStorage.setItem("w2", JSON.stringify(state));
const up = (m) => parent.postMessage(m, PARENT);
addEventListener("message", (e) => {
  if (e.origin !== PARENT || e.source !== parent) return;
  const { type, id } = e.data || {};
  if (type === "hologram.wallet/1") up({ type, id, wallet: { balance: state.balance, spentToday: state.spentToday, limits: state.limits } });
  if (type === "hologram.receipts/1") up({ type, id, receipts: state.receipts });
});
let limits = false;
function show(sheet) {
  limits = sheet === "limits";
  document.getElementById("t").textContent = limits ? "Change limits (test wallet)" : "Add funds (test wallet)";
  document.getElementById("p").textContent = limits ? "The real wallet will ask for your passkey before raising a limit." : "Card top-up is off in the sandbox. Send test USDC to your wallet address.";
  document.getElementById("l").hidden = !limits; document.getElementById("d").value = (state.limits.per_day / 1e6).toFixed(2);
  document.getElementById("s").hidden = false; up({ type: "hologram.frame/1", height: limits ? 240 : 190 });
}
addEventListener("message", (e) => { if (e.origin === PARENT && e.source === parent && e.data?.type === "hologram.open/1") show(e.data.sheet); });
addEventListener("load", () => up({ type: "hologram.frame/1", height: 0 }));
document.getElementById("ok").onclick = () => {
  if (limits) { state.limits.per_day = Math.round(Number(document.getElementById("d").value) * 1e6); save(); }
  document.getElementById("s").hidden = true;
  up({ type: "hologram.frame/1", height: 0 });
};
</script>`;
const traces = [];
const chats = [{ path: "2026-12-12/trip-plan.json", size: 4_210 }, { path: "2026-12-11/code-review.json", size: 18_400 }, { path: "2026-12-09/recipe.json", size: 2_050 }];
const catalogue = [
  { id: "qwen/qwen3-8b", name: "Qwen3 8B", context_length: 32768, pricing: { prompt: "0", completion: "0" } },
  { id: "meta-llama/llama-3.1-70b-instruct", name: "Llama 3.1 70B Instruct", context_length: 131072, pricing: { prompt: "0.00000052", completion: "0.00000075" } },
  { id: "feather/mistral-nemo", name: "Mistral Nemo", context_length: 128000, pricing: { prompt: "-1", completion: "-1" } },
];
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
  if (p === "/dashboard/") {
    // ?driver=1 adds the test machine driver before the page's own script, as the Hologram app would give its own.
    // ?wallet=1 adds a test wallet that signs with a public documentation key.
    const extras = [url.searchParams.get("driver") === "1" && "/dashboard/machines-standin.mjs", url.searchParams.get("wallet") === "1" && "/dashboard/wallet-standin.mjs"].filter(Boolean);
    if (!extras.length) return file(res, join(dashboard, "web", "index.html"));
    const page = await readFile(join(dashboard, "web", "index.html"), "utf8");
    return send(res, 200, types[".html"], page.replace("<script", `${extras.map((s) => `<script type="module" src="${s}"></script>`).join("")}<script`));
  }
  if (termsRepo && p === "/terms/terms.holo") return file(res, join(termsRepo, "terms", "app", ".prism", "build", "holohub-terms.holo"));
  if (termsRepo && p.startsWith("/terms/vendor/prism-code/src/")) return file(res, normalize(join(repo, "hosts", "web", "vendor", "prism-code", "src", p.slice("/terms/vendor/prism-code/src/".length))));
  if (termsRepo && p === "/terms/vendor/prism-id.mjs") return file(res, join(termsRepo, "hosts", "web", "frame", "source", "identity", "prism-id.mjs"));
  if (termsRepo && p.startsWith("/terms/")) return file(res, normalize(join(termsRepo, "terms", "web", p.slice("/terms/".length))));
  if (p === "/dashboard/wallet-standin.mjs") return file(res, join(here, "wallet-standin.mjs"));
  if (p === "/dashboard/machines-standin.mjs") return file(res, join(here, "machines-standin.mjs"));
  if (p === "/dashboard/dashboard.mjs" || p === "/dashboard/worker.mjs" || p === "/dashboard/wallet-sign-in.mjs") return file(res, join(dashboard, "web", p.slice("/dashboard/".length)));
  if (p === "/dashboard/account.mjs") return file(res, join(here, "account-standin.mjs"));
  if (p === "/dashboard/qr.mjs") return file(res, join(repo, "hosts", "web", "qr.mjs"));
  // The one hub project's holo: named accounts.holo until the keeper renames it hub.holo.
  if (p === "/dashboard/hub.holo") {
    const built = join(repo, "model", "network", "hub", "app", ".prism", "build");
    return file(res, existsSync(join(built, "hub.holo")) ? join(built, "hub.holo") : join(built, "accounts.holo"));
  }
  if (p === "/dashboard/sources.json") {
    const o = `http://127.0.0.1:${port}`;
    return send(res, 200, types[".json"], JSON.stringify({ router: `${o}/router/`, sites: `${o}/router/__test/sites`, usage: `${o}/router/api/buckets/you/usage`, pay: `${o}/pay/`, walletFrame: realWallet ?? `http://127.0.0.1:${port + 10}/wallet.html?view=pay`, keys: `${o}/router/api/v1/keys`, buckets: `${o}/router/api/buckets/you`, terms: termsRepo ? `${o}/terms/terms-section.mjs` : null }));
  }
  if (p.startsWith("/dashboard/vendor/")) return file(res, normalize(join(repo, "hosts", "web", "vendor", p.slice("/dashboard/vendor/".length))));
  if (p.startsWith("/shell/")) return file(res, normalize(join(repo, "hosts", "web", p.slice("/shell/".length))));
  if (p === "/router/__test/sites") return send(res, 200, types[".json"], JSON.stringify(sites));
  if (p === "/router/api/v1/keys" && req.method === "POST") {
    const sent = await body(req);
    const secret = `hh_sk_test_${Math.random().toString(36).slice(2, 14)}`;
    const entry = { label: `hh_sk_...${secret.slice(-4)}`, name: sent.name ?? "", hash: `h${Date.now()}`, created_at: new Date().toISOString(), limit: sent.limit ?? null, limit_remaining: sent.limit ?? null, usage: 0, disabled: false };
    apiKeys.push(entry);
    return send(res, 201, types[".json"], JSON.stringify({ data: entry, key: secret }));
  }
  if (p.startsWith("/router/api/v1/keys/") && req.method === "DELETE") {
    const hash = decodeURIComponent(p.slice("/router/api/v1/keys/".length));
    const i = apiKeys.findIndex((k) => k.hash === hash);
    if (i < 0) return send(res, 404, types[".json"], JSON.stringify({ error: { message: "No such key" } }));
    apiKeys.splice(i, 1);
    return send(res, 200, types[".json"], JSON.stringify({ deleted: true, propagation_seconds: 0 }));
  }
  if (p === "/router/api/v1/keys") return send(res, 200, types[".json"], JSON.stringify({ data: apiKeys }));
  if (p === "/router/api/buckets/you/usage") return send(res, 200, types[".json"], JSON.stringify(usage));
  // The router's bucket routes (Hugging Face's shape): the person's chats, kept on this device.
  if (p === "/router/api/buckets/you") return send(res, 200, types[".json"], JSON.stringify(chats.length ? [{ id: "you/chats", author: "you", private: true, createdAt: new Date((now - 3600) * 1000).toISOString(), size: chats.reduce((n, c) => n + c.size, 0), totalFiles: chats.length, repoType: "bucket", kept: "this device" }] : []));
  if (p === "/router/api/buckets/you/chats/tree") return send(res, 200, types[".json"], JSON.stringify(chats.map((c) => ({ type: "file", path: c.path, size: c.size, xetHash: "" }))));
  if (p.startsWith("/router/buckets/you/chats/resolve/main/")) { const f = chats.find((c) => c.path === p.slice("/router/buckets/you/chats/resolve/main/".length)); return f ? send(res, 200, "application/json", JSON.stringify({ chat: f.path })) : send(res, 404, "text/plain", "not found"); }
  if (req.method === "POST" && p === "/router/__test/forget") { chats.length = 0; return send(res, 200, types[".json"], `{"forgotten":true}`); }
  // A destination for traces, and one more request on demand, so Observability can be walked end to end.
  if (req.method === "POST" && p === "/__test/traces") { traces.push(await body(req)); return send(res, 200, types[".json"], `{"ok":true}`); }
  if (p === "/__test/traces") return send(res, 200, types[".json"], JSON.stringify(traces));
  if (req.method === "POST" && p === "/__test/request") { usage.push({ ...usage[usage.length - 1], at: Math.floor(Date.now() / 1000), model: "qwen/qwen3-8b" }); return send(res, 200, types[".json"], `{"ok":true}`); }
  if (p === "/router/api/v1/models") return send(res, 200, types[".json"], JSON.stringify({ data: catalogue, total_count: catalogue.length, links: { next: null } }));
  if (p.startsWith("/pay/")) return send(res, 200, types[".html"], `<!doctype html><title>Add funds</title><p style="font:16px system-ui;margin:40px">Test stand-in for the payments page (${url.searchParams.get("with") === "crypto" ? "crypto" : "card, Stripe sandbox"}). Nothing is charged here.</p>`);
  if (req.method === "POST" && p === "/router/__test/sites/revoke") { const v = await body(req); sites.granted = sites.granted.filter((s) => s.origin !== v.origin); return send(res, 200, types[".json"], `{"revoked":true}`); }
  if (req.method === "POST" && p === "/router/__test/gateway") { const v = await body(req); sites.providers.push({ name: String(v.name), address: String(v.address), models: "checking…" }); return send(res, 200, types[".json"], `{"added":true}`); }
  if (req.method === "POST" && p === "/router/__test/gateway/remove") { const v = await body(req); sites.providers = sites.providers.filter((g) => g.name !== v.name); return send(res, 200, types[".json"], `{"removed":true}`); }
  send(res, 404, "text/plain", "not found");
}).listen(port, "127.0.0.1", () => console.log(`Dashboard test page: http://127.0.0.1:${port}/dashboard/`));

// The wallet frame stand-in, on its own origin as Payments' frame is.
createServer((req, res) => (new URL(req.url, "http://x").pathname === "/wallet.html" ? send(res, 200, types[".html"], walletPage) : send(res, 404, "text/plain", "not found")))
  .listen(port + 10, "127.0.0.1");
