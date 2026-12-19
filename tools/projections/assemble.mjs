// The project LexLean's production build runs on (.github/workflows/projections.yml): the runtime kernel's app words
// alone. The whole runtime kernel's verification by Lean exhausts a hosted runner's memory (its slowest modules are
// words not projected here, such as semver), so the build verifies only what the projected roots reach: the seven app
// words' modules and their proofs, the shared reasons, and Foundation. Every file is copied from model/compute/runtime/app
// unchanged, so each root has the same name and the same definition as in the repository's model. The gate then holds
// the crates equal, on every request, to the guest built from the whole model.
//
//   node tools/projections/assemble.mjs <model/compute/runtime/app> <dest>
//   node tools/projections/assemble.mjs <model/foundation/interface/app> <dest> --modules HologramWindow
//
// With --modules, the project is those modules of the given app and Foundation: the UI's window judge
// (HologramWindow.lex.tex) imports nothing, so the desktop core's crate is verified apart from the UI's other modules.
import { cp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const [from, to, flag, list] = process.argv.slice(2);
const WORDS = ["Appwindow", "Appdialog", "Appfile", "Appfetch", "Appexternal", "Appipc", "Appapi"];
const kept = (flag === "--modules"
  ? list.split(",").map((m) => `src/${m}.lex.tex`)
  : ["src/HolospaceAppReasons.lex.tex", ...WORDS.flatMap((w) => [`src/Holospace${w}.lex.tex`, `src/Holospace${w}Proofs.lex.tex`])]).sort();

await rm(to, { recursive: true, force: true });
await cp(from, to, { recursive: true, filter: (path) => !/[\\/]\.(prism|lexlean)([\\/]|$)/.test(path) });
// Only these modules and Foundation stay in the project.
for (const name of await readdir(join(to, "src"))) {
  if (name.endsWith(".lex.tex") && !kept.includes(`src/${name}`)) await rm(join(to, "src", name));
}
const toml = join(to, "lexlean.toml");
let text = await readFile(toml, "utf8");
const line = /^entrypoints = \[.*\]$/m;
if (!line.test(text)) throw new Error("lexlean.toml has no one-line entrypoints list");
text = text.replace(line, `entrypoints = [${kept.map((p) => JSON.stringify(p)).join(", ")}]`);
// Lean's per-process limit, as mcp-core.yml raises it for its root: a limit, never a source.
text = text.replace(/^child_timeout_ms = .*$/m, "child_timeout_ms = 3600000");
await writeFile(toml, text);
// Every kept module is byte for byte the repository's.
for (const path of kept) {
  const [a, b] = await Promise.all([readFile(join(from, path)), readFile(join(to, path))]);
  if (!a.equals(b)) throw new Error(`${path} differs from the repository's`);
}
console.log(`${kept.length} modules of ${from}, with Foundation, in ${to}`);
