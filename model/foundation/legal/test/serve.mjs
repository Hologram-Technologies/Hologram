// TEST ONLY: "Your terms" inside the Dashboard's own test page, with stand-in providers, on 127.0.0.1.
//   node model/foundation/legal/test/serve.mjs <port> <dashboard test server origin> <prism-code src folder>
// Everything under /dashboard/ is the Dashboard's test server, passed through; its page gets one extra script
// (glue.mjs) standing in for the "Your terms" nav item the Dashboard session is asked to add.
// Providers here are stand-ins: feather.example signs the person's terms with its own Prism ID; the others only
// publish a data policy, or nothing. /try/ is a "Run a model" page: it calls check() before any prompt is sent, and
// /providers/received lists every prompt a provider actually got, so a refused one can be shown to have got nothing.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const terms = join(here, "..");
const repo = join(terms, "..", "..", "..");
const port = Number(process.argv[2] ?? 8765);
const dashboard = process.argv[3] ?? "http://127.0.0.1:8761";
const prismSrc = process.argv[4];
const { createPrism, signAction } = await import(new URL("../../../../hosts/web/frame/source/identity/prism-id.mjs", import.meta.url).href);
const types = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".holo": "application/octet-stream", ".css": "text/css" };
const send = (res, status, type, body) => { res.writeHead(status, { "content-type": type, "cache-control": "no-store" }); res.end(body); };
const body = (req) => new Promise((ok) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => { try { ok(JSON.parse(b || "{}")); } catch { ok({}); } }); });
async function file(res, path) { try { send(res, 200, types[extname(path)] ?? "application/octet-stream", await readFile(path)); } catch { send(res, 404, "text/plain", "not found"); } }

// Stand-in providers. feather.example holds its own Prism ID and signs the person's terms when asked.
const feather = await createPrism({ deviceClass: "native", protection: "software" });
let featherAgreement = null;
const PROVIDERS = [
  { name: "feather.example", label: "Feather", role: "Compute provider", kind: "infer" },
  { name: "swift.example", label: "Swift", role: "Compute provider", kind: "infer", terms: { policy: { train: 0, keep: 0, log: 1, share: 0, track: 0, copy: 1 } } },
  { name: "bulk.example", label: "Bulk", role: "Compute provider", kind: "infer", terms: { policy: { train: 1, keep: 1, log: 1, share: 0, track: 0, copy: 0 } } },
  { name: "quiet.example", label: "Quiet", role: "Compute provider", kind: "infer" },
  { name: "q", label: "Q", role: "Your assistant on holohub", kind: "q-read", terms: { policy: { train: 0, keep: 0, log: 0, share: 0, track: 0, copy: 1 } } },
];
const rows = () => PROVIDERS.map((p) => (p.name === "feather.example" && featherAgreement ? { ...p, terms: { agreement: featherAgreement } } : p));
const received = [];

createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  const p = decodeURIComponent(url.pathname);
  if (p.includes("..")) return send(res, 400, "text/plain", "no");
  if (p === "/") { res.writeHead(302, { location: "/dashboard/#/terms" }); return res.end(); }
  if (p === "/dashboard/") {
    const html = await (await fetch(`${dashboard}/dashboard/`)).text();
    return send(res, 200, types[".html"], html.replace("</body>", `<script type="module" src="/terms/glue.mjs"></script>\n</body>`));
  }
  if (p === "/terms/glue.mjs") return file(res, join(here, "glue.mjs"));
  if (p === "/terms/terms.holo") return file(res, join(terms, "app", ".prism", "build", "holohub-terms.holo"));
  if (p.startsWith("/terms/vendor/prism-code/src/")) return file(res, normalize(join(prismSrc, p.slice("/terms/vendor/prism-code/src/".length))));
  if (p === "/terms/vendor/prism-id.mjs") return file(res, join(repo, "hosts", "web", "frame", "source", "identity", "prism-id.mjs"));
  if (p.startsWith("/terms/")) return file(res, normalize(join(repo, "services", "legal", p.slice("/terms/".length))));
  if (p === "/try/" || p === "/try/try.mjs") return file(res, join(here, p === "/try/" ? "try.html" : "try.mjs"));
  if (p === "/providers") return send(res, 200, types[".json"], JSON.stringify(rows()));
  if (p === "/providers/received") return send(res, 200, types[".json"], JSON.stringify(received));
  if (p === "/providers/feather.example/agree" && req.method === "POST") {
    // Feather reads what it is asked to sign, and signs only an agreement in its own name, basis signed, that does
    // nothing the record says it does not do. Its copy is kept here; the person keeps theirs.
    const { record } = await body(req);
    const ok = typeof record === "string" && record.startsWith("hologram.terms-agreement/1\n") && / feather\.example\n/.test(record) && /\nbasis signed\n/.test(record);
    if (!ok) return send(res, 400, types[".json"], JSON.stringify({ error: "not an agreement Feather can sign" }));
    const { blake3Hex } = await import(new URL(`file:///${prismSrc.replace(/\\/g, "/")}/blake3.mjs`).href);
    const kappa = `blake3:${blake3Hex(new TextEncoder().encode(record))}`;
    const envelope = await signAction(feather, "terms.agree", { kappa, record }, { now: Date.now(), audience: "holohub.io" });
    featherAgreement = { prism: feather.prism, records: [...feather.log.values()], envelope };
    return send(res, 200, types[".json"], JSON.stringify(featherAgreement));
  }
  if (p.startsWith("/providers/") && p.endsWith("/run") && req.method === "POST") {
    const name = p.split("/")[2];
    const { prompt } = await body(req);
    received.push({ at: Date.now(), provider: name, prompt });
    return send(res, 200, types[".json"], JSON.stringify({ reply: `(${name} stand-in) You said: ${String(prompt).slice(0, 200)}` }));
  }
  // Everything else is the Dashboard's test server.
  try {
    const r = await fetch(`${dashboard}${req.url}`, { method: req.method, headers: { "content-type": req.headers["content-type"] ?? "application/json" }, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.from(JSON.stringify(await body(req))) });
    res.writeHead(r.status, { "content-type": r.headers.get("content-type") ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch { send(res, 502, "text/plain", "dashboard test server not running"); }
}).listen(port, "127.0.0.1", () => console.log(`Your terms test page: http://127.0.0.1:${port}/dashboard/#/terms  and  http://127.0.0.1:${port}/try/`));
