// A bundle's inputs, by κ: what bundle.mjs writes on a bundle's first two lines, so a bundle whose inputs have not
// changed is never built again, and a page can tell a stale bundle from a current one (bundle-fresh.mjs reads them).
//
//   line 1  // inputs blake3:<hex>          the BLAKE3 of the text line 2 carries
//   line 2  // "<that text, as a JSON string>"
//
// The text, every line ending in "\n":
//
//   holospace/bundle-inputs/1
//   bundler <esbuild@version> <label of bundle.mjs>
//   entry <the entry module, relative to hosts/web/>
//   define <JSON of the defines the inputs name, keys sorted; {} when none>
//   <path>\t<label of its bytes>        one line per module in the bundle, sorted by path, relative to hosts/web/
//
// The modules are esbuild's own list of what it read (its metafile), so the κ covers the whole import graph,
// transitively. The graph is a function of those files' bytes (their imports are in them), so a later run confirms a
// bundle is current by hashing the files its text lists, without esbuild.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { blake3Hex } from "./vendor/prism-code/src/blake3.mjs";

export const SCHEME = "holospace/bundle-inputs/1";
const enc = new TextEncoder();
export const labelOf = (bytes) => `blake3:${blake3Hex(bytes)}`;

/** The text a bundle's κ is of. `inputs` is [[path, label]], in any order. */
export function inputsText({ bundler, entry, define, inputs }) {
  const lines = [...inputs].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([p, k]) => `${p}\t${k}\n`).join("");
  return `${SCHEME}\nbundler ${bundler}\nentry ${entry}\ndefine ${JSON.stringify(define)}\n${lines}`;
}
export const kappaOfText = (text) => labelOf(enc.encode(text));
/** The two lines a bundle opens with. */
export const header = (text) => `// inputs ${kappaOfText(text)}\n// ${JSON.stringify(text)}\n`;

/** A bundle's inputs from its opening lines: { kappa, text, paths }, or null when it carries none that hold. */
export function embeddedInputs(bytesOrText) {
  const all = typeof bytesOrText === "string" ? bytesOrText : new TextDecoder().decode(bytesOrText);
  const first = all.indexOf("\n"), second = all.indexOf("\n", first + 1);
  if (first < 0 || second < 0) return null;
  const kappa = /^\/\/ inputs (blake3:[0-9a-f]{64})$/.exec(all.slice(0, first))?.[1];
  const line = all.slice(first + 1, second);
  if (!kappa || !line.startsWith("// ")) return null;
  let text;
  try { text = JSON.parse(line.slice(3)); } catch { return null; }
  if (typeof text !== "string" || kappaOfText(text) !== kappa || !text.startsWith(`${SCHEME}\n`)) return null;
  const paths = text.split("\n").slice(4, -1).map((l) => l.split("\t")[0]);
  return { kappa, text, paths };
}

/** The defines a bundle's κ covers: only those some input names, so a define no input reads changes nothing. */
export function namedDefines(define, texts) {
  const out = {};
  for (const key of Object.keys(define).sort()) if (texts.some((t) => t.includes(key))) out[key] = define[key];
  return out;
}

/** Reads each path under root: its label and its text (for the defines it names). A missing file gives null. */
export function readInputs(root, paths) {
  const inputs = [], texts = [];
  for (const p of paths) {
    let bytes;
    try { bytes = readFileSync(join(root, p)); } catch { return null; }
    inputs.push([p, labelOf(bytes)]);
    texts.push(bytes.toString("utf8"));
  }
  return { inputs, texts };
}

/** The inputs text of a bundle of `entry` made of the files at `paths` under root, as they are now; null if one is gone. */
export function textOf(root, { bundler, entry, define, paths }) {
  const read = readInputs(root, paths);
  if (!read) return null;
  return inputsText({ bundler, entry, define: namedDefines(define, read.texts), inputs: read.inputs });
}

/**
 * Whether the bundle at root/out is current without building it: it carries its inputs, and the files they list give
 * the same text now, with this bundler and these defines. Returns its inputs ({ kappa, text, paths }) when current, else null.
 */
export function current(root, { bundler, entry, out, define }) {
  let had;
  try { had = embeddedInputs(readFileSync(join(root, out))); } catch { return null; }
  if (!had) return null;
  return textOf(root, { bundler, entry, define, paths: had.paths }) === had.text ? had : null;
}
