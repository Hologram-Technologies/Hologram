// A static server for the bench pages. Serves tools/bench/pages/ at /, the fetched @webcontainer/api at
// /webcontainer-api/ and the Holospace shell at /hosts/web/. Everything is cross-origin isolated (COOP same-origin,
// COEP require-corp), as WebContainers requires, except under /plain/, which serves the same files with no such
// headers, as Holospace runs.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { CACHE } from "./fetch.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const SHELL = join(here, "..", "..", "shell");

export function serve({ port = 0, isolated = true } = {}) {
  const server = createServer(async (request, response) => {
    let path = decodeURIComponent(new URL(request.url, "http://x").pathname);
    const plain = path.startsWith("/plain/");
    if (plain) path = path.slice("/plain".length);
    const [root, rest] = path.startsWith("/webcontainer-api/") ? [CACHE, path.slice("/webcontainer-api/".length)]
      : path.startsWith("/hosts/web/") ? [SHELL, path.slice("/hosts/web/".length)]
      : [join(here, "pages"), path.slice(1) || "index.html"];
    const file = normalize(join(root, rest));
    if (!file.startsWith(root)) { response.writeHead(403).end(); return; }
    try {
      const body = await readFile(file);
      const headers = { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" };
      if (isolated && !plain) Object.assign(headers, { "cross-origin-opener-policy": "same-origin", "cross-origin-embedder-policy": "require-corp" });
      response.writeHead(200, headers).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` })));
}
