// Projects the Wallet model (adapted from the video session's make.mjs) and writes what the page starts from. usage: node make.mjs [--check]
// Reads, unchanged and read-only, the html-projection session's files: the LexLean build 8cc842abbc as WebAssembly
// (page/lexlean-8cc842abbc.wasm), its WASI host (page/kept-wasi.mjs) and its type eraser (page/erase.mjs).
// Writes: model/code.mjs (the projected roots, types removed), model/model.json (addresses, IDs, what was judged),
// model/Model.lex.tex.txt (the model text as served), kappa/<64 hex>.bin (pieces by address), shelf.json.
// The projection is of an unreleased build and carries no certificate: the code is projected, not proved.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { keptServe } from "../../../html-projection/page/kept-wasi.mjs";
import { eraseModelPart, parts } from "../../../html-projection/page/erase.mjs";
import { RUNTIME, RUNTIME_KAPPA, RUNTIME_LENGTH } from "../../../html-projection/page/ts-runtime.mjs";
import { kappa } from "../../../html-projection/page/vendor/prism-code-0.11.14/src/blake3.mjs";

const here = (p) => new URL(p, import.meta.url), enc = new TextEncoder();
const BUILD = "8cc842abbc", TS_STD = "blake3:ad39339e526ec3c4421ca7a9b534f442e20015c7d5f7b9b4a572f084784fcc3f";
export const ROOTS = ["activity", "affords", "approvable", "arrives", "assets", "borrowable", "bridgebox", "card", "cheaper", "earnbox", "forgetbox", "gate", "homefoot", "homehead", "keepbox", "loanbox", "nextscreen", "offers", "pagetop", "permits", "receivebox", "repayable", "restorable", "restorebox", "reviewable", "savable", "sendform", "setupbox", "sheet", "signable", "signbox", "signing", "signs", "start", "step", "takeback", "trusts", "walletbar", "wants", "within", "wordsbox"];
const wasm = await WebAssembly.compile(readFileSync(here("../../../html-projection/page/lexlean-8cc842abbc.wasm")));
const dir = here("./models/wallet/"), files = new Map(), labels = {};
const walk = (d, rel) => { for (const n of readdirSync(d)) { const p = join(d, n), r = rel ? `${rel}/${n}` : n; if (statSync(p).isDirectory()) walk(p, r); else if (!/\.out\./.test(n)) files.set(`/${r}`, new Uint8Array(readFileSync(p))); } };
walk(fileURLToPath(dir), "");
for (const [p, b] of files) if (p.endsWith(".lex.tex")) labels[p.slice(1)] = kappa(b);
const t0 = performance.now(), kept = await keptServe(wasm, files);
const request = { spec: "lexlean/production-request/2", roots: ROOTS.map((r) => ({ package: { name: `page_${r}`, version: "0.1.0" }, root: `Demo.Model.${r}`, targets: [{ id: "ts-std", digest: TS_STD }] })) };
const media = ["application/vnd.lexlean.command-result+json", "application/vnd.lexlean.production-projection+json"];
const ask = (id, types = media, params = { request }) => kept.ask({ spec: "lexlean/serve-request/1", files: labels, media_types: types, params, id, timing: true });
let got = ask("0"), a = JSON.parse(got.line);
if (a.mismatches?.length) { for (const r of a.mismatches) labels[r.path] = r.found; got = ask("0b"); a = JSON.parse(got.line); }
const texts = {}, ids = {};
let bad = false;
const say = (d) => console.error(d.code, d.message, d.primary ? `L${d.primary.line_start}:${d.primary.column_start}` : "");
if (a.refused) { bad = true; console.error("REFUSED", JSON.stringify(a.refused).slice(0, 4000)); }
for (const f of a.facets ?? []) {
  if (f.refused) { bad = true; let inner = null; try { inner = JSON.parse(f.refused.body ?? "null"); } catch {} if (inner?.diagnostics) inner.diagnostics.forEach(say); else console.error("REFUSED facet", f.media_type, JSON.stringify(f.refused).slice(0, 3000)); continue; }
  const b = JSON.parse(f.body);
  if (b.source_id) { ids.sourceId = b.source_id; ids.semanticId = b.semantic_id; }
  for (const d of b.diagnostics ?? []) { bad = true; say(d); }
  for (const x of b.files ?? []) { const m = /^packages\/ts-std\/page_(\w+)\/src\/index\.ts$/.exec(x.path); if (m) texts[m[1]] = x.text; }
}
if (bad || ROOTS.some((r) => !texts[r])) { console.error("no projection; missing roots:", ROOTS.filter((r) => !texts[r]).join(" "), "; serve ms", got.ms.toFixed(1)); process.exit(1); }
console.error(`projected ${ROOTS.length} roots in ${got.ms.toFixed(0)} ms (load ${(performance.now() - t0 - got.ms).toFixed(0)} ms)`);
if (process.argv.includes("--snapshot")) { const s = ask("1", ["application/vnd.lexlean.semantic-snapshot+json"], {}); writeFileSync(here("./models/snapshot.out.json"), JSON.parse(s.line).facets[0].body ?? "null"); console.error("snapshot ms", s.ms.toFixed(1)); }

mkdirSync(here("./model/"), { recursive: true }); mkdirSync(here("./kappa/"), { recursive: true });
const names = Object.keys(RUNTIME);
const body = ROOTS.map((r) => { const p = parts(texts[r], RUNTIME_LENGTH); if (kappa(enc.encode(p.runtime)) !== RUNTIME_KAPPA) throw new Error("the runtime part is not the one held"); return `${JSON.stringify(r)}: (${names.join(", ")}) => {\n${eraseModelPart(p.model)}\nreturn run;\n}`; });
const code = enc.encode(`// Projected by LexLean ${BUILD} (ts-std, no certificate) from the model ${ids.sourceId}; types removed. Do not edit: the page checks these bytes against an address.\nexport const names = ${JSON.stringify(names)};\nexport const roots = {\n${body.join(",\n")}\n};\n`);
writeFileSync(here("./model/code.mjs"), code);
const text = files.get("/src/Model.lex.tex");
writeFileSync(here("./model/Model.lex.tex.txt"), text);
let verdict = null;
if (existsSync(here("./models/prove.out.json"))) { const v = JSON.parse(readFileSync(here("./models/prove.out.json"), "utf8")); if (v.source === labels["src/Model.lex.tex"]) verdict = { judged: v.judged, theorems: v.theorems.map((t) => ({ name: t.name, status: t.status })) }; }
const model = { profile: "hologram/wallet-model/1", build: BUILD, certified: false, code: kappa(code), codeBytes: code.length, text: kappa(text), sourceId: ids.sourceId, semanticId: ids.semanticId, roots: ROOTS, verdict };
writeFileSync(here("./model/model.json"), JSON.stringify(model, null, 1));
console.log(JSON.stringify({ code: model.code, codeBytes: code.length, sourceId: ids.sourceId, semanticId: ids.semanticId, theorems: (new TextDecoder().decode(text).match(/^theorem\{/gm) ?? []).length, judged: verdict?.judged ?? "not judged" }));

// ---- the shelf: what the home page's card starts from. Each row names a title by the address of its record in the
