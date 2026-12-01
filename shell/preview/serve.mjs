// A preview host on any machine: the preview site (site/) at every address of a zone, as route.mjs says. For a zone of
// your own (a wildcard DNS name and certificate in front of it), or this machine's loopback, where every
// <name>.localhost is its own origin in Chromium, Firefox and WebKit:
//   node preview/serve.mjs [port] [host]      (default 8788 on 127.0.0.1; zone localhost:8788, scheme http)
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { route } from "./route.mjs";

/** Starts a host; gives { server, port, zone } (zone as @holospace/api's `preview.zones` takes it, for loopback). */
export async function servePreview({ port = 8788, host = "127.0.0.1" } = {}) {
  const site = new URL("./site", import.meta.url);
  const cache = new Map();
  const server = createServer(async (request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") { response.writeHead(405, { allow: "GET, HEAD" }).end(); return; }
    const answer = route(new URL(request.url, "http://x").pathname);
    let body = cache.get(answer.file);
    if (!body) { body = await readFile(new URL(`${site.href}${answer.file}`)); cache.set(answer.file, body); }
    response.writeHead(answer.status, { ...answer.headers, "content-length": body.length });
    response.end(request.method === "HEAD" ? undefined : body);
  });
  await new Promise((resolve) => server.listen(port, host, resolve));
  const given = server.address().port;
  return { server, port: given, zone: `localhost:${given}` };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { port, zone } = await servePreview({ port: Number(process.argv[2] ?? 8788), host: process.argv[3] ?? "127.0.0.1" });
  console.log(`preview host on port ${port}: zone ${zone}, scheme http (every <id>--<port>.${zone} is a preview origin)`);
}
