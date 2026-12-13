// The shell on this machine, with previews, from one listener and no other host:
//   node dev-serve.mjs [port]      (default 4173 on 127.0.0.1)
// http://localhost:<port>/ answers with the shell's own files, as any static host would. Every other name under
// localhost (<id>--<port>.localhost:<port>, each its own origin in Chromium, Firefox and WebKit) answers as a preview
// host does (preview/route.mjs): the same few pinned files and nothing else. So the listener that serves the shell is
// its own preview zone, `localhost:<port>`, and project.mjs uses it when the page is on loopback and names no other.
// Nothing here runs an app or sees its traffic: the tab answers its previews itself (preview-host.mjs).
import { readdir, readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { route } from "./preview/route.mjs";

const TYPES = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".wasm": "application/wasm", ".txt": "text/plain; charset=utf-8", ".tex": "text/plain; charset=utf-8", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
/** True for a name under localhost (a preview origin), false for localhost itself or an address. */
export const isPreviewHost = (host) => /^[a-z0-9-]+(\.[a-z0-9-]+)*\.localhost(:\d+)?$/i.test(String(host ?? "")) && !isPageHost(host);
/** True for page.<κ>.localhost, a shell page given an origin of its own (the catalogue's): answered with the shell's files. */
export const isPageHost = (host) => /^page\.[a-z2-7]{52}\.localhost(:\d+)?$/i.test(String(host ?? ""));

/** True when a source module in the shell's folder changed after this bundle was built. */
async function stale(base, bundle) {
  const built = (await stat(bundle).catch(() => null))?.mtimeMs;
  if (!built) return false;
  for (const name of await readdir(base)) {
    if (!/\.mjs$/.test(name) || name.endsWith(".bundle.mjs")) continue;
    if ((await stat(resolve(base, name)).catch(() => null))?.mtimeMs > built) return true;
  }
  return false;
}

/** Starts the listener; gives { server, port, zone }. */
export async function serveShell({ port = 4173, host = "127.0.0.1", root = fileURLToPath(new URL(".", import.meta.url)) } = {}) {
  const base = resolve(root), site = new URL("./preview/site", import.meta.url);
  const server = createServer(async (request, response) => {
    try {
      if (request.method !== "GET" && request.method !== "HEAD") { response.writeHead(405, { allow: "GET, HEAD" }).end(); return; }
      const pathname = decodeURIComponent(new URL(request.url, "http://x").pathname);
      let status = 200, headers, body;
      if (isPreviewHost(request.headers.host)) {
        const answer = route(pathname);
        body = await readFile(new URL(`${site.href}${answer.file}`)); status = answer.status; headers = answer.headers;
      } else {
        let file = resolve(base, `.${pathname}`);
        if (file !== base && !file.startsWith(base + sep)) { response.writeHead(403).end(); return; }
        if ((await stat(file).catch(() => null))?.isDirectory()) file = resolve(file, "index.html");
        // The frame bundle, when older than any module beside it, is not served: the page then takes its modules, which are
        // current. Only it has that fallback; the workers' bundles are always served.
        if (/[\\/]window-frame\.bundle\.mjs$/.test(file) && await stale(base, file)) { response.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("stale bundle"); return; }
        body = await readFile(file).catch(() => null);
        if (body === null) { response.writeHead(404, { "content-type": "text/plain; charset=utf-8" }).end("not found"); return; }
        headers = { "content-type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-cache", "x-content-type-options": "nosniff" };
      }
      response.writeHead(status, { ...headers, "content-length": body.length });
      response.end(request.method === "HEAD" ? undefined : body);
    } catch { if (!response.headersSent) response.writeHead(400); response.end(); }
  });
  await new Promise((done) => server.listen(port, host, done));
  const given = server.address().port;
  return { server, port: given, zone: `localhost:${given}` };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { port, zone } = await serveShell({ port: Number(process.argv[2] ?? 4173) });
  console.log(`shell at http://localhost:${port}/ ; previews at every other name under ${zone}`);
}
