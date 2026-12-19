// A local server for the voice test page (voice.html): serves hosts/web/ on 127.0.0.1 with the page cross-origin isolated
// (COOP and COEP, D22's opt-in), so WebAssembly takes threads. For trying the loop on this machine only.
// Usage: node voice-dev.mjs [port]
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("./", import.meta.url));
const port = Number(process.argv[2] ?? 4318);
const TYPES = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".css": "text/css" };
createServer(async (request, response) => {
  response.setHeader("cross-origin-opener-policy", "same-origin");
  response.setHeader("cross-origin-embedder-policy", "require-corp");
  response.setHeader("cross-origin-resource-policy", "same-origin");
  try {
    let path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    if (path === "/") path = "/voice.html";
    const file = resolve(root, "." + path);
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) return response.writeHead(403).end();
    const info = await stat(file);
    response.setHeader("content-type", TYPES[extname(file)] ?? "application/octet-stream");
    response.setHeader("content-length", info.size);
    if (request.method === "HEAD") return response.end();
    response.end(await readFile(file));
  } catch { response.writeHead(404).end(); }
}).listen(port, "127.0.0.1", () => console.log(`voice test page: http://127.0.0.1:${port}/`));
