// usage: node judge.mjs      Has the example model's theorems judged by Lean 4.32.2's kernel as WebAssembly: the
// kernel, base library and lowering are prism-code 0.11.14's, as the home page prototype carries them
// (../html-projection/page/prove-worker.mjs, used unchanged and read-only, in the Chromium Playwright already has).
// Known gap, stated by that worker: this LexLean writes semantic-snapshot/4 and the kernel path reads /2; the snapshot
// is relabelled, not converted. The kernel refuses a wrong proof, but that the lowered statement is the one the model
// means has been checked by nobody. Writes example/verdicts.json.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, normalize, extname } from "node:path";
import { keptServe } from "./lib/kept-wasi.mjs";
import { kappa } from "./lib/blake3.mjs";
const require = createRequire(process.env.NODE_GLOBAL_MODULES ?? "/usr/lib/node_modules/"), { chromium } = require("playwright");
const here = (p) => new URL(p, import.meta.url), enc = new TextEncoder(), MODEL = "src/Model.lex.tex";

// The snapshot of the example model, from the same LexLean build.
const files = new Map(readdirSync(here("./model/")).filter((n) => n !== "src").map((n) => [`/${n}`, new Uint8Array(readFileSync(here(`./model/${n}`)))]));
const text = process.argv[2] ? readFileSync(process.argv[2]) : readFileSync(here("./example/Model.lex.tex")); files.set(`/${MODEL}`, new Uint8Array(text));
const kept = await keptServe(await WebAssembly.compile(readFileSync(here("../html-projection/page/lexlean-8cc842abbc.wasm"))), files);
const labels = { [MODEL]: kappa(new Uint8Array(text)) };
const ask = () => JSON.parse(kept.ask({ spec: "lexlean/serve-request/1", files: labels, media_types: ["application/vnd.lexlean.semantic-snapshot+json"], params: {}, id: "s", timing: true }).line);
let a = ask(); if (a.mismatches?.length) { for (const r of a.mismatches) labels[r.path] = r.found; a = ask(); }
const facet = (a.facets ?? []).find((f) => f.body && !f.refused);
if (!facet) { console.error("no snapshot", JSON.stringify(a).slice(0, 1500)); process.exit(1); }

// The home page prototype's folder, served read-only on this machine for the worker's own imports and pinned files.
const root = fileURLToPath(here("../html-projection/page/")), TYPES = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".txt": "text/plain", ".json": "application/json" };
const server = createServer(async (request, response) => { try { const path = decodeURIComponent(new URL(request.url, "http://x").pathname); if (path === "/blank") { response.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>judge</title>"); return; } const file = normalize(join(root, path)); if (!file.startsWith(root)) { response.writeHead(403).end(); return; } const bytes = await readFile(file); response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" }).end(bytes); } catch { response.writeHead(404).end(); } });
await new Promise((r) => server.listen(8397, "127.0.0.1", r));
const browser = await chromium.launch({ headless: true }), page = await browser.newPage();
await page.goto("http://127.0.0.1:8397/blank");
const out = await page.evaluate(({ body, label }) => new Promise((resolve) => {
  const worker = new Worker("/prove-worker.mjs", { type: "module" }), got = {}, t0 = performance.now();
  worker.onmessage = ({ data }) => { if (data.kernel) { got.kernel = data.kernel; worker.postMessage({ prove: { body, seq: 1, kappa: label, model: "holo-apps" } }); } else if (data.proved || data.error) { got.proved = data.proved ?? null; got.error = data.error ?? null; got.wallMs = performance.now() - t0; resolve(got); } };
  worker.onerror = (e) => resolve({ error: String(e.message) });
  worker.postMessage({ open: true });
}), { body: facet.body, label: labels[MODEL] });
await browser.close(); server.close();
writeFileSync(here(process.argv[3] ?? "./example/verdicts.json"), JSON.stringify(out, null, 1));
console.log(out.error ?? "", "kernel opened in", out.kernel?.ms?.toFixed(0), "ms; judged in", out.proved?.ms?.toFixed(0), "ms; refusal:", out.proved?.refusal);
for (const t of out.proved?.theorems ?? []) console.log(`${t.status.startsWith("proved") ? "proved " : "REFUSED"} ${t.name} [${t.proof}] ${t.status.slice(0, 200)}`);
process.exit(0);
