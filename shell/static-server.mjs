// A repository that is a static site (an index.html and no package.json) has no server of its own. The project page
// starts this one for it, as an ordinary process in the tab's Node: it reads the project's own files and nothing
// else, answers GET and HEAD only, and never a path outside the folder it was given.
/** Folders looked in for index.html, in this order. "" is the repository's root. */
export const ROOTS = Object.freeze(["", "docs", "public", "dist", "build", "www", "site"]);
/** The folder to serve, from the project's file paths: the first of ROOTS that holds an index.html, else null. */
export function rootOf(paths) {
  const have = new Set(paths);
  for (const dir of ROOTS) if (have.has(dir ? `${dir}/index.html` : "index.html")) return dir;
  return null;
}
export const STATIC_PORT = 8080;
/** The server's source, to run as `node -e <this>` in the project's folder. */
export function staticServerCode(dir = "", port = STATIC_PORT) {
  if (!ROOTS.includes(dir)) throw Object.assign(new Error(`${dir} is not a folder this server is started on`), { code: "static.root" });
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Object.assign(new Error(`${port} is not a port`), { code: "static.port" });
  return `const http = require("http"), fs = require("fs"), path = require("path");
const root = path.resolve(${JSON.stringify(dir || ".")});
const TYPES = { ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".map": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif", ".ico": "image/x-icon", ".wasm": "application/wasm", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".mp4": "video/mp4", ".webm": "video/webm" };
const end = (res, status, text) => { res.writeHead(status, { "content-type": "text/plain; charset=utf-8", "x-content-type-options": "nosniff" }); res.end(text); };
http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") return end(res, 405, "only GET and HEAD");
  let asked; try { asked = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { return end(res, 400, "not a path"); }
  if (asked.includes("\0")) return end(res, 400, "not a path");
  let file = path.join(root, path.normalize("/" + asked));
  if (file !== root && !file.startsWith(root + path.sep)) return end(res, 403, "outside the project");
  fs.stat(file, (error, stat) => {
    if (!error && stat.isDirectory()) file = path.join(file, "index.html");
    fs.readFile(file, (failed, bytes) => {
      if (failed) return end(res, 404, "no such file");
      res.writeHead(200, { "content-type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "content-length": bytes.length, "cache-control": "no-store", "x-content-type-options": "nosniff" });
      res.end(req.method === "HEAD" ? undefined : bytes);
    });
  });
}).listen(${port}, () => console.log("serving " + (${JSON.stringify(dir)} || "the project") + " on port ${port}"));
`;
}
