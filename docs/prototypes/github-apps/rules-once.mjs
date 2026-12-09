// usage: node rules-once.mjs
// Projects the rules ONCE, as functions that take an app's facts, and keeps the result as one piece by address
// (rules.projected.mjs). After that a first start needs no LexLean on the device: the app's kind, lane, hosts, plan
// and check are the kept functions applied to its facts. This file also holds each of them to the per-app model's
// own projection, for every kind, so the short way is known to say what the long way says.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { modelText, openLexLean, readProjection } from "./model.mjs";
import { RUNTIME } from "./lib/ts-runtime.mjs";
import { kappa } from "./lib/blake3.mjs";

const here = (p) => new URL(p, import.meta.url), enc = new TextEncoder();
const load = (code) => import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
export const RULE_ROOTS = ["count", "granted", "hostsOf", "kind", "lane", "listed", "planOf"];
const rules = readFileSync(here("./rules.lex.txt"), "utf8");
// The same rules text, with the seven definitions marked as roots. Nothing else differs.
const asRoots = RULE_ROOTS.reduce((text, name) => {
  const at = text.indexOf(`definition{\n  name: ${name},`), end = text.indexOf("\n}\n", at);
  if (at < 0) throw new Error(`no definition ${name}`);
  return `${text.slice(0, end)},\n  production: {effects: [allocation, overflow, recursion], targets: [ts-std]}${text.slice(end)}`;
}, rules);
const wrapped = `\\begin{lexlean}{Model}\n\\useglossary{lexlean.std.nat@1.2.0}\n\\title{Natural number addition}\n\\begin{semanticmodule}\n${asRoots.trim()}\n\\end{semanticmodule}\n\\end{lexlean}\n`;

const wasm = await WebAssembly.compile(readFileSync(here("../html-projection/page/lexlean-8cc842abbc.wasm")));
const template = new Map(readdirSync(here("./model/")).filter((n) => n !== "src").map((n) => [`/${n}`, new Uint8Array(readFileSync(here(`./model/${n}`)))]));
let t = performance.now();
const projectRules = await openLexLean(wasm, template, RULE_ROOTS);
let once; try { once = projectRules(wrapped); } catch (e) { console.error(e.message, e.problems); process.exit(1); }
const onceMs = performance.now() - t;
writeFileSync(here("./rules.projected.mjs"), once.code);
console.log(`rules projected once in ${onceMs.toFixed(0)} ms: ${once.code.length} bytes, ${once.codeKappa}; rules model ${once.sourceId}`);

// The kept functions applied to facts.
const module = await load(once.code), fn = Object.fromEntries(RULE_ROOTS.map((r) => [r, module.roots[r](...module.names.map((n) => RUNTIME[n]))]));
const STEPS = ["hold", "page", "machine", "fetch", "run", "keep", "port", "refuse"], listOf = (v) => { const out = []; for (let x = v; x !== null; x = x.t) out.push(x.h); return out; };
const big = (n) => BigInt(n);
export function decide(f, { manifest, entry, memory = 0, disk = 0 }) {
  const k = fn.kind(...[f.compose, f.docker, f.package, f.build, f.serve, f.cargo, f.go, f.python, f.make, f.shell ?? 0, f.index, f.foreign ?? 0, f.bundle ?? 0].map(big)), l = fn.lane(k);
  const hosts = fn.hostsOf(k), plan = fn.planOf(l, k, manifest, entry, big(memory), big(disk));
  return { kind: Number(k), lane: Number(l), hosts: listOf(hosts), sound: fn.listed(fn.count(hosts), plan) === true,
    plan: listOf(plan).map((s) => ({ step: STEPS[s.c], fields: Object.keys(s).filter((key) => key !== "c").map((key) => (typeof s[key] === "bigint" ? Number(s[key]) : s[key])) })) };
}

// Held to the long way: for each kind, the per-app model projected and read, against the kept functions.
const project = await openLexLean(wasm, template), base = { compose: 0, docker: 0, package: 0, build: 0, serve: 0, cargo: 0, go: 0, python: 0, make: 0, shell: 0, index: 0, foreign: 0, bundle: 0 };
const cases = [["static", { index: 1 }], ["vite", { package: 1, build: 1, serve: 1 }], ["express", { package: 1, serve: 1 }], ["rust", { cargo: 1 }], ["go", { go: 1 }], ["python", { python: 1 }], ["docker", { docker: 1, package: 1 }], ["compose", { compose: 1 }], ["make", { make: 1 }], ["shell", { shell: 1 }], ["unknown", {}],
  // the second version of the kind rule. index is 1 for a page at the root that runs as it is, 2 for one found in a folder.
  // A root page wins over scripts and a Dockerfile; a folder page counts only when nothing else is recognised; a tool with a
  // start script runs in Node though it has a Dockerfile; a library, and a language no rule runs, are said to be neither.
  ["page with scripts", { index: 1, package: 1, build: 1, serve: 1 }], ["page with a Dockerfile", { index: 1, docker: 1 }], ["folder page of a library", { index: 2, package: 1, build: 1 }], ["folder page of a C program", { index: 2, make: 1 }],
  ["folder page alone", { index: 2 }], ["node tool with a Dockerfile", { package: 1, serve: 1, docker: 1 }], ["library", { package: 1, build: 1 }], ["python with a package.json", { package: 1, build: 1, python: 1 }],
  ["other language", { foreign: 1, package: 1, build: 1, serve: 1 }], ["other language with a Dockerfile", { foreign: 1, docker: 1 }], ["web app with a build", { package: 1, build: 1, serve: 1, bundle: 1 }], ["built page beside a ready page", { package: 1, build: 1, bundle: 1, index: 1 }], ["web app built with react-scripts", { package: 1, build: 1, serve: 1, bundle: 2 }]];
const app = { owner: "o", repo: "r", commit: "c".repeat(40), tree: "d".repeat(40), manifestKappa: `blake3:${"e".repeat(64)}` };
let same = 0, longMs = 0, shortMs = 0;
for (const [name, change] of cases) {
  const f = { ...base, ...change }, entry = f.shell ? "run.sh" : "index.html";
  t = performance.now(); const long = await readProjection(project(modelText(rules, { ...app, facts: f, entry, memory: 2048, disk: 1536 })).code, load); longMs += performance.now() - t;
  t = performance.now(); const short = decide(f, { manifest: app.manifestKappa, entry, memory: 2048, disk: 1536 }); shortMs += performance.now() - t;
  const ok = long.app.kind === short.kind && long.app.lane === short.lane && JSON.stringify(long.hosts) === JSON.stringify(short.hosts) && long.sound === short.sound && JSON.stringify(long.plan) === JSON.stringify(short.plan);
  same += ok; console.log(`${ok ? "ok  " : "FAIL"} ${name}: kind ${short.kind}, lane ${short.lane}, ${short.plan.length} steps`);
}
console.log(`${same} of ${cases.length} kinds: the kept functions say what the per-app model's projection says`);
console.log(`per app: the long way ${(longMs / cases.length).toFixed(1)} ms, the kept functions ${(shortMs / cases.length).toFixed(3)} ms`);
writeFileSync(here("./example/rules-once.json"), JSON.stringify({ rulesModel: once.sourceId, code: once.codeKappa, bytes: once.code.length, projectOnceMs: Math.round(onceMs), kindsHeld: same, kinds: cases.length, longMsPerApp: +(longMs / cases.length).toFixed(1), shortMsPerApp: +(shortMs / cases.length).toFixed(3) }, null, 1));
process.exit(same === cases.length ? 0 : 1);
