// What a job carries from the one before it (toolchain.mjs, toolchain-job.mjs): Lean's kernel's verdict on a model's
// exact files, remembered by a BLAKE3 key, and the kernel's memory once its library is loaded. A verdict is used only
// for the very files, toolchain, LexLean and kernel it was reached on; anything kept that is not what its label or key
// says is not used. The planted defects below show each refusal can fail: a forged key, altered kept bytes, a changed
// model file.
import assert from "node:assert/strict";
import { readFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { labelOf, memoryBacking, openHolospace, pinnedReprover, kernelPins } from "../holospace.mjs";
import { heldFiles, inProcessHost, openToolchain } from "../toolchain.mjs";
import { walk } from "../workspace.mjs";
import { VERDICT_DOMAIN, imageKey, verdictKey } from "../toolchain-job.mjs";
import { derive } from "../vendor/prism-code/src/journey/proof-cache.mjs";
import { kappa } from "../vendor/prism-code/src/blake3.mjs";
import { mirrored } from "./toolchain-mirror.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder();
const root = new URL("../", import.meta.url);
const scratch = await mkdtemp(join(tmpdir(), "speed-"));
test.after(() => rm(scratch, { recursive: true, force: true }));
const load = async (bytes) => { const file = join(scratch, `loader-${Date.now()}-${Math.random()}.mjs`); await writeFile(file, bytes); return (await import(pathToFileURL(file).href)).default; };
const kernelFetch = async (url) => new Response(await readFile(fileURLToPath(url)));
const fromDisk = async (url) => new Uint8Array(await readFile(fileURLToPath(url)));
const host = await inProcessHost({ dir: scratch });
const pins = kernelPins(new URL("lean-kernel/", root));
const ID = "5e".repeat(32);
const MARKER = enc.encode(`# Written by prism-code init.\nid = "${ID}"\n`);

/** A holospace over a memory store, its shell with the toolchain, and that store's map (to look inside, or alter). */
async function setup() {
  const map = new Map();
  const h = await openHolospace({ base: root, fetchBytes: fromDisk, backing: memoryBacking(map), locks: null, reprove: pinnedReprover({ base: new URL("lean-kernel/", root), fetch: kernelFetch, load }) });
  const tool = h.toolchain({ fetchBytes: mirrored, kernelFetch, host });
  const p = await h.project({ files: { "prism.project": MARKER } });
  const shell = p.shell({ toolchain: tool });
  const line = async (text) => {
    const out = [], err = [];
    const result = await shell.run(text, { out: (b) => out.push(dec.decode(b)), err: (b) => err.push(dec.decode(b)) });
    return { ...result, out: out.join(""), err: err.join("") };
  };
  return { h, p, line, map };
}
/** One change to the model that keeps it a model: its version, 0.1.0 to 0.1.1 (a source must end in exactly one LF). */
const bump = async (p, path) => {
  const text = dec.decode(await p.workspace.readFile(path));
  assert.ok(text.includes('cargoVersion := "0.1.0"'), "the template's model names its version");
  await p.workspace.writeFile(path, enc.encode(text.replace('cargoVersion := "0.1.0"', 'cargoVersion := "0.1.1"')));
};
const timed = async (fn) => { const t0 = performance.now(); const value = await fn(); return { value, ms: Math.round(performance.now() - t0) }; };

test("the key is a BLAKE3 derivation over every file and every pin: a change to any of them is another key", () => {
  const hashing = { derive, kappa };
  const files = new Map([["/lexlean.toml", enc.encode("a")], ["/src/App.lex.tex", enc.encode("b")]]);
  const given = { toolchain: `blake3:${"1".repeat(64)}`, lexlean: `blake3:${"2".repeat(64)}`, kernel: { loader: `blake3:${"3".repeat(64)}`, kernel: `blake3:${"4".repeat(64)}`, library: `blake3:${"5".repeat(64)}` }, record: false };
  const key = verdictKey(hashing, files, given);
  assert.match(key, /^blake3:[0-9a-f]{64}$/);
  assert.equal(verdictKey(hashing, new Map(files), given), key, "the same bytes, the same key");
  const others = [
    verdictKey(hashing, new Map([...files, ["/src/App.lex.tex", enc.encode("c")]]), given),
    verdictKey(hashing, new Map([...files, ["/src/Other.lex.tex", enc.encode("b")]]), given),
    verdictKey(hashing, new Map([["/lexlean.toml", enc.encode("a")], ["/src/Moved.lex.tex", enc.encode("b")]]), given),
    verdictKey(hashing, files, { ...given, record: true }),
    verdictKey(hashing, files, { ...given, toolchain: `blake3:${"9".repeat(64)}` }),
    verdictKey(hashing, files, { ...given, lexlean: `blake3:${"9".repeat(64)}` }),
    ...["loader", "kernel", "library"].map((part) => verdictKey(hashing, files, { ...given, kernel: { ...given.kernel, [part]: `blake3:${"9".repeat(64)}` } })),
  ];
  assert.equal(new Set([key, ...others]).size, others.length + 1, "each change gives a key of its own");
  assert.equal(VERDICT_DOMAIN, "holospace/toolchain-verdict/1");
  assert.notEqual(imageKey(hashing, given.kernel), key);
});

test("an unchanged model is remembered: the second check asks no kernel, says so, and a change is judged again", async () => {
  const { p, line, map } = await setup();
  assert.equal((await line("init app && cd app")).status, 0);
  const first = await timed(() => line("check"));
  assert.equal(first.value.status, 0, first.value.err + first.value.out);
  assert.match(first.value.out, /1 of 1 theorems proved by Lean's kernel in this page/);
  const tags = () => [...map.keys()].filter((path) => path.includes("kappa/verdicts"));
  assert.equal(tags().length, 1, "the verdict is kept under one tag");
  const second = await timed(() => line("check"));
  assert.equal(second.value.status, 0, second.value.err);
  assert.match(second.value.out, /1 of 1 theorems proved by Lean's kernel in this browser on these exact files, remembered/);
  assert.ok(second.ms < first.ms, `remembered (${second.ms} ms) is faster than judged (${first.ms} ms)`);
  // --json: the report's summary says remembered, and nothing else of it changes.
  assert.equal(JSON.parse((await line("check --json")).out).summary.remembered, true);
  // Planted: one byte of the model changed. The key is another, so the kernel judges it again. (build, since the
  // lock names the sources' digests and build writes it again first, as prism-code build does.)
  await bump(p, "app/app/src/App.lex.tex");
  const changed = await line("build");
  assert.equal(changed.status, 0, changed.err + changed.out);
  assert.match(changed.out, /theorems proved by Lean's kernel in this page/, "a changed model is never remembered");
});

test("a build is not given a check's verdict: it needs the kernel-proof record, then is remembered with it", async () => {
  const { line } = await setup();
  assert.equal((await line("init app && cd app && check")).status, 0);
  const built = await line("build --json");
  assert.equal(built.status, 0, built.err);
  assert.equal(JSON.parse(built.out).summary.remembered, undefined, "the check's verdict carries no record, so the kernel judged");
  const again = await line("build --json");
  assert.equal(again.status, 0, again.err);
  const report = JSON.parse(again.out);
  assert.equal(report.summary.remembered, true);
  assert.equal(report.summary.vectorsPassed, report.summary.vectorsTotal);
  // The holo is the same bytes either way: the record kept is the record the kernel made, and the holo kept is the one
  // built from these exact files.
  assert.equal(report.summary.address, JSON.parse(built.out).summary.address);
  // The whole result for these files answers first; without it, the holo kept for them would.
  assert.match(again.err, /the result for these exact files, remembered|the holo built from these exact files, kept/);
  // verify takes nothing kept: it proves and builds again, and compares.
  const verified = await line("verify");
  assert.equal(verified.status, 0, verified.err + verified.out);
  assert.match(verified.out, /theorems proved by Lean's kernel in this page/);
  // The kernel may resume from its kept image (the kernel with its library loaded, not a verdict); a kept holo or a
  // remembered verdict, never.
  assert.doesNotMatch(verified.err, /the holo built from these exact files, kept|remembered/);
  // And the holospace judges that build on its own, re-proving its record: run takes it.
  const ran = await line("run");
  assert.equal(ran.status, 0, ran.err + ran.out);
  assert.match(ran.out, /runs now, judged and proved here/);
});

test("planted: kept bytes that are not their label, or a verdict under another key, are never used", async () => {
  const { h, p, line, map } = await setup();
  assert.equal((await line("init app && cd app && check")).status, 0);
  // Every blob a verdict tag leads to is altered in place: its bytes are no longer its label.
  const verdictBlobs = [];
  for (const [path, bytes] of map) {
    if (!path.includes("kappa/verdicts")) continue;
    const label = dec.decode(bytes).trim();
    for (const [blobPath] of map) if (blobPath.endsWith(label.slice(7))) verdictBlobs.push(blobPath);
  }
  assert.ok(verdictBlobs.length > 0, "the test found the kept verdict");
  // The whole check is kept too, and would answer first: it is taken away, so the verdict alone is put to the test.
  for (const [path] of [...map]) if (path.includes("kappa/results")) map.delete(path);
  for (const blobPath of verdictBlobs) {
    const json = JSON.parse(dec.decode(map.get(blobPath)));
    json.theorems = [];
    map.set(blobPath, enc.encode(JSON.stringify(json)));
  }
  const after = await line("check");
  assert.equal(after.status, 0, after.err);
  assert.match(after.out, /in this page/, "an altered kept verdict is set aside (the store re-derives every label it reads), and the kernel judges");
  // A job handed a verdict under any key but the key of the files it judges does not use it: the template's own
  // files, which check, with a verdict naming a theorem the model does not state.
  const tool = openToolchain({ base: root, fetchBytes: mirrored, kernel: pins, host, store: h.store });
  const files = [];
  for (const entry of await walk(p.workspace, { path: "app" })) {
    if (entry.dir || entry.path.includes("/.prism/")) continue;
    files.push([entry.path.slice("app/".length), await p.workspace.readFile(entry.path)]);
  }
  const forged = { key: `blake3:${"0".repeat(64)}`, proved: { ok: true, theorems: [{ theorem: "forged", name: "PrismApp.App.forged", status: "proved", detail: "proved", axioms: [] }], via: "forged", message: "forged" } };
  const job = await tool.job("check", { project: { files, model: "app", shownAs: "" }, remembered: [forged] });
  const result = await host.start(job).done;
  assert.equal(result.code, 0, JSON.stringify(result.diagnostics));
  assert.notEqual(result.summary.remembered, true, "a verdict under another key is not taken");
  assert.equal(result.summary.theoremsDeclared, 1, "the kernel's own verdict: the template's one theorem, not the forged one");
  // A kept holo whose bytes are not the label it is kept as is not given back: the job builds.
  const builtJob = await tool.job("build", { project: { files, model: "app", shownAs: "" } });
  const first = await host.start(builtJob).done;
  assert.equal(first.code, 0);
  const tampered = new Uint8Array(first.holo.bytes).slice();
  tampered[tampered.length >> 1] ^= 1;
  const again = await host.start(await tool.job("build", { project: { files, model: "app", shownAs: "" }, built: { ...first.builtNow, holo: tampered } })).done;
  assert.equal(again.code, 0);
  assert.equal(again.holo.label, first.holo.label, "built again: the label of the real build, not of the altered bytes");
  assert.ok(again.builtNow, "a holo was built, not given back");
});

test("after an edit, a theorem whose statement and definitions did not change is remembered; verify remembers none", async () => {
  const { p, line } = await setup();
  assert.equal((await line("init app && cd app && build")).status, 0);
  // The version is in the application record, which no theorem depends on: the model's key changes, its theorems' do not.
  await bump(p, "app/app/src/App.lex.tex");
  const built = await line("build --json");
  assert.equal(built.status, 0, built.err + built.out);
  const summary = JSON.parse(built.out).summary;
  assert.notEqual(summary.remembered, true, "the model changed, so its whole verdict is not remembered");
  assert.equal(summary.theoremsRemembered, undefined, "the report's members stay prism-code's");
  assert.match(built.err, new RegExp(`${summary.theoremsDeclared} of ${summary.theoremsDeclared} theorems' verdicts remembered`), "each theorem's own verdict is, and stderr says so");
  const verified = await line("verify --json");
  assert.equal(verified.status, 0, verified.err + verified.out);
  assert.doesNotMatch(verified.err, /remembered/, "verify judges every theorem again");
});

// The kernel checks each batch as a suffix of its library and keeps none of it, so a kernel left un-reset still judges
// the next model correctly today (a planted removal of reset() does not fail this test). reset() is kept as prism-code
// keeps it, so no later kernel that does keep declarations could let one job's stand in for the next's.
test("a kept-open toolchain lays its kernel back to the library before each job: an edited model is judged afresh", async () => {
  const map = new Map();
  const h = await openHolospace({ base: root, fetchBytes: fromDisk, backing: memoryBacking(map), locks: null, reprove: pinnedReprover({ base: new URL("lean-kernel/", root), fetch: kernelFetch, load }) });
  const kept = await inProcessHost({ dir: scratch, keep: true });
  const tool = h.toolchain({ fetchBytes: mirrored, kernelFetch, host: kept });
  const p = await h.project({ files: { "prism.project": MARKER } });
  const shell = p.shell({ toolchain: tool });
  const line = async (text) => {
    const out = [], err = [];
    const result = await shell.run(text, { out: (b) => out.push(dec.decode(b)), err: (b) => err.push(dec.decode(b)) });
    return { ...result, out: out.join(""), err: err.join("") };
  };
  assert.equal((await line("init app && cd app && build")).status, 0);
  // A changed model, with nothing remembered for its theorems: the kept kernel must judge it as a fresh one would.
  await bump(p, "app/app/src/App.lex.tex");
  for (const [path] of [...map]) if (path.includes("kappa/theorem-verdicts")) map.delete(path);
  const again = await line("build");
  assert.equal(again.status, 0, again.err + again.out);
  assert.match(again.err, /Lean's kernel, kept open in this tab, laid back to its library/);
  assert.match(again.out, /1 of 1 theorems proved by Lean's kernel in this page/);
  // verify on the same kept kernel proves again from nothing, and agrees.
  const verified = await line("verify");
  assert.equal(verified.status, 0, verified.err + verified.out);
});

test("a whole check or build is remembered by every file it reads; prepare builds ahead and writes nothing", async () => {
  const { h, p, line, map } = await setup();
  assert.equal((await line("init app && cd app && build")).status, 0);
  // build again: the result for these exact files (CONFORMANCE.md and the lock as the build wrote them), no job.
  const again = await line("build --json");
  assert.equal(again.status, 0, again.err);
  assert.match(again.err, /build: the result for these exact files, remembered/);
  assert.equal(JSON.parse(again.out).summary.remembered, true);
  // A change to any file the gate reads, even one outside the model (the register), is another key.
  const register = "app/model/ids.toml";
  await p.workspace.writeFile(register, enc.encode(`${dec.decode(await p.workspace.readFile(register))}\n`));
  const changed = await line("build");
  assert.doesNotMatch(changed.err, /the result for these exact files/);
  // prepare: the build of an edited project, made ahead, writes nothing; the build then asked for is remembered.
  await bump(p, "app/app/src/App.lex.tex");
  const before = new Map(await Promise.all((await p.workspace.readDirectory("app/app/.prism/build")).map(async (e) => [e.name, labelOf(await p.workspace.readFile(`app/app/.prism/build/${e.name}`))])));
  const tool = h.toolchain({ fetchBytes: mirrored, kernelFetch, host });
  assert.equal(await tool.prepare({ workspace: p.workspace, dir: "app" }), 0);
  const after = new Map(await Promise.all((await p.workspace.readDirectory("app/app/.prism/build")).map(async (e) => [e.name, labelOf(await p.workspace.readFile(`app/app/.prism/build/${e.name}`))])));
  assert.deepEqual([...after], [...before], "prepare wrote nothing");
  const asked = await line("build");
  assert.equal(asked.status, 0, asked.err);
  assert.match(asked.err, /build: the result for these exact files, remembered/);
  // verify never takes a kept result.
  assert.doesNotMatch((await line("verify")).err, /the result for these exact files/);
  void map;
});

test("the kernel's image is kept by its pins, and a later job resumes the kernel from it", async () => {
  const { h, p, line, map } = await setup();
  assert.equal((await line("init app && cd app && check")).status, 0);
  // The image is gzipped after the answer; wait for its tag.
  const imageTag = () => [...map.keys()].find((path) => path.includes("kappa/kernel-images"));
  for (let i = 0; i < 200 && !imageTag(); i++) await new Promise((resolve) => setTimeout(resolve, 50));
  assert.ok(imageTag(), "the image is kept");
  // A changed model needs the kernel again: it resumes from the image instead of loading the library.
  await bump(p, "app/app/src/App.lex.tex");
  const resumed = await line("build");
  assert.equal(resumed.status, 0, resumed.err + resumed.out);
  assert.match(resumed.err, /Lean's kernel resumed from its kept image/);
  assert.match(resumed.out, /in this page/);
  void h;
});

// ---- a job names what the worker holds, and sends the rest (toolchain.mjs job(), holds()) ----

/** A holospace whose toolchain runs on `host`, with every job it starts recorded as what it carried. */
async function recording(host) {
  const jobs = [];
  const watched = { ...host, holds: () => host.holds?.() ?? null, start: (job, options) => { jobs.push({ command: job.command, modules: Boolean(job.modules), lexlean: Boolean(job.lexlean?.bytes), kernel: Boolean(job.kernel?.files), image: Boolean(job.kernelImage) }); return host.start(job, options); } };
  const h = await openHolospace({ base: root, fetchBytes: fromDisk, backing: memoryBacking(new Map()), locks: null, reprove: pinnedReprover({ base: new URL("lean-kernel/", root), fetch: kernelFetch, load }) });
  const p = await h.project({ files: { "prism.project": MARKER } });
  const shell = p.shell({ toolchain: h.toolchain({ fetchBytes: mirrored, kernelFetch, host: watched }) });
  const line = async (text) => { const err = []; const result = await shell.run(text, { out: () => {}, err: (b) => err.push(dec.decode(b)) }); return { ...result, err: err.join("") }; };
  return { p, line, jobs, watched };
}

test("a job after the first names what the kept worker holds and carries none of it: no modules, no LexLean, no kernel files, no kernel image", async () => {
  const { p, line, jobs } = await recording(await inProcessHost({ dir: scratch, keep: true }));
  assert.equal((await line("init app && cd app && check")).status, 0);
  assert.deepEqual(jobs.at(-1), { command: "check", modules: true, lexlean: true, kernel: true, image: false }, "the first job carries everything: nothing is held yet");
  await bump(p, "app/app/src/App.lex.tex");
  const again = await line("check");
  assert.equal(again.status, 0, again.err);
  assert.deepEqual(jobs.at(-1), { command: "check", modules: false, lexlean: false, kernel: false, image: false }, "the next names them by label");
  assert.match(again.err, /Lean's kernel, kept open in this tab, laid back to its library/);
});

test("a worker that does not hold what the page was told it holds answers toolchain.cold, and the job is sent again whole", async () => {
  // The planted defect: a host that says it holds everything and keeps nothing between jobs.
  const fresh = await inProcessHost({ dir: scratch, keep: false });
  const pins = kernelPins(new URL("lean-kernel/", root));
  const { TOOLCHAIN } = await import("../toolchain-pin.mjs");
  const listing = JSON.parse(dec.decode(await fromDisk(new URL("toolchain/listing.json", root))));
  const lying = { ...fresh, holds: () => ({ mounted: [TOOLCHAIN.label], lexlean: [listing.lexlean.kappa], kernel: ["loader", "kernel", "library"].map((name) => pins[name].kappa).join(" ") }) };
  const { line, jobs } = await recording(lying);
  const checked = await line("init app && cd app && check");
  assert.equal(checked.status, 0, checked.err);
  assert.deepEqual(jobs.filter((job) => job.command === "check").map((job) => [job.modules, job.lexlean, job.kernel]), [[false, false, false], [true, true, true]], "the job that named them was refused, and the whole job answered");
  // And the worker's own refusal, by name: a job with no modules for a worker that holds none.
  const { runJob, keptOpen } = await import("../toolchain-job.mjs");
  await assert.rejects(runJob({ command: "check", toolchain: TOOLCHAIN.label, modules: null }, { mount: async () => { throw new Error("mounted nothing"); }, warm: keptOpen() }), { code: "toolchain.cold" });
});

test("files held by label: read once, never held under a label they do not hash to, and not emptied by a caller that gives its bytes away", async () => {
  const held = heldFiles();
  const bytes = enc.encode("a model file\n");
  const label = labelOf(bytes);
  let reads = 0;
  const read = async () => { reads += 1; return bytes.slice(); };
  const first = await held.read(label, read);
  const second = await held.read(label, read);
  assert.deepEqual([reads, dec.decode(first), dec.decode(second)], [1, "a model file\n", "a model file\n"]);
  // A caller hands its bytes to a worker: the buffer it was given is emptied, and the next read is whole.
  structuredClone(second.buffer, { transfer: [second.buffer] });
  assert.equal(second.byteLength, 0);
  assert.equal(dec.decode(await held.read(label, read)), "a model file\n");
  assert.equal(reads, 1);
  // Bytes that are not the label they were listed under (the file changed between the listing and the read) are given, never held.
  const other = `blake3:${"0".repeat(64)}`;
  await held.read(other, read);
  await held.read(other, read);
  assert.equal(reads, 3, "read each time: nothing was held under the wrong label");
  // A name that is no label is read each time too.
  await held.read(null, read);
  assert.equal(reads, 4);
  // Over its limit, the oldest go.
  const small = heldFiles(20);
  const a = enc.encode("0123456789ab"), b = enc.encode("cdefghijklmn");
  let n = 0;
  await small.read(labelOf(a), async () => { n += 1; return a.slice(); });
  await small.read(labelOf(b), async () => { n += 1; return b.slice(); });
  await small.read(labelOf(a), async () => { n += 1; return a.slice(); });
  assert.equal(n, 3, "the first was let go when the second took it over the limit");
});
