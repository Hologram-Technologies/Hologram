// The Prism shell's prism-code verbs that need prism-code itself: init, check, build, verify and inspect, run in this
// page with no server, with the names, arguments, exit codes and --json reports `npx prism-code@<version>` gives.
//
// What runs is the release this shell pins (toolchain-pin.mjs): toolchain/listing.json, held to its BLAKE3 label,
// names every file taken from prism-code's npm release by label, and each is held to that label before anything is
// done with it. Where the bytes come from changes nothing: the IDE's κ folder or toolchain/kappa/ beside the shell
// only say where to ask, and the holospace's store keeps what was admitted by its label, so a second job fetches
// nothing. Lean's kernel is the shell's own (lean-kernel/, the pins reprove.mjs opens), admitted the same way.
//
// To the kernels it is a program like any other: each verb is a name that resolves to one κ, the listing's label,
// and the bytes the command word is told of are the listing's (HK-12: verified only when they are that label). It
// runs as a process (process.mjs, HK-11), and the interfaces it uses of the holospace are put to the program imports
// word first (HK-10): it reads and writes the project's files (filesystem, inside the workspace), the clock and
// random numbers, and nothing else; it has no network of its own. Each job is one worker (toolchain-job.mjs).
//
// Each job is a worker of its own, ended after. Two things are kept in the holospace's store between jobs, each by a
// BLAKE3 key (toolchain-job.mjs verdictKey, imageKey): the verdict Lean's kernel gave on a model's exact files, under
// this toolchain, LexLean and kernel, and the kernel's memory once its library is loaded. A job uses a verdict only
// when its key is the key of the files it judges, and resumes the kernel from the image instead of loading the
// library. What a build makes is bytes, which are judged by the holospace's own open path (verify, run), never on
// the toolchain's word.
import { TOOLCHAIN } from "./toolchain-pin.mjs";
import { labelOf } from "./store.mjs";
import { link } from "./wasi.mjs";
import { walk } from "./workspace.mjs";
import { TOOLCHAIN_COMMANDS, resolvePath } from "./prism-shell.mjs";
import { scriptURL } from "./trusted-types.mjs";
import { admitBytes } from "./vendor/prism-code/src/journey/toolchain.mjs";
import { derive } from "./vendor/prism-code/src/journey/proof-cache.mjs";
import { EXIT, REPORT_SCHEMA, SKIPPED_FOLDERS, blobMount, buildKey, imageKey, modelFilesOf, staticImportsOf, verdictKey, withNodeStandIns } from "./toolchain-job.mjs";
import { runInit } from "./toolchain-init.mjs";

export { TOOLCHAIN };
/** The shell's names that run the toolchain: prism-code's own verbs (prism-shell.mjs). */
export { TOOLCHAIN_COMMANDS };
/** The interfaces a job uses of the holospace, as WASI names them: what the imports word is asked about. */
export const TOOLCHAIN_IMPORTS = Object.freeze(["wasi:cli/environment", "wasi:cli/exit", "wasi:clocks/wall-clock", "wasi:random/random", "wasi:filesystem/preopens"]);
/** How long a job may take, from when it starts: a first build fetches about 6 MB and opens Lean's kernel. */
export const TOOLCHAIN_TIMEOUT_MS = 300000;
/** Where a build is written, under the model's folder, as `prism-code build` writes it. */
export const BUILD_FOLDER = ".prism/build";
/** The holospace page a built holo is opened on (prism-code's holospace-link.mjs HOLOSPACE_PAGE). */
export const HOLOSPACE_PAGE = "https://uor.foundation/prism/holospace/space.html";
export const LISTING_SCHEMA = "holospace/toolchain/2";

const LABEL = /^blake3:[0-9a-f]{64}$/;
const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const listed = (path) => typeof path === "string" && path !== "" && !path.startsWith("/") && !/[\u0000-\u001f\u007f\\?#]/.test(path) && path.split("/").every((part) => part !== "" && part !== "." && part !== "..");
const joined = (dir, path) => (dir === "" ? path : path === "" ? dir : `${dir}/${path}`);

/**
 * The model's files as LexLean reads them, from `dir`, as `[["/path", bytes]]` (toolchain-job.mjs modelFilesOf): no
 * name starting with a dot, no prism.project, no notes, logs or JSON but lake-manifest.json, no target/ or node_modules/.
 */
export async function projectFiles(workspace, dir = "", { limit = 20000 } = {}) {
  const files = await rootFiles(workspace, dir, { limit, skip: false });
  return [...modelFilesOf(files.map(([path, bytes]) => [joined(dir, path), bytes]), dir)];
}

/**
 * What was worked out from a workspace's folder, kept by the label the workspace was at (workspace.label(): the
 * manifest that names every file by its own label, so the same label is the same files, in any workspace). A stored
 * workspace answers each listing and each read with a trip to the store; between two edits nothing has changed, and
 * its label says so in one trip. Kept only when the workspace was at the same label before and after the work, so a
 * change that lands during it is never kept under the wrong name. A workspace with no label is asked each time.
 */
const KEPT_AT_LABEL_MOST = 256;
const keptAtLabel = new Map();
const labelNow = async (workspace) => (typeof workspace?.label === "function" ? Promise.resolve().then(() => workspace.label()).then((label) => (/^blake3:[0-9a-f]{64}$/.test(label ?? "") ? label : null), () => null) : null);
async function atLabel(workspace, key, compute) {
  const label = await labelNow(workspace);
  if (label === null) return compute();
  const name = `${label}
${key}`;
  if (keptAtLabel.has(name)) return keptAtLabel.get(name);
  const value = await compute();
  if ((await labelNow(workspace)) === label) { if (keptAtLabel.size >= KEPT_AT_LABEL_MOST) keptAtLabel.clear(); keptAtLabel.set(name, value); }
  return value;
}

/** The files of the project at `dir` a gate reads, as directory entries with their paths relative to dir, sorted. */
async function rootEntries(workspace, dir, { limit = 20000, skip = true } = {}) {
  return (await atLabel(workspace, `entries
${dir}
${limit}
${skip}`, () => listedEntries(workspace, dir, { limit, skip }))).map((entry) => ({ ...entry }));
}
async function listedEntries(workspace, dir, { limit, skip }) {
  const entries = await walk(workspace, { path: dir, limit });
  if (entries.length >= limit) refuse("toolchain.files", `the project has more than ${limit} entries`);
  const out = [];
  for (const entry of entries) {
    if (entry.dir) continue;
    const rel = dir === "" ? entry.path : entry.path.slice(dir.length + 1);
    if (skip && rel.split("/").slice(0, -1).some((part) => SKIPPED_FOLDERS.includes(part))) continue;
    out.push({ ...entry, rel });
  }
  return out.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
}

/**
 * The model's files of the project at `dir` alone (the folder LexLean reads), as [[path relative to dir, bytes]]:
 * what `lexlean` needs, without listing or reading the rest of the project. With `held` (heldFiles), a file the
 * workspace names by its label is read once and held by that label, in the one map the jobs use, so a check after a
 * keystroke reads nothing that has not changed.
 */
async function modelBytes(workspace, dir, model, held = null) {
  const at = joined(dir, model);
  const entries = await rootEntries(workspace, at);
  return Promise.all(entries.map(async (entry) => [model === "" ? entry.rel : `${model}/${entry.rel}`, held ? await held.read(entry.label, () => workspace.readFile(entry.path)) : await workspace.readFile(entry.path)]));
}

/** Every file of the project at `dir`, as [[path relative to dir, bytes]], leaving out the folders no gate reads. */
async function rootFiles(workspace, dir, options = {}, held = null) {
  const entries = await rootEntries(workspace, dir, options);
  return Promise.all(entries.map(async (entry) => [entry.rel, held ? await held.read(entry.label, () => workspace.readFile(entry.path)) : await workspace.readFile(entry.path)]));
}

/**
 * Files' bytes held in memory by their BLAKE3 label, for the files a workspace's listing names by label: after an
 * edit, a job reads only the files that changed. Bytes are held only once they hash to the label they were listed
 * under, so a file that changed between the listing and the read is never held under the wrong name. What is held is
 * this map's own copy, and what is given is a copy of it. At most `limit` bytes; when over, the oldest go.
 */
export function heldFiles(limit = 32 * 1024 * 1024) {
  const kept = new Map();
  let size = 0;
  return {
    async read(label, read) {
      if (!/^blake3:[0-9a-f]{64}$/.test(label ?? "")) return read();
      const hit = kept.get(label);
      // A copy out and a copy in: a caller may hand its bytes to a worker, which empties them here.
      if (hit) { kept.delete(label); kept.set(label, hit); return hit.slice(); }
      const bytes = await read();
      if (labelOf(bytes) !== label || bytes.length > limit) return bytes;
      kept.set(label, bytes.slice());
      size += bytes.length;
      for (const [old, value] of kept) { if (size <= limit) break; kept.delete(old); size -= value.length; }
      return bytes;
    },
  };
}

/**
 * The same files as [[path relative to dir, BLAKE3 label]], from the listing alone, where the workspace names each
 * file's label (a stored workspace keeps every file as a blob under its label); null where it does not. A kept result
 * is found by these without reading a file.
 */
const labelsOf = (entries) => (entries.every((entry) => /^blake3:[0-9a-f]{64}$/.test(entry.label ?? "")) ? entries.map((entry) => [entry.rel, entry.label]) : null);

/**
 * The project at `dir` listed once: its labels (labelsOf) and a reader of its files from that same listing, each
 * taken from `held` (heldFiles) where its label is there. A save lists the folders once and reads what changed.
 */
async function listedOnce(workspace, dir, held) {
  const entries = await rootEntries(workspace, dir);
  return {
    labels: labelsOf(entries),
    readFiles: () => Promise.all(entries.map(async (entry) => [entry.rel, await held.read(entry.label, () => workspace.readFile(entry.path))])),
  };
}

/** The project at `dir` (model-cli.mjs openProject): its manifest's [model] source, and the LexLean folder (tiers.mjs lexleanProjectDir). */
export async function projectIn(workspace, dir, explicit = null) {
  // Which folder is the project's is read from prism.toml and from where a lexlean.toml lies: the same at the same label.
  const found = await atLabel(workspace, `project
${dir}
${explicit ?? ""}`, () => projectRead(workspace, dir, explicit));
  return found.error ? { error: { ...found.error } } : { ...found };
}
async function projectRead(workspace, dir, explicit) {
  const statOf = (path) => workspace.stat(path).catch(() => null);
  let source = null;
  const manifest = await workspace.readFile(joined(dir, "prism.toml")).catch(() => null);
  if (manifest) {
    const model = /^\[model\]\s*$([\s\S]*?)(?=^\[|$(?![\s\S]))/m.exec(dec.decode(manifest))?.[1] ?? "";
    source = /^source\s*=\s*"([^"\n]*)"/m.exec(model)?.[1] ?? null;
  }
  const has = async (folder) => Boolean(await statOf(joined(joined(dir, folder), "lexlean.toml")));
  if (explicit) {
    const at = resolvePath(`/${dir}`, explicit);
    if (at === null || !(at === dir || at.startsWith(`${dir}/`) || dir === "")) return { error: { code: "tier.project", message: `--project ${explicit} is outside /${dir}` } };
    const rel = dir === "" ? at : at.slice(dir.length + 1);
    if (!(await has(rel))) return { error: { code: "tier.project", message: `no lexlean.toml in --project ${explicit}` } };
    return { model: rel };
  }
  const candidates = [""];
  if (source) {
    let at = resolvePath(`/${dir}`, source);
    while (at !== null && at !== dir && (dir === "" || at.startsWith(`${dir}/`))) {
      candidates.push(dir === "" ? at : at.slice(dir.length + 1));
      at = at.includes("/") ? at.slice(0, at.lastIndexOf("/")) : "";
    }
  }
  for (const candidate of candidates) if (await has(candidate)) return { model: candidate };
  if (!source) {
    const children = [];
    for (const entry of await workspace.readDirectory(dir).catch(() => [])) if (entry.dir && (await has(entry.name))) children.push(entry.name);
    if (children.length === 1) return { model: children[0] };
    if (children.length > 1) return { error: { code: "tier.project", message: `${children.length} LexLean projects here (${children.join(", ")}); name one with --project <dir>` } };
  }
  return { error: { code: "tier.project", message: `no lexlean.toml in /${dir}${source ? ` or under [model] source = ${JSON.stringify(source)}` : " or a directory directly under it"}; name the LexLean project with --project <dir>` } };
}

/**
 * Whether this page runs in WebKit and not a Chromium or Gecko engine. In WebKit (Playwright's WebKit 26), a job in a
 * worker kept open from earlier jobs at times did not answer until its time ran out, where the same job in a fresh
 * worker answered, so there each job keeps its own worker, as before (README, Known limits).
 */
const webKitOnly = () => {
  const [webKit, another] = [/AppleWebKit/, /Chrome|Chromium|CriOS|Edg|Firefox|FxiOS/].map((engine) => engine.test(String(globalThis.navigator?.userAgent)));
  return webKit > another;
};

/**
 * Jobs in a worker kept open between them, one job at a time: the worker keeps prism-code's modules, LexLean and Lean's
 * kernel open (toolchain-job.mjs keptOpen), so the next job opens none of them again. A job that is killed, runs out
 * of time or fails ends the worker, and the next starts a new one. With `keep: false`, every job has a worker of its
 * own, ended after it, as before.
 */
export function workerHost({ entry = new URL("./toolchain-job.mjs", import.meta.url), keep = !webKitOnly() } = {}) {
  let live = 0;
  // What each kept worker holds, by label (see the hand-off below); a worker that ends takes its set with it.
  const heldBy = new WeakMap();
  let idle = null;
  let current = null;
  let queue = Promise.resolve();
  return Object.freeze({
    get live() { return live; },
    keeps: keep,
    /** Whether the worker kept open holds `label` (a part it was sent, or `kernel open <pins>`): it is not sent again. */
    holds: (label) => keep && current !== null && (heldBy.get(current)?.has(label) ?? false),
    start(job, options = {}) {
      // One job at a time: the next waits for the one before it to settle.
      // A job killed while it waits never starts.
      let started = null;
      let killed = false;
      const asked = performance.now();
      const turn = queue.then(() => {
        if (killed) return;
        const began = performance.now();
        started = startNow(job, options);
        // Every job this host ran, in order: what it was, how long it waited for the job before it, how long it ran.
        const ran = (how) => globalThis.performance?.mark?.(JOB_RAN, { detail: { command: job.command, how, askedAt: Math.round(asked), waitedMs: Math.round(began - asked), ranMs: Math.round(performance.now() - began) } });
        return started.done.then(() => ran("done"), () => ran("failed"));
      });
      queue = turn;
      const done = turn.then(() => (started ? started.done : Promise.reject(Object.assign(new Error("killed"), { code: "engine.killed" }))));
      return { done, kill: () => { killed = true; started?.kill(); } };
    },
  });
  function startNow(job, { say = () => {}, timeoutMs = TOOLCHAIN_TIMEOUT_MS } = {}) {
      const reused = keep && idle !== null;
      const worker = reused ? idle : new Worker(scriptURL(entry), { type: "module" });
      idle = null;
      if (!reused) live += 1;
      let settle;
      const done = new Promise((resolve, reject) => { settle = { resolve, reject }; });
      let ended = false;
      // Done well, a kept worker waits for the next job; anything else ends it.
      const end = (fn, { ok = false } = {}) => {
        if (ended) return;
        ended = true;
        clearTimeout(timer);
        worker.onmessage = null;
        worker.onerror = null;
        if (keep && ok) idle = current = worker; else { worker.terminate(); live -= 1; if (current === worker) current = null; }
        fn();
      };
      const timer = setTimeout(() => end(() => settle.reject(Object.assign(new Error(`the job did not end within ${timeoutMs} ms`), { code: "engine.time" }))), timeoutMs);
      worker.onmessage = ({ data }) => {
        if (data?.say) return say(data.say.fd, data.say.text);
        if (data?.done) {
          if (keep && data.done.kernelOpen) holds.add(`kernel open ${data.done.kernelOpen}`);
          return end(() => settle.resolve(data.done), { ok: true });
        }
        if (data?.failed) end(() => settle.reject(Object.assign(new Error(data.failed.message), { code: data.failed.code })));
      };
      worker.onerror = (event) => { event.preventDefault?.(); end(() => settle.reject(Object.assign(new Error(event.message || "the toolchain's worker failed"), { code: "engine.trap" }))); };
      // Content-addressed hand-off (as Hologram moves a κ once): the parts a job needs that never change between jobs
      // (LexLean, the evaluator guest, Lean's kernel's files) are sent to a worker once, and after that by their label
      // alone; the worker keeps what it was given by label. They are copied, never transferred, so what the page
      // holds is never emptied. Only a job's own bytes (a kernel image, a kept build) are transferred.
      const holds = heldBy.get(worker) ?? new Set();
      heldBy.set(worker, holds);
      const sent = { ...job };
      if (job.lexlean && holds.has(job.lexlean.kappa)) sent.lexlean = { ...job.lexlean, bytes: null };
      const kernelKey = job.kernel ? ["loader", "kernel", "library"].map((name) => job.kernel.pins[name].kappa).join(" ") : null;
      if (kernelKey && holds.has(kernelKey)) sent.kernel = { ...job.kernel, files: null };
      if (job.evaluator && job.evaluatorKappa && holds.has(job.evaluatorKappa)) sent.evaluator = null;
      // prism-code's modules, mounted in the worker by the toolchain's label: named, not sent, once it has them.
      const modulesKey = job.modules && job.toolchain ? `modules ${job.toolchain}` : null;
      if (modulesKey && holds.has(modulesKey)) sent.modules = null;
      worker.postMessage({ job: sent }, [job.kernelImage?.buffer, job.built?.holo?.buffer].filter(Boolean));
      if (keep) {
        if (job.lexlean) holds.add(job.lexlean.kappa);
        if (kernelKey) holds.add(kernelKey);
        if (job.evaluator && job.evaluatorKappa) holds.add(job.evaluatorKappa);
        if (modulesKey) holds.add(modulesKey);
      }
      return { done, kill: () => end(() => settle.reject(Object.assign(new Error("killed"), { code: "engine.killed" }))) };
  }
}

// ── the report, as prism-code prints it ───────────────────────────────────────────────────────────────────────────
/** prism/report/1, as model-cli.mjs answers every model verb. */
export const reportOf = (command, durationMs, code, summary, diagnostics) => ({ schema: REPORT_SCHEMA, ok: code === EXIT.OK, command, durationMs, summary, diagnostics });

// What a first open downloads, as prism-code build says it (journey/weight.mjs weightLine, line for line).
const FIRST_OPEN_BUDGET = 200 * 1024;
const sizeOf = (n) => (n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
function weightLine(weight) {
  const parts = weight.parts.slice(0, 3).map((p) => `${p.part} ${sizeOf(p.bytes)}`).join(", ");
  const over = weight.bytes > FIRST_OPEN_BUDGET;
  const view = weight.parts.find((p) => p.part === "view")?.bytes ?? 0;
  const hint = !over ? "under the first-open budget" : view > FIRST_OPEN_BUDGET / 2
    ? `over the first-open budget of ${sizeOf(FIRST_OPEN_BUDGET)}: keep large images and media out of view/ and load them from the page as it runs`
    : `over the first-open budget of ${sizeOf(FIRST_OPEN_BUDGET)}`;
  return `${sizeOf(weight.bytes)} to open (${parts}); ${hint}`;
}

/** The report as a person reads it (model-cli.mjs formatReport, line for line where the browser has the member). */
export function formatReport(r) {
  const lines = [`${r.ok ? "ok      " : "failed  "} ${r.command}, in ${r.durationMs} ms`];
  const s = r.summary;
  if (s.modulesChecked !== undefined) lines.push(`  model      ${s.modulesChecked} module${s.modulesChecked === 1 ? "" : "s"}; ${s.theoremsVerified} of ${s.theoremsDeclared} theorems proved by Lean's kernel ${s.remembered ? "in this browser on these exact files, remembered" : "in this page"}`);
  if (s.idsRegistered !== undefined) lines.push(`  contract   ${s.idsRegistered} IDs, ${s.scenarios} scenarios, ${s.authorities} authorities, ${s.claims} claims; ${s.contractViolations} violation${s.contractViolations === 1 ? "" : "s"}`);
  if (s.artifact) lines.push(`  artifact   ${s.artifact}${s.address ? ` (${s.address})` : ""}`);
  if (s.weight) lines.push(`  size       ${weightLine(s.weight)}`);
  if (s.vectorsTotal !== undefined) lines.push(`  vectors    ${s.vectorsPassed} of ${s.vectorsTotal} acceptance vectors pass`);
  if (s.holospace) lines.push(`  holospace  ${s.holospace.run}: runs it in this holospace, judged again here`, `             or open ${s.holospace.link}`, `             and choose ${s.holospace.choose}: the app runs there, in its own holospace, in your browser`);
  if (s.identitiesVerified !== undefined) lines.push(`  identities ${s.identitiesVerified ? "verified" : "NOT verified"}${s.verdict ? `; the launch verdict ${s.verdict}` : ""}`);
  if (s.reproved) lines.push(`  reproved   ${s.reproved.passed ? `Lean's kernel accepted a proof of all ${s.reproved.theorems.length} theorems again, from the holo alone` : `NOT proved again: ${s.reproved.reason}`}`);
  if (s.carries) lines.push(`  carries    ${["snapshot", "sources", "proof"].map((member) => `${member === "proof" ? "proof record" : member} ${s.carries[member] ? "yes" : "no"}`).join(", ")}`);
  for (const d of r.diagnostics) {
    lines.push(`  ${d.severity === "warning" ? "warning" : "error  "} ${d.file ? `${d.file}${d.line ? `:${d.line}${d.column ? `:${d.column}` : ""}` : ""}: ` : ""}${d.code}: ${String(d.message).replace(/\n/g, "\n    ")}`);
    if (d.remediation) lines.push(`          ${d.remediation}`);
  }
  return `${lines.join("\n")}\n`;
}

/** The link that opens a holo in its own holospace, by its label (prism-code's holospace-link.mjs). */
export const holospaceLink = (address) => (LABEL.test(address ?? "") ? `${HOLOSPACE_PAGE}#app=${address}` : null);

/**
 * Arguments as prism-code's CLI parses them: `--name value`, `--name=value`, flags. `values` are the options that
 * take a value. Gives { positional, options } or { error }.
 */
export function parseArgs(argv, { values = [], flags = [] }) {
  const positional = [];
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--") && a.length > 2) {
      const eq = a.indexOf("=");
      const key = eq > 0 ? a.slice(2, eq) : a.slice(2);
      if (values.includes(key)) {
        const value = eq > 0 ? a.slice(eq + 1) : argv[++i];
        if (typeof value !== "string" || value === "") return { error: `--${key} takes a value` };
        options[key] = value;
      } else if (flags.includes(key) && eq < 0) options[key] = true;
      else return { error: `unknown option ${a}` };
    } else positional.push(a);
  }
  return { positional, options };
}

/**
 * The toolchain, opened by its pin. Given:
 *   pin         toolchain-pin.mjs's TOOLCHAIN by default
 *   base        where the shell is served: the listing and toolchain/kappa/ are beside it
 *   store       the holospace's store ({ getBlob, putBlob, writable }): admitted bytes are kept and read back by label
 *   fetchBytes  (url) -> Uint8Array, how a source is asked; fetch by default
 *   kernel      Lean's kernel's pins, as reprove.mjs kernelPins() gives them; kernelFetch (url) -> Response for them
 *   host        what runs a job: workerHost() in a page; in Node, an object with the same start()
 * Gives { label, version(), listing(), listingBytes(), admit(path), modules(), template(), job(command, extra), runner(command, options) }.
 */
/** Performance marks a page can count: a job that opened Lean's kernel with no image, and an image no store kept. */
export const LEAN_COLD = "holospace:lean-cold";
export const IMAGE_UNKEPT = "holospace:lean-image-unkept";
const leanCold = (command) => globalThis.performance?.mark?.(LEAN_COLD, { detail: { command } });
/** A mark for each job's own account of its time, by stage (toolchain-job.mjs gate): where a slow job spent it. */
export const JOB_TIMINGS = "holospace:job-timings";
export const IMAGE_KEPT = "holospace:lean-image-kept";
export const JOB_RAN = "holospace:job-ran";
/** A mark for each ask of LexLean over a project: its arguments, the label of the ask, and whether an answer was reused. */
export const LEXLEAN_ASKED = "holospace:lexlean-asked";
export const IMAGE_RECALLED = "holospace:lean-image-recalled";
const jobTimed = (command, result) => globalThis.performance?.mark?.(JOB_TIMINGS, { detail: { command, durationMs: result.durationMs, leanOpened: result.leanOpened, ...result.timings } });

export function openToolchain({ pin = TOOLCHAIN, base = new URL("./", import.meta.url), store = null, fetchBytes, kernel, kernelFetch = (url) => globalThis.fetch(url), host = workerHost() } = {}) {
  if (!LABEL.test(pin?.label ?? "")) refuse("toolchain.pin", `${JSON.stringify(pin?.label)} is not the BLAKE3 label of a toolchain`);
  if (!kernel?.loader || !kernel?.kernel || !kernel?.library) refuse("toolchain.kernel", "the toolchain proves with Lean's kernel, and was given no pins for it");
  const source = pin.source.endsWith("/") ? pin.source : `${pin.source}/`;
  // A project's files as they were last read, by label: a job after an edit reads only what changed (heldFiles).
  const fileBytes = heldFiles();
  const hexOf = (kappa) => kappa.slice("blake3:".length);
  const addressOf = (kappa, own) => (own ? new URL(`${pin.kept}${hexOf(kappa)}`, base).href : `${source}${pin.store}${hexOf(kappa)}`);
  const get = fetchBytes ?? (async (url) => { const response = await globalThis.fetch(url); if (!response.ok) refuse("toolchain.fetch", `${url} answered ${response.status}`); return new Uint8Array(await response.arrayBuffer()); });
  const held = new Map();
  /** Bytes by their label: from the store if it holds them as that label, else from where they are asked, once, and kept. */
  const take = (kappa, url) => {
    if (!held.has(kappa)) {
      const taking = (async () => {
        const kept = store ? await store.getBlob(kappa).catch(() => null) : null;
        if (kept && labelOf(kept) === kappa) return kept;
        const bytes = await get(url);
        if (labelOf(bytes) !== kappa) refuse("toolchain.altered", `${url} is ${labelOf(bytes)}, not ${kappa}`);
        if (store && store.writable !== false) await store.putBlob(bytes).catch(() => {});
        return bytes;
      })();
      held.set(kappa, taking);
      taking.catch(() => held.delete(kappa));
    }
    return held.get(kappa);
  };
  let listing = null;
  const read = () => (listing ??= take(pin.label, new URL(pin.listing, base).href).then((bytes) => {
    let parsed;
    try { parsed = JSON.parse(dec.decode(bytes)); } catch { refuse("toolchain.listing", "the toolchain's listing is not JSON"); }
    if (parsed?.schema !== LISTING_SCHEMA || parsed.files === null || typeof parsed.files !== "object") refuse("toolchain.listing", `the toolchain's listing is not ${LISTING_SCHEMA}`);
    for (const [path, file] of Object.entries(parsed.files)) if (!listed(path) || !LABEL.test(file?.kappa ?? "")) refuse("toolchain.listing", `the listing's entry ${JSON.stringify(path)} is not a path and a label`);
    if (parsed.prismCode?.version !== pin.prismCode) refuse("toolchain.listing", `the listing is of prism-code ${parsed.prismCode?.version}, and the pin names ${pin.prismCode}`);
    return Object.freeze({ bytes, ...parsed });
  }).catch((error) => { listing = null; throw error; }));
  const admit = async (path) => {
    const { files } = await read();
    if (!Object.hasOwn(files, path)) refuse("toolchain.listing", `${path} is not a file of the toolchain ${pin.label}`);
    return take(files[path].kappa, addressOf(files[path].kappa, files[path].own === true));
  };
  /** prism-code's modules a job imports, and every module they import, as [[path under the release's src/, bytes]]. */
  let mods = null;
  const modules = () => (mods ??= (async () => {
    const { files, root, entries } = await read();
    const seen = new Map();
    const visit = async (path) => {
      if (seen.has(path)) return;
      if (!Object.hasOwn(files, root + path)) refuse("toolchain.listing", `${root}${path} is imported and is not a file of the toolchain`);
      seen.set(path, null);
      const bytes = await admit(root + path);
      seen.set(path, bytes);
      await Promise.all(staticImportsOf(path, bytes).map(visit));
    };
    await Promise.all(entries.map(visit));
    return [...seen].sort(([a], [b]) => (a < b ? -1 : 1));
  })().catch((error) => { mods = null; throw error; }));
  /**
   * The canonical template and starter page the release's init writes: { index, object(label), page }. index.json is
   * held to its own label (journey/template.mjs canonicalTemplate), and each file to the label the index gives it.
   */
  const template = async () => {
    const { template: indexPath, starterPage, skill: skillFolder = null, files } = await read();
    const index = JSON.parse(dec.decode(await admit(indexPath)));
    if (index.schema !== "prism/template-bundle/1" || labelOf(enc.encode(JSON.stringify(index.files))) !== index.label) refuse("template.altered", `the template's index is not the one its label ${index.label} names`);
    const folder = indexPath.slice(0, indexPath.lastIndexOf("/") + 1);
    const object = async (label) => {
      const bytes = await admit(`${folder}objects/${hexOf(label)}`);
      if (labelOf(bytes) !== label) refuse("template.altered", `the template's object ${label} is not its bytes`);
      return bytes;
    };
    const page = new Map();
    for (const path of Object.keys(files)) if (path.startsWith(starterPage)) page.set(path.slice(starterPage.length), await admit(path));
    // The Prism skill (D25: only from the pinned release, as npx init fetches nothing): SKILL.md and its references,
    // each admitted by its label, and SKILL.md held to the label the release's skills.json pins for it.
    const skill = async () => {
      if (!skillFolder) return null;
      const out = new Map();
      for (const path of Object.keys(files).sort()) if (path.startsWith(skillFolder) && path !== `${skillFolder}skills.json`) out.set(path.slice(skillFolder.length), await admit(path));
      const pins = JSON.parse(dec.decode(await admit(`${skillFolder}skills.json`)));
      if (!out.has("SKILL.md") || labelOf(out.get("SKILL.md")) !== pins?.skills?.prism?.markdown) refuse("template.altered", "the Prism skill is not the one the release pins");
      return out;
    };
    return { index, object, page, skill };
  };
  /** The pinned release's own nameApp, appNames and nameFromDirectory, loaded from the listing and held to their labels. */
  let naming = null;
  const publishedNaming = () => (naming ??= (async () => {
    const { files, root } = await read();
    const seen = new Map();
    const visit = async (path) => {
      if (seen.has(path)) return;
      if (!Object.hasOwn(files, root + path)) refuse("toolchain.listing", `${root}${path} is imported and is not a file of the toolchain`);
      const bytes = await admit(root + path);
      seen.set(path, bytes);
      await Promise.all(staticImportsOf(path, bytes).map(visit));
    };
    await Promise.all(["journey/template.mjs", "init.mjs"].map(visit));
    // Node imports a file URL; a page imports the same bytes from a blob, with node: written as the job's stand-ins.
    let urlOf;
    if (typeof process !== "undefined" && process.versions?.node) {
      const { mkdtemp, mkdir, writeFile } = await import("node:fs/promises");
      const { tmpdir } = await import("node:os");
      const { join, dirname } = await import("node:path");
      const { pathToFileURL } = await import("node:url");
      const at = await mkdtemp(join(tmpdir(), "prism-naming-"));
      for (const [path, bytes] of seen) { await mkdir(dirname(join(at, path)), { recursive: true }); await writeFile(join(at, path), bytes); }
      await writeFile(join(at, "package.json"), '{"type":"module"}\n');
      urlOf = (path) => pathToFileURL(join(at, path)).href;
    } else urlOf = blobMount(withNodeStandIns(seen));
    const named = await import(urlOf("journey/template.mjs"));
    const init = await import(urlOf("init.mjs"));
    return { nameApp: named.nameApp, appNames: named.appNames, nameFromDirectory: init.nameFromDirectory };
  })().catch((error) => { naming = null; throw error; }));
  /** Lean's kernel's three files, decoded and held to their pins, kept in the store by label as reprove keeps them. */
  const kernelStore = store ? { get: (label) => store.getBlob(label).catch(() => null), put: (bytes) => (store.writable === false ? null : store.putBlob(bytes)) } : null;
  // Lean's kernel's files, read and held to their pins once: each job is given the same bytes, never read again.
  let kernelHeld = null;
  const kernelFiles = () => (kernelHeld ??= Promise.all(["loader", "kernel", "library"].map((name) => admitBytes(kernel[name], { store: kernelStore, fetch: kernelFetch, what: `Lean's kernel's ${name}`, refuse: (message) => Object.assign(new Error(message), { code: "toolchain.kernel" }) }))).catch((error) => { kernelHeld = null; throw error; }));

  // ── what is kept between jobs: each a blob by its label, found by a tag named by its key ─────────────────────────
  const VERDICTS = "kappa/verdicts";
  const BUILDS = "kappa/builds";
  const KNOWN = "kappa/theorem-verdicts";
  const PROOFS = "kappa/proofs";
  const IMAGES = "kappa/kernel-images";
  const tagged = Boolean(store) && typeof store.getTag === "function" && typeof store.setTag === "function";
  const keeps = () => tagged && store.writable !== false;
  const hashing = { derive, kappa: labelOf };
  const kernelLabels = { loader: kernel.loader.kappa, kernel: kernel.kernel.kappa, library: kernel.library.kappa };
  /** The blob a tag leads to, only when its bytes are that label. */
  const tagBlob = async (repository, key) => {
    if (!tagged) return null;
    const label = await store.getTag(repository, key.slice(7)).catch(() => null);
    const bytes = label ? await store.getBlob(label).catch(() => null) : null;
    return bytes && labelOf(bytes) === label ? bytes : null;
  };
  const keepTagged = async (repository, key, bytes) => {
    if (!keeps()) return;
    const put = await store.putBlob(bytes);
    await store.setTag(repository, key.slice(7), put?.label ?? labelOf(bytes));
  };
  const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  const json = (bytes) => { try { return JSON.parse(dec.decode(bytes)); } catch { return null; } };
  /**
   * What is kept for these files: the verdicts, a build's (with its record) and a check's, as [{ key, proved }], and
   * the holo a build made from them, as { key, holo, label, name, carries, page, vectors } or null. A job checks
   * each key against the files it judges, and the holo against its label, before it takes either.
   */
  // The projects a build here proved, each by the BLAKE3 label of its files' listing (every byte of every file the
  // build was given: the model and the registers, as prism-code's build cache keys one): what brief may call proved.
  const builtTrees = new Set();
  // A project's files as [path, label] pairs, sorted, named by their own label: what brief's "proved" is held to.
  const treeKey = (labelled) => labelOf(enc.encode(JSON.stringify(labelled.slice().sort((a, b) => (a[0] < b[0] ? -1 : 1)))));
  const labelled = (files) => files.map(([path, bytes]) => [path, labelOf(bytes)]);
  const recalled = async (files, model, { sources = true } = {}) => {
    const { lexlean, evaluator, files: listed } = await read();
    const modelFiles = modelFilesOf(files, model);
    const [recordKey, plainKey] = [true, false].map((record) => verdictKey(hashing, modelFiles, { toolchain: pin.label, lexlean: lexlean.kappa, kernel: kernelLabels, record }));
    const verdicts = (await Promise.all([recordKey, plainKey].map(async (key) => {
      const proved = json((await tagBlob(VERDICTS, key)) ?? new Uint8Array());
      return proved?.ok === true ? { key, proved } : null;
    }))).filter(Boolean);
    const key = buildKey(hashing, recordKey, listed[evaluator]?.kappa ?? "", sources);
    const meta = json((await tagBlob(BUILDS, key)) ?? new Uint8Array());
    const holo = meta?.label ? await store.getBlob(meta.label).catch(() => null) : null;
    const built = holo && labelOf(holo) === meta.label ? { ...meta, key, holo } : null;
    return { verdicts, built };
  };
  const keepVerdict = ({ key, proved }) => keepTagged(VERDICTS, key, enc.encode(JSON.stringify(proved)));
  const keepBuild = async ({ key, ...meta }, holo) => {
    if (!keeps()) return;
    await store.putBlob(holo);
    await keepTagged(BUILDS, key, enc.encode(JSON.stringify(meta)));
  };
  /** The kernel's memory with its library loaded, kept gzipped; null when none is kept or it does not read. */
  // The last image made is also held here, gzipped (about 10 MB): a store that cannot keep or give it back (WebKit, at
  // times, in CI: every check then opened Lean's kernel afresh, about fifty seconds each) costs nothing while this page
  // is open. The store is still asked, for the next page.
  let imageHeld = null;
  // Seen from outside, as performance marks: each job that opened Lean's kernel with no image (LEAN_COLD), and the first
  // time an image could not be kept in the store, with why (IMAGE_UNKEPT, once a page), so a slow check says why.
  let unkeptSaid = false;
  const unkept = (reason) => {
    if (unkeptSaid) return;
    unkeptSaid = true;
    console.warn(`Lean's kernel image is held in this page only: ${reason}`);
    globalThis.performance?.mark?.(IMAGE_UNKEPT, { detail: { reason } });
  };
  const recallImage = async () => {
    if (host.holds?.(`kernel open ${["loader", "kernel", "library"].map((name) => kernel[name].kappa).join(" ")}`)) return null;
    const key = await imageKey(hashing, kernelLabels);
    const gz = imageHeld?.key === key ? imageHeld.gz : await tagBlob(IMAGES, key);
    const from = performance.now();
    const raw = gz ? await through(gz, new DecompressionStream("gzip")).catch(() => null) : null;
    globalThis.performance?.mark?.(IMAGE_RECALLED, { detail: { rawBytes: Number(raw?.length), gunzipMs: Math.round(performance.now() - from), sinceLoadMs: Math.round(performance.now()) } });
    return raw;
  };
  /**
   * Each theorem's verdict, by prism-code's Merkle key over its statement and the definitions it depends on (the
   * `known` map proveSnapshot takes), kept as one list under a key over the toolchain and the kernel. The newest are
   * kept first, at most KNOWN_MOST.
   */
  const KNOWN_MOST = 5000;
  const knownKey = () => derive("holospace/theorem-verdicts/1", [pin.label, kernelLabels.loader, kernelLabels.kernel, kernelLabels.library]);
  const recallKnown = async () => {
    const list = json((await tagBlob(KNOWN, knownKey())) ?? new Uint8Array());
    return Array.isArray(list) ? list.filter((entry) => Array.isArray(entry) && typeof entry[0] === "string" && Array.isArray(entry[1]?.axioms)) : [];
  };
  const keepKnown = async (given, fresh) => {
    const merged = new Map(given);
    for (const [key, value] of fresh) { merged.delete(key); merged.set(key, value); }
    await keepTagged(KNOWN, knownKey(), enc.encode(JSON.stringify([...merged].slice(-KNOWN_MOST))));
  };
  /** The model's proofs, by the key proof-cache.mjs names, kept as prism-code keeps them on the machine. */
  const proofsKey = () => derive("holospace/model-proofs/1", [pin.label, kernelLabels.loader, kernelLabels.kernel, kernelLabels.library]);
  const recallProofs = async () => {
    const list = json((await tagBlob(PROOFS, proofsKey())) ?? new Uint8Array());
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const entry of list) {
      if (!Array.isArray(entry) || typeof entry[0] !== "string" || typeof entry[1] !== "string") continue;
      const bytes = await store.getBlob(entry[1]).catch(() => null);
      if (bytes && labelOf(bytes) === entry[1]) out.push([entry[0], bytes]);
    }
    return out;
  };
  const keepProofs = async (given, fresh) => {
    if (!keeps()) return;
    const merged = new Map(given);
    for (const [key, bytes] of fresh) {
      const raw = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      const put = await store.putBlob(raw);
      merged.delete(key);
      merged.set(key, put?.label ?? labelOf(raw));
    }
    await keepTagged(PROOFS, proofsKey(), enc.encode(JSON.stringify([...merged])));
  };
  const keepImage = async (raw) => {
    const key = await imageKey(hashing, kernelLabels);
    const from = performance.now();
    const gz = await through(raw, new CompressionStream("gzip"));
    // How large the image is and how long gzipping it took in this page: a mark a page can read (IMAGE_KEPT).
    globalThis.performance?.mark?.(IMAGE_KEPT, { detail: { rawBytes: raw.length, gzBytes: gz.length, gzipMs: Math.round(performance.now() - from), sinceLoadMs: Math.round(performance.now()) } });
    imageHeld = { key, gz };
    if (!keeps()) return unkept("the store keeps nothing");
    await keepTagged(IMAGES, key, gz).catch((error) => unkept(String(error?.message ?? error)));
  };

  /** Everything a job is given, each part held to its label. */
  async function job(command, extra = {}) {
    const { prismCode, lexlean, evaluator, files: listed } = await read();
    if (command === "inspect" || command === "generate") return { command, version: prismCode.version, modules: await modules(), ...extra };
    // explain and lexlean need LexLean and nothing else: no evaluator, no kernel.
    if (command === "explain" || command === "lexlean") return { command, version: prismCode.version, modules: await modules(), toolchain: pin.label, ...extra, lexlean: { bytes: await admit(lexlean.file), kappa: lexlean.kappa, encoding: lexlean.encoding } };
    const [mods, gz, guest, kernelBytes] = await Promise.all([modules(), admit(lexlean.file), admit(evaluator), kernelFiles()]);
    const plain = (p) => ({ kappa: p.kappa, url: p.url, encoding: p.encoding });
    // The page's own held bytes, not copies: no host transfers them (a worker is sent a copy, once, by label).
    return {
      command, version: prismCode.version, modules: mods, toolchain: pin.label, ...extra,
      lexlean: { bytes: gz, kappa: lexlean.kappa, encoding: lexlean.encoding },
      evaluator: guest, evaluatorKappa: listed[evaluator]?.kappa ?? null,
      kernel: { pins: { loader: plain(kernel.loader), kernel: plain(kernel.kernel), library: plain(kernel.library) }, files: kernelBytes },
    };
  }

  /**
   * What runs `command` as a process (spawnProcess's runner), with prism-code's arguments and exit codes:
   *   init [<dir>] [--name <name>] [--no-skill]
   *   check [<dir>] [--project <dir>] [--json]          check <app.holo> [--json]
   *   build [<dir>] [--project <dir>] [--out <dir>] [--no-sources] [--json]
   *   verify [<app.holo | dir>] [--project <dir>] [--json]
   *   inspect <app.holo> [--json] [--format <path>]
   * `open(holoBytes, { prove })` is the holospace's own judgement, which verify and `check <app.holo>` report.
   */
  const runner = (command, { open = null } = {}) => async (bytes, { args = [], cwd = "", workspace = null, decide, output = null, timeoutMs = TOOLCHAIN_TIMEOUT_MS } = {}) => {
    if (!TOOLCHAIN_COMMANDS.includes(command)) refuse("toolchain.job", `${command} is not a command of the toolchain`);
    if (labelOf(bytes) !== pin.label) refuse("toolchain.altered", `${command} was given bytes that are not the toolchain ${pin.label}`);
    // The kernel's word on each interface the toolchain uses, before anything of it runs.
    await link(TOOLCHAIN_IMPORTS, { decide });
    const say = (fd, text) => output?.(fd, enc.encode(text));
    let running = null;
    let killed = false;
    const started = Date.now();
    const usage = (message, line) => { say(2, `${message}\n\nUsage: ${line}\n`); return { code: EXIT.USAGE }; };
    const run = async (given) => {
      if (killed) refuse("engine.killed", "killed");
      running = host.start(given, { say, timeoutMs });
      return running.done;
    };
    const shownFrom = (path) => {
      // A path of the workspace as the report names it: relative to the folder the shell is in, as prism-code's
      // are to the folder it runs in.
      const from = cwd === "" ? [] : cwd.split("/");
      const to = path === "" ? [] : path.split("/");
      let i = 0;
      while (i < from.length && i < to.length && from[i] === to[i]) i += 1;
      return [...from.slice(i).map(() => ".."), ...to.slice(i)].join("/");
    };
    const statOf = (path) => workspace.stat(path).catch(() => null);
    const answer = (code, summary, diagnostics, json) => {
      const report = reportOf(command, Date.now() - started, code, summary, diagnostics);
      say(1, json ? `${JSON.stringify(report, null, 2)}\n` : formatReport(report));
      return { code };
    };
    /** The project at `dir` (model-cli.mjs openProject): its manifest's [model] source, and the LexLean folder (tiers.mjs lexleanProjectDir). */
    const projectAt = (dir, explicit) => projectIn(workspace, dir, explicit);
    const refusedProject = (error, json) => answer(EXIT.REFUSED, {}, [{ code: error.code, severity: "error", file: null, line: null, column: null, message: error.message, remediation: "Run init <dir> to scaffold a project, or name the model with --project <dir>." }], json);
    /** The holo build wrote for the model at `model`: the one .holo under its .prism/build, or null. */
    const builtIn = async (model) => {
      const folder = joined(model, BUILD_FOLDER);
      const holos = (await workspace.readDirectory(folder).catch(() => [])).filter((entry) => !entry.dir && entry.name.endsWith(".holo"));
      return holos.length === 1 ? joined(folder, holos[0].name) : null;
    };
    /** verify's judgement of a holo (model-cli.mjs replay): the holospace's own open, the proof record re-proved. */
    const judge = async (path, holo) => {
      const summary = { artifact: shownFrom(path), identitiesVerified: false, vectorsPassed: 0, vectorsTotal: 0 };
      const diagnostics = [];
      if (typeof open !== "function") return { code: EXIT.REFUSED, summary, diagnostics: [{ code: "verify.unjudged", severity: "error", file: summary.artifact, line: null, column: null, message: "This shell has no holospace to judge a holo with.", remediation: null }] };
      const opened = await open(holo, { prove: true });
      const facts = opened.facts ?? {};
      summary.identitiesVerified = facts.seal === "intact" && facts.members === "match";
      summary.vectorsPassed = opened.replay?.passed ?? 0;
      summary.vectorsTotal = opened.replay?.total ?? 0;
      summary.sealed = { passed: summary.identitiesVerified };
      summary.vectors = { passed: facts.vectors === "passed", replayed: summary.vectorsPassed, total: summary.vectorsTotal };
      summary.verdict = opened.verdict;
      summary.reproved = opened.reproved ? { passed: opened.reproved.passed === true, theorems: opened.reproved.theorems ?? [], ...(opened.reproved.reason ? { reason: opened.reproved.reason } : {}) } : { passed: false, theorems: [], reason: "this holospace has no Lean kernel to prove with" };
      const d = (code, message, remediation = "Build it again from the model; never edit its bytes.") => diagnostics.push({ code, severity: "error", file: summary.artifact, line: null, column: null, message, remediation });
      if (!summary.identitiesVerified) d("holo.identities", "The identities the holo states are not the identities of its bytes.");
      if (summary.vectorsTotal === 0) d("vectors.none", "The artifact carries no acceptance vector, so nothing was replayed.", "State examples in the model: one for every accepted path and every typed error.");
      for (const index of (Array.isArray(opened.replay?.failed) ? opened.replay.failed : []).slice(0, 12)) d("vectors.failed", `Acceptance vector ${index?.index ?? index} answers otherwise than the model states.`, "Repair the rule or the example in the model, then build again.");
      if (summary.reproved.passed !== true) d("verify.reproved", summary.reproved.reason ?? "The holo was not proved again.");
      if (opened.verdict !== "verified" && diagnostics.length === 0) d(`holo.${opened.verdict}`, `The holospace's launch verdict is ${opened.verdict}.`);
      return { code: diagnostics.length > 0 ? EXIT.FAILED : EXIT.OK, summary, diagnostics };
    };

    const exit = (async () => {
      if (!workspace) { say(2, `${command}: there is no workspace\n`); return { code: EXIT.REFUSED }; }
      if (command === "init") {
        const { prismCode } = await read();
        const code = await runInit(args, { workspace, dir: cwd, resolvePath, template: await template(), version: prismCode.version, say, naming: await publishedNaming() });
        return { code };
      }
      if (command === "inspect") {
        const parsed = parseArgs(args, { values: ["format"], flags: ["json"] });
        if (parsed.error) return usage(parsed.error, "inspect <app.holo> [--json] [--format <path>]");
        if (parsed.positional.length !== 1) return usage("inspect takes one artifact", "inspect <app.holo> [--json] [--format <path>]");
        const path = resolvePath(`/${cwd}`, parsed.positional[0]);
        const holo = path === null ? null : await workspace.readFile(path).catch(() => null);
        if (holo === null) { say(2, `load.path: /${path ?? parsed.positional[0]} does not exist\n`); return { code: EXIT.REFUSED }; }
        const result = await run(await job("inspect", { holo: holo.slice(), format: parsed.options.format ?? null }));
        if (result.error) { say(2, `${result.error}\n`); return { code: result.code }; }
        say(1, typeof parsed.options.format === "string" ? result.text : parsed.options.json ? result.json : result.text);
        return { code: result.code };
      }
      // generate: the typed client of a verified app in a language (prism-code generate), derived from its model and
      // never edited by hand: written under the project's .prism/generate/<language>/ with prism-generate.json beside it.
      if (command === "generate") {
        const form = "generate <app.holo> [--lang js|rust|python] [--out <dir>] [--json]";
        const parsed = parseArgs(args, { values: ["lang", "out"], flags: ["json"] });
        if (parsed.error) return usage(parsed.error, form);
        if (parsed.positional.length !== 1) return usage("generate takes one app: its .holo", form);
        const path = resolvePath(`/${cwd}`, parsed.positional[0]);
        const holo = path === null ? null : await workspace.readFile(path).catch(() => null);
        if (holo === null) { say(2, `load.path: /${path ?? parsed.positional[0]} does not exist\n`); return { code: EXIT.REFUSED }; }
        const language = parsed.options.lang ?? "js";
        // Derived only from a verified app: the holospace judges it first (sealed, identities, every vector, the proof
        // record re-proved), as verify does; a holo it does not verify is generated from by nothing.
        const judged = await judge(path, holo);
        if (judged.code !== EXIT.OK) {
          say(2, `generate: /${path} is not generated from: ${judged.diagnostics.map((d) => d.code).join(", ") || "not verified"}
`);
          return { code: EXIT.REFUSED };
        }
        const result = await run(await job("generate", { holo: holo.slice(), language }));
        if (result.error) { say(2, `${result.error}\n`); return { code: result.code }; }
        const folder = path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "";
        const out = parsed.options.out ? resolvePath(`/${cwd}`, parsed.options.out) : `${folder.replace(/\.prism\/build\/$/, "")}.prism/generate/${language}`;
        for (const [name, text] of result.files) await workspace.writeFile(`${out}/${name}`, new TextEncoder().encode(text));
        if (parsed.options.json) say(1, `${JSON.stringify({ language, out: `/${out}`, files: Object.fromEntries(result.files.map(([name, , label]) => [name, label])) }, null, 2)}\n`);
        else say(1, `generate: ${result.files.length - 1} ${language} files and prism-generate.json in /${out}, derived from the app's model; edit the model, never these\n`);
        return { code: EXIT.OK };
      }
      // explain: LexLean's own command, for each code given. Not a verb of prism-code; no project is read.
      if (command === "explain") {
        const form = "explain <code>... [--json]";
        const parsed = parseArgs(args, { values: [], flags: ["json"] });
        if (parsed.error) return usage(parsed.error, form);
        if (parsed.positional.length === 0) return usage("explain takes at least one diagnostic code, such as LLP2003", form);
        const result = await run(await job("explain", { codes: parsed.positional }));
        if (parsed.options.json) say(1, `${JSON.stringify({ explanations: result.explanations, unknown: result.unknown }, null, 2)}\n`);
        else {
          for (const text of Object.values(result.explanations)) say(1, `${text.trimEnd()}\n\n`);
          for (const code of result.unknown) say(2, `explain: ${code} is not a diagnostic code LexLean knows\n`);
        }
        return { code: result.code };
      }
      // lexlean: LexLean itself, with its own arguments, over the model of the project the shell is in. Not a verb of
      // prism-code. What it prints and the code it exits with are LexLean's, unchanged.
      if (command === "lexlean") {
        const target = resolvePath("/" + cwd, ".");
        const project = target === null ? { error: "outside" } : await projectAt(target, undefined);
        const given = project.error ? null : { files: await modelBytes(workspace, target, project.model, fileBytes), model: project.model };
        // `production verify-artifact <bundle>` (docs/HOLO-BUILD-PLAN.md, step 3.3): the bundle's own files are laid
        // into the job beside the model's, at the path LexLean will be given, so a published bundle is replayed in the
        // tab without the source, Lean or the network. Only a folder inside the model's folder is reachable, as it is
        // for LexLean anywhere; the path is given to LexLean as it sees it, from the model's folder.
        let jobArgs = args.map(String);
        const replay = jobArgs.indexOf("verify-artifact");
        if (given && replay >= 0) {
          const at = jobArgs.findIndex((a, i) => i > replay && !a.startsWith("-"));
          const bundle = at >= 0 ? resolvePath("/" + target, jobArgs[at]) : null;
          const home = joined(target, project.model);
          if (bundle !== null && (home === "" ? bundle !== "" : bundle.startsWith(`${home}/`))) {
            const inside = home === "" ? bundle : bundle.slice(home.length + 1);
            const entries = await rootEntries(workspace, bundle, { limit: 4096, skip: false }).catch(() => []);
            given.extra = await Promise.all(entries.map(async (e) => [`/${inside}/${e.rel}`, await fileBytes.read(e.label, () => workspace.readFile(e.path))]));
            jobArgs = jobArgs.map((a, i) => (i === at ? inside : a));
          }
        }
        const result = await run(await job("lexlean", { args: jobArgs, project: given }));
        if (result.stdout) say(1, result.stdout);
        if (result.stderr) say(2, result.stderr);
        return { code: result.code };
      }
      // lock and eval: prism-code's own (model-cli.mjs modelLock, modelEval), run as jobs on the model's files.
      if (command === "lock" || command === "eval" || command === "defects" || command === "brief") {
        const form = command === "lock" ? "lock [<dir>] [--project <dir>] [--check] [--json]" : command === "defects" ? "defects [<dir>] [--json]" : command === "brief" ? "brief [<dir>] [--print] [--json]" : "eval [<request>...] [--project <dir>] [--vectors] [--as-vector] [--json]";
        const parsed = parseArgs(args, { values: command === "defects" || command === "brief" ? [] : ["project"], flags: command === "lock" ? ["json", "check", "toolchain"] : command === "defects" ? ["json"] : command === "brief" ? ["json", "print"] : ["json", "vectors", "as-vector"] });
        if (parsed.error) return usage(parsed.error, form);
        if (parsed.options.toolchain) { say(2, "lock --toolchain: not supported here: it moves the project to the Lean toolchain of the template npm's package carries. Run it on your machine: npx prism-code@" + (await read()).prismCode.version + " lock --toolchain (shell.notsupported)\n"); return { code: 69 }; }
        if (command !== "eval" && parsed.positional.length > 1) return usage(`${command} takes at most one project`, form);
        const target = resolvePath("/" + cwd, command !== "eval" ? (parsed.positional[0] ?? ".") : ".");
        if (target === null || !(await statOf(target))) return answer(EXIT.REFUSED, {}, [{ code: "load.path", severity: "error", file: null, line: null, column: null, message: "/" + (target ?? parsed.positional[0]) + " does not exist", remediation: "Name a project directory." }], parsed.options.json);
        const project = await projectAt(target, parsed.options.project);
        if (project.error) return refusedProject(project.error, parsed.options.json);
        const files = await rootFiles(workspace, target);
        const shownAs = shownFrom(target);
        const given = command === "lock"
          ? { project: { files, model: project.model, shownAs: shownAs === "" ? "" : shownAs + "/" }, check: parsed.options.check === true }
          : command === "defects" ? { project: { files, model: project.model, shownAs: shownAs === "" ? "" : shownAs + "/" }, remembered: [], known: [] }
          : command === "brief" ? { project: { files, model: project.model, shownAs: shownAs === "" ? "" : shownAs + "/" }, remembered: [], known: [], print: parsed.options.print === true, lastBuild: builtTrees.has(treeKey(labelled(files))), defectsRun: await workspace.readFile(joined(joined(target, project.model), ".prism/cache/defects.json")).then((b) => JSON.parse(dec.decode(b))).catch(() => null) }
          : { project: { files, model: project.model, shownAs: shownAs === "" ? "" : shownAs + "/" }, requests: parsed.positional, vectors: parsed.options.vectors === true, asVector: parsed.options["as-vector"] === true };
        const result = await run(await job(command, given));
        for (const [path, bytes] of result.writes ?? []) await workspace.writeFile(joined(target, path), new Uint8Array(bytes));
        const summary = command === "lock" && result.summary?.lockfile ? { ...result.summary, lockfile: shownFrom(joined(target, result.summary.lockfile)) } : command === "brief" && result.summary?.brief ? { ...result.summary, brief: shownFrom(joined(target, "BRIEF.md")) || "BRIEF.md" } : result.summary;
        return answer(result.code, summary, result.diagnostics, parsed.options.json);
      }
      const forms = {
        check: "check [<dir>] [--project <dir>] [--json]",
        build: "build [<dir>] [--project <dir>] [--out <dir>] [--no-sources] [--json]",
        verify: "verify [<app.holo | dir>] [--project <dir>] [--json]",
      };
      const parsed = parseArgs(args, { values: command === "build" ? ["project", "out"] : ["project"], flags: command === "build" ? ["json", "no-sources"] : ["json"] });
      if (parsed.error) return usage(parsed.error, forms[command]);
      const { positional, options } = parsed;
      if (positional.length > 1) return usage(`${command} takes at most one ${command === "verify" ? "holo or project" : "project"}`, forms[command]);
      const target = resolvePath(`/${cwd}`, positional[0] ?? ".");
      if (target === null) { say(2, `${command}: ${positional[0]} is not in the workspace\n`); return { code: EXIT.REFUSED }; }
      const info = await statOf(target);
      if (!info) return answer(EXIT.REFUSED, {}, [{ code: "load.path", severity: "error", file: null, line: null, column: null, message: `/${target} does not exist`, remediation: "Name a holo, or a project directory." }], options.json);
      // A holo: verify judges it (and check, without a policy, says its verdict); build takes a project.
      if (!info.dir) {
        if (command === "build") return usage("build takes a project directory, not a holo", forms.build);
        const holo = await workspace.readFile(target);
        const judged = await judge(target, holo);
        return answer(judged.code, judged.summary, judged.diagnostics, options.json);
      }
      const project = await projectAt(target, options.project);
      if (project.error) return refusedProject(project.error, options.json);
      const { labels, readFiles } = await listedOnce(workspace, target, fileBytes);
      const model = project.model;
      const shownAs = shownFrom(target);
      const sources = options["no-sources"] !== true;
      const result = await compute(command, { labels, readFiles, model, shownAs, sources, run, say });
      const modelAt = joined(target, model);
      for (const [path, bytes] of result.writes ?? []) await workspace.writeFile(joined(target, path), new Uint8Array(bytes));
      if (command === "check") return answer(result.code, result.summary, result.diagnostics, options.json);
      if (command === "build") {
        if (result.code !== EXIT.OK) return answer(result.code, result.summary, result.diagnostics, options.json);
        builtTrees.add(treeKey(labels ?? labelled(await rootFiles(workspace, target))));
        const name = /^[A-Za-z0-9._-]+$/.test(result.holo.name ?? "") ? result.holo.name : "app";
        let path = joined(joined(modelAt, BUILD_FOLDER), `${name}.holo`);
        const holo = new Uint8Array(result.holo.bytes);
        await workspace.writeFile(path, holo);
        if (options.out) {
          const out = resolvePath(`/${cwd}`, options.out);
          if (out === null) return usage(`--out ${options.out} is not in the workspace`, forms.build);
          path = joined(out, `${name}.holo`);
          await workspace.writeFile(path, holo);
        }
        const address = labelOf(holo);
        const artifact = shownFrom(path);
        return answer(EXIT.OK, { ...result.summary, holospace: { run: "run", link: holospaceLink(address), choose: artifact }, artifact, address, bytes: holo.length, ...(result.weight ? { weight: result.weight } : {}), site: null }, result.diagnostics, options.json);
      }
      // verify of a project: the gate again, then what build wrote, which must be the build of the model as it is.
      if (result.code !== null) return answer(result.code, result.summary, result.diagnostics, options.json);
      const built = await builtIn(modelAt);
      const unbuilt = (code, message) => answer(EXIT.FAILED, result.summary, [...result.diagnostics, { code, severity: "error", file: null, line: null, column: null, message, remediation: "Run build, then verify again." }], options.json);
      if (built === null) return unbuilt("verify.unbuilt", "The model checks and is proved, and nothing is built from it yet.");
      const holo = await workspace.readFile(built);
      if (labelOf(holo) !== labelOf(new Uint8Array(result.holo.bytes))) return unbuilt("verify.stale", "What is built is the build of an earlier model: the sources or the page changed since.");
      const judged = await judge(built, holo);
      const gateSummary = Object.fromEntries(Object.entries(result.summary).filter(([key]) => !["vectorsPassed", "vectorsTotal", "carries"].includes(key)));
      return answer(judged.code, { ...gateSummary, ...judged.summary, address: labelOf(holo), ...(result.summary.page ? { page: result.summary.page } : {}) }, [...result.diagnostics, ...judged.diagnostics], options.json);
    })();
    return {
      exit,
      write() {},
      end() {},
      kill() { killed = true; running?.kill(); },
    };
  };

  // ── a whole check or build, remembered by its inputs ───────────────────────────────────────────────────────────────
  // A check or a build is a function of the files it is given (every file of the project but the folders no gate
  // reads, so never what a build writes under .prism/), where the model is, how paths are shown, whether sources are
  // carried, and the toolchain, LexLean, evaluator and kernel. Its whole result is kept under a derivation over all of
  // them, and the same inputs are answered with it, with no job. Only a result that passed is kept. verify never is.
  const RESULTS = "kappa/results";
  /** `labels` is [[path, BLAKE3 label]] of every file the job would be given. */
  const resultKey = async (command, { labels, model, shownAs, sources }) => {
    const { lexlean, evaluator, files: listed } = await read();
    const named = labels.map(([path, label]) => `${path}\u0000${label}`).sort();
    return derive("holospace/toolchain-result/1", [command, pin.label, lexlean.kappa, listed[evaluator]?.kappa ?? "", kernelLabels.loader, kernelLabels.kernel, kernelLabels.library, model, shownAs, sources ? "sources" : "no-sources", String(named.length), ...named]);
  };
  const recallResult = async (key) => {
    const kept = json((await tagBlob(RESULTS, key)) ?? new Uint8Array());
    if (!kept || kept.code !== EXIT.OK) return null;
    let holo = null;
    if (kept.holo) {
      const bytes = await store.getBlob(kept.holo.label).catch(() => null);
      if (!bytes || labelOf(bytes) !== kept.holo.label) return null;
      holo = { ...kept.holo, bytes };
    }
    return { ...kept, holo, writes: (kept.writes ?? []).map(([path, text]) => [path, enc.encode(text)]) };
  };
  const keepResult = async (keys, result) => {
    if (!keeps() || result.code !== EXIT.OK) return;
    if ((result.writes ?? []).some(([, bytes]) => textOrNull(bytes) === null)) return;
    if (result.holo) await store.putBlob(new Uint8Array(result.holo.bytes).slice());
    const kept = enc.encode(JSON.stringify({
      code: result.code, summary: result.summary, diagnostics: result.diagnostics, ...(result.weight ? { weight: result.weight } : {}),
      writes: (result.writes ?? []).map(([path, bytes]) => [path, textOrNull(bytes)]),
      ...(result.holo ? { holo: { label: result.holo.label, name: result.holo.name ?? null } } : {}),
    }));
    for (const key of new Set(keys)) await keepTagged(RESULTS, key, kept);
  };
  const textOrNull = (bytes) => { try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return null; } };

  /**
   * The result of `command` (check, build or verify) on a project's files, as a job gives it: a kept one for exactly
   * these inputs, or a job's, with what the job made kept for next time. `run(job)` runs a job; `say` is told when a
   * kept result answered.
   */
  let keeping = Promise.resolve();
  async function compute(command, { labels = null, readFiles, model, shownAs, sources, run, say = () => {} }) {
    await keeping;
    // The key is found from the workspace's own labels where it names them, so a kept result is answered without
    // reading a file; otherwise from the files' bytes.
    let files = null;
    if (labels === null) { files = await readFiles(); labels = files.map(([path, bytes]) => [path, labelOf(bytes)]); }
    const inputs = { labels, model, shownAs, sources };
    const key = command === "verify" ? null : await resultKey(command, inputs).catch(() => null);
    if (key) {
      const hit = await recallResult(key).catch(() => null);
      if (hit) {
        say(2, `${command}: the result for these exact files, remembered\n`);
        return { ...hit, summary: { ...hit.summary, remembered: true } };
      }
    }
    files ??= await readFiles();
    // The bytes read must be the bytes the listing named: if a file changed between the two, the key is found again.
    const read = files.map(([path, bytes]) => [path, labelOf(bytes)]);
    if (JSON.stringify(read) !== JSON.stringify([...labels].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))) inputs.labels = read;
    // verify proves and builds again: nothing kept is given it.
    const [kept, kernelImage, known, proofs] = await Promise.all([
      command === "verify" ? { verdicts: [], built: null } : recalled(files, model, { sources }).catch(() => ({ verdicts: [], built: null })),
      recallImage().catch(() => null),
      recallKnown().catch(() => []),
      recallProofs().catch(() => []),
    ]);
    const given = { project: { files, model, shownAs: shownAs === "" ? "" : `${shownAs}/` }, sources, remembered: kept.verdicts, known: command === "verify" ? [] : known, proofs: command === "verify" ? [] : proofs, ...(command === "build" && kept.built ? { built: kept.built } : {}), kernelImage };
    const result = await run(await job(command, given));
    // Kept for the next job, after the answer: the person is not made to wait on the store. The next job waits for
    // it (keeping, below), so it is given all this one learned; a store that cannot keep costs only the time saved.
    // A copy of the build: the store may hand its bytes to a worker, and the build's own are written to the workspace.
    const holoCopy = result.builtNow && result.holo ? new Uint8Array(result.holo.bytes).slice() : null;
    keeping = keeping.then(async () => {
      if (result.remember) await keepVerdict(result.remember).catch(() => {});
      if (Array.isArray(result.known)) await keepKnown(known, result.known).catch(() => {});
      if (result.builtNow && holoCopy) await keepBuild(result.builtNow, holoCopy).catch(() => {});
      jobTimed(command, result);
      if (result.leanOpened === "library") leanCold(command);
      if (result.keptImage) { keepImage(new Uint8Array(result.keptImage)).catch((error) => unkept(String(error?.message ?? error))); }
      if (key && result.code === EXIT.OK) {
        // Kept under the files as they were and as they are once the build's own writes (CONFORMANCE.md, a lock) land,
        // so the next build of an unchanged project is answered too.
        const after = new Map(inputs.labels);
        for (const [path, bytes] of result.writes ?? []) after.set(path, labelOf(new Uint8Array(bytes)));
        const judged = inputs.labels === labels ? key : await resultKey(command, inputs).catch(() => null);
        const keys = [judged, ...(result.writes?.length ? [await resultKey(command, { ...inputs, labels: [...after] }).catch(() => null)] : [])].filter(Boolean);
        await keepResult(keys, result).catch(() => {});
      }
      // Proofs after the result: a planted change to what was kept must see the result already written, as the
      // speed test does the moment check returns.
      if (Array.isArray(result.proofs)) await keepProofs(proofs, result.proofs).catch(() => {});
    }).catch(() => {});
    return result;
  }

  /**
   * Everything a first check or build fetches, fetched and kept now (the listing, prism-code's modules, LexLean, the
   * evaluator guest, Lean's kernel), so the first command waits on none of it. Each part is held to its label as a
   * job would hold it. Resolves when all of it is in the store; a part that cannot be had is asked again by the job.
   */
  const warm = async () => {
    const { lexlean, evaluator } = await read();
    // The canonical template init writes is fetched too, each object held to its label, so init waits on no network.
    const templateObjects = async () => { const t = await template(); await Promise.all(Object.values(t.index.files).map((label) => t.object(label))); };
    await Promise.all([modules(), admit(lexlean.file), admit(evaluator), kernelFiles(), templateObjects()]);
    // A host that keeps its worker open is made ready too: LexLean compiled and Lean's kernel opened (from its kept
    // image where there is one), so the first command opens none of it.
    if (host.keeps) {
      const result = await host.start(await job("warm", { kernelImage: await recallImage().catch(() => null) })).done;
      if (result.leanOpened === "library") leanCold("warm");
      if (result.keptImage) { keepImage(new Uint8Array(result.keptImage)).catch((error) => unkept(String(error?.message ?? error))); }
    }
  };

  /**
   * The build of the project at `dir`, made before it is asked for (the page asks on each save): what it makes is kept
   * as any build's is, so the build a person then asks for is answered by it; nothing is written to the workspace and
   * nothing is said. The kernel's imports word is asked first, as for the shell's build. Resolves the build's exit
   * code, or null when `dir` holds no project.
   */
  const prepare = async ({ workspace, dir = "", decide = null }) => {
    if (decide) await link(TOOLCHAIN_IMPORTS, { decide });
    const project = await projectIn(workspace, dir);
    if (project.error) return null;
    const { labels, readFiles } = await listedOnce(workspace, dir, fileBytes);
    const inputs = { labels, readFiles, model: project.model, shownAs: "", sources: true, run: (given) => host.start(given).done };
    const result = await compute("build", inputs);
    // And the check of the same files, which the build's kept verdict answers but for LexLean: a check asked for next
    // is answered whole.
    if (result.code === EXIT.OK) await compute("check", inputs).catch(() => null);
    return result.code;
  };

  // LexLean's answers by the label of what was asked (lexleanOn), newest last. A handful: an editor asks about the
  // state it shows and the one before it.
  const lexleanAnswers = new Map();
  const LEXLEAN_ANSWERS_KEPT = 8;
  /**
   * LexLean itself over the project at `dir` of `workspace`, with `overlay` ([[path from dir, bytes]]) laid over the
   * workspace's files: an editor's text as it stands, saved or not. Reads only; gives { code, stdout, stderr, model }
   * (LexLean's own exit code and output, and the model's folder inside the project), or null when `dir` holds no
   * project. It is the job the shell's `lexlean` line runs.
   */
  const lexleanOn = async ({ workspace, dir = "", args = [], overlay = [], decide = null }) => {
    if (decide) await link(TOOLCHAIN_IMPORTS, { decide });
    const project = await projectIn(workspace, dir);
    if (project.error) return null;
    const files = new Map(await modelBytes(workspace, dir, project.model, fileBytes));
    for (const [path, bytes] of overlay) files.set(String(path).replace(/^\/+/, ""), bytes);
    // LexLean's answer is a function of the pinned LexLean, its arguments and the exact files, so it is named by their
    // BLAKE3 label and asked once: a second ask for the same label, while the first runs or after it, is given the
    // first's answer and starts no job. An editor, a preview and an agent that ask about one state of a model make one
    // pass, not one each queued in front of the next check (a pass is 20 s where the engine is slow).
    const said = String(args.length) + "\u0000" + args.map(String).join("\u0000");
    const key = labelOf(enc.encode(JSON.stringify([pin.label, (await read()).lexlean.kappa, project.model, said, treeKey(labelled([...files]))])));
    let asked = lexleanAnswers.get(key);
    performance.mark(LEXLEAN_ASKED, { detail: { args: args.map(String).join(" "), key: key.slice(0, 20), reused: asked !== undefined } });
    if (asked === undefined) {
      asked = (async () => host.start(await job("lexlean", { args: args.map(String), project: { files: [...files], model: project.model } })).done)();
      lexleanAnswers.set(key, asked);
      asked.catch(() => lexleanAnswers.delete(key));
      // The oldest goes once more than a handful are held: below that the index names no key and nothing is dropped.
      lexleanAnswers.delete([...lexleanAnswers.keys()][lexleanAnswers.size - LEXLEAN_ANSWERS_KEPT - 1]);
    }
    const result = await asked;
    return { code: result.code, stdout: result.stdout ?? "", stderr: result.stderr ?? "", model: project.model };
  };
  /** LexLean's own entry for each diagnostic code: { explanations: { code: text }, unknown: [code] }. */
  const explainCodes = async (codes, { decide = null } = {}) => {
    if (decide) await link(TOOLCHAIN_IMPORTS, { decide });
    const result = await host.start(await job("explain", { codes: [...codes].map(String) })).done;
    return { explanations: result.explanations ?? {}, unknown: result.unknown ?? [] };
  };

  /**
   * What is derived from the model of the project at `dir`, kept beside it (Phase 4: the model is the one source): its
   * build (remembered, as prepare makes it) and, from that build's own holo, the typed client in each of `languages`
   * (generate), written under the model's .prism/generate/<language>/ by the toolchain alone (HK-71). Only files whose
   * bytes changed are written. A holo from the build was proved by the build's own gate (Lean's kernel, every vector),
   * so it is not judged again. Resolves { code, written: [path], ms }, or null when `dir` holds no project.
   */
  const deriveViews = async ({ workspace, dir = "", languages = ["js", "rust", "python"], decide = null }) => {
    const started = performance.now();
    if (decide) await link(TOOLCHAIN_IMPORTS, { decide });
    const project = await projectIn(workspace, dir);
    if (project.error) return null;
    const { labels, readFiles } = await listedOnce(workspace, dir, fileBytes);
    const inputs = { labels, readFiles, model: project.model, shownAs: "", sources: true, run: (given) => host.start(given).done };
    const built = await compute("build", inputs);
    if (built.code !== EXIT.OK || !built.holo?.bytes) return { code: built.code, written: [], ms: Math.round(performance.now() - started) };
    const holo = new Uint8Array(built.holo.bytes);
    const modelAt = joined(dir, project.model);
    const written = [];
    for (const language of languages) {
      const result = await host.start(await job("generate", { holo: holo.slice(), language })).done;
      if (result.error) continue;
      for (const [name, text] of result.files) {
        const path = joined(modelAt, `.prism/generate/${language}/${name}`);
        const bytes = enc.encode(text);
        const there = await workspace.readFile(path).catch(() => null);
        if (there && labelOf(there) === labelOf(bytes)) continue;
        await workspace.writeFile(path, bytes);
        written.push(path);
      }
    }
    return { code: EXIT.OK, holo: built.holo.label, written, ms: Math.round(performance.now() - started) };
  };

  return Object.freeze({
    derive: deriveViews,
    label: pin.label,
    version: async () => (await read()).prismCode.version,
    listing: async () => (await read()).files,
    listingBytes: async () => (await read()).bytes,
    admit, modules, template, job, runner, warm, prepare, lexlean: lexleanOn, explain: explainCodes,
  });
}

/**
 * A job in this process, for Node: prism-code's modules are written as they are to a folder (`dir`) and imported from
 * there, and Lean's kernel's loader beside them. Ends nothing; a kill is told once the job ends.
 */
export async function inProcessHost({ dir, keep = false }) {
  const { mkdir, writeFile } = await import("node:fs/promises");
  const { join, dirname } = await import("node:path");
  const { pathToFileURL } = await import("node:url");
  const { runJob } = await import("./toolchain-job.mjs");
  // One folder per set of modules, written once: the same toolchain's jobs import the same files. The folder is kept
  // as a promise from the first ask, so jobs that start together (speculation checks its candidates side by side) wait
  // for the one write; none writes over a file another is importing (writeFile empties a file before it fills it).
  const mounted = new Map();
  let folders = 0;
  const mount = async (modules) => {
    const key = [...modules].map(([path, bytes]) => `${path}:${bytes.length}`).sort().join("|");
    if (!mounted.has(key)) {
      const at = join(dir, `modules-${folders++}`);
      mounted.set(key, (async () => {
        for (const [path, bytes] of modules) { await mkdir(dirname(join(at, path)), { recursive: true }); await writeFile(join(at, path), bytes); }
        await writeFile(join(at, "package.json"), '{"type":"module"}\n');
        return at;
      })());
    }
    const at = await mounted.get(key);
    return (path) => pathToFileURL(join(at, path)).href;
  };
  let loaders = 0;
  const load = async (bytes) => { const file = join(dir, `lean-kernel-${(loaders += 1)}.mjs`); await mkdir(dir, { recursive: true }); await writeFile(file, bytes); return (await import(pathToFileURL(file).href)).default; };
  // With `keep`, the process keeps LexLean and Lean's kernel open between jobs, as a page's worker does, and runs one
  // job at a time; a job that fails drops what was kept.
  const { keptOpen } = await import("./toolchain-job.mjs");
  let warm = keep ? keptOpen() : null;
  let queue = Promise.resolve();
  return Object.freeze({
    live: 0,
    keeps: keep,
    start(job, { say = () => {} } = {}) {
      let killed = false;
      const run = () => runJob(job, { mount, load, say, warm }).catch((error) => { if (keep) warm = keptOpen(); throw error; });
      const done = (keep ? (queue = queue.catch(() => {}).then(run)) : run()).then((result) => { if (killed) throw Object.assign(new Error("killed"), { code: "engine.killed" }); return result; });
      return { done, kill: () => { killed = true; } };
    },
  });
}
