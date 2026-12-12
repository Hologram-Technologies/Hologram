// A local copy of holohub.io with Q in it, for trying Q before the hub takes it. Development only.
//
// Every path is read from https://holohub.io as it is, except:
//   /q/*        Q's panel (shell/q-hub), Prism ID, the prism-code reader (shell/), and Q's kernel holo;
//   /hub.mjs    the hub's page code with one line added: when a model page is drawn, it hands Q the model it drew
//               (`hub:page`). That line is the whole contract the hub needs; until the hub has it, Q reads the path;
//   any page    gets Q's stylesheet and script before </head>;
//   /sw.js      is not served, so the hub's service worker cannot answer pages from its cache without Q.
// Usage: node qhub/tools/serve.mjs [port]   (default 8811)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const UP = "https://holohub.io";
const port = Number(process.argv[2] ?? 8811);
// /q/shell/* is this repository's shell/ (Q's panel, Prism ID, the vendored prism-code reader), served as it is, so
// the panel imports by the same relative paths it will have in the hub. /q/qhub/holohub-q-kernel.holo is the build.
const KERNEL = path.join(repo, "qhub/app/.prism/build/holohub-q-kernel.holo");
const TYPES = { ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".holo": "application/octet-stream", ".wasm": "application/wasm", ".json": "application/json" };
function local(p) {
  if (p === "/q/qhub/holohub-q-kernel.holo") return KERNEL;
  if (!p.startsWith("/q/shell/")) return null;
  const file = path.resolve(repo, "shell", decodeURIComponent(p.slice("/q/shell/".length)));
  return file.startsWith(path.join(repo, "shell") + path.sep) ? file : null;
}
const HOOK_AT = "document.title = `${m.name} · ${chrome.brand}`;";
const HOOK = `${HOOK_AT} document.dispatchEvent(new CustomEvent("hub:page", { detail: { kind: "model", model: m } }));`;
const INJECT = '<link rel="stylesheet" href="/q/shell/q-hub/q.css" /><script type="module" src="/q/shell/q-hub/q.mjs"></script></head>';

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  try {
    const file = local(url.pathname);
    if (file) {
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
      return res.end(await readFile(file));
    }
    if (url.pathname === "/sw.js") { res.writeHead(404); return res.end(); }
    const up = await fetch(UP + url.pathname + url.search, { headers: { accept: req.headers.accept ?? "*/*" }, redirect: "manual" });
    const type = up.headers.get("content-type") ?? "";
    const headers = { "content-type": type || "application/octet-stream", "cache-control": "no-store" };
    if (up.status >= 300 && up.status < 400) { res.writeHead(up.status, { location: (up.headers.get("location") ?? "/").replace(UP, "") }); return res.end(); }
    if (url.pathname === "/hub.mjs") {
      const text = await up.text();
      res.writeHead(up.status, headers);
      return res.end(text.includes(HOOK_AT) ? text.replace(HOOK_AT, HOOK) : text);
    }
    if (type.includes("text/html")) {
      const text = await up.text();
      // A deep link is answered by the hub's 404 page, which draws the route: shown here as the page it is.
      res.writeHead(up.status === 404 ? 200 : up.status, headers);
      return res.end(text.replace("</head>", INJECT));
    }
    res.writeHead(up.status, headers);
    res.end(Buffer.from(await up.arrayBuffer()));
  } catch (error) {
    res.writeHead(502, { "content-type": "text/plain" });
    res.end(String(error?.message ?? error));
  }
}).listen(port, () => console.log(`holohub.io with Q: http://localhost:${port}/`));
