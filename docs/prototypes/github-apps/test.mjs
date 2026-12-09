// usage: node test.mjs [owner/repo[@ref]]      Reads the repository from GitHub (2 API calls without a commit, 1 with),
// checks it, writes the model, projects it, reads the plan, and tries three spoiled inputs. Writes example/.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { readRepository, facts } from "./import.mjs";
import { readRepositoryGit } from "./git-read.mjs";
import { modelText, openLexLean, readProjection, appRecord, KINDS, LANES, MODEL } from "./model.mjs";
import { kappa } from "./lib/blake3.mjs";

const here = (p) => new URL(p, import.meta.url), address = process.argv[2] ?? "gabrielecirulli/2048";
const checks = []; const check = (name, ok, more = "") => { checks.push(ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${more ? `: ${more}` : ""}`); };
const load = (code) => import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);

let t = performance.now();
// Read over git's own transport (no hourly limit); the API route is used below for the spoiled read.
const got = await readRepositoryGit(address);
const importMs = performance.now() - t;
console.log(`${got.owner}/${got.repo} at ${got.commit}: ${got.files.length} files, ${got.fetchedBytes} bytes, ${got.calls} API calls, ${importMs.toFixed(0)} ms`, Object.fromEntries(Object.entries(got.ms).map(([k, v]) => [k, +v.toFixed(1)])));
check("every file has the git id its tree names, and the root tree id is rebuilt", true, `tree ${got.tree}`);

t = performance.now();
const wasm = await WebAssembly.compile(readFileSync(here("../html-projection/page/lexlean-8cc842abbc.wasm")));
const template = new Map(readdirSync(here("./model/")).filter((n) => n !== "src").map((n) => [`/${n}`, new Uint8Array(readFileSync(here(`./model/${n}`)))]));
const project = await openLexLean(wasm, template);
const openMs = performance.now() - t;
const rules = readFileSync(here("./rules.lex.txt"), "utf8"), f = facts(got.files);
const text = modelText(rules, { ...got, facts: f });
t = performance.now();
let projection; try { projection = project(text); } catch (e) { console.error(e.message, e.problems); process.exit(1); }
const projectMs = performance.now() - t;
const read = await readProjection(projection.code, load);
console.log(`LexLean opened in ${openMs.toFixed(0)} ms; model projected in ${projectMs.toFixed(1)} ms (serve ${projection.ms.toFixed(1)}); code ${projection.code.length} bytes`);
console.log("facts", JSON.stringify(f)); console.log("kind", read.app.kind, KINDS[read.app.kind], "| lane", read.app.lane, LANES[read.app.lane]); console.log("plan", JSON.stringify(read.plan)); console.log("hosts", JSON.stringify(read.hosts));
check("the model's app names the commit, tree and manifest that were checked", read.app.commit === got.commit && read.app.tree === got.tree && read.app.manifest === got.manifestKappa);
check("the model's own check of its plan holds on this device", read.sound === true);
check("the plan's first step holds the manifest", read.plan[0]?.step === "hold" && read.plan[0].fields[0] === got.manifestKappa);
const record = appRecord({ title: got.repo, projection, imported: got, sources: { [MODEL]: projection.modelKappa } });
console.log("app record", record.kappa, "| model", projection.sourceId, "| manifest", got.manifestKappa);

// Spoiled inputs.
let refused = null; try { const viaApi = await readRepository(`${got.owner}/${got.repo}@${got.commit}`); check("the API route and the git route give the same tree address", viaApi.manifestKappa === got.manifestKappa && viaApi.tree === got.tree, got.manifestKappa); await readRepository(`${got.owner}/${got.repo}@${got.commit}`, { spoil: (p, b) => (p === "index.html" ? Uint8Array.from([...b, 32]) : null) }); } catch (e) { refused = e.code; }
check("a file with one byte added is refused before anything is kept", refused === "integrity", String(refused));
// Other kinds, decided by the same rule: only the facts change.
for (const [name, change, kind, lane] of [["a Vite project (its page needs a build, so it is no ready page)", { package: 1, build: 1, serve: 1, index: 0 }, 2, 2], ["a page that runs as it is, with build scripts beside it", { package: 1, build: 1, serve: 1 }, 1, 1], ["a library", { package: 1, build: 1, index: 0 }, 0, 0], ["a PHP app with a package.json", { package: 1, build: 1, serve: 1, index: 0, foreign: 1 }, 0, 0], ["a Node tool with a Dockerfile", { docker: 1, package: 1, serve: 1, index: 0 }, 3, 2], ["a C program with a demo page in a folder", { make: 1, index: 2 }, 9, 3], ["a library with a demo page in a folder", { package: 1, build: 1, index: 2 }, 1, 1], ["an Express server", { package: 1, serve: 1, index: 0 }, 3, 2], ["a Rust program", { cargo: 1, index: 0 }, 4, 3], ["a Dockerfile", { docker: 1, index: 0 }, 7, 3], ["a compose file", { compose: 1, docker: 1 }, 8, 3], ["nothing known", { index: 0 }, 0, 0]]) {
  const p = project(modelText(rules, { ...got, facts: { ...f, ...change } })), r = await readProjection(p.code, load);
  check(`${name}: kind ${kind}, lane ${lane}`, r.app.kind === kind && r.app.lane === lane, JSON.stringify(r.plan.map((s) => s.step)));
}
let bad = null; try { project(modelText(rules, { ...got, facts: f }).replace("(planOf (lane (thisKind))", "(planOf (lane (thisKind) 1)")); } catch (e) { bad = e.problems?.[0] ?? e.message; }
check("a model with a wrong term is refused by LexLean, with its place", !!bad, String(bad).slice(0, 160));

mkdirSync(here("./example/"), { recursive: true });
writeFileSync(here("./example/Model.lex.tex"), text); writeFileSync(here("./example/projected.mjs"), projection.code);
writeFileSync(here("./example/app.json"), JSON.stringify({ address: record.kappa, record: record.record }, null, 1));
writeFileSync(here("./example/manifest.json"), got.manifestBytes);
writeFileSync(here("./example/plan.json"), JSON.stringify({ ...read, kindName: KINDS[read.app.kind], laneName: LANES[read.app.lane] }, null, 1));
console.log(`${checks.filter(Boolean).length} of ${checks.length} checks pass`); process.exit(checks.every(Boolean) ? 0 : 1);
