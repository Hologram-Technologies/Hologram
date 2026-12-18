// kappa-site-build.mjs (Node): what a publish job writes to every mirror for a site object (kappa-site.mjs).
//
// loaderFiles gives the loader: the service worker as one classic script at the root, kappa-site-sw.js (kappa-site-sw.mjs
// and all it imports, joined by the shell's pinned bundler), so its scope is the whole mirror, and index.html and 404.html as the loader page (a static host answers unknown paths with 404.html,
// so a first visit to any page also reaches the loader). The page registers the worker with the pinned channel and the
// known mirrors, then reloads once; from then on every page comes from the checked site object.
//
// Every mirror gets the same files, so any of them can be the address a person opens.
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { mirrorFiles, packRules } from "./kappa-site.mjs";
import { ours } from "./kappa-decide.mjs";

const enc = new TextEncoder();
const HERE = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

/**
 * The service worker as one classic script: kappa-site-sw.mjs and everything it imports, joined by the bundler this
 * shell pins (bundle.mjs: its esbuild and its list of Node-only modules, read from that file so there is one pin), as an
 * immediately run function. A browser that runs no module service worker (Firefox before it did) runs this one. Built
 * once per process; the same sources give the same bytes.
 */
async function bundleWorker() {
  const pins = await readFile(join(HERE, "bundle.mjs"), "utf8");
  const esbuild = pins.match(/const ESBUILD = "([^"]+)";/)[1], nodeOnly = JSON.parse(pins.match(/const NODE_ONLY = (\[[^\]]*\]);/)[1]);
  const args = ["--yes", "-p", esbuild, "esbuild", "kappa-site-sw.mjs", "--bundle", "--format=iife", "--target=es2022", "--platform=browser", ...nodeOnly.map((m) => `--external:${m}`), "--define:import.meta.url=self.location.href", "--log-level=warning"];
  return new Uint8Array(execFileSync("npx", args, { cwd: HERE, maxBuffer: 1 << 26, shell: process.platform === "win32" }));
}
const worker = { get: () => { const made = bundleWorker(); worker.get = () => made; return made; } };
export const workerScript = () => worker.get();

const loaderScript = ({ channel, mirrors, gateways, look, rules, table }) => `<script type="module">
const cfg = ${JSON.stringify({ channel, mirrors, gateways, look, rules, table })};
const say = (t) => { const m = document.getElementById("m"); if (m) m.textContent = t; };
if (!("serviceWorker" in navigator)) say("This browser cannot check this site by itself. Open it in a current browser or the Hologram app.");
else {
  const q = new URLSearchParams({ channel: cfg.channel, mirrors: JSON.stringify(cfg.mirrors), gateways: JSON.stringify(cfg.gateways), look: String(cfg.look), rules: cfg.rules, ours: cfg.table });
  // This mirror's base: the known mirror this address is under, else the origin's root.
  const root = new URL(cfg.mirrors.find((m) => location.href.startsWith(m)) ?? location.origin + "/");
  navigator.serviceWorker.register(new URL("kappa-site-sw.js?" + q, root), { scope: root.pathname })
    .then(() => navigator.serviceWorker.ready)
    // This script runs only in a page the worker did not answer. What it does next is the rule's answer, asked of the
    // worker (ChannelStep.loaderReloads): open the page again through the worker, or say it is not in the site.
    .then((r) => new Promise((done) => { const c = new MessageChannel(); c.port1.onmessage = (e) => done(e.data); r.active.postMessage({ since: Date.now() - Number(sessionStorage.getItem("kappa-loader")) }, [c.port2]); }))
    .then((answer) => ({
      reload: () => { sessionStorage.setItem("kappa-loader", String(Date.now())); location.reload(); },
      outside: () => say("Checked, but this page is not in the site."),
    })[answer]())
    .catch((e) => say("Could not start the checker: " + e.message));
}
</script>`;
const page = ({ title, channel, mirrors, gateways, look, rules, table }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="color-scheme" content="dark light">
<style>html,body{height:100%;margin:0}body{display:grid;place-items:center;font:15px/1.5 system-ui,sans-serif;background:#111;color:#bbb}p{margin:0}</style></head>
<body><p id="m">Opening ${title}…</p>
${loaderScript({ channel, mirrors, gateways, look, rules, table })}</body></html>
`;

/**
 * Whether the worker takes a request is ChannelStep.oursAnswer over four told facts (GET, under the worker's home, the
 * loader's own file, under .kappa/): sixteen cases. The browser needs that answer at once, so the build asks the rules
 * app all sixteen and the worker's address carries the answers, the first letter of each, case i having fact k when
 * bit 3-k of i is set. The worker only looks its case up; a different table is a different worker address.
 */
export async function oursTable() {
  const answers = await Promise.all(Array.from({ length: 16 }, (_, i) => ours({ get: (i >> 3) % 2 === 1, home: (i >> 2) % 2 === 1, loader: (i >> 1) % 2 === 1, kept: i % 2 === 1 })));
  // A letter must name one answer: if two answers share a first letter the table would say something else, so none is written.
  const named = new Map(answers.map((a) => [a[0], a]));
  if (new Set(answers).size !== named.size) throw Object.assign(new Error(`two answers of oursAnswer share a first letter: ${[...new Set(answers)].join(", ")}`), { code: "site.table" });
  return answers.map((a) => a[0]).join("");
}

/**
 * The files one mirror serves: the site's blocks and hint (mirrorFiles) plus the loader. `channel` is the site's
 * channel (its first promotion CID), `tip` the newest promotion, `blocks` every block of every promotion and version
 * the mirror keeps, `mirrors` the base URLs of all mirrors (each ends in "/"), `gateways` IPFS trustless gateways.
 * `pages` (path -> bytes), when given, are the site's HTML pages served plainly with the loader added, for readers
 * without JavaScript and for crawlers; assets and data stay blocks only, so a mirror grows by the HTML alone.
 * `look` (milliseconds) is how often the worker looks for a newer promotion: once a minute unless given.
 */
export async function mirrorBuild({ channel, tip, blocks, mirrors = [], gateways = [], title = "holohub", pages = new Map(), look = 60000 }) {
  const loader = new Map();
  loader.set("kappa-site-sw.js", await workerScript());
  // The rules app the worker asks its decisions of travels as a κ object among the blocks; the loader names its κ.
  const rules = packRules(await readFile(join(HERE, "kappa-rules/kappa-storage.holo")));
  const table = await oursTable();
  const html = enc.encode(page({ title, channel, mirrors, gateways, look, rules: rules.version, table }));
  loader.set("index.html", html); loader.set("404.html", html);
  // Each page's own HTML at its own path, with the loader added at the top of <head>: a visitor with no JavaScript, or a
  // crawler, reads the page as published (not checked); every other visitor is moved to the checked object at once.
  const script = loaderScript({ channel, mirrors, gateways, look, rules: rules.version, table });
  for (const [path, bytes] of pages) {
    if (!path.endsWith(".html")) continue;
    const text = new TextDecoder().decode(bytes);
    loader.set(path, enc.encode(/<head[^>]*>/i.test(text) ? text.replace(/<head[^>]*>/i, (h) => h + script) : script + text));
  }
  return mirrorFiles({ channel, tip, blocks: new Map([...blocks, ...rules.blocks]), loader });
}
export { relative };
