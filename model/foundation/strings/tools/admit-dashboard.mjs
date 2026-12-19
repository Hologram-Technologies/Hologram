// The Dashboard's tables. Its English is one LexLean table (Hologram dashboard/app/src/Words.lex.tex, say_<key>);
// this puts every drafted row to the words kernel and writes, per language, a LexLean module with the same say_<key>
// names for the rows the kernel admitted, each beside from_<key>: the BLAKE3 of the English it was made from. The
// Dashboard shows a row only when that hash matches its English today; any other row is its English.
// Usage: node model/foundation/strings/tools/admit-dashboard.mjs  (after prism-code build in model/foundation/strings/)
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { loadArchive } from "../../../../hosts/web/vendor/prism-code/src/index.mjs";
import { blake3Hex } from "../../../../hosts/web/vendor/prism-code/src/blake3.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const at = (...p) => path.join(here, "..", ...p);
const LANGS = ["en", "es", "fr", "de", "pt", "it", "ru", "zh", "ja", "ko", "hi", "ar", "tlh", "haw", "uk", "ht", "id", "tr", "bn", "vi", "ur", "fa", "th", "ta", "te", "mr", "fil", "pl", "nl", "sv", "el", "cs", "ro", "hu", "sw", "ha", "am", "he", "zh-Hant"];
const ANSWERS = ["admitted", "no translation", "a placeholder or mark changed", "a fixed name changed", "the glossary word is missing", "language not shipped", "invalid request", "a figure changed", "question or statement changed", "the negation is lost", "not in the language's script", "length out of bounds"];
const enc = new TextEncoder(), dec = new TextDecoder();
const holo = new Uint8Array(await readFile(at("app/.prism/build/holohub-words.holo")));
const kernelKappa = `blake3:${blake3Hex(holo)}`;
const kernel = await loadArchive(holo, {});
async function judge(lang, src, tgt) {
  const s = enc.encode(src), t = enc.encode(tgt);
  const out = dec.decode(await kernel.dispatch(new Uint8Array([74, ...enc.encode(`${lang} ${s.length}\n`), ...s, ...t])));
  return Number(out.slice(0, out.indexOf(" ")));
}
const hex = (s) => `0x${Buffer.from(s, "utf8").toString("hex")}`;
const en = JSON.parse(await readFile(at("dashboard/en.json"), "utf8")).rows;
await mkdir(at("dashboard/lexlean"), { recursive: true });
const summary = {};
for (const code of LANGS.slice(1)) {
  const file = at("dashboard/drafts", `${code}.json`);
  if (!existsSync(file)) continue;
  const rows = JSON.parse(await readFile(file, "utf8")).rows ?? {};
  const kept = [], refused = [];
  for (const [key, english] of Object.entries(en)) {
    const tgt = rows[key];
    if (typeof tgt !== "string" || !tgt) continue;
    const a = await judge(LANGS.indexOf(code), english, tgt);
    if (a === 0) kept.push([key, english, tgt]); else refused.push({ key, english, draft: tgt, why: ANSWERS[a] ?? String(a) });
  }
  const mod = `Words${code.split("-").map((p) => p[0].toUpperCase() + p.slice(1)).join("")}`;
  const defs = kept.flatMap(([key, english, tgt]) => [
    `definition{name: say_${key}, parameters: [], result: Bytes, body: ${hex(tgt)}}`,
    `definition{name: from_${key}, parameters: [], result: Bytes, body: ${hex(blake3Hex(enc.encode(english)))}}`,
  ]);
  // One lookup by key, in chains of 40 as the English table's are: the translation, or empty when there is none.
  const chains = [];
  for (let i = 0; i * 40 < kept.length || i === 0; i++) {
    const part = kept.slice(i * 40, i * 40 + 40);
    let body = (i + 1) * 40 < kept.length ? `(said${i + 1} key)` : "0x";
    for (const [key] of [...part].reverse()) body = `(if (Text::same key ${hex(key)}) then (say_${key}) else ${body})`;
    chains.push(`definition{name: said${i}, parameters: [key : Bytes], result: Bytes, body: ${body}}`);
  }
  const fromChains = [];
  for (let i = 0; i * 40 < kept.length || i === 0; i++) {
    const part = kept.slice(i * 40, i * 40 + 40);
    let body = (i + 1) * 40 < kept.length ? `(madeFrom${i + 1} key)` : "0x";
    for (const [key] of [...part].reverse()) body = `(if (Text::same key ${hex(key)}) then (from_${key}) else ${body})`;
    fromChains.push(`definition{name: madeFrom${i}, parameters: [key : Bytes], result: Bytes, body: ${body}}`);
  }
  const text = `\\begin{lexlean}{${mod}}
\\useglossary{lexlean.std.bool@1.2.0}
\\useglossary{lexlean.std.nat@1.2.0}
\\useglossary{prism.arch@1.0.0}
\\importmodule{Text}
\\title{Text application model}
\\begin{semanticmodule}
${[...defs, ...chains.reverse(), ...fromChains.reverse()].join("\n\n")}
\\end{semanticmodule}
\\end{lexlean}
`;
  await writeFile(at("dashboard/lexlean", `${mod}.lex.tex`), text);
  summary[code] = { admitted: kept.length, refused: refused.length, of: Object.keys(en).length, refusedRows: refused };
  console.log(code, "admitted", kept.length, "refused", refused.length, "of", Object.keys(en).length);
  for (const r of refused.slice(0, 8)) console.log("  refused:", r.why, "|", r.key, "|", r.draft);
}
await writeFile(at("dashboard/report.json"), JSON.stringify({ kernel: kernelKappa, languages: summary }, null, 1) + "\n");
