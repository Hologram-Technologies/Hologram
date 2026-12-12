// A local copy of holohub.io in the reader's language, with Q, for trying the words layer before the hub takes it.
// Development only. Every path is read from https://holohub.io as it is, except:
//   /words/*   this folder's web/ (the page module, its stylesheet, the admitted tables);
//   /q/*       Q's panel and kernel, from a checkout of Q's branch (Q_REPO, default: this repository);
//   /hub.mjs   the hub's page code with the hooks the words layer asks of it (see HOOKS below);
//   any page   gets the words layer and Q before </head>; /sw.js is not served.
// Usage: node words/tools/serve.mjs [port]   (default 8812)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const qRepo = path.resolve(process.env.Q_REPO ?? repo);
const web = path.join(repo, "words/web");
const UP = "https://holohub.io";
const port = Number(process.argv[2] ?? 8812);
const TYPES = { ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".holo": "application/octet-stream", ".wasm": "application/wasm", ".json": "application/json" };

function local(p) {
  const inside = (root, rel) => { const f = path.resolve(root, decodeURIComponent(rel)); return f.startsWith(root + path.sep) ? f : null; };
  if (p.startsWith("/words/")) return inside(web, p.slice("/words/".length));
  if (p === "/q/qhub/holohub-q-kernel.holo") return path.join(qRepo, "qhub/app/.prism/build/holohub-q-kernel.holo");
  if (p.startsWith("/q/shell/")) return inside(path.join(qRepo, "shell"), p.slice("/q/shell/".length));
  return null;
}

// What the words layer asks of the hub's page code: three hooks, none of which changes what it draws.
const WORDS = "(globalThis.holohubWords ?? new Promise((r) => addEventListener(\"holohub-words\", () => r(globalThis.holohubWords), { once: true })))";
const HOOKS = [
  // 1. Each screen the site kernel returns passes through the reader's table before anything is drawn.
  ["screens[name] = JSON.parse(decoder.decode(await kernel.dispatch(new Uint8Array([3, i]))));",
   `screens[name] = (await ${WORDS}).screen(JSON.parse(decoder.decode(await kernel.dispatch(new Uint8Array([3, i])))));`],
  // 2. Slots are filled with numbers written for the reader's locale.
  ["const fill = (t, vars) => String(t).replace(/\\{(\\w+)\\}/g, (_, k) => vars[k] ?? \"\");",
   "const fill = (t, vars) => (globalThis.holohubWordsNow ? globalThis.holohubWordsNow.fill(t, vars) : String(t).replace(/\\{(\\w+)\\}/g, (_, k) => vars[k] ?? \"\"));"],
  // 3. Dates in the reader's locale.
  ["toLocaleDateString(\"en\", { month: \"short\", year: \"numeric\", timeZone: \"UTC\" })",
   "toLocaleDateString(globalThis.holohubWordsNow?.locale ?? \"en\", { month: \"short\", year: \"numeric\", timeZone: \"UTC\" })"],
  // Q's own contract with the hub (Q's serve.mjs adds the same line).
  ["document.title = `${m.name} · ${chrome.brand}`;",
   "document.title = `${m.name} · ${chrome.brand}`; document.dispatchEvent(new CustomEvent(\"hub:page\", { detail: { kind: \"model\", model: m } }));"],
];
// What the words layer asks of Q's panel: its own labels (the kernel's view word) through the same table. A chip is
// sent to Q as the question, so it goes in the reader's language, and Q, which reads twelve, answers in it.
const Q_HOOKS = [
  ["if (k === \"chip\") v.chips.push(t); else v[k] = t;",
   "{ const W = globalThis.holohubWordsNow; if (k === \"chip\") v.chips.push(W ? W.plain(t) : t); else v[k] = W ? W.say(t) : t; }"],
];
const INJECT = `<link rel="stylesheet" href="/words/words.css" /><link rel="stylesheet" href="/q/shell/q-hub/q.css" />
<script type="module">
import { start, project } from "/words/words.mjs";
import { blake3Hex } from "/q/shell/vendor/prism-code/src/blake3.mjs";
globalThis.holohubWords = start({ base: new URL("/words/", location.href), blake3Hex }).then((w) => { globalThis.holohubWordsNow = w; project(w); return w; });
dispatchEvent(new Event("holohub-words"));
</script>
<script type="module" src="/q/shell/q-hub/q.mjs"></script></head>`;

const patch = (text, hooks, name) => {
  for (const [from, to] of hooks) {
    if (text.includes(from)) text = text.replace(from, to);
    else console.warn(`${name}: hook not found: ${from.slice(0, 70)}`);
  }
  return text;
};

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  try {
    const file = local(url.pathname);
    if (file) {
      let body = await readFile(file);
      if (url.pathname === "/q/shell/q-hub/q.mjs") body = patch(body.toString("utf8"), Q_HOOKS, "q.mjs");
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
      return res.end(body);
    }
    if (url.pathname === "/sw.js") { res.writeHead(404); return res.end(); }
    const up = await fetch(UP + url.pathname + url.search, { headers: { accept: req.headers.accept ?? "*/*" }, redirect: "manual" });
    const type = up.headers.get("content-type") ?? "";
    const headers = { "content-type": type || "application/octet-stream", "cache-control": "no-store" };
    if (up.status >= 300 && up.status < 400) { res.writeHead(up.status, { location: (up.headers.get("location") ?? "/").replace(UP, "") }); return res.end(); }
    if (url.pathname === "/hub.mjs") { res.writeHead(up.status, headers); return res.end(patch(await up.text(), HOOKS, "hub.mjs")); }
    if (type.includes("text/html")) {
      res.writeHead(up.status === 404 ? 200 : up.status, headers);
      return res.end((await up.text()).replace("</head>", INJECT));
    }
    res.writeHead(up.status, headers);
    res.end(Buffer.from(await up.arrayBuffer()));
  } catch (error) {
    res.writeHead(502, { "content-type": "text/plain" });
    res.end(String(error?.message ?? error));
  }
}).listen(port, () => console.log(`holohub.io in the reader's language: http://localhost:${port}/`));
