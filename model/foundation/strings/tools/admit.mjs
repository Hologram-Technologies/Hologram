// Builds the shipped language tables: every drafted sentence is put to the words kernel (app/, built to a holo),
// and only what it admits is shipped. A table is one object keyed by the BLAKE3 of each English sentence, so a
// sentence whose English changes has a new key and no translation until one is admitted for it: a stale
// translation cannot be shown. Usage: node model/foundation/strings/tools/admit.mjs  (after prism-code build in model/foundation/strings/)
import { readFile, writeFile } from "node:fs/promises";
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
  const req = new Uint8Array([74, ...enc.encode(`${lang} ${s.length}\n`), ...s, ...t]);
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
for (const code of LANGS.slice(1).filter((c) => existsSync(at("drafts", `${c}.json`)))) {
  const lang = LANGS.indexOf(code);
  const draft = JSON.parse(await readFile(at("drafts", `${code}.json`), "utf8"));
  const entries = {}, plurals = {}, refused = [];
  let dir = 0;
  for (const en of english) {
    if (names.has(en)) continue;
    // A row is one sentence, or one form per plural category of the language ({one, few, many, other}); every form
    // is judged on its own and the row ships only if all are admitted.
    const row = draft[en] ?? "";
    const forms = typeof row === "object" && row ? row : { other: row };
    let ok = true;
    for (const tgt of Object.values(forms)) {
      const j = await judge(lang, en, String(tgt));
      dir = j.dir;
      if (j.answer !== 0) { ok = false; if (j.answer !== 1) refused.push({ en, draft: tgt, why: ANSWERS[j.answer] }); break; }
    }
    if (ok && forms.other !== undefined) { entries[kappa(en)] = forms.other; if (Object.keys(forms).length > 1) plurals[kappa(en)] = forms; }
  }
  const pack = { spec: "holohub.words/1", lang: code, dir: dir ? "rtl" : "ltr", kernel: kernelKappa, state: "machine draft, not reviewed", entries, ...(Object.keys(plurals).length ? { plurals } : {}) };
  const bytes = enc.encode(canonical(pack));
  await writeFile(path.join(here, "../../../../services/strings/packs", `${code}.json`), bytes);
  await writeFile(at("report", `${code}.json`), JSON.stringify({ lang: code, shown: Object.keys(entries).length, refused, untranslated: english.length - names.size - Object.keys(entries).length - refused.length }, null, 1) + "\n");
  index.languages[code] = { kappa: `blake3:${blake3Hex(bytes)}`, dir: pack.dir, translated: Object.keys(entries).length, refused: refused.length };
  console.log(code, "admitted", Object.keys(entries).length, "refused", refused.length, "of", english.length - names.size);
  for (const r of refused) console.log("  refused:", r.why, "|", r.en, "=>", r.draft);
}
await writeFile(path.join(here, "../../../../services/strings/packs/index.json"), JSON.stringify(index, null, 1) + "\n");
