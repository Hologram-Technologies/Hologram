// Works out each kept build-step app's plan again from the kept pieces and the kept rules, after the rules change.
// Each plan is the projection of that app's own model (the long way, through LexLean), so it carries the data hosts and
// the build's variables, which the kept rule functions do not. Reads nothing from the network. Writes stress/tobuild.json in place (the old one is kept as tobuild.before-replan.json).
import { readFileSync, writeFileSync, copyFileSync, readdirSync } from "node:fs";
import { modelText, openLexLean, readProjection } from "./model.mjs";
import { facts } from "./import.mjs";
import { openRules } from "./decide.mjs";
import { kappa } from "./lib/blake3.mjs";
const here = (p) => new URL(p, import.meta.url), load = (code) => import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
const pinned = JSON.parse(readFileSync(here("./example/rules-once.json"), "utf8")), code = new Uint8Array(readFileSync(here("./rules.projected.mjs"))), decide = await openRules(code, pinned.code, load);
const rulesText = readFileSync(here("./rules.lex.txt"), "utf8"), wasm = await WebAssembly.compile(readFileSync(here("../html-projection/page/lexlean-8cc842abbc.wasm")));
const template = new Map(readdirSync(here("./model/")).filter((n) => n !== "src").map((n) => [`/${n}`, new Uint8Array(readFileSync(here(`./model/${n}`)))]));
const project = await openLexLean(wasm, template); let differ = 0;
copyFileSync(here("./stress/tobuild.json"), here("./stress/tobuild.before-replan.json"));
const all = JSON.parse(readFileSync(here("./stress/tobuild.json"), "utf8")); const kinds = {};
for (const app of all.apps) {
  const files = app.files.map(([path, k]) => ({ path, bytes: new Uint8Array(readFileSync(here(`./stress/kappa/${k.slice(7)}`))) }));
  const f = facts(files, app.address.split("/")[1]), quick = decide(f, { manifest: app.source, entry: f.entry ?? "index.html", memory: 2048, disk: 1536 });
  const [owner, repo] = app.address.split("/"), read = await readProjection(project(modelText(rulesText, { owner, repo, commit: app.commit, tree: app.source, manifestKappa: app.source, facts: f, entry: f.shellEntry ?? f.entry ?? "index.html", memory: 2048, disk: 1536 })).code, load);
  if (JSON.stringify([quick.app.kind, quick.plan]) !== JSON.stringify([read.app.kind, read.plan])) differ++;
  app.read = { sound: read.sound, app: { lane: read.app.lane, kind: read.app.kind }, hosts: read.hosts, plan: read.plan, reaches: read.reaches ?? [], sets: read.sets ?? [] }; kinds[read.app.kind] = (kinds[read.app.kind] ?? 0) + 1;
}
all.rules = pinned.code; writeFileSync(here("./stress/tobuild.json"), JSON.stringify(all));
console.log(JSON.stringify({ apps: all.apps.length, kinds, differFromKeptFunctions: differ, withHosts: all.apps.filter((a) => a.read.reaches.length).length, withVariables: all.apps.filter((a) => a.read.sets.length).map((a) => [a.address, a.read.sets]), rules: pinned.code }));
