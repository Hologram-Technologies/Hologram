// usage: node machine.mjs [owner/repo[@ref]] [--spoil | --plan]     --plan stops before the machine is started
// The machine lane, end to end, with what is on this computer: a repository's files read and checked (import.mjs),
// the app's LexLean model written and projected, and the plan the projection gives carried out in the hologram-hv
// Linux machine (KVM, in WSL). Fixed code; the kind, the lane, the steps and the command are the model's.
//
//   first start:  GitHub -> checked files -> model -> plan -> wake the base machine by address -> the files put in
//                 the guest and each checked there again against its git id -> the plan's command -> the machine
//                 sleeps and the snapshot's address is kept under (manifest, model, base).
//   repeat start: the kept snapshot by address -> the command. No GitHub, no LexLean, no files sent.
//
// Limits of this prototype, all stated in RESULTS.md: the hv command line has no way to write the guest's /workspace,
// so the files ride inside the command (about 90 KB of source at most); the base machine is one the hologram-hv
// session left (Debian 13: sh, bash, perl, no compiler, no network allowed); nothing is fetched into the guest.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { readRepository, facts } from "./import.mjs";
import { readRepositoryGit } from "./git-read.mjs";
import { modelText, openLexLean, readProjection, KINDS, LANES } from "./model.mjs";
import { kappa } from "./lib/blake3.mjs";
import { canonical } from "./lib/kappa.mjs";

const here = (p) => new URL(p, import.meta.url), argv = process.argv.slice(2), spoil = argv.includes("--spoil");
const address = argv.find((a) => !a.startsWith("--")) ?? "dylanaraps/pfetch";
// The base machine: a snapshot and its store, left in WSL by the hologram-hv session. Fixed here, by address.
const BASE = { snapshot: "blake3:d8d371fe3265185d81158fcbe212ae764efafc2927c364b5e46edf72aa5004ef", store: "/root/hvstore-api", disk: "/root/hdebian/disk.img", hv: "/root/hv-flush-target/release/hv", scratch: "/root/holo-apps-scratch/ov" };
const SAFE = /^[A-Za-z0-9_.\/-]{1,200}$/, MAX_COMMAND = 120000;
const enc = new TextEncoder(), load = (code) => import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
const memoPath = here("./example-machine/kept.json"); mkdirSync(here("./example-machine/"), { recursive: true });
const memo = () => (existsSync(memoPath) ? JSON.parse(readFileSync(memoPath, "utf8")) : {});

/** One command in the machine woken from `snapshot`. Gives { code, out, err, wall (s, around hv), snapshot, written }. */
function inMachine(snapshot, guestCommand, { sleep = false } = {}) {
  if (guestCommand.length > MAX_COMMAND) throw new Error(`the command is ${guestCommand.length} bytes; one argument to the guest's shell holds ${MAX_COMMAND}`);
  const mark = "HOLO_APPS_END_OF_COMMAND";
  const script = `set -u
mkdir -p ${BASE.scratch}; cd /root/holo-apps-scratch
cat > guest-command.sh <<'${mark}'
${guestCommand}
${mark}
t0=$(date +%s.%N)
flock -w 900 /root/lexlean-heavy.lock systemd-run --user --scope -q -p MemoryMax=1G -p MemorySwapMax=0 ${BASE.hv} run --store ${BASE.store} --scratch ${BASE.scratch} --snapshot ${snapshot} --disk ${BASE.disk} ${sleep ? "--sleep " : ""}--cmd "$(cat guest-command.sh)" > guest-out.txt 2> guest-err.txt
code=$?
t1=$(date +%s.%N)
echo "HOLO_CODE $code"; echo "HOLO_WALL $(echo "$t1 - $t0" | bc)"
echo HOLO_OUT; cat guest-out.txt; echo HOLO_ERR; head -c 4000 guest-err.txt
`;
  const t = performance.now();
  const ran = spawnSync("wsl", ["-u", "root", "-e", "bash", "-s"], { input: script, encoding: "utf8", maxBuffer: 64 << 20 });
  const all = ran.stdout.replace(/\r/g, ""), out = all.slice(all.indexOf("HOLO_OUT\n") + 9, all.indexOf("HOLO_ERR\n"));
  return { code: Number(/HOLO_CODE (\d+)/.exec(all)?.[1] ?? -1), wall: Number(/HOLO_WALL ([\d.]+)/.exec(all)?.[1] ?? NaN), out, err: all.slice(all.indexOf("HOLO_ERR\n") + 9) + ran.stderr,
    snapshot: /^snapshot (blake3:[0-9a-f]{64})$/m.exec(out)?.[1] ?? null, written: Number(/^sleep_bytes_written (\d+)$/m.exec(out)?.[1] ?? 0), sleepS: Number(/^sleep_s ([\d.]+)$/m.exec(out)?.[1] ?? 0), fromNode: (performance.now() - t) / 1000 };
}

/** The guest's side of "hold": every file written under /app and checked there against the git id the tree names. */
function deliver(files) {
  const lines = ["set -e", "rm -rf /app; mkdir -p /app; cd /app"];
  for (const f of files) {
    if (!SAFE.test(f.path) || f.path.includes("..")) throw new Error(`a path this runner does not take: ${f.path}`);
    const cut = f.path.lastIndexOf("/"); if (cut > 0) lines.push(`mkdir -p '${f.path.slice(0, cut)}'`);
    lines.push(`base64 -d > '${f.path}' <<'B64'`, Buffer.from(f.sent ?? f.bytes).toString("base64").replace(/(.{76})/g, "$1\n"), "B64");
    lines.push(`id=$( (printf 'blob %s\\0' "$(stat -c %s '${f.path}')"; cat '${f.path}') | sha1sum | cut -d' ' -f1 ); [ "$id" = "${f.git}" ] || { echo "REFUSED ${f.path}: its bytes do not have the git id the tree names"; exit 97; }`);
    if (f.mode === "100755") lines.push(`chmod +x '${f.path}'`);
  }
  lines.push(`echo "HOLO_HELD ${files.length}"`);
  return lines.join("\n");
}
const startOf = (entry) => `cd /app && a=$(date +%s.%N) && echo HOLO_APP_BEGIN && ./${entry}; c=$?; echo HOLO_APP_END; echo "HOLO_APP_S $(echo "$(date +%s.%N) $a" | awk '{printf "%.3f", $1-$2}')"; exit $c`;
const appSaid = (out) => out.slice(out.indexOf("HOLO_APP_BEGIN\n") + 15, out.indexOf("HOLO_APP_END"));

const times = {}, t0 = performance.now();
let t = performance.now();
const got = await (argv.includes("--api") ? readRepository : readRepositoryGit)(address); times.github = performance.now() - t;
console.log(`${got.owner}/${got.repo} at ${got.commit}: ${got.files.length} files, ${got.fetchedBytes} bytes, ${got.calls} API calls; root tree ${got.tree} rebuilt`);

t = performance.now();
const wasm = await WebAssembly.compile(readFileSync(here("../html-projection/page/lexlean-8cc842abbc.wasm")));
const template = new Map(readdirSync(here("./model/")).filter((n) => n !== "src").map((n) => [`/${n}`, new Uint8Array(readFileSync(here(`./model/${n}`)))]));
const project = await openLexLean(wasm, template); times.lexleanOpen = performance.now() - t; t = performance.now();
const f = facts(got.files, got.repo), text = modelText(readFileSync(here("./rules.lex.txt"), "utf8"), { ...got, facts: f, entry: f.shellEntry ?? f.entry ?? "index.html", memory: 2048, disk: 1536 });
let projection; try { projection = project(text); } catch (e) { console.error(e.message, e.problems); process.exit(1); }
const read = await readProjection(projection.code, load); times.model = performance.now() - t;
console.log(`kind ${read.app.kind} (${KINDS[read.app.kind]}), lane ${read.app.lane} (${LANES[read.app.lane]}), hosts ${JSON.stringify(read.hosts)}, sound ${read.sound}`);
console.log("plan", JSON.stringify(read.plan));
if (!read.sound) { console.log("Refused: the model's own check of this plan did not hold; nothing was started"); process.exit(1); }
if (read.app.lane !== 3) { console.log(`This runner carries out the machine lane only; this app's plan needs ${LANES[read.app.lane]}.`); process.exit(0); }
if (read.app.manifest !== got.manifestKappa) throw new Error("the projection names another tree");

// The plan, step by step. Anything this runner cannot do is a refusal, not a guess.
const steps = read.plan, run = steps.find((s) => s.step === "run"), unknown = steps.find((s) => !["hold", "machine", "run", "keep"].includes(s.step));
if (unknown) { console.log(`Refused: the plan has a "${unknown.step}" step, and this runner fetches nothing and forwards no port.`); process.exit(0); }
if (!run || run.fields[0] !== 0) { console.log("Refused: the plan's command asks for a host; this machine is allowed none."); process.exit(0); }
const machine = steps.find((s) => s.step === "machine"), entry = run.fields[1];
if (!got.files.some((x) => x.path === entry)) throw new Error(`the plan's command ${entry} is not a file of the tree`);
// The start key: what was held, under which model, on which base machine.
const key = kappa(enc.encode(canonical({ profile: "hologram/start/1", manifest: read.app.manifest, model: projection.sourceId, base: BASE.snapshot, command: entry })));
if (argv.includes("--plan")) { console.log(`start key ${key}; command ./${entry}; the machine was not started (--plan)`); writeFileSync(here("./example-machine/Model.lex.tex"), text); writeFileSync(here("./example-machine/plan.json"), JSON.stringify({ address, commit: got.commit, tree: got.tree, manifest: got.manifestKappa, model: projection.sourceId, facts: f, ...read, startKey: key, base: BASE }, null, 1)); process.exit(0); }
const files = got.files.map((x) => ({ ...x })); if (spoil) { const x = files.find((y) => y.path === entry); x.sent = Uint8Array.from([...x.bytes, 10]); }

t = performance.now();
const first = inMachine(BASE.snapshot, `${deliver(files)}\n${startOf(entry)}`, { sleep: !spoil }); times.firstMachine = performance.now() - t;
times.firstTotal = performance.now() - t0;
if (first.code === 97 || !first.out.includes("HOLO_HELD")) { console.log(`Refused in the guest (exit ${first.code}): ${first.out.trim().split("\n").pop()}`); console.log(`times ms ${JSON.stringify(Object.fromEntries(Object.entries(times).map(([k, v]) => [k, Math.round(v)])))}`); process.exit(spoil && first.code === 97 ? 0 : 1); }
console.log(`first start: exit ${first.code}; around hv ${first.wall.toFixed(3)} s; app ${/HOLO_APP_S ([\d.]+)/.exec(first.out)?.[1]} s; slept in ${first.sleepS} s, ${first.written} bytes written; snapshot ${first.snapshot}`);
console.log(appSaid(first.out));
if (!first.snapshot) { console.error(first.err); process.exit(1); }
writeFileSync(memoPath, JSON.stringify({ ...memo(), [key]: { address, snapshot: first.snapshot, entry, manifest: read.app.manifest, model: projection.sourceId, base: BASE.snapshot } }, null, 1));

// Repeat starts: the snapshot by address, the command, nothing else. The machine is powered off after each.
const repeats = [];
for (let i = 0; i < 3; i++) { const kept = memo()[key], r = inMachine(kept.snapshot, startOf(kept.entry)); repeats.push({ exit: r.code, aroundHvS: r.wall, fromNodeS: +r.fromNode.toFixed(3), appS: Number(/HOLO_APP_S ([\d.]+)/.exec(r.out)?.[1]), same: appSaid(r.out).length > 0 }); if (i === 0) console.log(`repeat start says:\n${appSaid(r.out)}`); }
console.log("repeat starts", JSON.stringify(repeats));
const record = { address, commit: got.commit, tree: got.tree, manifest: got.manifestKappa, model: projection.sourceId, kind: read.app.kind, lane: read.app.lane, plan: read.plan, machineAsked: machine?.fields, base: BASE, startKey: key,
  first: { exit: first.code, aroundHvS: first.wall, sleepS: first.sleepS, bytesWritten: first.written, snapshot: first.snapshot, appS: Number(/HOLO_APP_S ([\d.]+)/.exec(first.out)?.[1]), said: appSaid(first.out) },
  repeats, timesMs: Object.fromEntries(Object.entries(times).map(([k, v]) => [k, Math.round(v)])) };
writeFileSync(here("./example-machine/run.json"), JSON.stringify(record, null, 1)); writeFileSync(here("./example-machine/Model.lex.tex"), text);
console.log(`times ms ${JSON.stringify(record.timesMs)}`);
