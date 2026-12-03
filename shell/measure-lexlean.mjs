// What the LexLean that prism-code pins answers, command by command, and how long each takes: the inventory an editor
// and an agent's tools are built on (docs/HOLO-BUILD-PLAN.md, step 1.0). Node on this machine, medians after a
// warm-up; browsers are measured by the browser tests, not here. It runs prism-code's own runner over prism-code's own
// pinned WebAssembly, so nothing of LexLean is read a second way.
//
//   npx --yes prism-code@<pin> init <dir>          a project to ask about (any Prism project will do)
//   node measure-lexlean.mjs <prism-code package folder> <dir>/app
//
// The package folder is the installed prism-code (the one npx ran, or node_modules/prism-code). Prints one JSON object.
// The project's files are read and never written: the one edit it makes to see a diagnostic is put back.
import { readFile, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [pkg, project] = process.argv.slice(2);
if (!pkg || !project) {
  console.error("usage: node measure-lexlean.mjs <prism-code package folder> <project model folder>");
  process.exit(64);
}
const version = JSON.parse(await readFile(join(pkg, "package.json"), "utf8")).version;
const wasm = await import(pathToFileURL(join(pkg, "src/journey/lexlean-wasm.mjs")));
await wasm.ensureLexleanWasm({});
const admitted = await wasm.lexleanModule({});
const module = admitted.module ?? admitted;

const dec = new TextDecoder();
const text = (x) => (typeof x === "string" ? x : dec.decode(x ?? new Uint8Array()));
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
async function run(args) {
  const at = performance.now();
  try {
    const r = await wasm.runLexleanWasm(project, args);
    return { exit: r.exit, ms: Math.round(performance.now() - at), stdout: text(r.stdout), stderr: text(r.stderr) };
  } catch (error) {
    return { exit: null, ms: Math.round(performance.now() - at), stdout: "", stderr: String(error.message) };
  }
}
/** A command's JSON result, or null when it printed none. */
const result = (r) => { try { return JSON.parse(r.stdout); } catch { return null; } };
/** How a command answered: its exit code, and the first diagnostic's code when it refused. */
const answered = (r) => ({ exit: r.exit, code: result(r)?.diagnostics?.[0]?.code ?? (/error\[(\w+)\]/.exec(r.stderr)?.[1] ?? null) });
async function timed(args, n = 7) {
  await run(args);
  const xs = [];
  for (let i = 0; i < n; i += 1) xs.push((await run(args)).ms);
  return { median: median(xs), least: Math.min(...xs), most: Math.max(...xs), runs: n };
}
const json = ["--diagnostic-format", "json"];

const out = { prismCode: version, node: process.version, platform: process.platform };
out.version = (await run(["--version"])).stdout.trim().split("\n");
out.exports = WebAssembly.Module.exports(module).map((e) => `${e.kind}:${e.name}`);
out.imports = [...new Set(WebAssembly.Module.imports(module).map((e) => e.module))];

// The commands an editor and an agent's tools would use, and whether this build answers each.
out.commands = {
  check: answered(await run([...json, "check"])),
  snapshot: answered(await run([...json, "snapshot"])),
  "fmt --check": answered(await run([...json, "fmt", "--check"])),
  fmt: answered(await run([...json, "fmt"])),
  build: answered(await run([...json, "build"])),
  verify: answered(await run([...json, "verify"])),
  "explain LLV7010": answered(await run([...json, "explain", "LLV7010"])),
  "production targets": answered(await run(["production", "targets"])),
  "production verify-artifact --help": answered(await run(["production", "verify-artifact", "--help"])),
  assemble: answered(await run(["assemble"])),
  lexicon: answered(await run(["lexicon"])),
};
out.timings = {
  check: await timed([...json, "check"]),
  snapshot: await timed([...json, "snapshot"]),
  "fmt --check": await timed([...json, "fmt", "--check"]),
  explain: await timed([...json, "explain", "LLV7010"]),
};

// One diagnostic's shape, from a module broken on purpose and then put back.
const src = join(project, "src");
const first = (await readdir(src)).find((name) => name.endsWith(".lex.tex"));
if (first) {
  const at = join(src, first);
  const before = await readFile(at);
  try {
    await writeFile(at, text(before).replace("\\end{", "\\endx{"));
    const broken = await run([...json, "check"]);
    const d = result(broken)?.diagnostics?.[0] ?? null;
    out.diagnostic = d && { code: d.code, severity: d.severity, message: d.message, primary: d.primary, members: Object.keys(d).sort() };
    out.timings["check, a broken module"] = { ms: broken.ms, runs: 1 };
    if (d) out.explained = result(await run([...json, "explain", d.code]))?.explanation ?? null;
  } finally {
    await writeFile(at, before);
  }
}
console.log(JSON.stringify(out, null, 2));
