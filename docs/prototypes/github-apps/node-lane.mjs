// usage: node node-lane.mjs [owner/repo[@ref] | --fixture] [--deny] [--long]
// The Node lane: an app's files, the rules applied to its facts, and the plan carried out in the Hologram shell's own
// container (@holospace/api with Node in it, from the shell checkout, imported read-only and unchanged). No machine,
// no server: the installer fetches packages from the hosts the model lists, and only during the install step.
//
// What makes it fast, each by address:
//   the rules      projected once and kept as one piece (rules.projected.mjs); a start applies it to the app's facts.
//   the built tree kept in the shell's store under the start key; a repeat start restores it and runs only the start step.
//   the packages   kept in the shell's store by BLAKE3 (the shell's own cache), shared by every app.
//   the resolution the lockfile an install wrote, kept under the address of the package.json it came from; another
//                  app with the same package.json installs from it, with no question to the registry.
//
//   --fixture  small Express apps written here, for when GitHub's hourly limit is used up. Said so in the output.
//   --deny     the model's host taken away: the install must be refused.
//   --long     the per-app model written and projected by LexLean on this run (the slower way), for comparison.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { readRepository, facts, gitId } from "./import.mjs";
import { modelText, openLexLean, readProjection, KINDS, LANES } from "./model.mjs";
import { openRules } from "./decide.mjs";
import { runPlan, hostGate } from "./plan.mjs";
import { readRepositoryGit } from "./git-read.mjs";
import { kappa } from "./lib/blake3.mjs";

const SHELL = process.env.HOLOGRAM_SHELL ?? new URL("../../../hosts/web/", import.meta.url).href;
const here = (p) => new URL(p, import.meta.url), argv = process.argv.slice(2), enc = new TextEncoder();
const load = (code) => import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
const address = argv.find((a) => !a.startsWith("--")), round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "number" ? Math.round(v) : v]));

async function fixture(name, greeting) {
  const texts = { "index.js": `const express = require('express');\nconst app = express();\napp.get('/', (req, res) => res.send('${greeting}'));\napp.listen(3000, () => console.log('listening on 3000'));\n`,
    "package.json": JSON.stringify({ name: "express-hello", version: "1.0.0", scripts: { start: "node index.js" }, dependencies: { express: "4.21.2" } }, null, 2) + "\n" };
  const files = []; for (const [path, text] of Object.entries(texts)) { const bytes = enc.encode(text); files.push({ path, mode: "100644", bytes, git: await gitId("blob", bytes), kappa: kappa(bytes), size: bytes.length }); }
  const manifestBytes = enc.encode(JSON.stringify({ profile: "hologram/tree/1", git: "fixture", files: files.map((x) => [x.path, x.kappa, x.size, x.mode]) }));
  return { owner: "fixture", repo: name, commit: "0".repeat(40), tree: "0".repeat(40), files, manifestBytes, manifestKappa: kappa(manifestBytes), calls: 0, fetchedBytes: files.reduce((a, x) => a + x.size, 0), fixture: true };
}

// Opened once for the process: the shell, its store (in memory here; the browser's durable storage in a tab), the rules.
const boot0 = performance.now();
const { WebContainer } = await import(`${SHELL}api.mjs`), { kernels } = await import(`${SHELL}test/helpers.mjs`), { openStore, memoryBacking } = await import(`${SHELL}store.mjs`);
const store = openStore(memoryBacking(), kernels), gate = hostGate(), locks = new Map();
const pinned = JSON.parse(readFileSync(here("./example/rules-once.json"), "utf8")), rulesText = readFileSync(here("./rules.lex.txt"), "utf8");
let t = performance.now(); const decide = await openRules(new Uint8Array(readFileSync(here("./rules.projected.mjs"))), pinned.code, load); const rulesOpenMs = performance.now() - t;
let longWay = null;
const openedMs = performance.now() - boot0;

/** One first start of `got`, then `repeats` repeat starts. Gives the record. */
async function start(got, { repeats = 0, deny = false } = {}) {
  const t0 = performance.now(), times = {}, f = facts(got.files, got.repo);
  let read, model;
  if (argv.includes("--long")) {
    longWay ??= await openLexLean(await WebAssembly.compile(readFileSync(here("../html-projection/page/lexlean-8cc842abbc.wasm"))), new Map(readdirSync(here("./model/")).filter((n) => n !== "src").map((n) => [`/${n}`, new Uint8Array(readFileSync(here(`./model/${n}`)))])));
    t = performance.now(); const projection = longWay(modelText(rulesText, { ...got, facts: f })); read = await readProjection(projection.code, load); model = projection.sourceId; times.decide = performance.now() - t;
  } else {
    // The app's model is the rules and its facts. Its text has an address without being projected: the kept rules answer.
    t = performance.now(); read = decide(f, { ...got, manifest: got.manifestKappa }); times.decide = performance.now() - t;
    model = kappa(enc.encode(modelText(rulesText, { ...got, facts: f })));
  }
  console.log(`\n${got.owner}/${got.repo}${got.fixture ? " (a fixture written in this file, not from GitHub)" : ` at ${got.commit.slice(0, 10)}`}: ${got.files.length} files, ${got.fetchedBytes} bytes`);
  console.log(`kind ${read.app.kind} (${KINDS[read.app.kind]}), lane ${read.app.lane} (${LANES[read.app.lane]}), hosts ${JSON.stringify(read.hosts)}, sound ${read.sound}`);
  console.log("plan", read.plan.map((s) => `${s.step} ${s.fields.join(" ")}`).join(" | "));
  if (read.app.lane !== 2) { console.log("This runner carries out the Node lane only."); return null; }
  if (deny) read.hosts = [];
  const startKey = kappa(enc.encode(JSON.stringify({ profile: "hologram/start/1", manifest: got.manifestKappa, model, rules: pinned.code }))), persist = { name: `app-${startKey.slice(7, 55)}`, store };
  // The resolution kept under the package.json's own address, if any app before had the same one.
  const pkg = got.files.find((x) => x.path === "package.json"), ownLock = got.files.some((x) => x.path === "package-lock.json"), lent = !ownLock && pkg ? locks.get(pkg.kappa) : null;
  t = performance.now();
  const container = await WebContainer.boot({ kernels, warm: false, install: { fetch: gate.fetch }, persist }); times.boot = performance.now() - t;
  const tree = {}; for (const file of got.files) { let at = tree; const parts = file.path.split("/"); for (const dir of parts.slice(0, -1)) at = (at[dir] ??= { directory: {} }).directory; at[parts.at(-1)] = { file: { contents: file.bytes } }; }
  if (lent) tree["package-lock.json"] = { file: { contents: lent } };
  t = performance.now(); await container.mount(tree); times.mount = performance.now() - t;
  const before = { requests: gate.seen.requests, bytes: gate.seen.bytes, refused: gate.seen.refused.length }; let log = "";
  try {
    t = performance.now(); const ran = await runPlan(container, read, { gate, say: (d) => { log += d; } }); times.plan = performance.now() - t;
    t = performance.now(); const answer = await container.holospace.fetch(ran.port, "/"), body = await answer.text(); times.firstAnswer = performance.now() - t; times.total = performance.now() - t0;
    if (pkg && !ownLock && !lent) { try { locks.set(pkg.kappa, enc.encode(await container.fs.readFile("package-lock.json", "utf-8"))); } catch { /* the install wrote none */ } }
    const outside = { requests: gate.seen.requests - before.requests, bytes: gate.seen.bytes - before.bytes };
    console.log(`server on port ${ran.port}; GET / answered ${answer.status}: ${JSON.stringify(body.slice(0, 100))}`);
    console.log("steps", ran.ms.filter((x) => x.ms > 0).map((x) => `${x.step}: ${Math.round(x.ms)} ms`).join(" | "), lent ? "| resolution lent by address" : "");
    if (answer.status >= 400) console.log(`the app's own answer: ${body.replace(/<br>/g, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&#39;/g, "'").trim().slice(0, 900)}`);
    for (const path of (process.env.HOLO_PROBE ?? "").split(",").filter(Boolean)) { const p = await container.holospace.fetch(ran.port, path); console.log(`GET ${path}: ${p.status}, ${(await p.arrayBuffer()).byteLength} bytes`); }
    console.log(`first start ${Math.round(times.total)} ms; outside requests ${outside.requests}, about ${outside.bytes} bytes`);
    const record = { address: got.fixture ? `fixture ${got.repo}` : `${got.owner}/${got.repo}`, commit: got.commit, manifest: got.manifestKappa, model, rules: pinned.code, startKey, kind: read.app.kind, lane: read.app.lane, hosts: read.hosts, plan: read.plan, port: ran.port, status: answer.status, body: body.slice(0, 200),
      steps: ran.ms.map((x) => ({ step: x.step, ms: Math.round(x.ms) })), resolutionLent: !!lent, outside, timesMs: round(times), repeats: [] };
    ran.stop(); await container.holospace.persist.flush(); container.teardown();
    for (let i = 0; i < repeats; i++) {
      const b = gate.seen.requests, r0 = performance.now(), again = await WebContainer.boot({ kernels, warm: false, install: { fetch: gate.fetch }, persist }), bootMs = performance.now() - r0;
      const run = await runPlan(again, read, { gate, kept: true }), a = await again.holospace.fetch(run.port, "/"), text = await a.text();
      record.repeats.push({ totalMs: Math.round(performance.now() - r0), bootAndRestoreMs: Math.round(bootMs), status: a.status, same: text === body, outside: gate.seen.requests - b }); run.stop(); again.teardown();
    }
    if (repeats) console.log("repeat starts", JSON.stringify(record.repeats));
    return record;
  } catch (error) {
    console.log(`Refused or failed: ${error.message}`); console.log(`outside requests ${gate.seen.requests - before.requests}; refused ${gate.seen.refused.length - before.refused} (${[...new Set(gate.seen.refused)].join(", ")})`); console.log(log.slice(-500));
    try { container.teardown(); } catch { /* already */ } return { failed: error.message };
  }
}

console.log(`opened: the shell, its store and the kept rules (${pinned.bytes} bytes, ${pinned.code.slice(0, 20)}…) in ${Math.round(openedMs)} ms; the rules alone ${Math.round(rulesOpenMs)} ms`);
const records = [];
if (address) records.push(await start(await (argv.includes("--api") ? readRepository : readRepositoryGit)(address), { repeats: 3, deny: argv.includes("--deny") }));
else if (argv.includes("--deny")) records.push(await start(await fixture("express-hello", "Hello from a Hologram Node app"), { deny: true }));
else {
  records.push(await start(await fixture("express-hello", "Hello from a Hologram Node app"), { repeats: 3 }));
  // A second, different app with the same package.json: packages and resolution come by address.
  records.push(await start(await fixture("express-other", "A second app, same packages"), { repeats: 1 }));
}
mkdirSync(here("./example-node/"), { recursive: true });
if (records[0] && !records[0].failed) writeFileSync(here(`./example-node/${address ? address.replace(/[^A-Za-z0-9_.-]+/g, "--") : "fixture"}${argv.includes("--long") ? ".long" : ""}.json`), JSON.stringify(records, null, 1));
process.exit(argv.includes("--deny") ? (records[0]?.failed ? 0 : 1) : records.every((r) => r && !r.failed) ? 0 : 1);
