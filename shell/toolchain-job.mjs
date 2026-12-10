// One job of prism-code's model verbs (check, build, verify) or inspect, run by prism-code's own functions, from its npm
// release (toolchain.mjs): the gate model-cli.mjs runs, from its parts that read no disk (contract-rules.mjs, the
// design gate, lexlean-core.mjs, prove-core.mjs, relock.mjs, model-eval.mjs), then build-core.mjs's buildFromFiles.
// In a page it is a worker of its own, started for the job and ended after it; in Node it runs in the process. It is
// given everything as bytes, already held to their labels by the page, and fetches nothing; prism-code holds LexLean,
// the evaluator guest and Lean's kernel to their own pins again here. What it would write (a holo, CONFORMANCE.md, a
// lock written again) it gives back; the page writes it.
//
// The worker is ended after each job. Two things may be carried from an earlier job, each by its BLAKE3 key and each
// used only on an exact match: the verdict Lean's kernel gave on the same model files under the same toolchain,
// LexLean and kernel (`remembered`, see verdictKey), and the kernel's memory once its library is loaded
// (`kernelImage`, prism-code's openKernel image), so a job resumes the kernel instead of loading the library again.
// A verdict is a function of those bytes alone, which is why one kept from this page's own kernel stands in for
// asking it again; the report says when it did. A build's holo is only bytes to the shell: it runs once the
// holospace has judged it (run).
//
// prism-code's modules are imported from addresses made here (`mount`). In a worker each is a blob: address of its
// bytes, in which each relative import of another module of the set is written as that module's blob: address,
// and nothing else is changed; in Node, a folder of the files as they are.
//
// Messages in:  { job }   as runJob takes it
// Messages out: { say: { fd, text } } as the job goes; then { done: result } or { failed: { code, message } }.

const dec = new TextDecoder();
const SPECIFIER = /(\bfrom\s*|(?:^|[\n;])\s*import\s*|\bimport\s*\(\s*)(['"])(\.{1,2}\/[^'"\n]+)\2/g;
const STATIC = /(\bfrom\s*|(?:^|[\n;])\s*import\s*)(['"])(\.{1,2}\/[^'"\n]+)\2/g;

/** Where `spec` points from the module at `from`, both paths in the set: "a/b.mjs" + "../c.mjs" -> "c.mjs". */
export function resolveIn(from, spec) {
  const parts = from.split("/").slice(0, -1);
  for (const part of spec.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") { if (parts.length === 0) return null; parts.pop(); continue; }
    parts.push(part);
  }
  return parts.join("/");
}

/**
 * The modules a module's text imports as it loads, as paths in the set: static imports and re-exports. A dynamic
 * import is not followed (prism-code's are of its Node-only parts, never reached by a job); where its target is in
 * the set anyway, blobMount still writes its address.
 */
export function staticImportsOf(path, bytes) {
  return [...dec.decode(bytes).matchAll(STATIC)].map((match) => resolveIn(path, match[3])).filter((target) => target !== null);
}

/**
 * Each module of `modules` (Map path -> bytes) at a blob: address, its relative imports of the set written as their
 * addresses. Gives urlOf(path). A module that imports itself round about cannot be made this way (toolchain.cycle).
 */
/**
 * Node's builtins as a module of prism-code imports them, for the few modules that read files (brief.mjs, contract.mjs):
 * node:fs reads the job's own files, in memory (globalThis.__prismFiles: path -> bytes, set for the call), and writes
 * nothing; node:path is POSIX; node:crypto and node:os give nothing. Each `from 'node:x'` is written as the stand-in's
 * path in the set, so a page and Node import the same thing, and no module of the release reads a disk here.
 */
const NODE_STANDINS = {
  "__node/fs.mjs": `const files = () => globalThis.__prismFiles ?? new Map();
const norm = (p) => String(p).split("\\\\").join("/").replace(/^\\/+/, "").replace(/\\/+$/, "");
const has = (k) => files().has(k);
const under = (k) => [...files().keys()].some((f) => k === "" || f.startsWith(k + "/"));
const missing = (p) => Object.assign(new Error("ENOENT: no such file, " + p), { code: "ENOENT" });
export const existsSync = (p) => { const k = norm(p); return has(k) || under(k); };
export const readFileSync = (p, enc) => { const b = files().get(norm(p)); if (!b) throw missing(p); return enc ? new TextDecoder().decode(b) : b; };
export const readdirSync = (p) => { const k = norm(p); const pre = k ? k + "/" : ""; return [...new Set([...files().keys()].filter((f) => f.startsWith(pre)).map((f) => f.slice(pre.length).split("/")[0]))].sort(); };
const stat = (p) => { const k = norm(p); if (!has(k) && !under(k)) throw missing(p); return { isFile: () => has(k), isDirectory: () => !has(k), isSymbolicLink: () => false, size: has(k) ? files().get(k).length : 0 }; };
export const statSync = stat; export const lstatSync = stat; export const realpathSync = (p) => p;
export const writeFileSync = () => { throw new Error("nothing is written to a disk here"); };
export const mkdirSync = writeFileSync; export const cpSync = writeFileSync; export const rmSync = writeFileSync; export const mkdtempSync = writeFileSync;
export default { existsSync, readFileSync, readdirSync, statSync, lstatSync, realpathSync, writeFileSync };
`,
  "__node/path.mjs": `export const sep = "/";
const parts = (p) => String(p).split("/").filter((x) => x !== "" && x !== ".");
const norm = (list) => { const out = []; for (const x of list) { if (x === "..") out.pop(); else out.push(x); } return out; };
export const join = (...ps) => norm(ps.flatMap(parts)).join("/") || ".";
export const resolve = (...ps) => norm(ps.flatMap(parts)).join("/");
export const dirname = (p) => { const l = parts(p); l.pop(); return l.join("/") || "."; };
export const basename = (p) => parts(p).pop() ?? "";
export const isAbsolute = (p) => String(p).startsWith("/");
export const relative = (from, to) => { const a = norm(parts(from)), b = norm(parts(to)); let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i += 1; return [...a.slice(i).map(() => ".."), ...b.slice(i)].join("/"); };
export const extname = (p) => { const b = basename(p); const i = b.lastIndexOf("."); return i > 0 ? b.slice(i) : ""; };
export default { sep, join, resolve, dirname, basename, isAbsolute, relative, extname };
`,
  "__node/crypto.mjs": `export const createHash = () => { throw new Error("node:crypto is not here"); };
export const randomBytes = createHash; export default { createHash, randomBytes };
`,
  "__node/os.mjs": `export const tmpdir = () => "/tmp"; export const homedir = () => "/"; export default { tmpdir, homedir };
`,
};
const NODE_IMPORT = /(\bfrom\s*)(['"])node:(fs|path|crypto|os)\2/g;
/** The set with each node: import written as its stand-in, the stand-ins added. Modules with none are unchanged. */
export function withNodeStandIns(modules) {
  const out = new Map();
  for (const [path, given] of modules) {
    if (!/\.m?js$/.test(path)) { out.set(path, given); continue; }
    let bytes = given;
    // generate/model.mjs reads its world's WIT beside itself (new URL('./core-wasm.wit', import.meta.url)), which a blob:
    // address cannot resolve: the read is written as the job's own file path, the WIT's bytes given in __prismFiles.
    if (path === "generate/model.mjs") {
      const from = "new URL('./core-wasm.wit', import.meta.url)";
      const source = dec.decode(bytes);
      if (!source.includes(from)) throw Object.assign(new Error("generate/model.mjs no longer reads its WIT as this toolchain knows"), { code: "toolchain.generate" });
      bytes = new TextEncoder().encode(source.replace(from, "'generate/core-wasm.wit'"));
    }
    const text = dec.decode(bytes);
    if (!NODE_IMPORT.test(text)) { out.set(path, bytes); continue; }
    NODE_IMPORT.lastIndex = 0;
    const depth = path.split("/").length - 1;
    const up = depth === 0 ? "./" : "../".repeat(depth);
    out.set(path, new TextEncoder().encode(text.replace(NODE_IMPORT, (all, lead, quote, name) => `${lead}${quote}${up}__node/${name}.mjs${quote}`)));
  }
  for (const [path, text] of Object.entries(NODE_STANDINS)) out.set(path, new TextEncoder().encode(text));
  return out;
}

export function blobMount(modules) {
  const urls = new Map();
  const making = new Set();
  const urlOf = (path) => {
    if (urls.has(path)) return urls.get(path);
    if (!modules.has(path)) throw Object.assign(new Error(`${path} is not a module of the toolchain`), { code: "toolchain.module" });
    if (making.has(path)) throw Object.assign(new Error(`${path} imports itself round about`), { code: "toolchain.cycle" });
    making.add(path);
    const text = dec.decode(modules.get(path)).replace(SPECIFIER, (all, lead, quote, spec) => {
      const target = resolveIn(path, spec);
      return target !== null && modules.has(target) ? `${lead}${quote}${urlOf(target)}${quote}` : all;
    });
    const url = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
    making.delete(path);
    urls.set(path, url);
    return url;
  };
  return urlOf;
}

// ── the model verbs, as prism-code's model-cli.mjs runs them, from its pure parts ─────────────────────────────────

export const REPORT_SCHEMA = "prism/report/1";
export const EXIT = Object.freeze({ OK: 0, FAILED: 1, REFUSED: 2, USAGE: 64 });
/** Folders no gate reads (contract-rules.mjs SKIPPED_FOLDERS): the page leaves them out of what it gives a job. */
export const SKIPPED_FOLDERS = Object.freeze(["node_modules", "target", ".git", ".prism", ".lake", ".lexlean", ".claude", ".agents", "dist", "build", "vendor"]);

const utf8 = new TextDecoder("utf-8", { fatal: true });
const textOf = (bytes) => { try { return utf8.decode(bytes); } catch { return null; } };
const parentOf = (path) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
const under = (dir, path) => (dir === "" ? path : path.startsWith(`${dir}/`) ? path.slice(dir.length + 1) : null);

/**
 * The model's files as LexLean reads them, `/`-rooted, as the shell has always given them (toolchain.mjs
 * projectFiles): no name starting with a dot, no prism.project, no notes, logs or JSON but lake-manifest.json, and no
 * target/ or node_modules/.
 */
export function modelFilesOf(files, model) {
  const out = new Map();
  for (const [path, bytes] of files) {
    const rel = under(model, path);
    if (rel === null) continue;
    const parts = rel.split("/");
    const name = parts.at(-1);
    if (parts.some((part) => part.startsWith("."))) continue;
    if (parts.slice(0, -1).some((part) => part === "target" || part === "node_modules")) continue;
    if (rel === "prism.project") continue;
    if (/\.(md|json|log)$/.test(name) && name !== "lake-manifest.json") continue;
    out.set(`/${rel}`, bytes);
  }
  return new Map([...out].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** The domain of a remembered verdict's key. */
export const VERDICT_DOMAIN = "holospace/toolchain-verdict/1";

/**
 * The key a verdict of Lean's kernel is remembered under: a BLAKE3 derivation (proof-cache.mjs `derive`, each operand
 * framed by its length) over the toolchain's label, LexLean's, the kernel's three pins, whether the verdict carries
 * the kernel-proof record a build writes, and every model file as its path and label. Whatever the verdict depends
 * on is an operand, so a change to any of it is another key. `derive` and `kappa` are prism-code's: the page passes
 * its vendored copies, a job the toolchain's own, and both compute the same function.
 */
export function verdictKey({ derive, kappa }, modelFiles, { toolchain, lexlean, kernel, record }) {
  const files = [...modelFiles].map(([path, bytes]) => `${path}\u0000${kappa(bytes)}`);
  return derive(VERDICT_DOMAIN, [toolchain, lexlean, kernel.loader, kernel.kernel, kernel.library, record ? "record" : "plain", String(files.length), ...files]);
}

/** The domain of a kept build's key: the record verdict's key, the evaluator guest's label, and sources or not. */
export const BUILD_DOMAIN = "holospace/toolchain-build/1";
export const buildKey = ({ derive }, recordKey, evaluator, sources) => derive(BUILD_DOMAIN, [recordKey, evaluator, sources ? "sources" : "no-sources"]);

/** The domain of a kept kernel image's key: the kernel's three pins are all it depends on. */
export const IMAGE_DOMAIN = "holospace/kernel-image/1";
export const imageKey = ({ derive }, kernel) => derive(IMAGE_DOMAIN, [kernel.loader, kernel.kernel, kernel.library]);

/** One diagnostic of a report, as model-cli.mjs writes it. */
const diagnostic = ({ code, message, file = null, line = null, column = null, remediation = null, severity = "error", ...more }) =>
  ({ code: code ?? "report.uncoded", severity, file, line, column, message: String(message ?? ""), remediation, ...more });

/**
 * The gate of `check`, `build` and `verify` (model-cli.mjs gate): the template contract's ratchet when the
 * workspace keeps its register, the design gate, LexLean, Lean's kernel, then R3 and R5 of the contract with what the
 * kernel and the model said. `shown(path)` is a path of the project as the report names it.
 * Resolves { code (null when it passed), summary, diagnostics, checked, proved, snapshot, writes }.
 */
async function gate(job, m, { write, kernel, shown, record = false, out = {} }) {
  // How long each part of the judgement takes, said back with the result (never part of prism-code's report).
  const timings = (out.timings = {});
  const begun = performance.now();
  const files = new Map(job.project.files);
  const model = job.project.model;
  const writes = [];
  const modelFiles = modelFilesOf(files, model);
  const inModel = [...modelFiles.keys()].map((path) => path.slice(1));
  const summary = {
    modulesChecked: inModel.filter((path) => /^src\/.+\.lex\.tex$/.test(path)).length,
    lexiconEntriesBound: inModel.filter((path) => /^language\/[^/]+\/entries\/[^/]+\.toml$/.test(path)).length,
    theoremsDeclared: 0, theoremsVerified: 0, contractViolations: 0,
  };
  const diagnostics = [];
  // The contract's root: the project, the model's folder or the folder above it, whichever keeps model/ids.toml.
  const candidates = [...new Set(["", model, parentOf(model)])];
  const root = candidates.find((dir) => files.has(dir === "" ? "model/ids.toml" : `${dir}/model/ids.toml`)) ?? null;
  const treeOf = () => {
    const texts = {};
    const skipped = [];
    for (const [path, bytes] of files) {
      const rel = root === null ? null : under(root, path);
      if (rel === null) continue;
      const text = textOf(bytes);
      if (text === null) skipped.push(rel); else texts[rel] = text;
    }
    return m.contract.textTree(texts, { skipped });
  };
  let tree = root === null ? null : treeOf();
  // build (template/2): CONFORMANCE.md is the register's generation, written before R1 judges it.
  if (write && tree && m.contract.isContract2Of(tree)) {
    try {
      const text = m.contract.conformanceDocumentOf(tree);
      const path = root === "" ? "CONFORMANCE.md" : `${root}/CONFORMANCE.md`;
      const bytes = new TextEncoder().encode(text);
      if (textOf(files.get(path) ?? new Uint8Array()) !== text) { files.set(path, bytes); writes.push([path, bytes]); tree = treeOf(); }
    } catch (error) { if (!error?.code) throw error; }
  }
  const contractDiagnostic = (d) => diagnostic({ code: d.code, message: d.message, file: d.file ? shown(root === "" ? d.file : `${root}/${d.file}`) : null, line: d.line ?? null, remediation: d.remediation ?? null, id: d.id ?? null });
  const ratchet = tree ? m.contract.checkContractOf(tree) : { applies: false, summary: {}, diagnostics: [] };
  if (ratchet.applies) {
    Object.assign(summary, { contractRoot: shown(root) || ".", ...ratchet.summary });
    for (const d of ratchet.diagnostics) diagnostics.push(contractDiagnostic(d));
  }
  const design = m.design.checkDesign(modelFiles).map((d) => diagnostic({ code: d.code, message: d.message, file: shown(model === "" ? d.file : `${model}/${d.file}`), line: d.line ?? null, remediation: d.remediation ?? null }));
  summary.designViolations = design.length;
  diagnostics.push(...design);
  const fromLexLean = (list) => (list ?? []).map(m.build.placed).map((d) => diagnostic({ code: d.code, message: d.message, severity: d.severity === "warning" ? "warning" : "error", file: d.file ? shown(model === "" ? d.file.replace(/^\//, "") : `${model}/${d.file.replace(/^\//, "")}`) : null, line: d.line, column: d.column, remediation: d.code === "LLC0102" ? "Run prism-code lock, or prism-code build, which does it first: either writes lexlean.lock again for the project as it is, and keeps it only when LexLean accepts it. Never edit the lock by hand." : null }));
  timings.contract = Math.round(performance.now() - begun);
  // One LexLean run, not two: `snapshot` is `check`'s own pipeline (lexlean cli.rs), and in language 1.0 every LexLean
  // diagnostic is an error (diagnostic.rs: "Severity is constant"), so a model it takes has nothing more to say.
  // A model it refuses is checked (prism-code's lexleanSnapshot runs `check` then), and refused with what check said.
  let at = performance.now();
  const taken = await m.lexlean.lexleanSnapshot(job.admitted, modelFiles);
  timings.lexleanSnapshot = Math.round(performance.now() - at);
  if (!taken.ok && taken.check && !taken.check.success) return { code: EXIT.REFUSED, summary, diagnostics: [...diagnostics, ...fromLexLean(taken.check.diagnostics)], writes, modelFiles };
  if (!taken.ok) return { code: EXIT.REFUSED, summary, diagnostics: [...diagnostics, ...fromLexLean(taken.check?.diagnostics), diagnostic({ code: "model.unchecked", message: "LexLean refused the model, so it has no semantic snapshot." })], writes, modelFiles };
  let proved;
  let remember = null;
  // A verdict kept from an earlier run is used only when its key is the key of these very files: a build needs one
  // that carries the record, a check takes either.
  const pins = { toolchain: job.toolchain ?? null, lexlean: job.lexlean.kappa, kernel: { loader: job.kernel.pins.loader.kappa, kernel: job.kernel.pins.kernel.kappa, library: job.kernel.pins.library.kappa } };
  const hashing = { derive: m.cache.derive, kappa: m.blake3.kappa };
  const keys = pins.toolchain ? { record: verdictKey(hashing, modelFiles, { ...pins, record: true }), plain: verdictKey(hashing, modelFiles, { ...pins, record: false }) } : null;
  // verify proves again whatever is kept: it is the command that says the model is proved now.
  const kept = keys && job.command !== "verify" ? (job.remembered ?? []).find((r) => r?.proved?.ok === true && (r.key === keys.record || (!record && r.key === keys.plain))) : null;
  if (kept) {
    proved = { ...kept.proved, remembered: true };
    summary.remembered = true;
  } else {
    // Each theorem's verdict, kept by prism-code's Merkle key over its statement and every definition it depends on
    // (proveSnapshot `known`): after an edit only the theorems that depend on what changed are judged. verify is
    // given none. And the proofs the first pass finds are handed to the record pass a build makes, by the model's
    // key (proof-cache.mjs), so the kernel judges them there instead of finding them again.
    const known = new Map(job.command === "verify" ? [] : (job.known ?? []));
    const bundles = new Map();
    const proofs = { get: async (key) => bundles.get(key) ?? null, put: async (key, bytes) => { bundles.set(key, bytes); } };
    try {
      at = performance.now();
      const k = await kernel();
      timings.kernelOpen = Math.round(performance.now() - at);
      at = performance.now();
      proved = await m.prove.kernelProver(k, { record, known, keep: (map) => { out.known = [...map]; }, proofs })({ files: modelFiles, snapshot: taken.snapshot, lexlean: job.admitted });
    } catch (error) {
      return { code: EXIT.FAILED, summary, diagnostics: [...diagnostics, diagnostic({ code: error?.code ?? "kernel.unavailable", message: `Lean's kernel could not run here (${error?.message ?? error}). This says nothing about the app.` })], writes, modelFiles };
    }
    timings.prove = Math.round(performance.now() - at);
    // Only a verdict that proves every theorem is kept: anything else is judged again next time.
    if (keys && proved.ok === true) remember = { key: record ? keys.record : keys.plain, proved };
  }
  // A theorem as the contract names it: Module.name, the kernel's name without the project's module_prefix.
  const prefix = /^module_prefix\s*=\s*"([^"]+)"/m.exec(textOf(modelFiles.get("/lexlean.toml") ?? new Uint8Array()) ?? "")?.[1] ?? null;
  const theorems = (proved.theorems ?? []).map((t) => ({ ...t, qualified: prefix && t.name?.startsWith(`${prefix}.`) ? t.name.slice(prefix.length + 1) : t.name ?? t.theorem }));
  summary.theoremsDeclared = theorems.length;
  summary.theoremsVerified = proved.ok ? theorems.length : theorems.filter((t) => String(t.status).startsWith("proved")).length;
  // Said on stderr, not in the report, whose members are prism-code's own (parity.test.mjs holds them to npx's).
  if (!kept && proved.remembered > 0) out.theoremsRemembered = { remembered: proved.remembered, of: theorems.length };
  if (ratchet.applies) {
    const named = m.contract.checkTheoremsOf(tree, new Map(theorems.map((t) => [t.qualified, t])));
    for (const d of named.diagnostics) diagnostics.push(contractDiagnostic(d));
    summary.contractViolations += named.diagnostics.length;
    const contract2 = m.contract.isContract2Of(tree);
    let stated = [];
    if (contract2 || tree.text("model/brief.toml") !== null) { try { stated = m.eval.modelProgram(taken.snapshot).application.acceptanceVectors; } catch { stated = []; } }
    const refused = contract2 ? m.contract.checkRefusalsOf(tree, stated) : { diagnostics: [] };
    for (const d of refused.diagnostics) diagnostics.push(contractDiagnostic(d));
    summary.contractViolations += refused.diagnostics.length;
    // The brief (brief.mjs) reads the workspace from disk: it is not judged here, and the report says so.
    summary.briefViolations = 0;
    if (tree.text("model/brief.toml") !== null) diagnostics.push(diagnostic({ code: "brief.unjudged", severity: "warning", file: shown(root === "" ? "model/brief.toml" : `${root}/model/brief.toml`), message: "The workspace keeps a brief, and the brief is judged only by prism-code on disk.", remediation: `Run npx prism-code@${job.version} check on the project's folder to judge it.` }));
  }
  const unproved = theorems.filter((t) => !String(t.status).startsWith("proved"));
  if (!proved.ok) return { code: EXIT.FAILED, summary, diagnostics: [...diagnostics, ...(unproved.length ? unproved.map((t) => diagnostic({ code: "proof.rejected", message: `${t.theorem}: ${t.detail ?? t.status}` })) : [diagnostic({ code: "proof.rejected", message: proved.message })])], writes, modelFiles, theorems };
  if (summary.contractViolations > 0 || summary.designViolations > 0) return { code: EXIT.FAILED, summary, diagnostics, writes, modelFiles, theorems, remember };
  return { code: null, summary, diagnostics, writes, modelFiles, theorems, proved, taken, remember, keys };
}

/** Whether the model's lexlean.lock is the one its files call for: { stale, candidate } (relock.mjs). */
function lockOf(m, modelFiles) {
  let candidate;
  try { candidate = m.relock.lockCandidate(new Map([...modelFiles].map(([path, bytes]) => [path.slice(1), bytes]))); } catch { return { stale: false, candidate: null }; }
  const held = modelFiles.get(`/${candidate.lockfile}`);
  return { stale: !held || textOf(held) !== candidate.text, candidate };
}

/**
 * Run one job. `job` is { command, version, modules: [[path, bytes]], ... } and, by command:
 *   check, build, verify   project: { files: [[path, bytes]] from the project's root, model: its LexLean folder },
 *                          lexlean: { bytes, kappa, encoding }, evaluator, kernel: { pins, files }, sources (build),
 *                          holo (verify: what build wrote, to be compared with the build of the model as it is)
 *   inspect                holo: bytes, format: a selector or null
 * `mount(modules)` gives urlOf(path); `load(bytes)` the kernel loader's factory; `say(fd, text)` is told stages.
 * Resolves { code, summary, diagnostics, writes: [[path, bytes]], holo? } for the model verbs (prism/report/1's
 * members, exit 0, 1 or 2 as model-cli.mjs says), or { code, json, text, error } for inspect.
 */
export async function runJob(job, { mount, load = null, say = () => {}, warm = null }) {
  const started = performance.now();
  // `warm` is what a worker kept open from its earlier jobs (keptOpen()): prism-code's modules mounted, by the
  // toolchain's label; LexLean compiled, by its label; Lean's kernel opened, by its three pins. Each is used only on
  // its own label, and the kernel is laid back to its library before each job (prism-code's reset()).
  const mountKey = job.toolchain ?? null;
  let urlOf = warm && mountKey ? warm.mounted.get(mountKey) : null;
  if (!urlOf && !job.modules) throw Object.assign(new Error(`this worker does not hold prism-code's modules ${mountKey}`), { code: "toolchain.unheld" });
  if (!urlOf) { urlOf = await mount(withNodeStandIns(new Map(job.modules))); if (warm && mountKey) warm.mounted.set(mountKey, urlOf); }
  globalThis.__stage?.("modules mounted");
  const imp = (path) => import(/* @vite-ignore */ urlOf(path));
  if (job.command === "inspect") {
    const [inspection, archive] = await Promise.all([imp("inspect.mjs"), imp("archive.mjs")]);
    let value;
    try { value = await inspection.inspect(new Uint8Array(job.holo)); } catch (error) { return { code: EXIT.REFUSED, error: `${error?.code ?? "inspect.failed"}: ${error?.message ?? error}` }; }
    if (typeof job.format === "string") {
      let picked;
      try { picked = inspection.select(value, job.format); } catch (error) { return { code: EXIT.USAGE, error: String(error?.message ?? error) }; }
      if (!picked.found) return { code: EXIT.REFUSED, error: `inspect.selector: no value at ${job.format}` };
      return { code: EXIT.OK, text: `${typeof picked.value === "string" ? picked.value : archive.canonicalJson(picked.value ?? null)}\n` };
    }
    return { code: EXIT.OK, json: `${archive.canonicalJson(value)}\n`, text: inspection.formatInspection(value) };
  }
  if (job.command === "generate") return generateJob(job, imp);
  if (!["check", "build", "verify", "warm", "lock", "eval", "defects", "brief", "explain", "lexlean"].includes(job.command)) throw Object.assign(new Error(`${job.command} is not a job of the toolchain`), { code: "toolchain.job" });
  const [build, toolchain, prove, lexlean, guest, evalModule, relock, contract, design, weigh, cache, blake3] = await Promise.all(
    ["journey/build-core.mjs", "journey/toolchain.mjs", "journey/prove-core.mjs", "journey/lexlean-core.mjs", "journey/model-guest.mjs", "journey/model-eval.mjs", "journey/relock.mjs", "contract-rules.mjs", "design/gate.mjs", "journey/weight.mjs", "journey/proof-cache.mjs", "blake3.mjs"].map(imp));
  globalThis.__stage?.("modules imported");
  const m = { build, prove, lexlean, eval: evalModule, relock, contract, design, cache, blake3 };
  let admitted = warm ? warm.lexlean.get(job.lexlean.kappa) : null;
  if (!admitted && !job.lexlean.bytes) throw Object.assign(new Error(`this worker does not hold LexLean ${job.lexlean.kappa}`), { code: "toolchain.unheld" });
  if (!admitted) {
    admitted = await toolchain.compileAdmitted(new Response(job.lexlean.bytes), { label: job.lexlean.kappa, encoding: job.lexlean.encoding, what: "the LexLean executable" });
    if (warm) warm.lexlean.set(job.lexlean.kappa, admitted);
  }
  globalThis.__stage?.("LexLean compiled");
  job = { ...job, admitted: admitted.module };
  // explain asks LexLean alone: no project, no kernel, nothing written.
  if (job.command === "explain") return explainJob(job, lexlean);
  if (job.command === "lexlean") return lexleanJob(job, lexlean);
  // Lean's kernel's files, labelled once per worker and kept by their pins: a kept worker does not label 23 MB again.
  const kernelKey = ["loader", "kernel", "library"].map((name) => job.kernel.pins[name].kappa).join(" ");
  let kernelStore = warm ? warm.kernelStores.get(kernelKey) : null;
  if (!kernelStore) {
    if (!job.kernel.files) throw Object.assign(new Error(`this worker does not hold Lean's kernel ${kernelKey}`), { code: "toolchain.unheld" });
    kernelStore = toolchain.memoryStore();
    for (const bytes of job.kernel.files) await kernelStore.put(bytes);
    if (warm) warm.kernelStores.set(kernelKey, kernelStore);
  }
  // The evaluator guest, by its label, as the page sent it once.
  if (job.evaluatorKappa) {
    if (job.evaluator) { if (warm) warm.evaluators.set(job.evaluatorKappa, job.evaluator); }
    else job = { ...job, evaluator: warm?.evaluators.get(job.evaluatorKappa) ?? null };
    if (!job.evaluator) throw Object.assign(new Error(`this worker does not hold the evaluator ${job.evaluatorKappa}`), { code: "toolchain.unheld" });
  }
  // Lean's kernel, opened for this job alone, each of its files held to its pin again: only once LexLean has checked
  // the model and no verdict was remembered for it, so such a model costs no kernel. Given the image of a kernel that
  // loaded this library, it resumes from that (prism-code's openKernel probes it and sets it aside if it does not
  // answer); otherwise it loads the library and hands its image back for the next job.
  let opened = null;
  let keptImage = null;
  const image = job.kernelImage ? new Uint8Array(job.kernelImage) : null;
  const pinsKey = ["loader", "kernel", "library"].map((name) => job.kernel.pins[name].kappa).join(" ");
  const open = () => prove.openKernelFrom(job.kernel.pins, {
    store: kernelStore, fetch: null, load: load ?? prove.loaderFromBlob, resettable: warm !== null,
    image, keepImage: image ? null : (bytes) => { keptImage = bytes; },
  }).then((k) => {
    if (k.resumed) say(2, "Lean's kernel resumed from its kept image\n");
    if (k.setAside) { say(2, `the kept kernel image was set aside (${k.setAside}); the library was loaded\n`); keptImage = null; }
    return k;
  });
  const kernel = () => (opened ??= (async () => {
    // A kernel this worker opened for an earlier job is laid back to its library first: nothing that job declared
    // stands in for this one's.
    if (warm?.kernel?.key === pinsKey) {
      const k = await warm.kernel.opened;
      k.reset();
      say(2, "Lean's kernel, kept open in this tab, laid back to its library\n");
      return k;
    }
    const opening = open();
    if (warm) {
      warm.kernel = { key: pinsKey, opened: opening, ready: false };
      opening.then(() => { if (warm.kernel?.opened === opening) warm.kernel.ready = true; }, () => { if (warm.kernel?.opened === opening) warm.kernel = null; });
    }
    return opening;
  })());
  const prefix = job.project?.shownAs ?? "";
  const shown = (path) => (path === null ? null : `${prefix}${path}`.replace(/\/$/, "") || (prefix === "" ? "" : prefix.replace(/\/$/, "")));
  const ms = () => Math.round(performance.now() - started);
  // What the page may keep for the next job: a verdict this job's kernel reached, and the kernel's image after it
  // loaded the library. Neither is ever given back when it was not made here.
  let remember = null;
  let builtNow = null;
  let knownNow = null;
  let timingsNow = null;
  const done = (code, summary, diagnostics, more = {}) => ({ code, summary, diagnostics, durationMs: ms(), writes: [], ...more, ...(remember ? { remember } : {}), ...(builtNow ? { builtNow } : {}), ...(knownNow ? { known: knownNow } : {}), ...(timingsNow ? { timings: timingsNow } : {}), ...(keptImage ? { keptImage } : {}), ...(warm?.kernel?.ready ? { kernelOpen: warm.kernel.key } : {}) });

  if (job.command === "lock") return lockJob(job, m, { admitted: admitted.module, lexlean, shown, done });
  if (job.command === "eval") return evalJob(job, m, { admitted: admitted.module, lexlean, done });
  if (job.command === "brief") {
    // prism-code brief (brief-cli.mjs modelBrief): BRIEF.md from the registers in model/, by the release's own
    // readBrief and renderBrief (brief.mjs) over the job's files. What is proved is what a build of the model as it is
    // proved, as prism-code reads it from its build cache: only when this page holds a build of exactly these files,
    // the same check is run again (each theorem remembered by its key), else nothing is claimed proved.
    const files = new Map(job.project.files);
    const brief = await imp("brief.mjs");
    globalThis.__prismFiles = files;
    let read;
    try { read = brief.readBrief(""); } finally { globalThis.__prismFiles = undefined; }
    const register = (name) => (files.has(`model/${name}`) ? m.contract.parseRegister(textOf(files.get(`model/${name}`))) : {});
    const ids = register("ids.toml").id ?? [];
    const claims = register("ledger.toml").claim ?? [];
    const name = /^\s*name\s*=\s*"([^"]*)"/m.exec(textOf(files.get("prism.toml") ?? new Uint8Array()) ?? "")?.[1] ?? null;
    const checked = job.lastBuild ? await gate(job, m, { write: false, kernel, shown, record: false, out: {} }) : { code: "unbuilt" };
    const proved = checked.code === null ? new Set((checked.theorems ?? []).filter((t) => String(t.status ?? "proved").startsWith("proved")).map((t) => t.qualified ?? t.name)) : null;
    const text = brief.renderBrief({ name, brief: read.brief, ids, claims, proved, defectsRun: job.defectsRun ?? null });
    const summary = {
      brief: "BRIEF.md", hasBrief: read.brief !== null,
      guarantees: ids.filter((r) => !r.failure).length, refusals: ids.filter((r) => r.failure).length,
      proved: proved === null ? null : ids.filter((r) => Array.isArray(r.theorems) && r.theorems.length && r.theorems.every((t) => proved.has(t))).length,
      limits: read.brief?.limits.length ?? 0, defects: read.brief?.defects.length ?? 0,
      defectsCaught: job.defectsRun ? job.defectsRun.results.filter((r) => r.caught).length : null,
      ...(job.print ? { text } : {}),
    };
    return done(read.diagnostics.length ? EXIT.FAILED : EXIT.OK, summary, read.diagnostics, { writes: job.print ? [] : [["BRIEF.md", new TextEncoder().encode(text)]] });
  }
  if (job.command === "defects") {
    // prism-code defects (brief-cli.mjs modelDefects): each [[defect]] of model/brief.toml planted in a copy of the
    // files, then the same check and the same eval --vectors as the commands of those names; caught only by what the
    // plant changes. One job: Lean's kernel opens once, and a theorem the plant did not touch is remembered by its key.
    const files = new Map(job.project.files);
    const briefText = textOf(files.get("model/brief.toml") ?? new Uint8Array());
    if (!files.has("model/brief.toml")) return done(EXIT.REFUSED, {}, [diagnostic({ code: "brief.missing", message: "There is no model/brief.toml to read defects from; write one with [[defect]] rows (prism-code brief explains it).", file: "model/brief.toml" })]);
    let brief;
    try { brief = m.contract.parseRegister(briefText); } catch (error) { return done(EXIT.REFUSED, {}, [diagnostic({ code: "brief.schema", message: `model/brief.toml cannot be read: ${error.message}`, file: "model/brief.toml", remediation: "Repair it; it is TOML." })]); }
    const defects = Array.isArray(brief.defect) ? brief.defect : [];
    const named = (x) => (x.id ? `${x.code} ${x.id}` : x.code);
    const judged = async (given) => {
      const at = { ...job, project: { ...job.project, files: [...given] } };
      const checked = await gate(at, m, { write: false, kernel, shown, record: false, out: {} });
      const evaluated = await evalJob({ ...at, vectors: true, requests: [] }, m, { admitted: admitted.module, lexlean, done: (code, summary, diagnostics) => ({ code, summary, diagnostics }) });
      return { said: new Set(checked.diagnostics.filter((x) => !String(x.code).startsWith("brief.")).map(named)), differ: new Set(evaluated.diagnostics.filter((x) => x.code === "eval.vector").map((x) => x.message)) };
    };
    const baseline = await judged(files);
    const results = [];
    for (const d of defects) {
      const text = files.has(d.file) ? textOf(files.get(d.file)) : null;
      if (text === null || text.split(d.find).length !== 2) { results.push({ guarantee: d.guarantee, defect: d.defect, caught: false, planted: false, by: ["not planted: find must occur once in file"] }); continue; }
      say(2, `Planted "${d.defect}" (${d.guarantee}); checking the model with it.\n`);
      const planted = new Map(files);
      planted.set(d.file, new TextEncoder().encode(text.replace(d.find, () => d.replace)));
      const now = await judged(planted);
      const by = [...now.said].filter((x) => !baseline.said.has(x)).slice(0, 6);
      const differ = [...now.differ].filter((x) => !baseline.differ.has(x)).length;
      if (differ) by.push(`${differ} acceptance vector${differ === 1 ? "" : "s"}`);
      results.push({ guarantee: d.guarantee, defect: d.defect, caught: by.length > 0, planted: true, by });
    }
    const missed = results.filter((r) => !r.caught);
    const keptAt = job.project.model === "" ? ".prism/cache/defects.json" : `${job.project.model}/.prism/cache/defects.json`;
    const kept = new TextEncoder().encode(JSON.stringify({ schema: "prism/defects-run/1", at: new Date().toISOString(), results }, null, 2));
    const diagnostics = missed.map((r) => diagnostic(r.planted
      ? { code: "brief.defect-missed", message: `The defect "${r.defect}" was planted and the model still checks and answers every stated example as before: ${r.guarantee} does not catch it.`, file: "model/brief.toml", remediation: "State the theorem or the example that this bug breaks, so the model refuses it; a guarantee that no plausible bug can break proves nothing." }
      : { code: "brief.defect-unplantable", message: `The defect "${r.defect}" could not be planted: its find text does not occur exactly once.`, file: "model/brief.toml", remediation: "Make find a text that occurs exactly once in the file." }));
    return done(missed.length ? EXIT.FAILED : EXIT.OK, { defects: results.length, caught: results.length - missed.length, results }, diagnostics, { writes: [[keptAt, kept]] });
  }
  // warm: a kept-open worker made ready before anything is asked of it (LexLean compiled above, the kernel opened),
  // judging nothing and writing nothing.
  if (job.command === "warm") {
    await kernel();
    return done(EXIT.OK, {}, []);
  }

  let writes = [];
  // A build writes a stale lock again first, as prism-code build does: proposed here, kept only when LexLean accepts it.
  if (job.command === "build") {
    const files = new Map(job.project.files);
    const { stale, candidate } = lockOf(m, modelFilesOf(files, job.project.model));
    if (stale) {
      const path = job.project.model === "" ? candidate.lockfile : `${job.project.model}/${candidate.lockfile}`;
      const proposed = new Map(modelFilesOf(files, job.project.model));
      proposed.set(`/${candidate.lockfile}`, new TextEncoder().encode(candidate.text));
      const judged = await lexlean.lexleanRun(admitted.module, proposed, ["--diagnostic-format", "json", "lock", "--check"]);
      if (judged.exit !== 0) return done(EXIT.REFUSED, {}, [diagnostic({ code: "lock.refused", file: shown(path), message: `LexLean does not accept the lock this command would write (LexLean exited ${judged.exit}), so nothing was written.`, remediation: "The project needs something this command does not lock; the message says what LexLean found." })]);
      const bytes = new TextEncoder().encode(candidate.text);
      files.set(path, bytes);
      writes.push([path, bytes]);
      job = { ...job, project: { ...job.project, files: [...files] } };
      say(2, `${shown(path)} was not the lock of the project as it is; it is written again, and LexLean accepted it.\n`);
    }
  }
  say(2, `${job.command}: LexLean, then Lean's kernel…\n`);
  const out = {};
  const gated = await gate(job, m, { write: job.command === "build", kernel, shown, record: job.command !== "check", out });
  remember = gated.remember ?? null;
  knownNow = out.known ?? null;
  timingsNow = out.timings ?? null;
  if (out.theoremsRemembered) say(2, `${out.theoremsRemembered.remembered} of ${out.theoremsRemembered.of} theorems' verdicts remembered from earlier runs on the same statements and definitions; the rest judged now\n`);
  writes = [...writes, ...gated.writes];
  if (job.command === "check") {
    const { stale } = lockOf(m, gated.modelFiles);
    const diagnostics = stale && !gated.diagnostics.some((d) => d.code === "LLC0102")
      ? [...gated.diagnostics, diagnostic({ code: "lock.stale", file: shown(job.project.model === "" ? "lexlean.lock" : `${job.project.model}/lexlean.lock`), message: "lexlean.lock is not the lock of the project as it is: lexlean.toml, a workspace file or a lexicon changed since it was written.", remediation: "prism-code build writes it again first, and keeps it only when LexLean accepts it; check writes nothing." })]
      : gated.diagnostics;
    return done(gated.code ?? EXIT.OK, gated.summary, diagnostics, { writes: [] });
  }
  if (gated.code !== null) return done(gated.code, gated.summary, gated.diagnostics, { writes: job.command === "build" ? writes : [] });
  // The build itself, prism-code's buildFromFiles, given the kernel's verdict the gate just reached. A build is a
  // function of the model's files, the toolchain, LexLean, the kernel, the evaluator guest and whether sources are
  // carried (a second build of the same model writes the same bytes), so a holo this page built from exactly those is
  // the holo, and is given again (`built`, under buildKey). verify never takes one: it builds again to compare.
  const keyOfBuild = job.command === "build" && gated.keys ? buildKey({ derive: m.cache.derive }, gated.keys.record, m.blake3.kappa(job.evaluator), job.sources !== false) : null;
  const prior = keyOfBuild && job.built?.key === keyOfBuild && job.built.holo && m.blake3.kappa(new Uint8Array(job.built.holo)) === job.built.label ? job.built : null;
  let built;
  if (prior) {
    say(2, `${job.command}: the holo built from these exact files, kept\n`);
    built = { ok: true, holo: { bytes: new Uint8Array(prior.holo), label: prior.label, name: prior.name, ...(prior.carries ? { carries: prior.carries } : {}), ...(prior.page ? { page: prior.page } : {}) }, vectors: prior.vectors };
  } else {
    say(2, `${job.command}: writing the holo…\n`);
    built = await build.buildFromFiles({
      files: gated.modelFiles, lexlean: admitted.module, evaluator: guest.admitEvaluator(job.evaluator), sources: job.sources !== false,
      // The same files, the same snapshot: the kernel is not asked twice.
      prove: async () => gated.proved,
    });
    if (keyOfBuild && built.ok && built.vectors?.passed === built.vectors?.total) builtNow = { key: keyOfBuild, label: built.holo.label, name: built.holo.name ?? null, carries: built.holo.carries ?? null, page: built.holo.page ?? null, vectors: built.vectors };
  }
  const summary = { ...gated.summary, vectorsPassed: built.vectors?.passed ?? 0, vectorsTotal: built.vectors?.total ?? 0, ...(built.holo?.carries ? { carries: built.holo.carries } : {}), ...(built.holo?.page ? { page: built.holo.page } : {}) };
  if (!built.ok) return done(EXIT.FAILED, summary, [...gated.diagnostics, diagnostic({ code: built.code ?? "build.failed", message: built.message })], { writes: job.command === "build" ? writes : [] });
  const holo = { bytes: built.holo.bytes, label: built.holo.label, name: built.holo.name };
  if (job.command === "verify") return done(null, summary, gated.diagnostics, { holo });
  // What a first open downloads, by part (prism-code build's `weight`), from the bytes before they are handed over.
  const weight = weigh.holoWeight(built.holo.bytes);
  return done(EXIT.OK, summary, gated.diagnostics, { writes, holo, ...(weight ? { weight } : {}) });
}

/**
 * `lock` (model-cli.mjs modelLock): the lock the project's files call for, proposed here (relock.mjs) and written
 * only when LexLean accepts it byte for byte (`lexlean lock --check`); with `check`, only whether it is current.
 */
async function lockJob(job, m, { admitted, lexlean, shown, done }) {
  const files = new Map(job.project.files);
  const modelFiles = modelFilesOf(files, job.project.model);
  let candidate;
  try { candidate = m.relock.lockCandidate(new Map([...modelFiles].map(([path, bytes]) => [path.slice(1), bytes]))); } catch (error) {
    if (!error?.code) throw error;
    return done(EXIT.REFUSED, {}, [diagnostic({ code: error.code, message: error.message, file: shown(job.project.model === "" ? "lexlean.toml" : job.project.model + "/lexlean.toml"), remediation: "Change what the message names, then run prism-code lock again; never edit the lock by hand." })]);
  }
  const path = job.project.model === "" ? candidate.lockfile : job.project.model + "/" + candidate.lockfile;
  const held = modelFiles.get("/" + candidate.lockfile);
  const summary = { lockfile: path, current: Boolean(held) && textOf(held) === candidate.text, written: false, packages: (candidate.text.match(/^\[\[package\]\]$/gm) ?? []).length };
  if (!summary.current && job.check) return done(EXIT.FAILED, summary, [diagnostic({ code: "lock.stale", message: candidate.lockfile + " is not the lock of the project as it is: lexlean.toml, a workspace file or a lexicon changed since it was written.", file: shown(path), remediation: "Run prism-code lock, which writes it again and has LexLean check it." })]);
  const proposed = new Map(modelFiles);
  proposed.set("/" + candidate.lockfile, new TextEncoder().encode(candidate.text));
  const judged = await lexlean.lexleanRun(admitted, proposed, ["--diagnostic-format", "json", "lock", "--check"]);
  if (judged.exit !== 0) return done(EXIT.REFUSED, summary, [diagnostic({ code: "lock.refused", message: "LexLean does not accept the lock this command would write (LexLean exited " + judged.exit + "), so nothing was written.", file: shown(path), remediation: "The project needs something this command does not lock; the message says what LexLean found." })]);
  if (summary.current) return done(EXIT.OK, summary, []);
  summary.written = true;
  return done(EXIT.OK, summary, [], { writes: [[path, new TextEncoder().encode(candidate.text)]] });
}

/** How eval shows bytes (model-cli.mjs shownBytes): UTF-8 text, or 0x and hex. */
const shownBytes = (bytes) => { try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return "0x" + [...bytes].map((b) => b.toString(16).padStart(2, "0")).join(""); } };
/** A string in the model's notation (model-cli.mjs lexString), or null. */
function lexString(text) {
  let out = '"';
  for (const c of text) { const point = c.codePointAt(0); if (point > 0xffff) return null; out += c === '"' || c === "\\" ? "\\" + c : point >= 0x20 && point <= 0x7e ? c : "\\u" + point.toString(16).padStart(4, "0"); }
  return out + '"';
}
function vectorText(request, bytes) {
  let response; try { response = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return null; }
  const [asked, answered] = [lexString(request), lexString(response)];
  if (asked === null || answered === null) return null;
  return "(record Foundation.View.Text.V1.Model::AcceptanceVector {request := (prim utf8_encode " + asked + " : Bytes), response := (prim utf8_encode " + answered + " : Bytes)})";
}

/** A LexLean diagnostic code, as LexLean writes one (LLP2003): nothing else is put to its command line. */
export const LEXLEAN_CODE = /^LL[A-Z][0-9]{4}$/;

/**
 * `explain`: LexLean's own `explain <code>`, one run per distinct code, on no project. Gives the registered entry of
 * each code LexLean knows, and the codes it does not (a code of prism-code's own, such as proof.rejected, is one).
 */
async function explainJob(job, lexlean) {
  const explanations = {};
  const unknown = [];
  for (const code of [...new Set(job.codes ?? [])]) {
    if (!LEXLEAN_CODE.test(code)) { unknown.push(code); continue; }
    const ran = await lexlean.lexleanRun(job.admitted, new Map(), ["--diagnostic-format", "json", "explain", code]);
    let result = null;
    try { result = JSON.parse(dec.decode(ran.stdout)); } catch { /* no command result */ }
    if (ran.exit === 0 && typeof result?.explanation === "string") explanations[code] = result.explanation;
    else unknown.push(code);
  }
  return { code: unknown.length === 0 ? EXIT.OK : EXIT.FAILED, explanations, unknown, writes: [] };
}

/**
 * `lexlean`: LexLean itself, with the arguments given, over the project's model files (none, where there is no
 * project). The files are read only: this LexLean runs no command that changes a project on a host with no file lock
 * (it answers LLV7010), so check, snapshot, fmt --check and explain answer, and fmt, build and verify say why not.
 * Gives LexLean's own exit code and what it printed, unchanged.
 */
async function lexleanJob(job, lexlean) {
  const modelFiles = job.project ? modelFilesOf(new Map(job.project.files), job.project.model) : new Map();
  // A bundle to replay (verify-artifact), laid in beside the model as given: its files are not the model's, so the
  // filter above does not apply to them.
  for (const [path, bytes] of job.project?.extra ?? []) if (typeof path === "string" && path.startsWith("/") && !path.includes("/../") && bytes instanceof Uint8Array) modelFiles.set(path, bytes);
  globalThis.__stage?.(`LexLean runs ${JSON.stringify(job.args)} on ${modelFiles.size} files, ${[...modelFiles.values()].reduce((n, b) => n + (b?.length ?? 0), 0)} bytes`);
  const ran = await lexlean.lexleanRun(job.admitted, modelFiles, (job.args ?? []).map(String));
  globalThis.__stage?.(`LexLean ended ${ran.exit}, stdout ${ran.stdout?.length} bytes`);
  return { code: ran.exit, stdout: dec.decode(ran.stdout), stderr: ran.stderr, writes: [] };
}

/**
 * `eval` (model-cli.mjs modelEval): what the model answers each request before anything is built, each on a fresh
 * instance of the model's own program (model-eval.mjs); with `vectors`, every stated example run too. Proves nothing,
 * writes nothing.
 */
async function evalJob(job, m, { admitted, lexlean, done }) {
  const modelFiles = modelFilesOf(new Map(job.project.files), job.project.model);
  const taken = await lexlean.lexleanSnapshot(admitted, modelFiles);
  if (!taken.ok) return done(EXIT.REFUSED, {}, [diagnostic({ code: "eval.model", message: "LexLean refused the model, so it has no program to run.", remediation: "Run prism-code check, fix what it names, then ask again." })]);
  let program;
  try { program = m.eval.modelProgram(taken.snapshot); } catch (error) { return done(EXIT.REFUSED, {}, [diagnostic({ code: error.code ?? "eval.model", message: error.message, remediation: "The model states no text application this evaluator runs; check its application record." })]); }
  const run = (bytes) => {
    const at = performance.now();
    try { const out = program.dispatch(bytes); return { response: shownBytes(out), bytes: out, ms: Math.round((performance.now() - at) * 1000) / 1000 }; }
    catch (error) { return { fault: (error.code ?? "eval.fault") + ": " + error.message, ms: Math.round((performance.now() - at) * 1000) / 1000 }; }
  };
  const answers = (job.requests ?? []).map((request) => {
    const { bytes, ...said } = run(new TextEncoder().encode(request));
    const vector = job.asVector && !said.fault ? vectorText(request, bytes) : undefined;
    return { request, ...said, ...(vector !== undefined ? { vector } : {}) };
  });
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const stated = job.vectors ? program.application.acceptanceVectors.map((v, index) => {
    const got = run(v.request);
    const passed = got.bytes !== undefined && same(got.bytes, v.response);
    return { index, request: shownBytes(v.request), stated: shownBytes(v.response), ...(passed ? {} : { answered: got.response ?? null, fault: got.fault }), passed };
  }) : null;
  const faults = answers.filter((a) => a.fault).length;
  const failing = stated ? stated.filter((v) => !v.passed).length : 0;
  const summary = { answers, ...(stated ? { vectors: stated, vectorsPassed: stated.length - failing, vectorsTotal: stated.length } : {}) };
  const diagnostics = [
    ...answers.filter((a) => a.fault).map((a) => diagnostic({ code: "eval.fault", message: JSON.stringify(a.request) + ": " + a.fault, remediation: "The model did not answer this request; a total function answers every one, a refusal included." })),
    ...(stated ?? []).filter((v) => !v.passed).map((v) => diagnostic({ code: "eval.vector", message: "Acceptance vector " + v.index + " states " + JSON.stringify(v.stated.slice(0, 80)) + ", and the model answers " + JSON.stringify(String(v.answered ?? v.fault).slice(0, 80)) + ".", remediation: "Change the rule or the example in the model; the answer above is what the rule gives now." })),
  ];
  return done(faults + failing === 0 ? EXIT.OK : EXIT.FAILED, summary, diagnostics);
}

/**
 * `generate` (generate/index.mjs's generate, without the disk): the typed client of a verified app in `job.language`,
 * from its WIT world and model, by the release's own code model and writer. Gives the files and the record npx writes
 * beside them (prism-generate.json, the same bytes), each with its BLAKE3 label.
 */
async function generateJob(job, imp) {
  const LANGUAGES = ["js", "rust", "python"];
  if (!LANGUAGES.includes(job.language)) return { code: EXIT.USAGE, error: `generate.language: generate writes ${LANGUAGES.join(", ")}; there is no ${job.language} writer` };
  const files = new Map(job.modules);
  globalThis.__prismFiles = new Map([["generate/core-wasm.wit", files.get("generate/core-wasm.wit")]]);
  let written, model;
  try {
    const [codeModel, writer] = await Promise.all([imp("generate/model.mjs"), imp(`generate/${job.language}.mjs`)]);
    model = await codeModel.codeModel(new Uint8Array(job.holo));
    written = writer.write(model);
  } catch (error) { return { code: EXIT.REFUSED, error: `${error?.code ?? "generate.failed"}: ${error?.message ?? error}` }; } finally { globalThis.__prismFiles = undefined; }
  const [{ sha256Hex }, { blake3Hex }] = await Promise.all([imp("sha256.mjs"), imp("blake3.mjs")]);
  const enc = new TextEncoder();
  // The generator's identity as index.mjs computes it: sha256 over each .mjs and .wit file of the folder, sorted, LF ends.
  let all = "";
  for (const name of [...files.keys()].filter((p) => /^generate\/[^/]+\.(mjs|wit)$/.test(p)).map((p) => p.slice("generate/".length)).sort()) {
    const text = dec.decode(files.get(`generate/${name}`)).replace(/\r\n/g, "\n");
    all += `${name}\n${enc.encode(text).length}\n${text}`;
  }
  const record = {
    schema: "prismpm/generate-record/1",
    language: job.language,
    generator: { name: "prism-code", version: job.version, sha256: await sha256Hex(enc.encode(all)) },
    world: { contract: model.world.contract, blake3: model.world.digest.blake3, sha256: model.world.digest.sha256 },
    model: { blake3: model.application.model.blake3, sha256: model.application.model.sha256 },
    files: Object.fromEntries(await Promise.all(written.map(async ([name, text]) => [name, await sha256Hex(enc.encode(text))]))),
  };
  const sort = (v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v);
  const recordText = `${JSON.stringify(sort(record), null, 2)}\n`;
  return { code: EXIT.OK, files: [...written, ["prism-generate.json", recordText]].map(([name, text]) => [name, text, `blake3:${blake3Hex(enc.encode(text))}`]) };
}

/** What a worker keeps open between its jobs: see runJob's `warm`. */
export const keptOpen = () => ({ mounted: new Map(), lexlean: new Map(), kernel: null, kernelStores: new Map(), evaluators: new Map() });

// In a worker: one job at a time, the worker kept for the next (workerHost), its modules, LexLean and kernel open.
// The page ends it when a job is killed, runs out of time or fails, and a new worker starts from nothing.
if (typeof WorkerGlobalScope !== "undefined" && globalThis instanceof WorkerGlobalScope) {
  const warm = keptOpen();
  globalThis.onmessage = async ({ data }) => {
    globalThis.__stage = (text) => globalThis.postMessage({ say: { fd: 2, text: `STAGE ${text}` } });
    globalThis.__stage(`message received: ${data?.job?.command}, modules ${data?.job?.modules?.length ?? "held"}, lexlean bytes ${data?.job?.lexlean?.bytes?.length ?? "held"}, files ${data?.job?.project?.files?.length ?? "?"}, extra ${data?.job?.project?.extra?.length ?? 0}`);
    {
      const t0 = performance.now(); let x = 0; for (let i = 0; i < 30000000; i += 1) x = (x + i * 7) | 0; const js = Math.round(performance.now() - t0);
      // A tiny wasm module: one function that loops n times adding; (func (param i32) (result i32)).
      const bytes = new Uint8Array([0,97,115,109,1,0,0,0,1,6,1,96,1,127,1,127,3,2,1,0,7,5,1,1,102,0,0,10,27,1,25,1,1,127,3,64,32,1,32,0,106,33,1,32,0,65,1,107,34,0,13,0,11,32,1,11]);
      let wasm = -1; try { const inst = new WebAssembly.Instance(new WebAssembly.Module(bytes)); const t1 = performance.now(); inst.exports.f(30000000); inst.exports.f(30000000); inst.exports.f(30000000); wasm = Math.round(performance.now() - t1); } catch (error) { wasm = String(error).slice(0, 80); }
      { const t9 = performance.now(); try { const mem = new WebAssembly.Memory({ initial: 16 }); mem.grow(16368); new Uint8Array(mem.buffer)[mem.buffer.byteLength - 1] = 1; globalThis.__stage(`grow: one growth to 1 GiB in ${Math.round(performance.now() - t9)} ms`); } catch (error) { globalThis.__stage(`grow: one growth to 1 GiB refused after ${Math.round(performance.now() - t9)} ms: ${String(error).slice(0, 80)}`); } }
      if (!globalThis.__pre) {
        globalThis.__pre = (inst) => { try { const m = inst?.exports?.memory; if (m instanceof WebAssembly.Memory && m.buffer.byteLength < 2 ** 30) { const t = performance.now(), was = m.buffer.byteLength; m.grow((2 ** 30 - was) >> 16); globalThis.__stage(`an instance's memory grown at once from ${was >> 20} MiB to 1 GiB in ${Math.round(performance.now() - t)} ms`); } } catch (error) { globalThis.__stage(`an instance's memory could not be grown at once: ${String(error).slice(0, 80)}`); } return inst; };
        const Instance = WebAssembly.Instance, instantiate = WebAssembly.instantiate.bind(WebAssembly), streaming = WebAssembly.instantiateStreaming?.bind(WebAssembly);
        WebAssembly.Instance = new Proxy(Instance, { construct: (target, args) => globalThis.__pre(new target(...args)) });
        WebAssembly.instantiate = async (a, b) => { const r = await instantiate(a, b); globalThis.__pre(r instanceof Instance ? r : r.instance); return r; };
        if (streaming) WebAssembly.instantiateStreaming = async (a, b) => { const r = await streaming(a, b); globalThis.__pre(r.instance); return r; };
      }
      for (const withMax of [true, false]) { let steps = 0; const t2 = performance.now(); let why = ""; try { const mem = new WebAssembly.Memory(withMax ? { initial: 16, maximum: 65536 } : { initial: 16 }); for (let i = 0; i < 1500 && performance.now() - t2 < 5000; i += 1) { mem.grow(16); new Uint8Array(mem.buffer)[mem.buffer.byteLength - 1] = 1; steps += 1; } } catch (error) { why = ` (${String(error).slice(0, 60)})`; } globalThis.__stage(`grow: ${withMax ? "with a maximum" : "with no maximum"}: ${steps} steps of 1 MiB in ${Math.round(performance.now() - t2)} ms${why}`); }
      const grow = "see the grow lines";
      globalThis.__stage(`bench: 30M JS loop ${js} ms, 90M wasm loop ${wasm} ms, a wasm memory grown step by step: ${grow}, isolated ${globalThis.crossOriginIsolated}, cores ${navigator.hardwareConcurrency}, location ${String(globalThis.location?.href).slice(0, 60)}`);
    }
    try {
      const result = await runJob(data.job, { mount: blobMount, warm, say: (fd, text) => globalThis.postMessage({ say: { fd, text } }) });
      globalThis.postMessage({ done: result }, [result.holo?.bytes.buffer, result.keptImage?.buffer].filter(Boolean));
    } catch (error) {
      globalThis.postMessage({ failed: { code: error?.code ?? "toolchain.failed", message: String(error?.message ?? error) } });
    }
  };
}
