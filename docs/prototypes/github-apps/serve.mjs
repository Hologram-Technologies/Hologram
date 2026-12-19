// Three plain static servers on this machine only, standing in for three origins. usage: node serve.mjs [port]
//   port      the Hologram page (index.html, apps.mjs, lib/, model/, rules.lex.txt, /lexlean.wasm)
//   port + 1  the app origin: boot.html, boot.mjs, app-sw.js and lib/blake3.mjs only. It serves no app file. Under /run/ it answers only with the stage page (origin/stage.html), for a browser with no service worker:
//             an app's files are answered by the service worker from checked pieces, or not at all.
//   port + 2  the engine's origin (origin/engine.mjs): it reads GitHub and decides; no app is ever served from it,
//             so no app's script can reach it. It frames only the app origin's door.
// No server builds, runs or stores anything for an app. Nothing is cached by header.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, normalize, extname } from "node:path";
const root = fileURLToPath(new URL(".", import.meta.url)), port = Number(process.argv[2] ?? process.env.PORT ?? 8394);
const TYPES = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".txt": "text/plain; charset=utf-8", ".toml": "text/plain; charset=utf-8", ".lock": "text/plain; charset=utf-8", ".wasm": "application/wasm" };
const send = (response, bytes, file, policy) => { response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "content-length": bytes.length, "cache-control": "no-store", "x-content-type-options": "nosniff", "content-security-policy": policy, "cross-origin-opener-policy": "same-origin", "cross-origin-embedder-policy": "credentialless", "cross-origin-resource-policy": "cross-origin" }); response.end(bytes); };

const PAGE = `default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: https://avatars.githubusercontent.com https://raw.githubusercontent.com; connect-src 'self' https:; frame-src http://127.0.0.1:${port + 1} http://127.0.0.1:${port + 2} http://127.0.0.1:${port + 3}; form-action 'none'; base-uri 'none'; object-src 'none'`;
createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, "http://x").pathname);
    const file = path === "/lexlean.wasm" ? fileURLToPath(new URL("../html-projection/page/lexlean-8cc842abbc.wasm", import.meta.url)) : normalize(join(root, path === "/" ? "index.html" : path));
    if (path !== "/lexlean.wasm" && !file.startsWith(root)) { response.writeHead(403).end(); return; }
    send(response, await readFile(file), file, PAGE);
  } catch { response.writeHead(404).end(); }
}).listen(port, "127.0.0.1", () => console.log(`holo-apps page on http://127.0.0.1:${port}/ ; app origin on http://127.0.0.1:${port + 1}/`));

const ORIGIN = new Map([["/boot.html", "origin/boot.html"], ["/boot.mjs", "origin/boot.mjs"], ["/app-sw.js", "origin/app-sw.js"], ["/stage.mjs", "origin/stage.mjs"], ["/lib/blake3.mjs", "lib/blake3.mjs"]]);
// the engine: search and open run in this third origin, not in the Hologram page and not beside any app
// the builder: a fourth origin, where an app's install and build run; it serves the shell copy (read-only) and nothing of the engine's
const BUILDER = new Map([["/hosts/web/", "shell-built/"], ["/builder.html", "origin/builder.html"], ["/builder.mjs", "origin/builder.mjs"], ["/build.mjs", "build.mjs"], ["/plan.mjs", "plan.mjs"], ["/lib/blake3.mjs", "lib/blake3.mjs"]]);
const ENGINE = new Map([["/libs.mjs", "libs.mjs"], ["/model.mjs", "model.mjs"], ["/lib/kept-wasi.mjs", "lib/kept-wasi.mjs"], ["/lib/erase.mjs", "lib/erase.mjs"], ["/lib/kappa.mjs", "lib/kappa.mjs"], ["/rules.lex.txt", "rules.lex.txt"], ["/lexlean.wasm", "../html-projection/page/lexlean-8cc842abbc.wasm"],
  ...["lexlean.toml", "lakefile.toml", "lean-toolchain", "lexlean.lock", "lake-manifest.json"].map((n) => [`/model/${n}`, `model/${n}`]), ["/lib/blake3.mjs", "lib/blake3.mjs"], ["/engine.html", "origin/engine.html"], ["/engine.mjs", "origin/engine.mjs"], ["/import.mjs", "import.mjs"], ["/decide.mjs", "decide.mjs"], ["/lib/ts-runtime.mjs", "lib/ts-runtime.mjs"], ["/rules.projected.mjs", "rules.projected.mjs"], ["/rules-pin.json", "example/rules-once.json"]]);
// Pages that may frame this origin: this prototype's own page, and the home page prototype where it is served.
const serve = (files, at, policy, stage) => createServer(async (request, response) => {
  try {
    const path = new URL(request.url, "http://x").pathname, staged = stage && new RegExp("^/run/[0-9a-f]{64}/").test(path), name = staged ? "origin/stage.html" : files.get(path) ?? (files.has("/hosts/web/") && path.startsWith("/hosts/web/") && !path.includes("..") ? `shell-built/${path.slice(7)}` : undefined);
    if (!name) { response.writeHead(404, { "content-type": "text/plain" }).end("this origin serves no file here; an app's files come from checked pieces"); return; }
    send(response, await readFile(join(root, name)), name, staged ? stage : policy);
  } catch { response.writeHead(404).end(); }
}).listen(at, "127.0.0.1");
const HOSTS = [`http://127.0.0.1:${port}`, "http://localhost:8765", "http://127.0.0.1:8765"].join(" ");
// the app origin may be framed by the pages and, for its door, by the engine inside them
serve(ORIGIN, port + 1, `default-src 'none'; script-src 'self'; connect-src 'self' https://api.github.com https://raw.githubusercontent.com; worker-src 'self'; frame-ancestors ${HOSTS} http://127.0.0.1:${port + 2}; base-uri 'none'; object-src 'none'`,
  // the stage page, for a browser with no service worker: the app's document inherits this policy. Requests (connect-src) may
  // go to https here, and the stage narrows that in each app's page to the hosts the app's model lists; nothing else reaches outside.
  `default-src 'self' blob: data: 'unsafe-inline' 'unsafe-eval'; connect-src 'self' blob: data: https:; frame-src blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors ${HOSTS}`);
serve(ENGINE, port + 2, `default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; connect-src 'self' https:; frame-src http://127.0.0.1:${port + 1} http://127.0.0.1:${port + 3}; frame-ancestors ${HOSTS}; base-uri 'none'; object-src 'none'`);
serve(BUILDER, port + 3, `default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval' 'unsafe-eval'; worker-src 'self' blob:; connect-src 'self' https: blob: data:; frame-ancestors ${HOSTS} http://127.0.0.1:${port + 2}; base-uri 'none'; object-src 'none'`);
