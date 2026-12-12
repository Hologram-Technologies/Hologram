// Builds the shipped language tables: every drafted sentence is put to the words kernel (app/, built to a holo),
// and only what it admits is shipped. A table is one object keyed by the BLAKE3 of each English sentence, so a
// sentence whose English changes has a new key and no translation until one is admitted for it: a stale
// translation cannot be shown. Usage: node words/tools/admit.mjs  (after prism-code build in words/)
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { loadArchive } from "../../shell/vendor/prism-code/src/index.mjs";
import { blake3Hex } from "../../shell/vendor/prism-code/src/blake3.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const at = (...p) => path.join(here, "..", ...p);
const LANGS = ["en", "es", "fr", "de", "pt", "it", "ru", "zh", "ja", "ko", "hi", "ar", "tlh", "haw", "uk"];
const ANSWERS = ["admitted", "no translation", "a placeholder or mark changed", "a fixed name changed", "the glossary word is missing", "language not shipped", "invalid request", "a figure changed", "question or statement changed", "the negation is lost", "not in the language's script", "length out of bounds"];
const enc = new TextEncoder(), dec = new TextDecoder();
const holo = new Uint8Array(await readFile(at("app/.prism/build/holohub-words.holo")));
const kernelKappa = `blake3:${blake3Hex(holo)}`;
const kernel = await loadArchive(holo, {});
async function judge(lang, src, tgt) {
  const s = enc.encode(src), t = enc.encode(tgt);
  const req = new Uint8Array([...enc.encode(`${lang} ${s.length}\n`), ...s, ...t]);
  const out = dec.decode(await kernel.dispatch(req));
  const nl = out.indexOf("\n");
  const [answer, dir] = out.slice(0, nl).split(" ").map(Number);
  return { answer, dir, shown: out.slice(nl + 1) };
}
const kappa = (s) => `blake3:${blake3Hex(enc.encode(s))}`;
const canonical = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : x));

const cat = JSON.parse(await readFile(at("catalogue/en.json"), "utf8"));
const names = new Set(JSON.parse(await readFile(at("catalogue/names.json"), "utf8")).names);
const english = [...new Set(Object.values(cat.sources).flat().map((r) => r.en))];
const index = { spec: "holohub.words.index/1", kernel: kernelKappa, catalogue: english.length, sentences: english.map(kappa).sort(), names: [...names].map(kappa).sort(), languages: {} };
for (const code of ["es", "fr", "de", "pt", "ru", "zh", "ja", "hi", "ar", "uk", "tlh", "haw"].filter((c) => existsSync(at("drafts", `${c}.json`)))) {
  const lang = LANGS.indexOf(code);
  const draft = JSON.parse(await readFile(at("drafts", `${code}.json`), "utf8"));
  const entries = {}, refused = [];
  let dir = 0;
  for (const en of english) {
    if (names.has(en)) continue;
    const tgt = draft[en] ?? "";
    const j = await judge(lang, en, tgt);
    dir = j.dir;
    if (j.answer === 0) entries[kappa(en)] = tgt;
    else if (j.answer !== 1) refused.push({ en, draft: tgt, why: ANSWERS[j.answer] });
  }
  const pack = { spec: "holohub.words/1", lang: code, dir: dir ? "rtl" : "ltr", kernel: kernelKappa, state: "machine draft, not reviewed", entries };
  const bytes = enc.encode(canonical(pack));
  await writeFile(at("web/packs", `${code}.json`), bytes);
  await writeFile(at("report", `${code}.json`), JSON.stringify({ lang: code, shown: Object.keys(entries).length, refused, untranslated: english.length - names.size - Object.keys(entries).length - refused.length }, null, 1) + "\n");
  index.languages[code] = { kappa: `blake3:${blake3Hex(bytes)}`, dir: pack.dir, translated: Object.keys(entries).length, refused: refused.length };
  console.log(code, "admitted", Object.keys(entries).length, "refused", refused.length, "of", english.length - names.size);
  for (const r of refused) console.log("  refused:", r.why, "|", r.en, "=>", r.draft);
}
await writeFile(at("web/packs/index.json"), JSON.stringify(index, null, 1) + "\n");
