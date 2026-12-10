// Checks the "reaches" root: a web app with a build is given the data hosts its source names, any other kind none.
import { readFileSync, readdirSync } from "node:fs";
import { modelText, openLexLean, readProjection } from "./model.mjs";
import { dataHosts } from "./import.mjs";
const here = (p) => new URL(p, import.meta.url), enc = new TextEncoder();
const load = (code) => import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
const rules = readFileSync(here("./rules.lex.txt"), "utf8");
const wasm = await WebAssembly.compile(readFileSync(here("../html-projection/page/lexlean-8cc842abbc.wasm")));
const template = new Map(readdirSync(here("./model/")).filter((n) => n !== "src").map((n) => [`/${n}`, new Uint8Array(readFileSync(here(`./model/${n}`)))]));
const project = await openLexLean(wasm, template);
const base = { compose: 0, docker: 0, package: 0, build: 0, serve: 0, cargo: 0, go: 0, python: 0, make: 0, shell: 0, index: 0, foreign: 0, bundle: 0 };
const app = { owner: "o", repo: "r", commit: "c", tree: "t", manifestKappa: "blake3:" + "0".repeat(64) };
const out = {};
for (const [name, f] of [["built", { package: 1, build: 1, serve: 1, bundle: 1, reaches: ["api.example.org", "data.example.org"] }], ["built, no host", { package: 1, build: 1, serve: 1, bundle: 1 }], ["static", { index: 1, reaches: ["api.example.org"] }], ["node server", { package: 1, serve: 1, reaches: ["api.example.org"] }]]) {
  const t = performance.now(), p = project(modelText(rules, { ...app, facts: { ...base, ...f } })), r = await readProjection(p.code, load);
  out[name] = { kind: r.app.kind, lane: r.app.lane, hosts: r.hosts, reaches: r.reaches, sound: r.sound, ms: Math.round(performance.now() - t) };
}
out.reader = dataHosts([
  { path: "src/a.js", bytes: enc.encode('const API_ROOT = "https://conduit.productionready.io/api"; const x = `https://api.github.com/users/${u}`; const doc = "https://example.com/docs"; fetch("https://tracker.example.net/v1/x"); "http://plain.example/api"; "https://10.0.0.1/api"') },
  { path: "node_modules/p/i.js", bytes: enc.encode('"https://api.hidden.example/x"') }, { path: "README.md", bytes: enc.encode('"https://api.readme.example/"') }]);
console.log(JSON.stringify(out, null, 1));
