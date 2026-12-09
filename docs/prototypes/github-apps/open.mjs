// usage: node open.mjs owner/repo[@ref] [--run]
// One door for any address. Reads and checks the repository, writes and projects its LexLean model, and says in plain
// words what the model decided: the kind, where it runs, what it may reach and when, and each step. With --run it
// starts what this computer can start today (a shell program in the Linux machine) and names what stops the rest.
// Everything said below the address line is read from the projection, not from this file.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readRepository, facts } from "./import.mjs";
import { readRepositoryGit } from "./git-read.mjs";
import { modelText, openLexLean, readProjection, KINDS, LANES } from "./model.mjs";

const here = (p) => new URL(p, import.meta.url), argv = process.argv.slice(2), address = argv.find((a) => !a.startsWith("--"));
if (!address) { console.error("usage: node open.mjs owner/repo[@ref] [--run]"); process.exit(2); }
const load = (code) => import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
const t0 = performance.now();
const got = await (argv.includes("--api") ? readRepository : readRepositoryGit)(address), tRead = performance.now() - t0;
const wasm = await WebAssembly.compile(readFileSync(here("../html-projection/page/lexlean-8cc842abbc.wasm")));
const template = new Map(readdirSync(here("./model/")).filter((n) => n !== "src").map((n) => [`/${n}`, new Uint8Array(readFileSync(here(`./model/${n}`)))]));
const project = await openLexLean(wasm, template), t1 = performance.now();
const f = facts(got.files, got.repo);
let projection; try { projection = project(modelText(readFileSync(here("./rules.lex.txt"), "utf8"), { ...got, facts: f, entry: f.shellEntry ?? f.entry ?? "index.html", memory: 2048, disk: 1536 })); } catch (e) { console.error(e.message, e.problems); process.exit(1); }
const read = await readProjection(projection.code, load), tModel = performance.now() - t1;

const reach = (n) => (n === 0 ? "with no network" : `may reach ${read.hosts.slice(0, n).join(", ")}`);
const sentence = (s) => ({
  hold: () => "Hold the checked files by address.",
  page: () => `Show ${s.fields[0]} in a frame of ${s.fields[1]} by ${s.fields[2]}, every file answered from held pieces.`,
  machine: () => `Wake a Linux machine: ${s.fields[1]} MiB of memory, ${s.fields[2]} MiB of disk.`,
  fetch: () => `Fetch ${s.fields[1]} from ${read.hosts[s.fields[0]] ?? "a host that is not listed"}.`,
  run: () => `Run "${s.fields[1]}", ${reach(s.fields[0])}.`,
  keep: () => `Keep the result ("${s.fields[0]}") by address, so the steps above are not repeated.`,
  port: () => "Show the port the app opens.",
  refuse: () => "Refuse: no rule recognises this repository.",
}[s.step]());
// What this computer can start today, and what stops the rest. Fixed code: it reports, it does not decide the plan.
const today = !read.sound ? "No. The model's own check of its plan did not hold."
  : read.app.lane === 1 ? "Yes, in a browser: the page lane (node run-browser.mjs)."
  : read.app.lane === 3 && read.app.kind === 10 ? "Yes: the Linux machine holds what a shell program needs."
  : read.app.lane === 2 ? "Not yet. The Node lane is the Hologram shell's and is not joined here."
  : read.app.lane === 3 ? "Not yet. The machine has no toolchain for this kind and is allowed no host; both wait on the owner's choice of images and hosts."
  : "No. It is refused by name.";
const card = { address: `${got.owner}/${got.repo}`, commit: got.commit, files: got.files.length, bytes: got.fetchedBytes, kind: KINDS[read.app.kind], runsIn: LANES[read.app.lane], hosts: read.hosts, sound: read.sound,
  steps: read.plan.map(sentence), today, ms: { read: Math.round(tRead), model: Math.round(tModel) }, manifest: got.manifestKappa, model: projection.sourceId };
console.log(`${card.address} at ${got.commit.slice(0, 10)}: ${card.files} files, ${card.bytes.toLocaleString("en")} bytes, every one checked up to the root tree.`);
console.log(`Kind: ${card.kind}. Runs in: ${card.runsIn}.`);
console.log(`May reach: ${card.hosts.length ? `${card.hosts.join(", ")}, and only while it installs` : "no host"}.`);
card.steps.forEach((line, i) => console.log(`  ${i + 1}. ${line}`));
console.log(`The model's check of this plan: ${card.sound ? "holds" : "does not hold"}. Starts today: ${card.today}`);
console.log(`Read ${card.ms.read} ms, model ${card.ms.model} ms.`);
mkdirSync(here("./example-cards/"), { recursive: true }); writeFileSync(here(`./example-cards/${got.owner}--${got.repo}.json`), JSON.stringify(card, null, 1));
if (argv.includes("--run") && read.sound && read.app.lane === 3 && read.app.kind === 10) { const ran = spawnSync(process.execPath, [fileURLToPath(here("./machine.mjs")), `${got.owner}/${got.repo}@${got.commit}`], { stdio: "inherit" }); process.exit(ran.status ?? 1); }
