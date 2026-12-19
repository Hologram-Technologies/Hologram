// The production request for the runtime kernel's projected words (docs/prompts/TAURI-GPUI-PROMPT.md 6.3): each app
// word's judge and dispatch, one crate per root, at the targets tools/projections/targets.json pins by their descriptor
// digests. `expect` binds the build to the model `lexlean check` just checked and to the lock it was checked under, so a
// request made for one tree cannot build another.
//
//   node tools/projections/request.mjs <check.txt> <lexlean.lock> > request.json
//   node tools/projections/request.mjs <check.txt> <lexlean.lock> --root <Module.definition> <package> <target,...>
//
// With --root, the request is that one root alone, as the desktop core's window judge (model/foundation/interface/app/src/HologramWindow.lex.tex)
// is built: one crate per target named.
//
// <check.txt> is `lexlean check`'s output; its line "... source <hex>, semantic <hex> ..." names the model.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const [checkPath, lockPath, flag, oneRoot, onePackage, oneTargets] = process.argv.slice(2);
const pins = JSON.parse(await readFile(new URL("targets.json", import.meta.url), "utf8"));
const check = await readFile(checkPath, "utf8");
const ids = /source ([0-9a-f]{64}), semantic ([0-9a-f]{64})/.exec(check);
if (!ids) { console.error(`${checkPath} names no source and semantic identity: did lexlean check pass?`); process.exit(1); }
const lock = createHash("sha256").update(await readFile(lockPath)).digest("hex");

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const { module_prefix: prefix, words, judge, dispatch } = pins.roots;
const targets = (ids) => [...ids].sort().map((id) => ({ digest: pins.targets[id], id }));
const roots = flag === "--root"
  ? [{ package: { name: onePackage, version: "0.1.0" }, root: oneRoot, targets: targets(oneTargets.split(",")) }]
  : words.flatMap((word) => [
  { package: { name: `holospace_${word}_dispatch`, version: "0.1.0" }, root: `${prefix}.Holospace${cap(word)}.${word}Dispatch`, targets: targets(dispatch) },
  { package: { name: `holospace_${word}_judge`, version: "0.1.0" }, root: `${prefix}.Holospace${cap(word)}.${word}Judge`, targets: targets(judge) },
]).sort((a, b) => (a.root < b.root ? -1 : a.root > b.root ? 1 : 0));

process.stdout.write(JSON.stringify({ expect: { lock_sha256: lock, semantic_id: ids[2], source_id: ids[1] }, roots, spec: "lexlean/production-request/1" }) + "\n");
