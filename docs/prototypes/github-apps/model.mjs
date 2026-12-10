// The app's LexLean model: written from an import's facts, projected by LexLean, and read back as the plan.
// The model text is the canonical thing: the rules (rules.lex.txt, the same text in every app's model, because a
// module cannot yet be shared between projects) and this app's facts. The projection is of the unreleased build
// 8cc842abbc (ts-std) and carries no certificate; the theorems in the text are judged by no kernel here.
import { keptServe } from "./lib/kept-wasi.mjs";
import { eraseModelPart, parts } from "./lib/erase.mjs";
import { RUNTIME, RUNTIME_KAPPA, RUNTIME_LENGTH } from "./lib/ts-runtime.mjs";
import { kappa } from "./lib/blake3.mjs";
import { canonical } from "./lib/kappa.mjs";

export const BUILD = "8cc842abbc", ROOTS = ["app", "hosts", "plan", "reaches", "sets", "sound"], MODEL = "src/Model.lex.tex";
const TS_STD = "blake3:ad39339e526ec3c4421ca7a9b534f442e20015c7d5f7b9b4a572f084784fcc3f";
const MEDIA = ["application/vnd.lexlean.command-result+json", "application/vnd.lexlean.production-projection+json"];
const enc = new TextEncoder(), names = Object.keys(RUNTIME);
const SAFE = /^[A-Za-z0-9_.:\/-]{0,200}$/;
const text = (s) => { if (!SAFE.test(s)) throw new Error(`not a text this model takes: ${s}`); return `"${s}"`; };

/** The model text of one app. `rules` is rules.lex.txt. Hosts: what the running app may reach, by name. */
export function modelText(rules, { owner, repo, commit, tree, manifestKappa, entry = "index.html", facts, hosts = [], memory = 0, disk = 0 }) {
  if (hosts.length) throw new Error("hosts come from the rules (hostsOf); extra hosts are not taken yet");
  const f = facts, list = "(hostsOf (thisKind))";
  // what the shown app may reach while it runs: the data hosts its own source names, and only for a web app with a build
  // The variables this app's own build script sets, as a list of name, value, name, value (a text here takes no "="); only a react-scripts build (kind 12) is given them.
  const sets = (f.sets ?? []).slice(0, 16).reduceRight((tail, pair) => `(cons ${text(pair)} ${tail})`, "(nil String)");
  const reaches = (f.reaches ?? []).slice(0, 4).reduceRight((tail, host) => `(cons ${text(host)} ${tail})`, "(nil String)");
  const flags = `${f.compose} ${f.docker} ${f.package} ${f.build} ${f.serve} ${f.cargo} ${f.go} ${f.python} ${f.make} ${f.shell ?? 0} ${f.index} ${f.foreign ?? 0} ${f.bundle ?? 0}`;
  const root = `,\n  executable: true,\n  production: {effects: [allocation], targets: [ts-std]}\n}`;
  return `\\begin{lexlean}{Model}
\\useglossary{lexlean.std.nat@1.2.0}
\\title{Natural number addition}
\\begin{semanticmodule}
${rules.trim()}

definition{
  name: thisKind,
  parameters: [],
  result: Nat,
  body: (kind ${flags}),
  executable: true
}

definition{
  name: hosts,
  parameters: [],
  result: (List String),
  body: ${list}${root}

definition{
  name: reaches,
  parameters: [],
  result: (List String),
  body: (if (10 <? (thisKind)) then ${reaches} else (nil String))${root}

definition{
  name: sets,
  parameters: [],
  result: (List String),
  body: (if ((thisKind) =? 12) then ${sets} else (nil String))${root}

definition{
  name: plan,
  parameters: [],
  result: (List Step),
  body: (planOf (lane (thisKind)) (thisKind) ${text(manifestKappa)} ${text(entry)} ${memory} ${disk}),
  executable: true,
  production: {effects: [allocation, overflow, recursion], targets: [ts-std]}
}

definition{
  name: app,
  parameters: [],
  result: App,
  body: (ctor App.app ${text(owner)} ${text(repo)} ${text(commit)} ${text(tree)} ${text(manifestKappa)} ${text(entry)} (thisKind) (lane (thisKind)) (granted ${memory} 4096) (granted ${disk} 8192))${root}

definition{
  name: sound,
  parameters: [],
  result: Bool,
  body: (listed (count (hosts)) (plan)),
  executable: true,
  production: {effects: [allocation, overflow, recursion], targets: [ts-std]}
}

theorem{
  name: this_plan_reaches_only_listed_hosts,
  parameters: [],
  statement: ((sound) = true),
  proof: decide{},
  axioms: [Classical.choice, Quot.sound, propext]
}
\\end{semanticmodule}
\\end{lexlean}
`;
}

/** One kept LexLean over the project's fixed files. `template`: Map of "/path" to bytes (lexlean.toml and the rest). */
export async function openLexLean(wasmModule, template, roots = ROOTS) {
  const files = new Map(template); files.set(`/${MODEL}`, enc.encode("")); const labels = {};
  const kept = await keptServe(wasmModule, files); let id = 0;
  /** Projects a model text. Gives { code, codeKappa, sourceId, semanticId, modelKappa, ms } or throws with .problems. */
  return function project(modelTextValue) {
    const bytes = enc.encode(modelTextValue); kept.setFile(`/${MODEL}`, bytes); labels[MODEL] = kappa(bytes);
    const request = { spec: "lexlean/production-request/2", roots: roots.map((r) => ({ package: { name: `page_${r.toLowerCase()}`, version: "0.1.0" }, root: `Demo.Model.${r}`, targets: [{ id: "ts-std", digest: TS_STD }] })) };
    const ask = () => kept.ask({ spec: "lexlean/serve-request/1", files: labels, media_types: MEDIA, params: { request }, id: String(id++), timing: true });
    let got = ask(), a = JSON.parse(got.line), ms = got.ms;
    if (a.mismatches?.length) { for (const r of a.mismatches) labels[r.path] = r.found; got = ask(); a = JSON.parse(got.line); ms += got.ms; }
    const texts = {}, problems = [], ids = {};
    const read = (b) => { for (const d of b.diagnostics ?? []) problems.push(`${d.code} ${d.message}${d.primary ? ` (line ${d.primary.line_start}:${d.primary.column_start})` : ""}`); };
    if (a.refused) { try { read(JSON.parse(a.refused.body ?? "{}")); } catch { /* not JSON */ } if (!problems.length) problems.push(JSON.stringify(a.refused).slice(0, 600)); }
    for (const fc of a.facets ?? []) { if (fc.refused) { problems.push(JSON.stringify(fc.refused).slice(0, 600)); continue; } if (!fc.body) continue; const b = JSON.parse(fc.body); read(b); if (b.source_id) { ids.sourceId = b.source_id; ids.semanticId = b.semantic_id; ids.certified = b.certified ?? false; } for (const x of b.files ?? []) { const m = /^packages\/ts-std\/page_(\w+)\/src\/index\.ts$/.exec(x.path); if (m) texts[m[1]] = x.text; } }
    if (problems.length || roots.some((r) => !texts[r.toLowerCase()])) throw Object.assign(new Error("the model did not project"), { problems });
    const body = roots.map((r) => { const p = parts(texts[r.toLowerCase()], RUNTIME_LENGTH); if (kappa(enc.encode(p.runtime)) !== RUNTIME_KAPPA) throw new Error("the runtime part is not the one held"); return `${JSON.stringify(r)}: (${names.join(", ")}) => {\n${eraseModelPart(p.model)}\nreturn run;\n}`; });
    const code = enc.encode(`// Projected by LexLean ${BUILD} (ts-std, no certificate) from the model ${ids.sourceId}; types removed. Do not edit: read by address.\nexport const names = ${JSON.stringify(names)};\nexport const roots = {\n${body.join(",\n")}\n};\n`);
    return { code, codeKappa: kappa(code), modelBytes: bytes, modelKappa: labels[MODEL], ...ids, ms };
  };
}

const STEPS = ["hold", "page", "machine", "fetch", "run", "keep", "port", "refuse"];
export const KINDS = ["not recognised", "static web app", "Node, with a build", "Node server", "Rust", "Go", "Python", "Dockerfile", "compose file", "C or make", "shell program", "web app with a build", "web app built with react-scripts"];
export const LANES = ["refused", "page: pieces shown in a frame, no machine", "Node in the tab", "the Linux machine", "built in the tab, then shown as a page"];
const listOf = (v) => { const out = []; for (let x = v; x !== null; x = x.t) out.push(x.h); return out; };

/** Runs projected code (bytes already checked against their address) and reads the three roots as plain values. */
export async function readProjection(code, load) {
  const module = await load(code), run = (r) => module.roots[r](...module.names.map((n) => RUNTIME[n]))();
  const a = run("app");
  return {
    app: { owner: a.f0, repo: a.f1, commit: a.f2, tree: a.f3, manifest: a.f4, entry: a.f5, kind: Number(a.f6), lane: Number(a.f7), memory: Number(a.f8), disk: Number(a.f9) },
    hosts: listOf(run("hosts")),
    reaches: module.roots.reaches ? listOf(run("reaches")) : [],
    sets: module.roots.sets ? listOf(run("sets")) : [],
    // The model's own check of this plan, worked out again on this device. A checked decision, not a proof.
    sound: run("sound") === true,
    plan: listOf(run("plan")).map((s) => ({ step: STEPS[s.c], fields: Object.keys(s).filter((k) => k !== "c").map((k) => (typeof s[k] === "bigint" ? Number(s[k]) : s[k])) })),
  };
}

/** The app's record: one address for the app at this commit under this model. Profile hologram/app/1. */
export function appRecord({ title, projection, imported, sources }) {
  const record = { profile: "hologram/app/1", title, repository: `${imported.owner}/${imported.repo}`, commit: imported.commit, tree: imported.tree, manifest: imported.manifestKappa,
    model: projection.sourceId, meaning: projection.semanticId, code: projection.codeKappa, build: BUILD, certified: false, sources };
  const bytes = enc.encode(canonical(record));
  return { record, bytes, kappa: kappa(bytes) };
}
